import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { ApiAuth } from '../../common/decorators/api-auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { Throttle } from '@nestjs/throttler';
import { CbtService } from './cbt.service';
import { SaveAnswerDto, StartExamDto, SubmitExamDto } from './dto/cbt.dto';

@Controller()
@UseGuards(JwtAuthGuard)
@ApiAuth()
export class ExamAttemptsController {
  constructor(private readonly cbt: CbtService) {}
  @Post('cbt-exams/:id/start') @Throttle({ default: { limit: 10, ttl: 60000 } }) @ApiAuth({ csrf: true })
  start(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: StartExamDto) { return this.cbt.start(user.id, id, dto); }
  @Get('exam-attempts') list(@CurrentUser() user: AuthenticatedUser) { return this.cbt.history(user.id); }
  @Get('exam-attempts/:id') get(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) { return this.cbt.getAttempt(user.id, id); }
  @Get('exam-attempts/:id/questions') questions(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) { return this.cbt.getAttempt(user.id, id).then((x) => ({ questions: x.questions })); }
  @Get('exam-attempts/:id/progress') progress(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) { return this.cbt.progress(user.id, id); }
  @Put('exam-attempts/:id/answers/:questionId') @Throttle({ default: { limit: 120, ttl: 60000 } }) @ApiAuth({ csrf: true })
  answer(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string, @Param('questionId', new ParseUUIDPipe()) questionId: string, @Body() dto: SaveAnswerDto) { return this.cbt.saveAnswer(user.id, id, questionId, dto); }
  @Post('exam-attempts/:id/submit') @Throttle({ default: { limit: 10, ttl: 60000 } }) @ApiAuth({ csrf: true })
  submit(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string, @Body() dto: SubmitExamDto) { return this.cbt.submit(user.id, id, dto.idempotencyKey); }
  @Post('exam-attempts/:id/flag/:questionId') @ApiAuth({ csrf: true })
  flag(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string, @Param('questionId', new ParseUUIDPipe()) questionId: string) { return this.cbt.flag(user.id, id, questionId, true); }
  @Delete('exam-attempts/:id/flag/:questionId') @ApiAuth({ csrf: true })
  unflag(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string, @Param('questionId', new ParseUUIDPipe()) questionId: string) { return this.cbt.flag(user.id, id, questionId, false); }
}
