// Shared by the on-screen summary and the PNG export.
export const formatSummaryHkd = amount => Number.isFinite(amount)
  ? 'HK$' + Math.round(amount).toLocaleString('en-HK') : '—';

export function summaryCashflows(outcome, hkdPerUsd) {
  if (!outcome?.available || !Number.isFinite(hkdPerUsd) || hkdPerUsd <= 0
    || !Number.isFinite(outcome.premiumUsd) || !outcome.schedule?.[7]) return null;
  const amounts = row => {
    const guaranteedAnnual = outcome.premiumUsd * row.annualGuaranteedIncomeRate * hkdPerUsd;
    const extraAnnual = outcome.premiumUsd * row.annualNonGuaranteedIncomeRate * hkdPerUsd;
    return {
      guaranteedAnnual, guaranteedMonthly: guaranteedAnnual / 12,
      extraAnnual, extraMonthly: extraAnnual / 12,
      totalAnnual: guaranteedAnnual + extraAnnual, totalMonthly: (guaranteedAnnual + extraAnnual) / 12
    };
  };
  const first = outcome.schedule.slice(0, 7).find(row => row.annualGuaranteedIncomeRate > 0);
  if (!first) return null;
  return {
    first: amounts(first), later: amounts(outcome.schedule[7]),
    firstPaymentYear: first.policyYear,
    deferred: first.policyYear > 1
  };
}

export function cashflowRows(flows) {
  if (!flows) return [];
  const f = formatSummaryHkd;
  const firstLabel = flows.deferred ? '每月現金流（首3年）' : '每月現金流（首7年）';
  const timing = flows.deferred ? '領取第1–2年（保單第6–7年）；領取第3年起見下行。' : '';
  return [
    [firstLabel, timing + f(flows.first.guaranteedMonthly) + '／月保證收入（' + f(flows.first.guaranteedAnnual) + '／年）'],
    ['每月現金流（第8年以後）', f(flows.later.totalMonthly) + '／月（保證 ' + f(flows.later.guaranteedMonthly) +
      ' ＋ 額外收入（浮動） ' + f(flows.later.extraMonthly) + '）\n' + f(flows.later.totalAnnual) +
      '／年（保證 ' + f(flows.later.guaranteedAnnual) + ' ＋ 額外收入（浮動） ' + f(flows.later.extraAnnual) + '）']
  ];
}
