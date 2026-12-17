import test from 'node:test';
import assert from 'node:assert/strict';
import {oalaArrangement, projectOalaYear} from '../src/app/oala-projection.js';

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
