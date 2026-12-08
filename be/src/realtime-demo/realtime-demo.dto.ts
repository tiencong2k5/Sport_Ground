import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateRealtimeDemoDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  message: string;
}
