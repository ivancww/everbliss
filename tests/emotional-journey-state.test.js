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
