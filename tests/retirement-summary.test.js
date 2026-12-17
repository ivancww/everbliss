import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateOutcome} from '../src/calculations/full-outcomes.js';
import {summaryCashflows, cashflowRows, cashflowNote} from '../src/app/retirement-summary.js';

for (const mode of ['immediate','deferred']) {
  test('customer cashflow uses actual ' + mode + ' payment years and separates extra income',()=>{
    const outcome=calculateOutcome({issueAge:60,gender:'F',mode,premiumUsd:100000});
    const flows=summaryCashflows(outcome,7.8);
    assert.ok(flows);
    assert.equal(flows.firstPaymentYear,mode==='deferred'?6:1);
    assert.equal(flows.first.extraAnnual,0);
    assert.equal(flows.later.totalAnnual,flows.later.guaranteedAnnual+flows.later.extraAnnual);
    assert.ok(Math.abs(flows.later.totalMonthly*12-flows.later.totalAnnual)<0.00001);
    assert.match(cashflowRows(flows)[0][1],/保證收入.*／年/);
    assert.match(cashflowRows(flows)[1][1],/非保證額外收入/);
    assert.equal(cashflowNote(flows).includes('首5年不派發'),mode==='deferred');
  });
}
test('invalid outcomes and exchange rates cannot produce a cashflow poster',()=>{
  assert.equal(summaryCashflows({available:false},7.8),null);
  assert.equal(summaryCashflows({available:true},0),null);
  assert.deepEqual(cashflowRows(null),[]);
});
