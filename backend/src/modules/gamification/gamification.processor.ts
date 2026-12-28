import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { GAMIFICATION_QUEUE, GamificationJobName } from './gamification.constants';
import { GamificationJobPayload, GamificationJobsService } from './gamification-jobs.service';

@Processor(GAMIFICATION_QUEUE)
@Injectable()
export class GamificationProcessor extends WorkerHost {
  private readonly logger = new Logger(GamificationProcessor.name);

  constructor(private readonly jobs: GamificationJobsService) {
    super();
  }

  async process(job: Job<GamificationJobPayload>): Promise<Record<string, unknown>> {
    const result = await this.jobs.executeJob(job.name as GamificationJobName, job.data ?? {});
    this.logger.debug(`Completed gamification job ${job.name}`);
    return result;
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<GamificationJobPayload> | undefined, error: Error): void {
    if (!job) return;
    const attempts = Number(job.opts.attempts ?? 1);
    if (job.attemptsMade < attempts) {
      this.logger.warn(
        `Gamification job ${job.name} (${job.id}) failed attempt ${job.attemptsMade}/${attempts}: ${error.message}`,
      );
      return;
    }
    this.logger.error(
      `Gamification job ${job.name} (${job.id}) exhausted retries: ${error.message}`,
    );
  }
}
