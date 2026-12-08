import { idealPremiumRange, assessment, parseAssessmentAmount } from './oala-assessment.js';
import { oalaData } from '../data/government/oala.js';
import { validatePlanPremiumHkd } from './plan-input.js';
import { calculateOutcome } from '../calculations/full-outcomes.js';
import { guaranteedAnnuityMonthlySchedule, simulateAssetRunway } from './asset-runway.js';

// This remains independent of the ordinary retirement planning journey.
// Asset runway assumes assessable assets are also freely available cash; the UI discloses this.
// OALA is a conditional assumption, not guaranteed income. Never add it to the
// guaranteed-only annuity schedule or count it as an approved benefit.
export function minimumOalaScenario({
  age, household, assets, income, monthlySpending,
  bankAnnualInterestPct = 0, gender = 'F', mode = 'immediate',
  fx, manualPremium = null
}) {
  const issueAge = Number(age);
  const a = parseAssessmentAmount(assets);
  const i = parseAssessmentAmount(income);
  const spending = parseAssessmentAmount(monthlySpending);
  const interest = Number(bankAnnualInterestPct);
  const validAge = Number.isInteger(issueAge) && issueAge >= 65 && issueAge <= 75;
  if (!validAge || !['single','couple'].includes(household)
      || a === null || i === null || spending === null || spending <= 0
      || !Number.isFinite(interest) || interest < 0 || interest > 50
      || !['F','M'].includes(gender) || !['immediate','deferred'].includes(mode)) {
    return { available: false, reason: 'INPUT_INCOMPLETE' };
  }
  const maxMonths = (100 - issueAge) * 12;
  const bank = simulateAssetRunway({
    assets: a, monthlySpending: spending, otherMonthlyIncome: i,
    annualInterestPercent: interest, maxMonths
  });
  const base = { household, assets: a, income: i, issueAge, gender, mode, policyYear: mode === 'deferred' ? 6 : 1, fx };
  const range = idealPremiumRange(base);
  const unavailable = (reason, extra = {}) => ({
    available: true, reason, minimalAvailable: false, bank, minimum: null,
    selectedPremium: null, after: null, annuity: null, maxMonths, issueAge,
    expenses: spending, ...extra
  });
  if (!range.available) return unavailable(range.reason);
  const minimum = range.suggested;
  const usingManual = manualPremium !== null && manualPremium !== undefined && String(manualPremium).trim() !== '';
  const selectedPremium = usingManual ? parseAssessmentAmount(manualPremium) : minimum;
  if (selectedPremium === null || selectedPremium < minimum || selectedPremium > range.max) {
    return unavailable('MANUAL_PREMIUM_OUT_OF_RANGE', { minimalAvailable: true, minimum, maxFeasiblePremium: range.max });
  }
  const premium = validatePlanPremiumHkd(selectedPremium, fx);
  if (!premium.valid || selectedPremium > a) return unavailable('PREMIUM_INVALID', { minimum });
  const assessed = assessment({ ...base, premium: selectedPremium });
  const outcome = calculateOutcome({ issueAge, gender, mode, premiumUsd: premium.premiumUsd });
  const guaranteed = guaranteedAnnuityMonthlySchedule(outcome, fx);
  if (!assessed.outcome || !assessed.after?.within || !guaranteed || guaranteed.length < maxMonths) {
    return unavailable('SCENARIO_UNAVAILABLE', { minimum });
  }

  const after = a - selectedPremium;
  const monthlyAllowance = assessed.after.within ? oalaData.monthlyBenefit : 0;
  // Treat continued OALA approval and fixed benefit as a conditional illustration only.
  const conditionalIncome = guaranteed.map(v => v + monthlyAllowance);
  const annuity = simulateAssetRunway({
    assets: after, monthlySpending: spending, otherMonthlyIncome: i,
    annualInterestPercent: interest, policyMonthlyIncome: conditionalIncome, maxMonths
  });
  const guaranteedOnly = simulateAssetRunway({
    assets: after, monthlySpending: spending, otherMonthlyIncome: i,
    annualInterestPercent: interest, policyMonthlyIncome: guaranteed, maxMonths
  });
  const incomeCoversSpendingThrough100 = conditionalIncome.slice(0, maxMonths)
    .every(monthly => i + monthly + 1e-8 >= spending);
  return {
    available: true, reason: null, minimalAvailable: true, bank, annuity,
    guaranteedOnly, minimum, selectedPremium, usingManual, assessment: assessed,
    after, maxMonths, issueAge, expenses: spending, schedule: outcome.schedule,
    guaranteedMonthlySchedule: guaranteed, monthlyAllowance,
    incomeCoversSpendingThrough100, conditionalAllowance: monthlyAllowance > 0
  };
}
