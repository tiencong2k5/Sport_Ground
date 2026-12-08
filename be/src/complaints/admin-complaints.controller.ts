import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateComplaintMessageDto } from './dto/create-complaint-message.dto';
import { ComplaintsQueryDto } from './dto/complaints-query.dto';
import { UpdateComplaintDto } from './dto/update-complaint.dto';
import { ComplaintsService } from './complaints.service';

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminComplaintsController {
  constructor(private readonly complaints: ComplaintsService) {}

  @Get('complaints')
  list(@Query() query: ComplaintsQueryDto) {
    return this.complaints.listAdminComplaints(query);
  }

  @Get('complaints/administrators')
  administrators() {
    return this.complaints.listAdministrators();
  }

  @Get('complaints/:complaintId')
  get(@Param('complaintId', ParseUUIDPipe) complaintId: string) {
    return this.complaints.getAdminComplaint(complaintId);
  }

  @Patch('complaints/:complaintId')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('complaintId', ParseUUIDPipe) complaintId: string,
    @Body() input: UpdateComplaintDto,
  ) {
    return this.complaints.updateAsAdmin(user.userId, complaintId, input);
  }

  @Post('complaints/:complaintId/messages')
  message(
    @CurrentUser() user: AuthenticatedUser,
    @Param('complaintId', ParseUUIDPipe) complaintId: string,
    @Body() input: CreateComplaintMessageDto,
  ) {
    return this.complaints.addAdminMessage(user.userId, complaintId, input);
  }
}
