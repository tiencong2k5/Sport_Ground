import { IsDateString, IsUUID } from 'class-validator';

export class CreateBookingDto {
  @IsUUID()
  fieldId: string;

  @IsDateString()
  startAt: string;

  @IsDateString()
  endAt: string;
}
