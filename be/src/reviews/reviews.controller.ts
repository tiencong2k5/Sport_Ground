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
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/jwt.strategy';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReviewListQueryDto } from './dto/review-list-query.dto';
import { ReviewsService } from './reviews.service';

@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('CUSTOMER')
  @Post('reviews')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: CreateReviewDto,
  ) {
    return this.reviews.create(user, input);
  }

  @Get('fields/:id/reviews')
  listForField(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ReviewListQueryDto,
  ) {
    return this.reviews.listForField(id, query);
  }
}
