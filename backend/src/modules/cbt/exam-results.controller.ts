import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { ApiAuth } from '../../common/decorators/api-auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { CbtService } from './cbt.service';
@Controller('exam-attempts') @UseGuards(JwtAuthGuard) @ApiAuth()
export class ExamResultsController {
  constructor(private readonly cbt: CbtService) {}
  @Get(':id/result') result(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) { return this.cbt.result(user.id, id); }
  @Get(':id/review') review(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) { return this.cbt.review(user.id, id); }
}
