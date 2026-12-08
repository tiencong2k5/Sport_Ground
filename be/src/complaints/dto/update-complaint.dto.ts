import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class UpdateComplaintDto {
  @IsOptional()
  @IsIn(['OPEN', 'IN_PROGRESS', 'WAITING_RESPONSE', 'RESOLVED', 'CLOSED', 'REJECTED'])
  status?: 'OPEN' | 'IN_PROGRESS' | 'WAITING_RESPONSE' | 'RESOLVED' | 'CLOSED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  resolution?: string;

  @IsOptional()
  @IsUUID()
  assignedAdminId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  note?: string;
}
