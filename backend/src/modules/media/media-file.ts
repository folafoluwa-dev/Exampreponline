import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

export interface UploadedMediaFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export const ALLOWED_MEDIA_MIME_TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
} as const;

export type AllowedMediaMimeType = keyof typeof ALLOWED_MEDIA_MIME_TYPES;

export function extensionForMimeType(mimeType: string): string {
  return ALLOWED_MEDIA_MIME_TYPES[mimeType as AllowedMediaMimeType] ?? 'bin';
}

export function detectMediaMimeType(buffer: Buffer): AllowedMediaMimeType | null {
  if (buffer.length >= 8) {
    const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buffer.subarray(0, 8).equals(pngSignature)) {
      return 'image/png';
    }
  }

  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  if (buffer.length >= 6) {
    const header = buffer.subarray(0, 6).toString('ascii');
    if (header === 'GIF87a' || header === 'GIF89a') {
      return 'image/gif';
    }
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }

  return null;
}

export function validateMediaFile(file: UploadedMediaFile | undefined, maxBytes: number): string {
  if (!file || !file.buffer) {
    throw new BadRequestException('A media file is required');
  }
  if (file.buffer.length === 0) {
    throw new BadRequestException('The uploaded media file is empty');
  }
  if (file.buffer.length > maxBytes || file.size > maxBytes) {
    throw new PayloadTooLargeException(
      `File exceeds the maximum allowed size of ${maxBytes} bytes`,
    );
  }

  const declaredType = file.mimetype.trim().toLowerCase();
  if (!(declaredType in ALLOWED_MEDIA_MIME_TYPES)) {
    throw new BadRequestException(
      'Unsupported media type. Allowed types: image/png, image/jpeg, image/gif, image/webp, application/pdf',
    );
  }

  const detectedType = detectMediaMimeType(file.buffer);
  if (!detectedType || detectedType !== declaredType) {
    throw new BadRequestException('File content does not match the declared media type');
  }

  return ALLOWED_MEDIA_MIME_TYPES[detectedType];
}
