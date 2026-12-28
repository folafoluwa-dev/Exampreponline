import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { detectMediaMimeType, UploadedMediaFile, validateMediaFile } from './media-file';

const PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2Z7sAAAAASUVORK5CYII=',
  'base64',
);

function file(overrides: Partial<UploadedMediaFile>): UploadedMediaFile {
  return {
    originalname: 'diagram.png',
    mimetype: 'image/png',
    size: PNG_BUFFER.length,
    buffer: PNG_BUFFER,
    ...overrides,
  };
}

describe('media file validation', () => {
  it('detects supported media signatures', () => {
    expect(detectMediaMimeType(PNG_BUFFER)).toBe('image/png');
    expect(detectMediaMimeType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(detectMediaMimeType(Buffer.from('GIF89a', 'ascii'))).toBe('image/gif');
    expect(
      detectMediaMimeType(
        Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]),
      ),
    ).toBe('image/webp');
    expect(detectMediaMimeType(Buffer.from('%PDF-1.7', 'ascii'))).toBe('application/pdf');
    expect(detectMediaMimeType(Buffer.from('plain text'))).toBeNull();
  });

  it('accepts a valid file matching its declared MIME type', () => {
    expect(validateMediaFile(file({}), 1024)).toBe('png');
  });

  it('rejects missing, empty, unsupported, spoofed and oversized files', () => {
    expect(() => validateMediaFile(undefined, 1024)).toThrow(BadRequestException);
    expect(() => validateMediaFile(file({ buffer: Buffer.alloc(0), size: 0 }), 1024)).toThrow(
      BadRequestException,
    );
    expect(() =>
      validateMediaFile(
        file({ mimetype: 'text/plain', buffer: Buffer.from('hello'), size: 5 }),
        1024,
      ),
    ).toThrow(BadRequestException);
    expect(() =>
      validateMediaFile(
        file({ mimetype: 'image/png', buffer: Buffer.from('not really a png') }),
        1024,
      ),
    ).toThrow(BadRequestException);
    expect(() => validateMediaFile(file({}), 10)).toThrow(PayloadTooLargeException);
  });
});
