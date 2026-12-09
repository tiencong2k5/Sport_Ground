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

  /**
   * Nếu có đơn đang chờ/đã xác nhận trùng giờ bảo trì:
   * false (mặc định) → trả 409 kèm danh sách đơn; true → tự từ chối các đơn đó.
   */
  @IsOptional()
  @IsBoolean()
  rejectConflicting?: boolean;
}
