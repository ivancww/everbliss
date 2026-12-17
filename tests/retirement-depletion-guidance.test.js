import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { simulateAssetRunway } from '../src/app/asset-runway.js';
const source=fs.readFileSync('src/app/main.js','utf8');
test('OALA focuses on sustained monthly income, not the post-premium asset runway alone',()=>{
 const oala=source.slice(source.indexOf('function renderOalaDetailedResult('),source.indexOf('function renderOalaMinimumResult('));
 const retirement=source.slice(source.indexOf('function renderLiquidity('),source.indexOf('function renderPremiumFeatureHints('));
 assert.match(oala,/現有資產與參與年金後，分別可以維持多久/);
 assert.match(oala,/每月收入足夠至100歲/);
 assert.match(oala,/餘額毋須提取生活費/);
 assert.match(oala,/保證年金/);
 assert.match(oala,/假設每月持續獲批長者生活津貼/);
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
