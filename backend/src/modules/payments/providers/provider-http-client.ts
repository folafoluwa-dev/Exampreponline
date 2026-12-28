import { Logger } from '@nestjs/common';


export class ProviderRequestError extends Error {
  constructor(
    message: string,
    readonly statusCode?: number,
    readonly providerBody?: unknown,
  ) {
    super(message);
    this.name = 'ProviderRequestError';
  }
}

const logger = new Logger('PaymentProviderHttp');

export async function providerRequest<T>(
  url: string,
  init: RequestInit & { timeoutMs: number },
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const text = await response.text();
    let body: unknown = undefined;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = { raw: text.slice(0, 1000) };
      }
    }
    if (!response.ok) {
      const message =
        typeof body === 'object' && body !== null && 'message' in body
          ? String((body as { message?: unknown }).message)
          : `Payment provider request failed with status ${response.status}`;
      throw new ProviderRequestError(message, response.status, body);
    }
    return body as T;
  } catch (error) {
    if (error instanceof ProviderRequestError) throw error;
    const aborted = (error as Error).name === 'AbortError';
    logger.warn(`Payment provider request failed: ${aborted ? 'timeout' : 'network error'}`);
    throw new ProviderRequestError(
      aborted ? 'Payment provider request timed out' : 'Payment provider network error',
    );
  } finally {
    clearTimeout(timer);
  }
}
