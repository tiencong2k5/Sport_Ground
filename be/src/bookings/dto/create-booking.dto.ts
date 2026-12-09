import { IsDateString, IsUUID } from 'class-validator';
import { BookingNoteDto } from './booking-note.dto';

export class CreateBookingDto extends BookingNoteDto {
  @IsUUID()
  fieldId: string;

  @IsDateString()
  startAt: string;

  @IsDateString()
  endAt: string;
}
