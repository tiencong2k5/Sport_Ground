import { Transform, Type } from 'class-transformer';
import type { PriceRuleForm } from '../../../../shared/price-rules';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export class PriceRuleDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  name: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek?: number;

  @Matches(timePattern)
  startTime: string;

  @Matches(timePattern)
  endTime: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  pricePerHour: number;

  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @IsOptional()
  @IsDateString()
  effectiveTo?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  priority?: number;
}

export type PriceRuleShared = PriceRuleForm;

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
