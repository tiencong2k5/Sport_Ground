import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RealtimeDemoController } from './realtime-demo.controller';
import { RealtimeDemoService } from './realtime-demo.service';

@Module({
  imports: [AuthModule],
  controllers: [RealtimeDemoController],
  providers: [RealtimeDemoService],
})
export class RealtimeDemoModule {}
