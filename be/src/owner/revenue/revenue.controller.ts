import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../../auth/jwt.strategy';
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
import { RevenueQueryDto } from './revenue.dto';
import { RevenueService } from './revenue.service';

@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
@Controller('owner')
export class RevenueController {
  constructor(private readonly revenue: RevenueService) {}

  @Get('revenue')
  getRevenue(@CurrentUser() user: AuthenticatedUser, @Query() query: RevenueQueryDto) {
    return this.revenue.getRevenue(user.userId, query);
  }

  @Get('overview')
  getOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.revenue.getOverview(user.userId);
  }
}
