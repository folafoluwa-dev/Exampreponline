import { BadRequestException } from '@nestjs/common';
import { QuestionType } from '@prisma/client';

export interface QuestionOptionDraft {
  label: string;
  content: string;
  isCorrect: boolean;
  sortOrder?: number;
  imageMediaId?: string | null;
}

export interface NormalizedQuestionOption {
  label: string;
  content: string;
  isCorrect: boolean;
  sortOrder: number;
  imageMediaId: string | null;
}

const MAX_OPTIONS = 10;
const MIN_CHOICE_OPTIONS = 2;

export function normalizeAndValidateOptions(
  questionType: QuestionType,
  options: QuestionOptionDraft[] | undefined,
): NormalizedQuestionOption[] {
  if (!options || options.length === 0) {
    throw new BadRequestException('Question options are required');
  }

  const minOptions = questionType === QuestionType.NUMERIC ? 1 : MIN_CHOICE_OPTIONS;
  if (options.length < minOptions || options.length > MAX_OPTIONS) {
    throw new BadRequestException(
      `${questionType} questions require between ${minOptions} and ${MAX_OPTIONS} options`,
    );
  }
  if (questionType === QuestionType.TRUE_FALSE && options.length !== 2) {
    throw new BadRequestException('TRUE_FALSE questions must have exactly two options');
  }

  const seenLabels = new Set<string>();
  const normalized = options.map((option, index) => {
    const label = option.label.trim();
    const content = option.content.trim();
    if (!label) {
      throw new BadRequestException('Option labels cannot be empty');
    }
    if (!content) {
      throw new BadRequestException('Option content cannot be empty');
    }
    const labelKey = label.toLowerCase();
    if (seenLabels.has(labelKey)) {
      throw new BadRequestException('Option labels must be unique within a question');
    }
    seenLabels.add(labelKey);

    return {
      label,
      content,
      isCorrect: Boolean(option.isCorrect),
      sortOrder: option.sortOrder ?? index,
      imageMediaId: option.imageMediaId ?? null,
    };
  });

  const correctCount = normalized.filter((option) => option.isCorrect).length;
  if (correctCount === 0) {
    throw new BadRequestException('At least one option must be marked as correct');
  }
  if (
    (questionType === QuestionType.SINGLE_CHOICE ||
      questionType === QuestionType.TRUE_FALSE ||
      questionType === QuestionType.NUMERIC) &&
    correctCount !== 1
  ) {
    throw new BadRequestException(`${questionType} questions must have exactly one correct option`);
  }

  return normalized;
}
