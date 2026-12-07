import { IsDateString, IsUUID } from 'class-validator';
import { BookingContactDto } from './booking-contact.dto';

/** Đặt sân trực tiếp (không qua bước giữ chỗ) */
export class CreateBookingDto extends BookingContactDto {
  @IsUUID()
  fieldId: string;

  @IsDateString({ strict: true })
  startAt: string;

  @IsDateString({ strict: true })
  endAt: string;
}
