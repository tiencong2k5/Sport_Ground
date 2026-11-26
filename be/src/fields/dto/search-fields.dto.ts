import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

const DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class SearchFieldsDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  sportType?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  area?: string;

  /** Ngày chơi theo giờ Việt Nam, định dạng YYYY-MM-DD */
  @ValidateIf((dto: SearchFieldsDto) =>
    Boolean(dto.date || dto.startTime || dto.endTime),
  )
  @Matches(DATE_PATTERN, { message: 'date must be in YYYY-MM-DD format' })
  date?: string;

  /** Giờ bắt đầu, định dạng HH:mm */
  @ValidateIf((dto: SearchFieldsDto) =>
    Boolean(dto.date || dto.startTime || dto.endTime),
  )
  @Matches(TIME_PATTERN, { message: 'startTime must be in HH:mm format' })
  startTime?: string;

  /** Giờ kết thúc, định dạng HH:mm */
  @ValidateIf((dto: SearchFieldsDto) =>
    Boolean(dto.date || dto.startTime || dto.endTime),
  )
  @Matches(TIME_PATTERN, { message: 'endTime must be in HH:mm format' })
  endTime?: string;

  /** Số sân cần đặt cùng lúc tại một khu vực */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  quantity?: number;
}
