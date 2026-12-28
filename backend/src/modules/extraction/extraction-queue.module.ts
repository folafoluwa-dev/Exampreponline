import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiExtractionModule } from './ai-extraction.module';
import { EXTRACTION_QUEUE } from './extraction.constants';

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: { url: config.getOrThrow<string>('extraction.redisUrl') },
      }),
    }),
    BullModule.registerQueue({ name: EXTRACTION_QUEUE }),
    AiExtractionModule,
  ],
  exports: [BullModule],
})
export class ExtractionQueueModule {}
