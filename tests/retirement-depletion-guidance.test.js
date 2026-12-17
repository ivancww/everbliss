import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { simulateAssetRunway } from '../src/app/asset-runway.js';
const source=fs.readFileSync('src/app/main.js','utf8');
test('OALA projection separates guaranteed income and extra income from asset drawdown',()=>{
 const projection=fs.readFileSync('src/app/oala-projection.js','utf8');
 assert.match(projection,/simulateAssetRunway/);
 assert.match(projection,/v\.guaranteed\/12 \+ v\.allowance/);
 assert.match(source,/額外收入不計入資產提取計算/);
 assert.doesNotMatch(source.slice(source.indexOf('function oalaProjectionContent('),source.indexOf('function renderOalaMinimumResult(')),/浮動/);
});
test('existing bank depletion engine remains deterministic, without fabricated stable income',()=>{
 const none=simulateAssetRunway({assets:120000,monthlySpending:12000,otherMonthlyIncome:2000,annualInterestPercent:0,maxMonths:480});
 const interest=simulateAssetRunway({assets:120000,monthlySpending:12000,otherMonthlyIncome:2000,annualInterestPercent:2,maxMonths:480});
 assert.equal(none.months,12);
 assert.ok(interest.months>none.months);
 const stable=simulateAssetRunway({assets:120000,monthlySpending:10000,otherMonthlyIncome:12000,annualInterestPercent:0,maxMonths:480});
 assert.equal(stable.noShortfall,true);
});
