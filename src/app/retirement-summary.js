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
  return [
    ['每月現金流（首7年）', `${f(flows.first.guaranteedMonthly)}／月保證收入（${f(flows.first.guaranteedAnnual)}／年）`],
    ['每月現金流（第8年以後）', `${f(flows.later.totalMonthly)}／月（保證 ${f(flows.later.guaranteedMonthly)} ＋ 非保證額外收入 ${f(flows.later.extraMonthly)}）` +
      `\n${f(flows.later.totalAnnual)}／年（保證 ${f(flows.later.guaranteedAnnual)} ＋ 非保證額外收入 ${f(flows.later.extraAnnual)}）`]
  ];
}

export function cashflowNote(flows) {
  return (flows?.deferred ? `首${flows.firstPaymentYear - 1}年不派發年金；以上首7年金額由第${flows.firstPaymentYear}年起適用。 ` : '') +
    '第8年起的額外收入並非保證，實際金額可較高、較低，甚至為零。';
}
