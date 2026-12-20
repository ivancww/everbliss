// Policy years are the stable keys for the age selector and the customer summary.
export const MAX_SUMMARY_YEARS = 4;
export function summaryYears(years, length, mode = 'immediate') {
  const valid = [...new Set((Array.isArray(years) ? years : [])
    .map(Number).filter(v => Number.isInteger(v) && v >= 1 && v <= length))]
    .sort((a,b) => a-b).slice(0, MAX_SUMMARY_YEARS);
  return valid.length ? valid : [mode === 'deferred' ? Math.min(6,length) : 1, Math.min(8,length)]
    .filter((v,i,a) => v >= 1 && a.indexOf(v) === i);
}
export function toggleSummaryYear(years, year, length, mode) {
  const selected = summaryYears(years, length, mode);
  if (!Number.isInteger(year) || year < 1 || year > length) return selected;
  if (selected.includes(year)) return selected.length > 1 ? selected.filter(v => v !== year) : selected;
  return selected.length < MAX_SUMMARY_YEARS ? [...selected, year].sort((a,b)=>a-b) : selected;
}
export function annuityAtYear(schedule, year, fx) {
  const row = schedule[year-1];
  if (!row || !Number.isFinite(fx) || fx <= 0) return null;
  const guaranteed = Number(row.annualGuaranteedIncome) * fx;
  const extra = Number(row.annualNonGuaranteedIncome) * fx;
  const cumulative = schedule.slice(0,year).reduce((sum,v)=>({
    guaranteed:sum.guaranteed+Number(v.annualGuaranteedIncome)*fx,
    extra:sum.extra+Number(v.annualNonGuaranteedIncome)*fx
  }),{guaranteed:0,extra:0});
  return {year, age:row.attainedAge, guaranteedAnnual:guaranteed, extraAnnual:extra, guaranteedMonthly:guaranteed/12, extraMonthly:extra/12,
    cumulativeGuaranteed:cumulative.guaranteed,cumulativeExtra:cumulative.extra};
}
export function summaryPhases(schedule, fx, mode) {
  return [
    {label:mode === 'deferred' ? '首3個領取年度' : '首7年',
      detail:mode === 'deferred' ? '保單第6至7年；第3個領取年度見下方' : '保單第1至7年',
      points:mode === 'deferred' ? [6] : [1]},
    {label:'第8保單年起', detail:'保證收入及額外收入', points:[8]}
  ].map(phase=>({...phase, points:phase.points.map(y=>annuityAtYear(schedule,y,fx)).filter(Boolean)}));
}

export function incomeWithAllowance(point, allowance) {
  const annualAllowance = allowance * 12;
  return {...point, allowance, annualAllowance,
    total:point.guaranteedMonthly + point.extraMonthly + allowance,
    annualTotal:point.guaranteedAnnual + point.extraAnnual + annualAllowance};
}
