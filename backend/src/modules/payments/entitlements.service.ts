import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PREMIUM_FEATURES, PremiumFeatureKey } from './payments.constants';
import { canonicalFeatureKey, subscriptionIsActive } from './payment.utils';

const entitlementInclude = {
  plan: {
    include: {
      features: { orderBy: { featureKey: 'asc' as const } },
    },
  },
} satisfies Prisma.SubscriptionInclude;

type SubscriptionWithPlan = Prisma.SubscriptionGetPayload<{
  include: typeof entitlementInclude;
}>;

export interface EntitlementFeature {
  featureKey: string;
  isEnabled: boolean;
  limitValue: number | null;
  isUnlimited: boolean;
  config: Prisma.JsonValue | null;
}

export interface UserEntitlements {
  userId: string;
  subscriptionId: string | null;
  plan: null | {
    id: string;
    name: string;
    slug: string;
    billingInterval: string;
  };
  status: SubscriptionStatus | null;
  active: boolean;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  autoRenew: boolean;
  gracePeriodEndsAt: Date | null;
  daysRemaining: number | null;
  features: Record<string, EntitlementFeature>;
  limits: Record<string, number | null>;
  benefits: Array<{
    featureKey: string;
    isEnabled: boolean;
    limitValue: number | null;
    isUnlimited: boolean;
  }>;
  premium: boolean;
}

@Injectable()
export class EntitlementsService {
  constructor(private readonly prisma: PrismaService) {}

  private mapSubscription(
    subscription: SubscriptionWithPlan | null,
    now = new Date(),
  ): UserEntitlements {
    if (!subscription) {
      return {
        userId: '',
        subscriptionId: null,
        plan: null,
        status: null,
        active: false,
        currentPeriodStart: null,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        autoRenew: false,
        gracePeriodEndsAt: null,
        daysRemaining: null,
        features: {},
        limits: {},
        benefits: [],
        premium: false,
      };
    }
    const active = subscriptionIsActive(subscription, now);
    const features: Record<string, EntitlementFeature> = {};
    for (const feature of subscription.plan.features) {
      const key = canonicalFeatureKey(feature.featureKey);
      features[key] = {
        featureKey: key,
        isEnabled: feature.isEnabled,
        limitValue: feature.limitValue,
        isUnlimited: feature.isUnlimited,
        config: feature.config,
      };
    }
    const limits: Record<string, number | null> = {};
    const benefits: UserEntitlements['benefits'] = [];
    if (active) {
      for (const feature of Object.values(features)) {
        if (!feature.isEnabled) continue;
        limits[feature.featureKey] = feature.isUnlimited
          ? null
          : (feature.limitValue ?? null);
        benefits.push({
          featureKey: feature.featureKey,
          isEnabled: feature.isEnabled,
          limitValue: feature.limitValue,
          isUnlimited: feature.isUnlimited,
        });
      }
    }
    const periodEnd = subscription.currentPeriodEnd;
    return {
      userId: subscription.userId,
      subscriptionId: active ? subscription.id : null,
      plan: {
        id: subscription.plan.id,
        name: subscription.plan.name,
        slug: subscription.plan.slug,
        billingInterval: subscription.plan.billingInterval,
      },
      status: subscription.status,
      active,
      currentPeriodStart: subscription.currentPeriodStart,
      currentPeriodEnd: subscription.currentPeriodEnd,
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      autoRenew: subscription.autoRenew,
      gracePeriodEndsAt: subscription.gracePeriodEndsAt,
      daysRemaining:
        active && periodEnd
          ? Math.max(0, Math.ceil((periodEnd.getTime() - now.getTime()) / 86_400_000))
          : 0,
      features,
      limits,
      benefits,
      premium: active && benefits.length > 0,
    };
  }

  private async expireIfEnded(subscription: SubscriptionWithPlan, now: Date): Promise<void> {
    if (subscriptionIsActive(subscription, now)) return;
    if (
      subscription.status !== SubscriptionStatus.ACTIVE &&
      subscription.status !== SubscriptionStatus.PAST_DUE
    ) {
      return;
    }
    await this.prisma.subscription.updateMany({
      where: {
        id: subscription.id,
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE] },
      },
      data: {
        status: SubscriptionStatus.EXPIRED,
        endedAt: subscription.endedAt ?? now,
        autoRenew: false,
        nextBillingAt: null,
      },
    });
  }

  private async findCurrentSubscription(userId: string): Promise<SubscriptionWithPlan | null> {
    const now = new Date();
    const candidates = await this.prisma.subscription.findMany({
      where: {
        userId,
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE] },
      },
      include: entitlementInclude,
      orderBy: [{ currentPeriodEnd: 'desc' }, { createdAt: 'desc' }],
      take: 10,
    });
    for (const candidate of candidates) {
      if (subscriptionIsActive(candidate, now)) return candidate;
      await this.expireIfEnded(candidate, now);
    }
    return null;
  }

  async getEntitlements(userId: string): Promise<UserEntitlements> {
    const subscription = await this.findCurrentSubscription(userId);
    const result = this.mapSubscription(subscription);
    return { ...result, userId };
  }

  async hasFeature(userId: string, featureKey: string): Promise<boolean> {
    const key = canonicalFeatureKey(featureKey);
    const entitlements = await this.getEntitlements(userId);
    return Boolean(entitlements.active && entitlements.features[key]?.isEnabled);
  }

  async assertFeature(
    userId: string,
    featureKey: string,
    message?: string,
  ): Promise<EntitlementFeature> {
    const key = canonicalFeatureKey(featureKey);
    const entitlements = await this.getEntitlements(userId);
    const feature = entitlements.features[key];
    if (!entitlements.active || !feature?.isEnabled) {
      throw new ForbiddenException(
        message ??
          `Your current plan does not include access to ${key}. Please subscribe to an eligible plan.`,
      );
    }
    return feature;
  }

  async getFeatureLimit(userId: string, featureKey: string): Promise<number | null | undefined> {
    const key = canonicalFeatureKey(featureKey);
    const entitlements = await this.getEntitlements(userId);
    if (!entitlements.active) return undefined;
    const feature = entitlements.features[key];
    if (!feature?.isEnabled) return undefined;
    if (feature.isUnlimited) return null;
    return feature.limitValue ?? null;
  }

  async assertQuota(
    userId: string,
    featureKey: string,
    currentUsage: number,
    increment = 1,
  ): Promise<void> {
    const feature = await this.assertFeature(userId, featureKey);
    if (feature.isUnlimited || feature.limitValue === null) return;
    if (currentUsage + increment > feature.limitValue) {
      throw new ForbiddenException(
        `Your plan quota for ${canonicalFeatureKey(featureKey)} has been reached`,
      );
    }
  }

  async assertPremiumCbtAccess(userId: string, isPremium: boolean): Promise<void> {
    if (!isPremium) return;
    await this.assertFeature(
      userId,
      PREMIUM_FEATURES.PREMIUM_CBT_EXAMS,
      'An active subscription with premium CBT access is required for this examination',
    );
  }

  async assertPastQuestionAccess(userId: string, isPremium: boolean): Promise<void> {
    if (!isPremium) return;
    await this.assertFeature(
      userId,
      PREMIUM_FEATURES.PREMIUM_PAST_QUESTIONS,
      'An active subscription with premium past-question access is required for this collection',
    );
  }

  async assertExclusiveMaterialAccess(userId: string, isExclusive: boolean): Promise<void> {
    if (!isExclusive) return;
    await this.assertFeature(
      userId,
      PREMIUM_FEATURES.EXCLUSIVE_STUDY_MATERIALS,
      'An active subscription with exclusive study materials access is required',
    );
  }

  async assertAdvancedAnalytics(userId: string): Promise<void> {
    await this.assertFeature(
      userId,
      PREMIUM_FEATURES.ADVANCED_ANALYTICS,
      'An active subscription with advanced analytics access is required',
    );
  }

  canonicalFeatureKey(featureKey: string): string {
    return canonicalFeatureKey(featureKey);
  }

  premiumFeatureKeys(): PremiumFeatureKey[] {
    return Object.values(PREMIUM_FEATURES);
  }
}
