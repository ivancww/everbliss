import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { simulateAssetRunway } from '../src/app/asset-runway.js';
const source=fs.readFileSync('src/app/main.js','utf8');
test('asset-depletion comparison is on the independent OALA result, not original retirement flow',()=>{
 const oala=source.slice(source.indexOf('function renderOalaMinimumResult('),source.indexOf('function renderOala(){'));
 const retirement=source.slice(source.indexOf('function renderLiquidity('),source.indexOf('function renderPremiumFeatureHints('));
 assert.match(oala,/現有資產可以用幾耐/);
 assert.match(oala,/加入最低年金安排/);
 assert.match(oala,/fmt\(r\.bank\)/);
 assert.match(oala,/fmt\(r\.annuity\)/);
 assert.doesNotMatch(retirement,/renderAssetRunwayComparison\(false\)/);
});
test('existing bank depletion engine remains deterministic, without fabricated stable income',()=>{
 const none=simulateAssetRunway({assets:120000,monthlySpending:12000,otherMonthlyIncome:2000,annualInterestPercent:0,maxMonths:480});
 const interest=simulateAssetRunway({assets:120000,monthlySpending:12000,otherMonthlyIncome:2000,annualInterestPercent:2,maxMonths:480});
 assert.equal(none.months,12);
 assert.ok(interest.months>none.months);
 const stable=simulateAssetRunway({assets:120000,monthlySpending:10000,otherMonthlyIncome:12000,annualInterestPercent:0,maxMonths:480});
 assert.equal(stable.noShortfall,true);
});
