import { IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';

export class CreateOwnerAppealDto {
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  evidenceUrl?: string;
}
