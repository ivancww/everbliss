import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { simulateAssetRunway } from '../src/app/asset-runway.js';

const main=fs.readFileSync('src/app/main.js','utf8');
test('the retirement asset step frames how long assets last and the post-exhaustion income question',()=>{
 const liquidity=main.slice(main.indexOf('function renderLiquidity('),main.indexOf('function renderPremiumFeatureHints('));
 const guidance=main.slice(main.indexOf('function runwayAfterDepletionMessage('),main.indexOf('function resultPhase('));
 assert.match(liquidity,/renderAssetRunwayComparison\(false\)/);
 assert.match(liquidity,/下一步：/);
 assert.match(guidance,/如果有一日用完，之後靠咩生活？/);
 assert.match(guidance,/如果呢筆資產用完，咁點算？/);
 assert.match(guidance,/runwayAfterDepletionMessage\(bank,monthlyGap,issueAge\)/);
 assert.match(guidance,/monthlyGap=Math.max\(0,expenses-stable\)/);
 assert.match(guidance,/安排 EverBliss 年金後/);
});
test('retirement depletion calculation maintains existing income and bank interest, no fabricated income',()=>{
 const noInterest=simulateAssetRunway({assets:120000,monthlySpending:12000,otherMonthlyIncome:2000,annualInterestPercent:0,maxMonths:480});
 assert.equal(noInterest.available,true);
 assert.equal(noInterest.months,12);
 const withInterest=simulateAssetRunway({assets:120000,monthlySpending:12000,otherMonthlyIncome:2000,annualInterestPercent:2,maxMonths:480});
 assert.ok(withInterest.months>noInterest.months);
});
test('when stable income meets spending, no artificial depletion alarm should be shown',()=>{
 const result=simulateAssetRunway({assets:120000,monthlySpending:10000,otherMonthlyIncome:12000,annualInterestPercent:0,maxMonths:480});
 assert.equal(result.noShortfall,true);
 assert.equal(result.exhausted,false);
 assert.match(main,/if\(result.noShortfall\)return/);
});
