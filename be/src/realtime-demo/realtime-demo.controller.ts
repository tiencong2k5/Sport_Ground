import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateRealtimeDemoDto } from './realtime-demo.dto';
import { RealtimeDemoService } from './realtime-demo.service';

@UseGuards(JwtAuthGuard)
@Controller('realtime-demo')
export class RealtimeDemoController {
  constructor(private readonly realtimeDemo: RealtimeDemoService) {}

  @Post('live')
  sealQuery() {
    return this.realtimeDemo.sealQuery();
  }

  @Post()
  create(@Body() input: CreateRealtimeDemoDto) {
    return this.realtimeDemo.create(input);
  }
}
