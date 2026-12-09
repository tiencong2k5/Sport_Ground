import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateComplaintDto {
  @IsIn(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'])
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  resolution?: string;
}
