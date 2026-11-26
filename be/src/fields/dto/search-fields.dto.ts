import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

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
}
