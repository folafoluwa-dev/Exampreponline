import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { QuestionDifficulty, QuestionType } from '@prisma/client';
import { z } from 'zod';
import { AI_PROVIDER_ADAPTER, AiProviderAdapter } from './ai-provider.adapter';
import { Inject } from '@nestjs/common';

const optionSchema = z.object({
  label: z.string().max(20),
  content: z.string().max(20000),
  isCorrect: z.boolean().nullable(),
});
const questionSchema = z.object({
  questionNumber: z.string().max(50).nullable().optional(),
  stem: z.string().max(20000).default(''),
  options: z.array(optionSchema).max(10).default([]),
  correctAnswer: z.string().max(20000).nullable().optional(),
  explanation: z.string().max(20000).nullable().optional(),
  passageText: z.string().max(20000).nullable().optional(),
  difficulty: z.nativeEnum(QuestionDifficulty).nullable().optional(),
  questionType: z.nativeEnum(QuestionType).nullable().optional(),
  confidence: z.number().min(0).max(1).default(0),
  topicIds: z.array(z.string().uuid()).max(20).optional(),
  subtopicId: z.string().uuid().nullable().optional(),
});
const responseSchema = z.object({ questions: z.array(questionSchema).max(100) });

export interface ExtractionTaxonomy {
  examinationTypeId: string;
  subjectId: string;
  topics: Array<{ id: string; name: string }>;
  subtopics: Array<{ id: string; name: string; topicId: string }>;
}

export interface ExtractionPageInput {
  pageNumber: number;
  text: string;
  imageMimeType?: string;
  imageBase64?: string;
  sourceTitle: string;
  sourceYear: number;
  taxonomy: ExtractionTaxonomy;
}

@Injectable()
export class AiExtractionService {
  constructor(@Inject(AI_PROVIDER_ADAPTER) private readonly provider: AiProviderAdapter) {}

  async extractPage(
    input: ExtractionPageInput,
  ): Promise<{ data: z.infer<typeof responseSchema>; rawResponse: unknown }> {
    const system =
      'Extract only questions visibly present on the supplied page. Never infer or invent missing question text, options, answers, or explanations. Return JSON only: {"questions":[{"questionNumber":string|null,"stem":string,"options":[{"label":string,"content":string,"isCorrect":boolean|null}],"correctAnswer":string|null,"explanation":string|null,"passageText":string|null,"difficulty":"EASY"|"MEDIUM"|"HARD"|null,"questionType":"SINGLE_CHOICE"|"MULTIPLE_CHOICE"|"TRUE_FALSE"|"NUMERIC"|null,"confidence":number,"topicIds":string[],"subtopicId":string|null}]}. Use null when an answer or explanation is not printed. Topic and subtopic IDs must be selected only from the supplied taxonomy. Do not mark a correct option unless the source explicitly identifies it.';
    const prompt = JSON.stringify({
      pageNumber: input.pageNumber,
      source: { title: input.sourceTitle, year: input.sourceYear },
      taxonomy: input.taxonomy,
      pageText: input.text,
      instruction:
        'Keep the order shown on this page. Passage-based questions should carry the shared passageText on each related question. Preserve formulas, tables, and diagram labels as text when available.',
    });
    const result = await this.provider.complete({
      system,
      prompt,
      imageBase64: input.imageBase64,
      imageMimeType: input.imageMimeType,
    });
    try {
      const parsed: unknown = JSON.parse(result.content.replace(/^```(?:json)?\s*|\s*```$/g, ''));
      return { data: responseSchema.parse(parsed), rawResponse: result.rawResponse };
    } catch {
      throw new UnprocessableEntityException('AI response was not valid extraction JSON');
    }
  }
}
