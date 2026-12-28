import { ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import { AiExtractionService } from './ai-extraction.service';
import { ConfiguredAiProviderAdapter } from './ai-provider.adapter';

describe('AiExtractionService', () => {
  const makeService = (content: string) =>
    new AiExtractionService({
      complete: jest.fn().mockResolvedValue({ content, rawResponse: { mocked: true } }),
    });
  const input = {
    pageNumber: 1,
    text: '1. Choose A.',
    sourceTitle: 'Mock',
    sourceYear: 2024,
    taxonomy: {
      examinationTypeId: 'd5df97c4-e52d-4f4e-a87c-6527e1d02237',
      subjectId: 'efbb2b21-6885-4e31-8a68-99761b55f5c0',
      topics: [],
      subtopics: [],
    },
  };

  afterEach(() => jest.restoreAllMocks());

  it('validates and returns structured mocked provider output', async () => {
    const result = await makeService(
      JSON.stringify({ questions: [{ stem: 'Choose A.', options: [], confidence: 0.4 }] }),
    ).extractPage(input);
    expect(result.data.questions[0]).toMatchObject({
      stem: 'Choose A.',
      confidence: 0.4,
      options: [],
    });
  });

  it('does not call a provider when no key is configured', async () => {
    const fetch = jest.spyOn(global, 'fetch');
    const adapter = new ConfiguredAiProviderAdapter({
      get: (_key: string, fallback?: unknown) => fallback,
    } as never);
    await expect(adapter.complete({ system: 'test', prompt: 'test' })).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects malformed model output', async () => {
    await expect(makeService('{bad json').extractPage(input)).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
  });
});
