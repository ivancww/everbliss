import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateRetirementJourney } from '../src/app/journey-model.js';
import { createInitialState } from '../src/storage/state.js';

test('legacy single concern becomes a multi-selection without losing plan data', () => {
  const old = { concern: '成為子女的負擔', premiumHkd: 500000, page: 'plan' };
  const migrated = migrateRetirementJourney(old);
  assert.deepEqual(migrated.concerns, ['成為子女的負擔']);
  assert.deepEqual(migrated.incomeSources, []);
  assert.equal(migrated.premiumHkd, old.premiumHkd);
  assert.equal(migrated.page, old.page);
});
test('existing multi-selections survive migration including an empty selection', () => {
  for (const concerns of [[], ['每月沒有收入', '退休資產愈用愈少']]) {
    assert.deepEqual(migrateRetirementJourney({ concerns }).concerns, concerns);
  }
  assert.deepEqual(createInitialState().incomeSources, []);
});

test('OALA accepts zero existing monthly income and preserves distinct conditional runway outcomes', async () => {
  const { minimumOalaScenario } = await import('../src/app/oala-minimum-journey.js');
  const scenario = minimumOalaScenario({age:65,household:'single',assets:2000000,income:0,monthlySpending:20000,bankAnnualInterestPct:0,gender:'F',mode:'immediate',fx:7.8});
  assert.equal(scenario.available,true);
  assert.equal(scenario.minimalAvailable,true);
  assert.equal(scenario.bank.months,100);
  assert.ok(scenario.annuity.available);
  assert.ok(scenario.guaranteedOnly.available);
  assert.notEqual(scenario.monthlyAllowance,0);
});
