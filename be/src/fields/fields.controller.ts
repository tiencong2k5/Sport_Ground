import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ReviewsService } from '../reviews/reviews.service';
import { AvailabilityService } from './availability.service';
import { AvailabilityQueryDto } from './dto/availability-query.dto';
import { SearchFieldsDto } from './dto/search-fields.dto';
import { FieldsService } from './fields.service';

@Controller('fields')
export class FieldsController {
  constructor(
    private readonly fields: FieldsService,
    private readonly availability: AvailabilityService,
    private readonly reviews: ReviewsService,
  ) {}

  @Get()
  findAll() {
    return this.fields.findAll();
  }

  @Get('search')
  search(@Query() query: SearchFieldsDto) {
    return this.fields.search(query);
  }

  @Get('filters')
  getFilterOptions() {
    return this.fields.getFilterOptions();
  }

  @Get(':id')
  async findById(@Param('id', new ParseUUIDPipe()) id: string) {
    const [field, rating] = await Promise.all([
      this.fields.findById(id),
      this.reviews.summaryForField(id),
    ]);
    return { ...field, rating };
  }

  @Get(':id/availability')
  getAvailability(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: AvailabilityQueryDto,
  ) {
    return this.availability.getGrid(id, query);
  }
}
