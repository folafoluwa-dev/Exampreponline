import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface AiProviderRequest {
  system: string;
  prompt: string;
  imageBase64?: string;
  imageMimeType?: string;
}

export interface AiProviderResponse {
  content: string;
  rawResponse: unknown;
}

export interface AiProviderAdapter {
  complete(input: AiProviderRequest): Promise<AiProviderResponse>;
}

export const AI_PROVIDER_ADAPTER = Symbol('AI_PROVIDER_ADAPTER');

@Injectable()
export class ConfiguredAiProviderAdapter implements AiProviderAdapter {
  private readonly provider: 'openai-compatible' | 'anthropic';
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(config: ConfigService) {
    this.provider = config.get<'openai-compatible' | 'anthropic'>(
      'extraction.provider',
      'openai-compatible',
    );
    this.baseUrl = config
      .get<string>('extraction.baseUrl', 'https://api.openai.com/v1')
      .replace(/\/$/, '');
    this.apiKey = config.get<string | undefined>('extraction.apiKey');
    this.model = config.get<string>('extraction.model', 'gpt-4o-mini');
    this.timeoutMs = config.get<number>('extraction.timeoutMs', 90000);
  }

  async complete(input: AiProviderRequest): Promise<AiProviderResponse> {
    if (!this.apiKey) throw new ServiceUnavailableException('AI extraction is not configured');
    return this.provider === 'anthropic' ? this.anthropic(input) : this.openAiCompatible(input);
  }

  private async openAiCompatible(input: AiProviderRequest): Promise<AiProviderResponse> {
    const content: Array<Record<string, unknown>> = [{ type: 'text', text: input.prompt }];
    if (input.imageBase64 && input.imageMimeType)
      content.push({
        type: 'image_url',
        image_url: { url: `data:${input.imageMimeType};base64,${input.imageBase64}` },
      });
    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: { authorization: `Bearer ${this.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: input.system },
            { role: 'user', content },
          ],
        }),
      });
      if (!response.ok) throw new Error('provider');
      const rawResponse: unknown = await response.json();
      const body = rawResponse as { choices?: Array<{ message?: { content?: unknown } }> };
      const result = body.choices?.[0]?.message?.content;
      if (typeof result !== 'string') throw new Error('response');
      return { content: result, rawResponse };
    } catch {
      throw new ServiceUnavailableException('AI extraction provider request failed');
    }
  }

  private async anthropic(input: AiProviderRequest): Promise<AiProviderResponse> {
    const content: Array<Record<string, unknown>> = [{ type: 'text', text: input.prompt }];
    if (input.imageBase64 && input.imageMimeType)
      content.push({
        type: 'image',
        source: { type: 'base64', media_type: input.imageMimeType, data: input.imageBase64 },
      });
    try {
      const response = await fetch(`${this.baseUrl}/messages`, {
        method: 'POST',
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: {
          'x-api-key': this.apiKey!,
          'anthropic-version': '2023-06-01',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          max_tokens: 8192,
          temperature: 0,
          system: input.system,
          messages: [{ role: 'user', content }],
        }),
      });
      if (!response.ok) throw new Error('provider');
      const rawResponse: unknown = await response.json();
      const body = rawResponse as { content?: Array<{ type?: string; text?: unknown }> };
      const result = body.content?.find((block) => block.type === 'text')?.text;
      if (typeof result !== 'string') throw new Error('response');
      return { content: result, rawResponse };
    } catch {
      throw new ServiceUnavailableException('AI extraction provider request failed');
    }
  }
}
