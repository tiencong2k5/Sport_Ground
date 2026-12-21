import {
  BadRequestException, Body, ConflictException, Controller, Get, Headers,
  NotFoundException, Param, ParseUUIDPipe, Patch, Put, Query, ServiceUnavailableException,
  UnauthorizedException, UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IsDateString, Matches } from 'class-validator';
import { timingSafeEqual } from 'node:crypto';
import { CurrentUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import type { AuthenticatedUser } from '../../auth/jwt.strategy';
import { PrismaService } from '../../prisma/prisma.service';
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
import { dayOfWeekOf, toVnParts, vnDateMinuteToInstant } from '../common/vn-time';
import { OwnerFieldsService } from '../fields/owner-fields.service';
import { timeRangeEndMinute, timeToMinute } from '../pricing/price-calculator';
import { PricingService } from '../pricing/pricing.service';
import { SetOperatingHoursDto, UpdateVenueDto } from '../venues/venue.dto';
import { VenuesService } from '../venues/venues.service';
import { ownerOpenApi } from './owner-standalone.openapi';

@Controller()
export class OwnerOpsController {
  constructor(private readonly db: PrismaService) {}

  @Get('health')
  async health() {
    try {
      await this.db.$queryRaw`SELECT 1`;
      return { status: 'ok', service: 'owner', database: 'connected' };
    } catch {
      throw new ServiceUnavailableException('Owner database is unavailable');
    }
  }

  @Get('openapi.json')
  openApi() {
    return ownerOpenApi;
  }
}

@Controller('owner')
@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
export class OwnerCatalogController {
  constructor(private readonly venues: VenuesService, private readonly fields: OwnerFieldsService) {}

  @Get('venues')
  getVenues(@CurrentUser() user: AuthenticatedUser) {
    return this.venues.findMine(user.userId);
  }

  @Get('venues/:venueId')
  getVenue(@CurrentUser() user: AuthenticatedUser, @Param('venueId', ParseUUIDPipe) venueId: string) {
    return this.venues.findOne(user.userId, venueId);
  }

  @Patch('venues/:venueId')
  updateVenue(@CurrentUser() user: AuthenticatedUser, @Param('venueId', ParseUUIDPipe) venueId: string, @Body() input: UpdateVenueDto) {
    if (input.isActive !== undefined) throw new BadRequestException('Use the existing application to change venue status until Booking integration is ready');
    return this.venues.update(user.userId, venueId, input);
  }

  @Put('venues/:venueId/hours')
  updateHours(@CurrentUser() user: AuthenticatedUser, @Param('venueId', ParseUUIDPipe) venueId: string, @Body() input: SetOperatingHoursDto) {
    return this.venues.setHours(user.userId, venueId, input);
  }

  @Get('venues/:venueId/fields')
  getFields(@CurrentUser() user: AuthenticatedUser, @Param('venueId', ParseUUIDPipe) venueId: string) {
    return this.fields.findByVenue(user.userId, venueId);
  }

  @Get('fields/:fieldId')
  getField(@CurrentUser() user: AuthenticatedUser, @Param('fieldId', ParseUUIDPipe) fieldId: string) {
    return this.fields.findOne(user.userId, fieldId);
  }
}

export class OperationalQuoteQuery {
  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(/T\d{2}:\d{2}(?::00(?:\.0+)?)?(?:Z|[+-]\d{2}:\d{2})$/)
  startAt: string;

  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(/T\d{2}:\d{2}(?::00(?:\.0+)?)?(?:Z|[+-]\d{2}:\d{2})$/)
  endAt: string;
}

@Controller('internal/owner/fields/:fieldId')
export class OwnerIntegrationController {
  constructor(
    private readonly db: PrismaService,
    private readonly pricing: PricingService,
    private readonly config: ConfigService,
  ) {}

  @Get('operational-quote')
  async quote(
    @Headers('x-owner-service-token') supplied: string | undefined,
    @Param('fieldId', ParseUUIDPipe) fieldId: string,
    @Query() input: OperationalQuoteQuery,
  ) {
    const expected = Buffer.from(this.config.getOrThrow<string>('OWNER_SERVICE_TOKEN'));
    const candidate = Buffer.from(supplied ?? '');
    if (candidate.length !== expected.length || !timingSafeEqual(expected, candidate)) {
      throw new UnauthorizedException('Service authorization required');
    }

    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    const startVn = toVnParts(startAt);
    const endVn = toVnParts(endAt);
    const duration = (endAt.getTime() - startAt.getTime()) / 60_000;
    if (duration <= 0 || !Number.isInteger(duration) ||
        (startVn.date !== endVn.date && (endVn.minute !== 0 || duration >= 1440))) {
      throw new BadRequestException('Range must be a positive single operating day in Asia/Ho_Chi_Minh');
    }
    if (startAt < new Date()) throw new ConflictException('Start time has passed');

    const field = await this.db.sportField.findFirst({
      where: { id: fieldId, isActive: true, complex: { status: 'ACTIVE' } },
      include: { operatingHours: { where: { dayOfWeek: dayOfWeekOf(startVn.date) }, take: 1 },
        complex: true, sportType: true, images: { orderBy: { displayOrder: 'asc' } } },
    });
    if (!field) throw new NotFoundException('Active field not found');
    const hour = field.operatingHours[0];
    if (!hour || hour.isClosed || !hour.slotDuration) throw new ConflictException('Field is closed');
    const open = timeToMinute(hour.openTime);
    const close = timeRangeEndMinute(hour.closeTime);
    const endMinute = startVn.date === endVn.date ? endVn.minute : 1440;
    if (startVn.minute < open || endMinute > close ||
        (startVn.minute - open) % hour.slotDuration !== 0 || duration % hour.slotDuration !== 0 ||
        vnDateMinuteToInstant(startVn.date, startVn.minute).getTime() !== startAt.getTime()) {
      throw new ConflictException('Range is outside operating hours or misaligned to slots');
    }
    const blocked = await this.db.courtBlock.findFirst({
      where: { fieldId, status: 'ACTIVE', startAt: { lt: endAt }, endAt: { gt: startAt } },
      select: { id: true },
    });
    if (blocked) throw new ConflictException('Field is blocked');
    const price = await this.pricing.quote(fieldId, startAt, endAt);
    return { fieldId, startAt: startAt.toISOString(), endAt: endAt.toISOString(), slotMinutes: hour.slotDuration, ...price,
      ...(field.complex ? { field: {
        id: field.id, name: field.name, sportType: field.sportType.name, description: field.description,
        isActive: field.isActive, imageUrls: field.images.map((image) => image.imageUrl),
        location: [field.complex.address, field.complex.district, field.complex.province].filter(Boolean).join(', '),
        pricePerHour: price.totalPrice / (duration / 60),
        venue: { id: field.complex.id, name: field.complex.name, address: field.complex.address,
          district: field.complex.district, city: field.complex.province,
          latitude: field.complex.latitude, longitude: field.complex.longitude },
      } } : {}),
    };
  }
}
