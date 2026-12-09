import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../auth/current-user.decorator';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../../auth/jwt.strategy';
import { ApprovedOwnerGuard } from '../common/approved-owner.guard';
import { DateRangeQueryDto } from '../common/query-date.dto';
import { BlocksService } from './blocks.service';
import { CreateFieldBlockDto } from './field-block.dto';

@UseGuards(JwtAuthGuard, ApprovedOwnerGuard)
@Controller('owner')
export class BlocksController {
  constructor(private readonly blocks: BlocksService) {}

  @Get('fields/:fieldId/blocks')
  findByField(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    @Query() query: DateRangeQueryDto,
  ) {
    return this.blocks.findByField(user.userId, fieldId, query);
  }

  @Post('fields/:fieldId/blocks')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fieldId', new ParseUUIDPipe()) fieldId: string,
    @Body() input: CreateFieldBlockDto,
  ) {
    return this.blocks.create(user.userId, fieldId, input);
  }

  @Delete('blocks/:blockId')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('blockId', new ParseUUIDPipe()) blockId: string,
  ) {
    return this.blocks.remove(user.userId, blockId);
  }
}
