import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const PHONE_PATTERN = /^(0|\+84)\d{9,10}$/;

export class OwnerBusinessDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  businessName: string;

  @Transform(trim)
  @Matches(PHONE_PATTERN, { message: 'Số điện thoại không hợp lệ' })
  phone: string;

  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(255)
  address: string;
}

export class RegisterOwnerDto extends OwnerBusinessDto {
  @IsEmail()
  email: string;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message: 'Mật khẩu phải có chữ thường, chữ hoa và chữ số',
  })
  password: string;
}
