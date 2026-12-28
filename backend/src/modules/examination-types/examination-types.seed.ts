import { Prisma } from '@prisma/client';

export const DEFAULT_EXAMINATION_TYPES: ReadonlyArray<{
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}> = [
  {
    name: 'JAMB',
    slug: 'jamb',
    description:
      'Joint Admissions and Matriculation Board Unified Tertiary Matriculation Examination.',
    sortOrder: 1,
  },
  {
    name: 'WAEC',
    slug: 'waec',
    description: 'West African Examinations Council Senior School Certificate Examination.',
    sortOrder: 2,
  },
  {
    name: 'NECO',
    slug: 'neco',
    description: 'National Examinations Council Senior School Certificate Examination.',
    sortOrder: 3,
  },
  {
    name: 'POST-UTME',
    slug: 'post-utme',
    description:
      'University and tertiary institution post-Unified Tertiary Matriculation Examination.',
    sortOrder: 4,
  },
];

export async function seedExaminationTypes(prisma: Prisma.TransactionClient): Promise<void> {
  for (const examinationType of DEFAULT_EXAMINATION_TYPES) {
    await prisma.examinationType.upsert({
      where: { slug: examinationType.slug },
      create: {
        name: examinationType.name,
        slug: examinationType.slug,
        description: examinationType.description,
        sortOrder: examinationType.sortOrder,
        isActive: true,
      },
      update: {},
    });
  }
}
