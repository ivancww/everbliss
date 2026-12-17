import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { premiumForGuaranteedMonthlyIncome } from '../src/app/retirement-income-target.js';
import { calculateOutcome, getIncomeRates } from '../src/calculations/full-outcomes.js';
import { validatePlanPremiumHkd } from '../src/app/plan-input.js';

const source=fs.readFileSync('src/app/main.js','utf8');
function section(a,b){const i=source.indexOf('function '+a+'('),j=source.indexOf('function '+b+'(',i+1);assert.ok(i>=0&&j>i);return source.slice(i,j);}
test('conversation stages precede the existing concept and liquidity pages',()=>{
 assert.match(source,/const stepOrder = \["concern", "sources", "reflection", "importance", "concept", "liquidity", "timing", "plan", "result", "summary"\]/);
 assert.match(source,/data-multi-choice/);
 const concept=section('renderConcept','renderTiming');
 assert.match(concept,/多年儲蓄 → 累積資產/);
 assert.match(concept,/部分資產 → 每月現金流／長糧/);
 assert.doesNotMatch(concept,/這不代表所有財務需要都獲保證/);
});
test('cash-reserve page explains concrete spending examples with bullets',()=>{
 const liquidity=section('renderLiquidity','renderPremiumFeatureHints');
 for(const k of ['醫療費用','旅遊費用','娛樂消費','突發開支','每月持續收入','理想每月收入'])assert.match(liquidity,new RegExp(k));
 assert.match(liquidity,/<ul>/);
 assert.match(liquidity,/reserve\.available/);
});
test('premium-first and guaranteed income-first remain selectable and use one premium outcome engine',()=>{
 const plan=section('renderPlan','getDisplayFxRate');
 const preview=section('renderRetirementPlanPreview','renderPlan');
 assert.match(plan,/data-plan-calculation="premium"/);
 assert.match(plan,/data-plan-calculation="income"/);
 assert.match(plan,/desiredLifetimeMonthlyHkd/);
 assert.match(preview,/retirementTargetEstimate\(\)/);
 assert.match(preview,/renderRetirementPremiumBadge/);
 assert.match(source,/state\.calculatedIncomePremiumHkd=r\.premiumHkd/);
 assert.match(source,/validatePlanPremiumHkd\(activePremium,getDisplayFxRate\(\)\)/);
});
test('reverse calculation uses only official guaranteed rate, correct premium and age/gender/mode',()=>{
 for(const [age,gender,mode] of [[55,'M','immediate'],[60,'F','deferred'],[65,'F','immediate'],[70,'M','immediate']]){
  const goal=1500,fx=7.8;
  const r=premiumForGuaranteedMonthlyIncome({monthlyIncomeHkd:goal,issueAge:age,gender,mode,hkdPerUsd:fx});
  assert.equal(r.available,true);
  const rates=getIncomeRates({issueAge:age,gender,mode});
  assert.ok(r.premiumHkd/fx*rates.guaranteedRate/12*fx>=goal-0.001);
  const validated=validatePlanPremiumHkd(r.premiumHkd,fx);
  assert.equal(validated.valid,true);
  const outcome=calculateOutcome({issueAge:age,gender,mode,premiumUsd:validated.premiumUsd});
  assert.equal(outcome.available,true);
  assert.ok(outcome.guaranteedMonthly*fx>=goal-0.05);
 }
});
test('reverse premium uses product minimum or refuses targets over maximum',()=>{
 const small=premiumForGuaranteedMonthlyIncome({monthlyIncomeHkd:100,issueAge:65,gender:'F',mode:'immediate',hkdPerUsd:7.8});
 assert.equal(small.available,true);
 assert.equal(small.minimumApplied,true);
 assert.ok(small.premiumHkd>=195000);
 const big=premiumForGuaranteedMonthlyIncome({monthlyIncomeHkd:1000000,issueAge:65,gender:'F',mode:'immediate',hkdPerUsd:7.8});
 assert.equal(big.available,false);
 assert.equal(big.reason,'ABOVE_MAXIMUM');
 assert.equal(premiumForGuaranteedMonthlyIncome({monthlyIncomeHkd:0,issueAge:65,gender:'F',mode:'immediate',hkdPerUsd:7.8}).available,false);
 assert.equal(premiumForGuaranteedMonthlyIncome({monthlyIncomeHkd:1000,issueAge:65,gender:'F',mode:'immediate',hkdPerUsd:0}).available,false);
});
test('retirement plan badge only appears for high-tier qualifying premium; not a large terms card',()=>{
 const plan=section('renderPlan','getDisplayFxRate');
 const badge=section('renderRetirementPremiumBadge','renderRetirementPlanPreview');
 assert.match(badge,/check\.valid&&check\.highTier/);
 assert.match(badge,/已達標　可享用健康增值服務/);
 assert.doesNotMatch(plan,/id="premium-feature-hints"/);
});

test('HKD income target is inverted once, and FX only checks USD product premium limits',()=>{
 const rate=getIncomeRates({issueAge:65,gender:'F',mode:'immediate'}).guaranteedRate;
 const a=premiumForGuaranteedMonthlyIncome({monthlyIncomeHkd:1500,issueAge:65,gender:'F',mode:'immediate',hkdPerUsd:7.8});
 const b=premiumForGuaranteedMonthlyIncome({monthlyIncomeHkd:1500,issueAge:65,gender:'F',mode:'immediate',hkdPerUsd:8});
 assert.equal(a.available,true);
 assert.equal(b.available,true);
 assert.equal(a.premiumHkd,b.premiumHkd);
 assert.ok(Math.abs(a.premiumHkd-1500*12/rate)<0.02);
 assert.ok(a.guaranteedMonthlyHkd>=1500-0.00001);
});
