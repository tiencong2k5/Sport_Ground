import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class FieldsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.sportField.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
    });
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
}
