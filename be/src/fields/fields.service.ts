import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SearchFieldsDto } from './dto/search-fields.dto';

@Injectable()
export class FieldsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.sportField.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  search(query: SearchFieldsDto) {
    return this.prisma.sportField.findMany({
      where: this.buildSearchWhere(query),
      orderBy: [{ location: 'asc' }, { name: 'asc' }],
    });
  }

  async getFilterOptions() {
    const [sportTypes, locations] = await Promise.all([
      this.prisma.sportField.findMany({
        where: { isActive: true },
        distinct: ['sportType'],
        select: { sportType: true },
        orderBy: { sportType: 'asc' },
      }),
      this.prisma.sportField.findMany({
        where: { isActive: true },
        distinct: ['location'],
        select: { location: true },
        orderBy: { location: 'asc' },
      }),
    ]);

    return {
      sportTypes: sportTypes.map((item) => item.sportType),
      areas: locations.map((item) => item.location),
    };
  }

  async findById(id: string) {
    const field = await this.prisma.sportField.findFirst({
      where: { id, isActive: true },
    });
    if (!field) {
      throw new NotFoundException('Field not found');
    }
    return field;
  }

  private buildSearchWhere(
    query: SearchFieldsDto,
  ): Prisma.SportFieldWhereInput {
    return {
      isActive: true,
      ...(query.sportType && {
        sportType: { equals: query.sportType, mode: 'insensitive' },
      }),
      ...(query.area && {
        location: { contains: query.area, mode: 'insensitive' },
      }),
    };
  }
}
