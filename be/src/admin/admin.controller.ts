import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { AdminService } from './admin.service';
import { ReviewOwnerApplicationDto } from './dto/review-owner-application.dto';
import { UpdateComplaintDto } from './dto/update-complaint.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('users')
  listUsers() {
    return this.admin.listUsers();
  }

  @Patch('users/:userId/status')
  updateUserStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() input: UpdateUserStatusDto,
  ) {
    return this.admin.updateUserStatus(user.userId, userId, input.status);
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

  @Get('complaints')
  listComplaints() {
    return this.admin.listComplaints();
  }

  @Patch('complaints/:complaintId')
  updateComplaint(
    @Param('complaintId', ParseUUIDPipe) complaintId: string,
    @Body() input: UpdateComplaintDto,
  ) {
    return this.admin.updateComplaint(complaintId, input);
  }
}
