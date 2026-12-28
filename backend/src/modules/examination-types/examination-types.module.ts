import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ExaminationTypesController } from './examination-types.controller';
import { ExaminationTypesService } from './examination-types.service';

@Module({
  imports: [AuthModule],
  controllers: [ExaminationTypesController],
  providers: [ExaminationTypesService],
  exports: [ExaminationTypesService],
})
export class ExaminationTypesModule {}
