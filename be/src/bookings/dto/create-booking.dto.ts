import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateBookingDto {
  @IsUUID()
  fieldId: string;

  @IsDateString({ strict: true })
  startAt: string;

  @IsDateString({ strict: true })
  endAt: string;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  contactName: string;

  /** Số điện thoại Việt Nam: 0xxxxxxxxx hoặc +84xxxxxxxxx */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[\s.-]/g, '') : value,
  )
  @Matches(/^(0|\+84)(3|5|7|8|9)\d{8}$/, {
    message: 'contactPhone must be a valid Vietnamese phone number',
  })
  contactPhone: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}
