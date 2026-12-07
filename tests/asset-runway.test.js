import test from 'node:test';
import assert from 'node:assert/strict';
import { simulateAssetRunway, guaranteedAnnuityMonthlySchedule } from '../src/app/asset-runway.js';
import { premiumFeatureEligibility } from '../src/app/premium-feature-eligibility.js';
import { calculateOutcome } from '../src/calculations/full-outcomes.js';

test('zero interest: principal / monthly shortfall, with steady income deducted',()=>{
 const result=simulateAssetRunway({assets:600000,monthlySpending:12000,otherMonthlyIncome:2000,annualInterestPercent:0,maxMonths:480});
 assert.equal(result.exhausted,true);
 assert.equal(result.months,60);
});
test('positive bank interest lengthens runway, nonzero starting spending matters',()=>{
 const base={assets:400000,monthlySpending:14000,otherMonthlyIncome:2000,maxMonths:480};
 const a=simulateAssetRunway({...base,annualInterestPercent:0});
 const b=simulateAssetRunway({...base,annualInterestPercent:3});
 assert.ok(b.months>a.months);
});
test('remaining bank balance is reduced by the paid annuity premium, guaranteed income extends runway',()=>{
 const base={assets:500000,monthlySpending:10000,otherMonthlyIncome:0,annualInterestPercent:0,maxMonths:240};
 const bank=simulateAssetRunway(base);
 const withAnnuity=simulateAssetRunway({...base,assets:350000,policyMonthlyIncome:Array(240).fill(5000)});
 assert.equal(bank.months,50);
 assert.equal(withAnnuity.months,70);
});
test('deferred annuity has no income for first 5 policy years, starts in sixth',()=>{
 const calc=calculateOutcome({issueAge:60,gender:'F',mode:'deferred',premiumUsd:25000});
 assert.ok(calc.available);
 const schedule=guaranteedAnnuityMonthlySchedule(calc,7.8);
 assert.equal(schedule.length,calc.schedule.length*12);
 assert.ok(schedule.slice(0,60).every(value=>value===0));
 assert.ok(schedule.slice(60,72).every(value=>value>0));
});
test('annuity schedule uses guaranteed income only, not non-guaranteed extras',()=>{
 const calc=calculateOutcome({issueAge:60,gender:'F',mode:'immediate',premiumUsd:25000});
 const schedule=guaranteedAnnuityMonthlySchedule(calc,7.8);
 assert.equal(schedule[7*12],calc.schedule[7].annualGuaranteedIncome*7.8/12);
 assert.ok(calc.schedule[7].annualDisplayedIncome>=calc.schedule[7].annualGuaranteedIncome);
});
test('no shortfall and still solvent through supported age-100 horizon are distinct outcomes',()=>{
 const noShort=simulateAssetRunway({assets:100000,monthlySpending:3000,otherMonthlyIncome:4000,annualInterestPercent:0,maxMonths:480});
 assert.equal(noShort.noShortfall,true);assert.equal(noShort.exhausted,false);
 const horizon=simulateAssetRunway({assets:1000000,monthlySpending:5000,otherMonthlyIncome:0,annualInterestPercent:0,maxMonths:120});
 assert.equal(horizon.noShortfall,false);assert.equal(horizon.exhausted,false);
});
test('invalid inputs never silently become 0% or yield a fabricated runway',()=>{
 for(const interest of [-1,51,NaN])assert.equal(simulateAssetRunway({assets:1000,monthlySpending:100,annualInterestPercent:interest,maxMonths:480}).available,false);
 assert.equal(simulateAssetRunway({assets:-1000,monthlySpending:100,maxMonths:480}).available,false);
});
test('USD 250000 official high-tier premium threshold is evaluated using validated FX',()=>{
 const below=premiumFeatureEligibility(249999*7.8,7.8);
 const at=premiumFeatureEligibility(250000*7.8,7.8);
 assert.equal(below.highTier,false);
 assert.equal(at.highTier,true);
 assert.equal(premiumFeatureEligibility(1000,7.8).valid,false);
 assert.equal(premiumFeatureEligibility(195000,0).valid,false);
});
