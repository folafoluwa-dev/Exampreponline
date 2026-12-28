import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiAuth } from '../../common/decorators/api-auth.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface';
import { CbtService } from './cbt.service';
@Controller('exam-history') @UseGuards(JwtAuthGuard) @ApiAuth()
export class ExamHistoryController {
  constructor(private readonly cbt: CbtService) {}
  @Get() list(@CurrentUser() user: AuthenticatedUser) { return this.cbt.history(user.id); }
}
