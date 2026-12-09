import {
  IsIn,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class ReviewOwnerApplicationDto {
  @IsIn(['APPROVED', 'REJECTED'])
  status: 'APPROVED' | 'REJECTED';

  @ValidateIf(
    (input: ReviewOwnerApplicationDto) =>
      input.status === 'REJECTED' || input.reason !== undefined,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason?: string;
}
