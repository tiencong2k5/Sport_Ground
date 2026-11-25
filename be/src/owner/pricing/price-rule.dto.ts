import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { DayType } from '../../generated/prisma/client';

export class PriceRuleDto {
  @IsEnum(DayType)
  dayType: DayType;

  @IsInt()
  @Min(0)
  @Max(24 * 60)
  startMinute: number;

  @IsInt()
  @Min(0)
  @Max(24 * 60)
  endMinute: number;

  @IsInt()
  @Min(0)
  @Max(100_000_000)
  pricePerHour: number;

  /** Ví dụ: "Giờ vàng", "Sáng sớm" */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || undefined : value,
  )
  @IsString()
  @MaxLength(40)
  label?: string;
}

export class SetPriceRulesDto {
  @IsArray()
  @ArrayMaxSize(48)
  @ValidateNested({ each: true })
  @Type(() => PriceRuleDto)
  rules: PriceRuleDto[];
}

export class PriceQuoteQueryDto {
  @IsDateString()
  startAt: string;

  @IsDateString()
  endAt: string;
}
