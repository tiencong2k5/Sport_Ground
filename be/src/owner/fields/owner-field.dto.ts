import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateOwnerFieldDto {
  /** Ví dụ: "Sân 1", "Sân A" */
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  /** Ví dụ: "Bóng đá 5", "Bóng đá 7", "Cầu lông", "Pickleball" */
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  sportType: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  description?: string;

  /** Giá mặc định (VNĐ/giờ) khi khung giờ không khớp quy tắc giá nào. */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  pricePerHour: number;

  @IsOptional()
  @Type(() => Number)
  @IsIn([30, 60, 90, 120])
  slotDuration?: number;
}

export class UpdateOwnerFieldDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  sportType?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  pricePerHour?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsIn([30, 60, 90, 120])
  slotDuration?: number;
}
