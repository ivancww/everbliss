// Nominal cashflow illustration, not an investment-return or policy guarantee.
// Credit monthly bank interest to the remaining balance before each end-month withdrawal.
// Do not extrapolate insurance policy income past the supported age-100 schedule.
export function simulateAssetRunway({ assets, monthlySpending, otherMonthlyIncome = 0, annualInterestPercent = 0, policyMonthlyIncome = [], maxMonths = 480 }) {
  const values = [assets, monthlySpending, otherMonthlyIncome, annualInterestPercent, maxMonths].map(Number);
  const [principal, spending, stableIncome, annualRate, horizon] = values;
  if (![principal, spending, stableIncome, annualRate, horizon].every(Number.isFinite)
      || principal < 0 || spending < 0 || stableIncome < 0 || annualRate < 0 || annualRate > 50
      || !Number.isInteger(horizon) || horizon < 1 || horizon > 1200
      || !Array.isArray(policyMonthlyIncome)
      || policyMonthlyIncome.some(v => !Number.isFinite(Number(v)) || Number(v) < 0)) {
    return { available: false, reason: 'INVALID_INPUT' };
  }
  let remaining = principal;
  const monthlyRate = Math.pow(1 + annualRate / 100, 1 / 12) - 1;
  let anyShortfall = false;
  for (let month = 1; month <= horizon; month++) {
    const annuity = Number(policyMonthlyIncome[month - 1] ?? 0);
    const draw = Math.max(0, spending - stableIncome - annuity);
    if (draw > 0) anyShortfall = true;
    remaining *= 1 + monthlyRate;
    if (draw > remaining + 0.0000001) {
      // Fractional month provides an intuitive approximate runway, not exact payment-date precision.
      return { available: true, months: month - 1 + (draw === 0 ? 0 : remaining / draw), exhausted: true, remaining: 0 };
    }
    remaining = Math.max(0, remaining - draw);
  }
  return { available: true, months: null, exhausted: false, noShortfall: !anyShortfall, remaining, horizonMonths: horizon };
}

export function guaranteedAnnuityMonthlySchedule(outcome, fx) {
  if (!outcome?.available || !Array.isArray(outcome.schedule) || !Number.isFinite(Number(fx)) || Number(fx) <= 0) return null;
  const rows = outcome.schedule;
  if (rows.some(row => !Number.isFinite(Number(row.annualGuaranteedIncome)) || row.annualGuaranteedIncome < 0)) return null;
  return rows.flatMap(row => Array.from({ length: 12 }, () => Number(row.annualGuaranteedIncome) * Number(fx) / 12));
}
