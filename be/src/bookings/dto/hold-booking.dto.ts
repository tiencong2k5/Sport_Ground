import { IsDateString, IsUUID } from 'class-validator';

/** Giữ chỗ tạm các khung giờ đã chọn trên lưới lịch trống */
export class HoldBookingDto {
  @IsUUID()
  fieldId: string;

  @IsDateString({ strict: true })
  startAt: string;

  @IsDateString({ strict: true })
  endAt: string;
}
