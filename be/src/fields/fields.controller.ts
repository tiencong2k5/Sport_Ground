import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { SearchFieldsDto } from './dto/search-fields.dto';
import { FieldsService } from './fields.service';

@Controller('fields')
export class FieldsController {
  constructor(private readonly fields: FieldsService) {}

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
  findById(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.fields.findById(id);
  }
}
