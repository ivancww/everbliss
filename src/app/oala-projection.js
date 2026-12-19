import {assessLimits, assessment, idealPremiumRange, parseAssessmentAmount} from './oala-assessment.js';
import {oalaData} from '../data/government/oala.js';
import {simulateAssetRunway} from './asset-runway.js';

export function oalaArrangement(o, fx) {
  const mode = o.accumulation === 'deferred' ? 'deferred' : 'immediate';
  const input = {household:o.household, assets:o.currentAssets, income:o.currentMonthlyIncome,
    issueAge:Number(o.age), gender:o.gender || 'F', mode, policyYear:mode === 'deferred' ? 6 : 1, fx};
  const range = idealPremiumRange(input);
  const manual = parseAssessmentAmount(o.manualPremium);
  const premium = manual ?? range.suggested;
  if (!range.available || premium < range.min || premium > range.max) return {range, input, available:false};
  const assessed = assessment({...input, premium});
  return {range, input, premium, assessed, available:Boolean(assessed.outcome && assessed.after?.within)};
}

// Assets are projected at the end of the selected policy year. Allowance is
// conditional on the illustrated financial limits and approval. Only guaranteed
// annuity income is used to reduce withdrawals in the asset projection.
export function projectOalaYear(o, arrangement, requestedYear) {
  if (!arrangement.available) return null;
  const {input, premium, assessed} = arrangement;
  const schedule = assessed.outcome.schedule;
  const year = Math.max(1, Math.min(Number(requestedYear) || 1, schedule.length));
  const row = schedule[year-1];
  const assets = parseAssessmentAmount(o.currentAssets);
  const income = parseAssessmentAmount(o.currentMonthlyIncome);
  const spending = parseAssessmentAmount(o.monthlySpending);
  const interest = Number(o.bankAnnualInterestPct ?? 0);
  const fx = Number(input.fx);
  const beforeEligible = assessLimits(assets, income, o.household)?.within;
  const yearly = schedule.map(item => {
    const guaranteed = Number(item.annualGuaranteedIncome) * fx;
    const extra = Number(item.annualNonGuaranteedIncome) * fx;
    const eligible = assessLimits(assets-premium, income + Math.round((guaranteed+extra)/12), o.household)?.within;
    return {guaranteed, extra, allowance:eligible ? oalaData.monthlyBenefit : 0};
  });
  const selected = yearly[year-1];
  const months = year * 12;
  const runway = (principal, policyMonthlyIncome) => {
    if (spending === null || spending <= 0) return null;
    const result = simulateAssetRunway({assets:principal, monthlySpending:spending,
      otherMonthlyIncome:income, annualInterestPercent:interest, policyMonthlyIncome, maxMonths:months});
    return result.available ? result.remaining : null;
  };
  const before = runway(assets, Array(months).fill(beforeEligible ? oalaData.monthlyBenefit : 0));
  const after = runway(assets-premium, yearly.slice(0, year).flatMap(v=>Array(12).fill(v.guaranteed/12 + v.allowance)));
  // Runway uses the same conditional allowance assumptions as the balance cards.
  // Extra annuity income is excluded from withdrawals.
  const horizon = Math.min((100 - Number(input.issueAge)) * 12, yearly.length * 12);
  const runwayBase = {monthlySpending:spending, otherMonthlyIncome:income,
    annualInterestPercent:interest, maxMonths:horizon};
  const validSpending = spending !== null && spending > 0;
  const beforeRunway = validSpending ? simulateAssetRunway({...runwayBase, assets,
    policyMonthlyIncome:Array(horizon).fill(beforeEligible ? oalaData.monthlyBenefit : 0)}) : null;
  const afterRunway = validSpending ? simulateAssetRunway({...runwayBase, assets:assets-premium,
    policyMonthlyIncome:yearly.slice(0, horizon/12).flatMap(v=>Array(12).fill(v.guaranteed/12 + v.allowance))}) : null;
  const runwayAge = result => !result?.available ? null : result.exhausted
    ? Math.floor(Number(input.issueAge) + result.months/12) : 100;
  const totals = yearly.slice(0, year).reduce((a,v)=>({guaranteed:a.guaranteed+v.guaranteed,extra:a.extra+v.extra}),{guaranteed:0,extra:0});
  return {year, age:row.attainedAge, guaranteedAnnual:selected.guaranteed, extraAnnual:selected.extra,
    guaranteedMonthly:selected.guaranteed/12, extraMonthly:selected.extra/12, allowance:selected.allowance,
    cumulativeGuaranteed:totals.guaranteed, cumulativeExtra:totals.extra, before, after, spending,
    initialAssets:assets, remainingAfterPremium:assets-premium, beforeEligible,
    beforeAllowance:beforeEligible ? oalaData.monthlyBenefit : 0,
    beforeRunwayAge:runwayAge(beforeRunway), afterRunwayAge:runwayAge(afterRunway),
    beforeRunway, afterRunway};
}
