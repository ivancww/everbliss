import { validatePlanPremiumHkd } from './plan-input.js';

// AIA EverBliss official brochure (2026-09), high-tier RetireSmart service:
// https://www.aia.com.hk/content/dam/hk-wise/pdf/products/individuals/zh-hk/everbliss-annuity-insurance-plan/EverBlissAnnuityInsurancePlan_tc.pdf.coredownload.inline.pdf
// This is a premium threshold, not confirmation of medical/claims/service eligibility.
export const HIGH_TIER_HEALTH_PREMIUM_USD = 250000;

export function premiumFeatureEligibility(premiumHkd, hkdPerUsd) {
  const premium = validatePlanPremiumHkd(premiumHkd, hkdPerUsd);
  if (!premium.valid) return { valid: false, reason: premium.reason, premiumUsd: premium.premiumUsd, highTier: false };
  return {
    valid: true,
    reason: null,
    premiumUsd: premium.premiumUsd,
    basicFeatures: ['health', 'care', 'advance', 'services'],
    highTier: premium.premiumUsd >= HIGH_TIER_HEALTH_PREMIUM_USD,
    highTierMinimumHkd: HIGH_TIER_HEALTH_PREMIUM_USD * Number(hkdPerUsd)
  };
}
