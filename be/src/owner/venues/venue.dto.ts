import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export const SLOT_MINUTES_OPTIONS = [30, 60, 90, 120];

export class CreateVenueDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  address: string;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  district: string;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city: string;

  @IsOptional()
  @Transform(trim)
  @Matches(/^(0|\+84)\d{9,10}$/, { message: 'Số điện thoại không hợp lệ' })
  phone?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { each: true })
  imageUrls?: string[];

  @IsOptional()
  @IsIn(SLOT_MINUTES_OPTIONS, {
    message: `slotMinutes phải là một trong ${SLOT_MINUTES_OPTIONS.join(', ')}`,
  })
  slotMinutes?: number;
}

export class UpdateVenueDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  address?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  district?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  city?: string;

  @IsOptional()
  @Transform(trim)
  @Matches(/^(0|\+84)\d{9,10}$/, { message: 'Số điện thoại không hợp lệ' })
  phone?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { each: true })
  imageUrls?: string[];

  @IsOptional()
  @IsIn(SLOT_MINUTES_OPTIONS, {
    message: `slotMinutes phải là một trong ${SLOT_MINUTES_OPTIONS.join(', ')}`,
  })
  slotMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class OperatingHourDto {
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number;

  @IsInt()
  @Min(0)
  @Max(24 * 60)
  openMinute: number;

  @IsInt()
  @Min(0)
  @Max(24 * 60)
  closeMinute: number;

  @IsBoolean()
  isClosed: boolean;
}

export class SetOperatingHoursDto {
  @IsArray()
  @ArrayMinSize(7)
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => OperatingHourDto)
  days: OperatingHourDto[];
}
