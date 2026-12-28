import { Injectable } from '@nestjs/common';

@Injectable()
export class ExamScoringService {
  gradeAnswer(
    selectedOptionId: string | null,
    options: ReadonlyArray<{ id: string; isCorrect: boolean }>,
    points: number,
    negativeMarkingEnabled: boolean,
    negativeMarksPerWrong: number,
  ): { isCorrect: boolean | null; marks: number } {
    if (!selectedOptionId) return { isCorrect: null, marks: 0 };
    const option = options.find((item) => item.id === selectedOptionId);
    if (!option) return { isCorrect: false, marks: 0 };
    return option.isCorrect
      ? { isCorrect: true, marks: points }
      : { isCorrect: false, marks: negativeMarkingEnabled ? -negativeMarksPerWrong : 0 };
  }

  percentage(score: number, maxScore: number): number {
    return maxScore > 0 ? Math.max(0, Number(((score / maxScore) * 100).toFixed(2))) : 0;
  }

  passed(percentage: number, passMark: number | null): boolean | null {
    return passMark === null ? null : percentage >= passMark;
  }
}
