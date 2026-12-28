import { Module } from '@nestjs/common';
import { AiExtractionService } from './ai-extraction.service';
import { AI_PROVIDER_ADAPTER, ConfiguredAiProviderAdapter } from './ai-provider.adapter';
@Module({
  providers: [
    AiExtractionService,
    ConfiguredAiProviderAdapter,
    { provide: AI_PROVIDER_ADAPTER, useExisting: ConfiguredAiProviderAdapter },
  ],
  exports: [AiExtractionService],
})
export class AiExtractionModule {}
