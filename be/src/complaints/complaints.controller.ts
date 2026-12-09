import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateComplaintDto } from './dto/create-complaint.dto';
import { CreateComplaintMessageDto } from './dto/create-complaint-message.dto';
import { ComplaintsQueryDto } from './dto/complaints-query.dto';
import { CreateOwnerAppealDto } from './dto/create-owner-appeal.dto';
import { ComplaintsService } from './complaints.service';
import { LockedOwnerGuard } from './locked-owner.guard';

@Controller('complaints')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER', 'OWNER')
export class ComplaintsController {
  constructor(private readonly complaints: ComplaintsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ComplaintsQueryDto,
  ) {
    return this.complaints.listForUser(user, query);
  }

  @Get(':complaintId')
  get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('complaintId', ParseUUIDPipe) complaintId: string,
  ) {
    return this.complaints.getForUser(user, complaintId);
  }

  @Post()
  @Roles('CUSTOMER')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateComplaintDto,
  ) {
    return this.complaints.createForCustomer(user, input);
  }

  @Post(':complaintId/messages')
  addMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('complaintId', ParseUUIDPipe) complaintId: string,
    @Body() input: CreateComplaintMessageDto,
  ) {
    return this.complaints.addUserMessage(user, complaintId, input);
  }
}

@Controller('owner/account-appeals')
export class LockedOwnerAppealsController {
  constructor(private readonly complaints: ComplaintsService) {}

  @Get()
  @UseGuards(LockedOwnerGuard)
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.complaints.listAccountAppeals(user.userId);
  }

  @Post()
  @UseGuards(LockedOwnerGuard)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateOwnerAppealDto,
  ) {
    return this.complaints.createAccountAppeal(user.userId, input);
  }

  @Post(':complaintId/messages')
  @UseGuards(LockedOwnerGuard)
  addMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('complaintId', ParseUUIDPipe) complaintId: string,
    @Body() input: CreateComplaintMessageDto,
  ) {
    return this.complaints.addLockedOwnerMessage(user.userId, complaintId, input);
  }
}
