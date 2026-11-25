import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { DateRangeQueryDto } from '../common/query-date.dto';

export class RevenueQueryDto extends DateRangeQueryDto {
  /** day: mặc định tháng hiện tại; month: mặc định năm hiện tại. */
  @IsOptional()
  @IsIn(['day', 'month'])
  groupBy?: 'day' | 'month';

  @IsOptional()
  @IsUUID()
  venueId?: string;

  @IsOptional()
  @IsUUID()
  fieldId?: string;
}
