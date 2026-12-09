import { IsIn, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';

export class UpdateUserStatusDto {
  @IsIn(['ACTIVE', 'LOCKED'])
  status: 'ACTIVE' | 'LOCKED';

  @ValidateIf((input: UpdateUserStatusDto) => input.status === 'LOCKED')
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason?: string;
}
