import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

const HISTORY_SCOPES = ['all', 'upcoming', 'past'] as const;
const HISTORY_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
  'REJECTED',
] as const;

export class BookingHistoryQueryDto {
  @IsOptional()
  @IsIn(HISTORY_SCOPES)
  scope?: (typeof HISTORY_SCOPES)[number];

  @IsOptional()
  @IsIn(HISTORY_STATUSES)
  status?: (typeof HISTORY_STATUSES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
