import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { MAX_AVAILABILITY_DAYS } from '../schedule';

export class AvailabilityQueryDto {
  /** Ngày bắt đầu (YYYY-MM-DD, giờ Việt Nam). Mặc định hôm nay. */
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, {
    message: 'from must be in YYYY-MM-DD format',
  })
  from?: string;

  /** Số ngày hiển thị trên lưới */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_AVAILABILITY_DAYS)
  days?: number;
}
