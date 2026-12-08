import { getIncomeRates } from '../calculations/full-outcomes.js';
import { MIN_PREMIUM_USD, MAX_PREMIUM_USD, validatePlanPremiumHkd } from './plan-input.js';

// Reverse the same official guaranteed annual-income rate used by calculateOutcome.
// Only the guaranteed part is used; no projected/non-guaranteed income is required.
export function premiumForGuaranteedMonthlyIncome({ monthlyIncomeHkd, issueAge, gender, mode, hkdPerUsd }) {
  const goal = Number(monthlyIncomeHkd);
  const fx = Number(hkdPerUsd);
  if (!Number.isFinite(goal) || goal <= 0) return { available:false, reason:'MONTHLY_INCOME_REQUIRED' };
  if (!Number.isFinite(fx) || fx <= 0) return { available:false, reason:'FX_UNAVAILABLE' };
  const rates = getIncomeRates({ issueAge:Number(issueAge), gender, mode });
  if (!rates || !Number.isFinite(rates.guaranteedRate) || rates.guaranteedRate <= 0)
    return { available:false, reason:'RATE_UNAVAILABLE' };
  // Round up in HKD cents so rounding cannot yield a premium below the requested guaranteed amount.
  const rawPremiumHkd = goal * 12 * fx / rates.guaranteedRate;
  if (rawPremiumHkd > MAX_PREMIUM_USD * fx + 0.000001)
    return { available:false, reason:'ABOVE_MAXIMUM', maxGuaranteedMonthlyHkd:MAX_PREMIUM_USD * rates.guaranteedRate / 12 * fx };
  let premiumHkd = Math.ceil((Math.max(rawPremiumHkd, MIN_PREMIUM_USD * fx) - 1e-7) * 100) / 100;
  // Binary FX floating-point can make an exact HKD minimum look a fraction of a cent short.
  if (premiumHkd / fx < MIN_PREMIUM_USD) premiumHkd = Math.ceil((premiumHkd + 0.01) * 100) / 100;
  const validated = validatePlanPremiumHkd(premiumHkd, fx);
  if (!validated.valid) return { available:false, reason:validated.reason };
  return {
    available:true, premiumHkd, guaranteedMonthlyHkd:premiumHkd / fx * rates.guaranteedRate / 12 * fx,
    minimumApplied:rawPremiumHkd < MIN_PREMIUM_USD * fx,
    sourceType:rates.sourceType,
    sourceAges:rates.sourceAges
  };
}
