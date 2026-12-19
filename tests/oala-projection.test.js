import test from 'node:test';
import assert from 'node:assert/strict';
import {oalaArrangement, projectOalaYear} from '../src/app/oala-projection.js';
import {simulateAssetRunway} from '../src/app/asset-runway.js';
import {assessLimits} from '../src/app/oala-assessment.js';

const base={age:65,household:'single',currentAssets:2000000,currentMonthlyIncome:0,
 monthlySpending:10000,bankAnnualInterestPct:0,gender:'F',accumulation:'immediate',manualPremium:null};

test('selected age projects declining assets and separates monthly, annual and cumulative income',()=>{
 const a=oalaArrangement(base,7.8);
 assert.equal(a.available,true);
 assert.equal(a.premium,1585000);
 const first=projectOalaYear(base,a,1), later=projectOalaYear(base,a,8);
 assert.equal(first.age,66);
 assert.ok(later.before<first.before);
 assert.equal(first.extraMonthly,0);
 assert.ok(later.extraMonthly>0);
 assert.ok(Math.abs(later.guaranteedMonthly*12-later.guaranteedAnnual)<0.001);
 assert.ok(later.cumulativeGuaranteed>first.cumulativeGuaranteed);
 assert.ok(later.cumulativeExtra>0);
});

test('deferred start keeps the first five policy years without annuity payments',()=>{
 const o={...base,accumulation:'deferred'}, a=oalaArrangement(o,7.8);
 const wait=projectOalaYear(o,a,5), start=projectOalaYear(o,a,6);
 assert.equal(wait.guaranteedMonthly,0);
 assert.equal(wait.cumulativeGuaranteed,0);
 assert.ok(start.guaranteedMonthly>0);
 assert.ok(start.cumulativeGuaranteed>0);
 assert.equal(start.age,71);
 assert.ok(start.before<wait.before);
});

test('custom premium and spending affect balances without counting extra income as guaranteed',()=>{
 const a=oalaArrangement({...base,manualPremium:1600000},7.8);
 assert.equal(a.premium,1600000);
 const low=projectOalaYear({...base,monthlySpending:5000},a,8);
 const high=projectOalaYear({...base,monthlySpending:20000},a,8);
 assert.ok(high.before<low.before);
 assert.ok(high.after<low.after);
 assert.equal(oalaArrangement({...base,manualPremium:100000},7.8).available,false);
 assert.equal(projectOalaYear({...base,monthlySpending:null},a,1).before,null);
});


test('both runway ages use full-horizon cashflows and exclude extra income',()=>{
 const a=oalaArrangement(base,7.8);
 const p=projectOalaYear(base,a,8);
 assert.ok(p.beforeRunway.available && p.afterRunway.available);
 assert.equal(p.beforeRunwayAge,Math.floor(base.age+p.beforeRunway.months/12));
 assert.equal(p.afterRunwayAge,p.afterRunway.exhausted?Math.floor(base.age+p.afterRunway.months/12):100);
 assert.equal(p.beforeAllowance,0);
 assert.ok(p.allowance>0);
 assert.equal(p.afterRunwayAge,projectOalaYear(base,a,1).afterRunwayAge);
 assert.ok(p.afterRunwayAge<=100);
});
test('missing spending and solvent through age 100 have distinct runway results',()=>{
 const a=oalaArrangement(base,7.8);
 const missing=projectOalaYear({...base,monthlySpending:null},a,1);
 assert.equal(missing.beforeRunwayAge,null);
 assert.equal(missing.afterRunwayAge,null);
 const solvent=projectOalaYear({...base,monthlySpending:1},a,1);
 assert.equal(solvent.beforeRunwayAge,100);
 assert.equal(solvent.afterRunwayAge,100);
 assert.equal(solvent.afterRunway.exhausted,false);
});
test('deferred runway includes the five-year wait before annuity income',()=>{
 const o={...base,accumulation:'deferred'};
 const a=oalaArrangement(o,7.8);
 const p=projectOalaYear(o,a,6);
 assert.equal(p.afterRunwayAge,projectOalaYear(o,a,1).afterRunwayAge);
 assert.ok(p.afterRunway.available);
});

test('runway uses guaranteed annuity and conditional allowance only',()=>{
 const o={...base,monthlySpending:20000};
 const a=oalaArrangement(o,7.8),p=projectOalaYear(o,a,8);
 const income=a.assessed.outcome.schedule.flatMap(row=>{
  const guaranteed=row.annualGuaranteedIncome*7.8,extra=row.annualNonGuaranteedIncome*7.8;
  const eligible=assessLimits(o.currentAssets-a.premium,o.currentMonthlyIncome+Math.round((guaranteed+extra)/12),o.household)?.within;
  return Array(12).fill(guaranteed/12+(eligible?p.allowance:0));
 });
 const expected=simulateAssetRunway({assets:o.currentAssets-a.premium,monthlySpending:o.monthlySpending,
  otherMonthlyIncome:o.currentMonthlyIncome,annualInterestPercent:0,policyMonthlyIncome:income,maxMonths:(100-o.age)*12});
 assert.deepEqual(p.afterRunway,expected);
 assert.equal(expected.exhausted,true);
});