import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminComplaintsController } from './admin-complaints.controller';
import {
  ComplaintsController,
  LockedOwnerAppealsController,
} from './complaints.controller';
import { ComplaintsService } from './complaints.service';
import { LockedOwnerGuard } from './locked-owner.guard';

@Module({
  imports: [AuthModule],
  controllers: [
    ComplaintsController,
    LockedOwnerAppealsController,
    AdminComplaintsController,
  ],
  providers: [ComplaintsService, LockedOwnerGuard],
  exports: [ComplaintsService],
})
export class ComplaintsModule {}
