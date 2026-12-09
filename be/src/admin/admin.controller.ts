import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { AdminService } from './admin.service';
import { AdminUsersQueryDto } from './dto/admin-users-query.dto';
import { ReviewOwnerApplicationDto } from './dto/review-owner-application.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('dashboard')
  getDashboard() {
    return this.admin.getDashboard();
  }

  @Get('analytics')
  getAnalytics(@Query('days') days?: string) {
    return this.admin.getAnalytics(days ? Number(days) : undefined);
  }

  @Get('owners')
  listOwners() {
    return this.admin.listOwners();
  }

  @Get('users')
  listUsers(@Query() query: AdminUsersQueryDto) {
    return this.admin.listUsers(query.search);
  }

  @Get('users/:userId')
  getUser(
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.admin.getUser(userId);
  }

  @Patch('users/:userId/status')
  updateUserStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() input: UpdateUserStatusDto,
  ) {
    return this.admin.updateUserStatus(user.userId, userId, input.status, input.reason);
  }

  @Patch('owners/:ownerId/fields/restore')
  restoreOwnerFields(@Param('ownerId', ParseUUIDPipe) ownerId: string) {
    return this.admin.restoreOwnerFields(ownerId);
  }

  @Get('owner-applications')
  listOwnerApplications() {
    return this.admin.listOwnerApplications();
  }

  @Patch('owner-applications/:applicationId')
  reviewOwnerApplication(
    @CurrentUser() user: AuthenticatedUser,
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Body() input: ReviewOwnerApplicationDto,
  ) {
    return this.admin.reviewOwnerApplication(user.userId, applicationId, input);
  }

}
