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

test('result puts the age and spending controls with the asset projection',()=>{
 const result=part('renderOalaMinimumResult','updateOalaProjectionView');
 assert.match(part('oalaModeControls','oalaProjectionContent'),/data-oala-mode/);
 assert.match(result,/data-oala-year/);
 assert.doesNotMatch(result,/data-oala-range/);
 assert.match(result,/oala-input-comparison/);
 assert.match(result,/data-oala-spending/);
 assert.match(result,/data-oala-custom-premium/);
 assert.doesNotMatch(result,/oala-half-cards/);
 assert.match(result,/同一筆資產，如何制造長者生活津貼＋每月收入/);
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
