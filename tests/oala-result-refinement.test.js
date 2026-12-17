import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { minimumOalaScenario } from '../src/app/oala-minimum-journey.js';

const base={age:65,household:'single',assets:2000000,income:0,monthlySpending:10000,bankAnnualInterestPct:0,gender:'F',mode:'immediate',fx:7.8};
const source=fs.readFileSync('src/app/main.js','utf8');
const css=fs.readFileSync('src/ui/styles.css','utf8');
const part=(start,end)=>source.slice(source.indexOf('function '+start+'('),source.indexOf('function '+end+'('));

test('minimum premium is shown by default and all amounts remain grounded',()=>{
 const r=minimumOalaScenario(base);
 assert.equal(r.available,true);
 assert.equal(r.minimalAvailable,true);
 assert.equal(r.minimum,1585000);
 assert.equal(r.selectedPremium,1585000);
 assert.equal(r.usingManual,false);
 assert.equal(r.after,415000);
 assert.equal(r.assessment.after.assets,415000);
 assert.equal(r.monthlyAllowance,4345);
 assert.ok(r.guaranteedOnly.available);
 assert.ok(r.annuity.available);
 assert.ok(r.schedule.length>20);
 assert.equal(r.guaranteedMonthlySchedule.length,r.schedule.length*12);
});

test('manual premiums within financial range recompute income schedule and after-assets',()=>{
 const min=minimumOalaScenario(base);
 const next=minimumOalaScenario({...base,manualPremium:1600000});
 assert.equal(next.available,true);
 assert.equal(next.selectedPremium,1600000);
 assert.equal(next.usingManual,true);
 assert.equal(next.after,400000);
 assert.equal(next.minimum,min.minimum);
 assert.ok(next.assessment.outcome.monthly>=min.assessment.outcome.monthly);
 assert.ok(next.guaranteedMonthlySchedule[0]>=min.guaranteedMonthlySchedule[0]);
});

test('manual premiums below required minimum are blocked, without fabricated income',()=>{
 const bad=minimumOalaScenario({...base,manualPremium:1500000});
 assert.equal(bad.reason,'MANUAL_PREMIUM_OUT_OF_RANGE');
 assert.equal(bad.minimum,1585000);
 assert.equal(bad.selectedPremium,null);
 assert.equal(bad.annuity,null);
});

test('invalid manual premium or impossible high income cannot pass financial qualification',()=>{
 const bad=minimumOalaScenario({...base,manualPremium:'bad money'});
 assert.equal(bad.selectedPremium,null);
 assert.equal(bad.annuity,null);
 const no=minimumOalaScenario({...base,income:20000});
 assert.equal(no.minimalAvailable,false);
 assert.equal(no.annuity,null);
});

test('income covers expenses through 100 only if the monthly assumed income is sufficient in every month',()=>{
 const enough=minimumOalaScenario({...base,monthlySpending:1000});
 assert.equal(enough.incomeCoversSpendingThrough100,true);
 assert.equal(enough.annuity.noShortfall,true);
 const insufficient=minimumOalaScenario({...base,monthlySpending:20000});
 assert.equal(insufficient.incomeCoversSpendingThrough100,false);
 assert.ok(insufficient.annuity.exhausted || !insufficient.annuity.noShortfall);
 assert.ok(insufficient.guaranteedOnly.available);
});

test('visible OALA result has no discarded cards and restores age slider and manual premium actions',()=>{
 const intro=part('renderOalaIntro','oalaMinimumInput');
 const result=part('renderOalaDetailedResult','renderOalaMinimumResult');
 const age=part('renderOalaAgeIncome','renderOalaMinimumResult');
 assert.doesNotMatch(intro,/年金保費可否獲社署相關資產處理/);
 assert.doesNotMatch(result,/目前社署財務限額比較|oala-premium-feature-hints/);
 assert.match(result,/data-action="oala-apply-premium"/);
 assert.match(result,/data-action="oala-reset-premium"/);
 assert.match(result,/oala-half-cards/);
 assert.match(result,/renderOalaAgeIncome\(r\)/);
 assert.match(age,/data-oala-year/);
 assert.match(age,/annualGuaranteedIncome/);
 assert.match(age,/annualDisplayedIncome/);
 assert.match(source,/state\.oala\.selectedPolicyYear=n\(oalaYearEl\.dataset\.oalaYear\)/);
 assert.match(css,/\.oala-half-cards\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/\.oala-age-income \.oala-income-years\{display:flex;flex-wrap:nowrap;overflow-x:auto/);
});

test('runway comparison displays age-100 cap and remaining bank balance on both 50-percent cards',()=>{
 const result=part('renderOalaDetailedResult','renderOalaMinimumResult');
 assert.match(result,/無投入年金計劃/);
 assert.match(result,/加入年金計劃後/);
 assert.match(result,/至100歲預計剩餘資產/);
 assert.match(result,/bankRemaining=comparableBank\?\.available/);
 assert.match(result,/afterRemaining=r\.annuity\?\.available/);
 assert.match(result,/principalPreserved=r\.annuity/);
 assert.match(result,/r\.annuity\.remaining>=r\.after/);
 assert.match(result,/runwayText=value=>value\?\.available&&value\.noShortfall/);
 assert.match(result,/至100歲仍未耗盡/);
 assert.doesNotMatch(result,/oala-premium-feature-hints/);
 assert.match(css,/\.oala-minimum-panel \.result-hero \.label\{color:#fff/);
});
test('conditional allowance scenario never pretends its payments are guaranteed',()=>{
 const r=minimumOalaScenario(base);
 assert.equal(r.conditionalAllowance,true);
 assert.ok(r.guaranteedOnly.available);
 assert.equal(r.annuity.available,true);
 const result=part('renderOalaDetailedResult','renderOalaMinimumResult');
 assert.match(result,/假設持續獲批的長者生活津貼/);
 assert.match(result,/並非保證收入/);
});

// A deferred policy has no annuity in its first five years; later income alone cannot establish full-horizon coverage.
test('deferred income must cover every month, including the five-year waiting period',()=>{
 const deferred=minimumOalaScenario({...base,mode:'deferred',monthlySpending:5000});
 assert.equal(deferred.minimalAvailable,true);
 assert.equal(deferred.guaranteedMonthlySchedule[0],0);
 assert.ok(deferred.guaranteedMonthlySchedule.slice(60).some(v=>v>0));
 assert.equal(deferred.incomeCoversSpendingThrough100,false);
 assert.equal(deferred.conditionalAllowance,true);
});
