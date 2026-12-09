import { IsIn, IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';

export class CreateComplaintMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  content: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  attachmentUrl?: string;

  @IsOptional()
  @IsIn(['CUSTOMER', 'OWNER'])
  recipientLabel?: 'CUSTOMER' | 'OWNER';
}
