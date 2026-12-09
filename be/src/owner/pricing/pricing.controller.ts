import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../../auth/jwt.strategy';
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
import { PriceQuoteQueryDto, SetPriceRulesDto } from './price-rule.dto';
import { PricingService } from './pricing.service';

@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
@Controller('owner/fields/:fieldId')
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Get('price-rules')
  getRules(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
  ) {
    return this.pricing.getRules(user.userId, fieldId);
  }

  @Put('price-rules')
  setRules(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    @Body() input: SetPriceRulesDto,
  ) {
    return this.pricing.setRules(user.userId, fieldId, input);
  }

  /** Xem thử giá của một khoảng thời gian, ví dụ để kiểm tra bảng giá vừa nhập. */
  @Get('price-quote')
  quote(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    @Query() query: PriceQuoteQueryDto,
  ) {
    return this.pricing.quoteForOwner(
      user.userId,
      fieldId,
      new Date(query.startAt),
      new Date(query.endAt),
    );
  }
}
