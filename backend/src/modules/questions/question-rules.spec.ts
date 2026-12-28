import { BadRequestException } from '@nestjs/common';
import { QuestionType } from '@prisma/client';
import { normalizeAndValidateOptions } from './question-rules';

describe('normalizeAndValidateOptions', () => {
  it('accepts a valid single choice question and normalizes defaults', () => {
    const options = normalizeAndValidateOptions(QuestionType.SINGLE_CHOICE, [
      { label: ' A ', content: ' x = 1 ', isCorrect: false },
      { label: 'B', content: 'x = 2', isCorrect: true },
    ]);

    expect(options).toEqual([
      { label: 'A', content: 'x = 1', isCorrect: false, sortOrder: 0, imageMediaId: null },
      { label: 'B', content: 'x = 2', isCorrect: true, sortOrder: 1, imageMediaId: null },
    ]);
  });

  it('requires exactly one correct answer for single choice and true/false questions', () => {
    expect(() =>
      normalizeAndValidateOptions(QuestionType.SINGLE_CHOICE, [
        { label: 'A', content: 'One', isCorrect: true },
        { label: 'B', content: 'Two', isCorrect: true },
      ]),
    ).toThrow(BadRequestException);

    expect(() =>
      normalizeAndValidateOptions(QuestionType.TRUE_FALSE, [
        { label: 'True', content: 'Yes', isCorrect: false },
        { label: 'False', content: 'No', isCorrect: false },
      ]),
    ).toThrow(BadRequestException);

    expect(() =>
      normalizeAndValidateOptions(QuestionType.TRUE_FALSE, [
        { label: 'True', content: 'Yes', isCorrect: true },
        { label: 'False', content: 'No', isCorrect: false },
        { label: 'Maybe', content: 'Perhaps', isCorrect: false },
      ]),
    ).toThrow(BadRequestException);
  });

  it('accepts multiple correct answers for multiple choice questions', () => {
    const options = normalizeAndValidateOptions(QuestionType.MULTIPLE_CHOICE, [
      { label: 'A', content: 'First', isCorrect: true },
      { label: 'B', content: 'Second', isCorrect: true },
      { label: 'C', content: 'Third', isCorrect: false },
    ]);

    expect(options.filter((option) => option.isCorrect)).toHaveLength(2);
  });

  it('rejects missing, too few, duplicate-labelled or empty options', () => {
    expect(() => normalizeAndValidateOptions(QuestionType.SINGLE_CHOICE, undefined)).toThrow(
      BadRequestException,
    );

    expect(() =>
      normalizeAndValidateOptions(QuestionType.SINGLE_CHOICE, [
        { label: 'A', content: 'Only one', isCorrect: true },
      ]),
    ).toThrow(BadRequestException);

    expect(() =>
      normalizeAndValidateOptions(QuestionType.SINGLE_CHOICE, [
        { label: 'A', content: 'First', isCorrect: true },
        { label: 'a', content: 'Duplicate label', isCorrect: false },
      ]),
    ).toThrow(BadRequestException);

    expect(() =>
      normalizeAndValidateOptions(QuestionType.SINGLE_CHOICE, [
        { label: 'A', content: '   ', isCorrect: true },
        { label: 'B', content: 'Second', isCorrect: false },
      ]),
    ).toThrow(BadRequestException);

    expect(() =>
      normalizeAndValidateOptions(QuestionType.SINGLE_CHOICE, [
        { label: 'A', content: 'First', isCorrect: false },
        { label: 'B', content: 'Second', isCorrect: false },
      ]),
    ).toThrow(BadRequestException);
  });
});
