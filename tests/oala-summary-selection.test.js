import test from 'node:test';
import assert from 'node:assert/strict';
import {summaryYears,toggleSummaryYear,annuityAtYear,summaryPhases,incomeWithAllowance} from '../src/app/oala-summary-selection.js';

test('customer timepoints are unique, bounded and limited to four',()=>{
  assert.deepEqual(summaryYears(null,35,'immediate'),[1,8]);
  assert.deepEqual(summaryYears(null,35,'deferred'),[6,8]);
  assert.deepEqual(summaryYears([8,8,3,0,99,1],35),[1,3,8]);
  assert.deepEqual(toggleSummaryYear([1,2,3,4],5,35),[1,2,3,4]);
  assert.deepEqual(toggleSummaryYear([1],1,35),[1]);
  assert.deepEqual(toggleSummaryYear([1,8],6,35),[1,6,8]);
  assert.deepEqual(toggleSummaryYear([1,8],1,35),[8]);
});
test('phase boundaries follow payout timing and cumulative amounts use actual rows',()=>{
 const schedule=Array.from({length:12},(_,i)=>({attainedAge:66+i,annualGuaranteedIncome:i<5?0:1200,annualNonGuaranteedIncome:i>=7?600:0}));
 const early=summaryPhases(schedule,2,'immediate');
 const late=summaryPhases(schedule,2,'deferred');
 assert.equal(early[0].label,'首7年');
 assert.equal(late[0].points[0].year,6);
 assert.equal(late[1].points[0].year,8);
 assert.equal(late[1].points[0].extraMonthly,100);
 assert.equal(annuityAtYear(schedule,8,2).cumulativeGuaranteed,7200);
 assert.equal(annuityAtYear(schedule,8,2).cumulativeExtra,1200);
});

test('monthly and annual totals include the same allowance and annuity components',()=>{
 const point=annuityAtYear([{attainedAge:66,annualGuaranteedIncome:12000,annualNonGuaranteedIncome:6000}],1,1);
 const totals=incomeWithAllowance(point,4000);
 assert.equal(totals.total,5500);
 assert.equal(totals.annualAllowance,48000);
 assert.equal(totals.annualTotal,66000);
});
