import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '../../generated/prisma/client';
import { CurrentUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../../auth/jwt.strategy';
import { OwnerBusinessDto, RegisterOwnerDto } from './owner-registration.dto';
import { OwnerRegistrationService } from './owner-registration.service';

@Controller('owner')
export class OwnerRegistrationController {
  constructor(private readonly registration: OwnerRegistrationService) {}

  /** Đăng ký tài khoản chủ sân (công khai). Hồ sơ ở trạng thái PENDING. */
  @Post('register')
  register(@Body() input: RegisterOwnerDto) {
    return this.registration.register(input);
  }

  /** Xem hồ sơ và trạng thái duyệt — dùng được cả khi chưa được duyệt. */
  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    this.assertOwner(user);
    return this.registration.getProfile(user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Put('profile')
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: OwnerBusinessDto,
  ) {
    this.assertOwner(user);
    return this.registration.updateProfile(user.userId, input);
  }

  private assertOwner(user: AuthenticatedUser) {
    if (user.role !== UserRole.OWNER) {
      throw new ForbiddenException('Chỉ chủ sân mới được thực hiện thao tác này');
    }
  }
}
