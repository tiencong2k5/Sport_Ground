import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateFieldBlockDto {
  @IsDateString()
  startAt: string;

  @IsDateString()
  endAt: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsString()
  @MaxLength(255)
  reason?: string;

  /** true: tự từ chối các đơn trùng giờ bảo trì; mặc định trả 409 kèm danh sách đơn. */
  @IsOptional()
  @IsBoolean()
  rejectConflicting?: boolean;
}
