import { BadRequestException } from '@nestjs/common';

export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 150);
}

export function resolveSlug(name: string, providedSlug?: string | null): string {
  const slug = (providedSlug ?? slugify(name)).trim().toLowerCase();
  if (!slug) {
    throw new BadRequestException('Unable to generate a slug from the name; provide a slug');
  }
  return slug;
}
