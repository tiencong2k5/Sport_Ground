import {
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export const COMPLAINT_CATEGORIES = [
  'SERVICE_NOT_PROVIDED',
  'UNFAIR_BOOKING_REJECTION',
  'MISLEADING_LISTING',
  'SCHEDULE_DISPUTE',
  'MISCONDUCT',
  'ACCOUNT_APPEAL',
  'OTHER',
] as const;

export class CreateComplaintDto {
  @IsOptional()
  @IsUUID()
  bookingId?: string;

  @IsIn(COMPLAINT_CATEGORIES)
  category: (typeof COMPLAINT_CATEGORIES)[number];

  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title: string;

  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  evidenceUrl?: string;
}
