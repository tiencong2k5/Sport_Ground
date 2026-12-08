import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class ComplaintsQueryDto {
  @IsOptional()
  @IsIn(['OPEN', 'IN_PROGRESS', 'WAITING_RESPONSE', 'RESOLVED', 'CLOSED', 'REJECTED'])
  status?: string;

  @IsOptional()
  @IsIn([
    'SERVICE_NOT_PROVIDED',
    'UNFAIR_BOOKING_REJECTION',
    'MISLEADING_LISTING',
    'SCHEDULE_DISPUTE',
    'MISCONDUCT',
    'ACCOUNT_APPEAL',
    'OTHER',
  ])
  category?: string;

  @IsOptional()
  @ValidateIf((query: ComplaintsQueryDto) => query.assignedAdminId !== 'unassigned')
  @IsUUID()
  assignedAdminId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
