import { PaymentProvider } from '@prisma/client';

export const PAYMENT_PROVIDER_TOKENS = {
  PAYSTACK: Symbol('PAYSTACK_PAYMENT_PROVIDER'),
  FLUTTERWAVE: Symbol('FLUTTERWAVE_PAYMENT_PROVIDER'),
} as const;

export const PAYMENT_PROVIDER_REGISTRY = Symbol('PAYMENT_PROVIDER_REGISTRY');
export const TEACHER_PAYOUT_GATEWAY = Symbol('TEACHER_PAYOUT_GATEWAY');

export const PAYMENT_SETTING_KEYS = {
  COMMISSION: 'payments.commission',
  PAYMENT_POLICY: 'payments.policy',
} as const;

export const SUPPORTED_PAYMENT_PROVIDERS: readonly PaymentProvider[] = [
  PaymentProvider.PAYSTACK,
  PaymentProvider.FLUTTERWAVE,
];

export const PREMIUM_FEATURES = {
  PREMIUM_CBT_EXAMS: 'premium_cbt_exams',
  PREMIUM_PAST_QUESTIONS: 'premium_past_questions',
  ADVANCED_ANALYTICS: 'advanced_analytics',
  EXCLUSIVE_STUDY_MATERIALS: 'exclusive_study_materials',
} as const;

export type PremiumFeatureKey = (typeof PREMIUM_FEATURES)[keyof typeof PREMIUM_FEATURES];

export const FEATURE_KEY_ALIASES: Readonly<Record<string, string>> = {
  premium_cbt_exams: PREMIUM_FEATURES.PREMIUM_CBT_EXAMS,
  premium_cbt_examinations: PREMIUM_FEATURES.PREMIUM_CBT_EXAMS,
  premium_cbt: PREMIUM_FEATURES.PREMIUM_CBT_EXAMS,
  premium_past_questions: PREMIUM_FEATURES.PREMIUM_PAST_QUESTIONS,
  premium_past_question_collections: PREMIUM_FEATURES.PREMIUM_PAST_QUESTIONS,
  past_questions: PREMIUM_FEATURES.PREMIUM_PAST_QUESTIONS,
  advanced_analytics: PREMIUM_FEATURES.ADVANCED_ANALYTICS,
  premium_analytics: PREMIUM_FEATURES.ADVANCED_ANALYTICS,
  exclusive_study_materials: PREMIUM_FEATURES.EXCLUSIVE_STUDY_MATERIALS,
  premium_study_materials: PREMIUM_FEATURES.EXCLUSIVE_STUDY_MATERIALS,
};

export const DEFAULT_COMMISSION_RATE = 0.15;
export const DEFAULT_GRACE_PERIOD_DAYS = 0;
export const FREE_PLAN_DURATION_YEARS = 100;
