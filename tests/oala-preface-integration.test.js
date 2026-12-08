import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { minimumOalaScenario } from '../src/app/oala-minimum-journey.js';

const source=fs.readFileSync('src/app/main.js','utf8');
const segment=(a,b)=>source.slice(source.indexOf('function '+a+'('),source.indexOf('function '+b+'('));
test('home has two independent destinations with no OALA gate in retirement concern',()=>{
 const home=segment('renderHome','getOalaIssueAge');
 const concern=segment('renderConcern','renderConcernOrderEditor');
 assert.match(home,/退休後現金流規劃/);
 assert.match(home,/<strong>長者生活津貼<\/strong>/);
 assert.match(home,/data-page="oalaPitch"/);
 assert.doesNotMatch(concern,/renderJourneyOalaPreface\(\)/);
 assert.match(concern,/j01\.concernChoices/);
});
test('OALA starts with requirements before inputs, while cashflow keeps original field sequence',()=>{
 const intro=segment('renderOalaIntro','oalaMinimumInput');
 const inputs=segment('renderOalaInputs','renderOalaMinimumResult');
 const plan=segment('renderPlan','getDisplayFxRate');
 assert.match(intro,/社署財務限額/);
 assert.match(intro,/oalaNotes\(\)/);
 assert.match(intro,/data-action="oala-inputs"/);
 assert.doesNotMatch(intro,/oalaField\('currentAssets'/);
 assert.match(inputs,/data-oala="age"/);
 assert.match(inputs,/現有可評估資產/);
 assert.match(inputs,/現有每月收入/);
 assert.match(inputs,/每月生活開支/);
 assert.match(inputs,/data-action="oala-results"/);
 assert.doesNotMatch(plan,/renderIntegratedOalaInputs\(\)/);
});
test('OALA minimum arrangement is automatic; no maximum premium or manual premium controls in new flow',()=>{
 const result=segment('renderOalaMinimumResult','renderOala');
 const inputs=segment('renderOalaInputs','renderOalaMinimumResult');
 assert.match(result,/r\.minimum/);
 assert.match(result,/最低產品年金保費/);
 assert.match(result,/現有資產可以用幾耐/);
 assert.match(result,/r\.annuity/);
 assert.doesNotMatch(inputs,/proposedPremium|accept-ideal|idealDraft/);
 assert.doesNotMatch(result,/r\.max\b|最高可行保費|手動輸入保費/);
});
test('retirement and OALA calculations have independent age and asset inputs',()=>{
 const input=segment('oalaMinimumInput','renderOalaInputs');
 const calc=segment('getCalc','getCurrentOutcome');
 const runway=segment('renderAssetRunwayComparison','resultPhase');
 assert.match(input,/age:o\.age/);
 assert.match(input,/assets:o\.currentAssets/);
 assert.doesNotMatch(input,/state\.issueAge|state\.premiumHkd/);
 assert.match(calc,/issueAge:n\(state\.issueAge\)/);
 assert.match(runway,/assets=Number\(state\.totalRetirementAssets\)/);
});
test('age, assets, spending, income and interest validation keep invalid OALA scenarios non-actionable',()=>{
 const a=minimumOalaScenario({age:64,household:'single',assets:1000000,income:0,monthlySpending:10000,fx:7.8});
 assert.equal(a.available,false);
 const b=minimumOalaScenario({age:65,household:'single',assets:1000000,income:0,monthlySpending:0,fx:7.8});
 assert.equal(b.available,false);
 const c=minimumOalaScenario({age:65,household:'single',assets:1000000,income:0,monthlySpending:10000,bankAnnualInterestPct:51,fx:7.8});
 assert.equal(c.available,false);
});
test('OALA comparison never invents minimum if finance/annuity eligibility does not support one',()=>{
 const r=minimumOalaScenario({age:65,household:'single',assets:0,income:0,monthlySpending:10000,fx:7.8});
 assert.equal(r.available,true);
 assert.equal(r.minimalAvailable,false);
 assert.equal(r.minimum,null);
 assert.equal(r.annuity,null);
 assert.equal(r.bank.exhausted,true);
});

test('legacy OALA route cannot bypass the introduction to select manual premium',()=>{
 assert.match(source,/oala:renderOalaPitch,oalaPitch:renderOalaPitch,oalaIntro:renderOalaIntro/);
});
test('feasible minimum uses official premium with independent OALA cash runway',()=>{
 const r=minimumOalaScenario({age:65,household:'single',assets:800000,income:0,monthlySpending:10000,bankAnnualInterestPct:0,gender:'F',mode:'immediate',fx:7.8});
 assert.equal(r.available,true);
 assert.equal(r.minimalAvailable,true);
 assert.equal(r.minimum,385000);
 assert.equal(r.after,415000);
 assert.equal(r.assessment.after.assets,415000);
 assert.ok(r.bank.available);
 assert.ok(r.annuity.available);
 assert.equal(r.issueAge,65);
});

test('homepage shows three distinct equal-width destination cards and pastel desktop/iPad layout',()=>{
 const home=segment('renderHome','getOalaIssueAge');
 const styles=fs.readFileSync('src/ui/styles.css','utf8');
 assert.match(home,/home-card-retirement/);
 assert.match(home,/home-card-oala/);
 assert.match(home,/home-card-features/);
 assert.ok(home.indexOf("home-card-retirement")<home.indexOf("home-card-oala")&&home.indexOf("home-card-oala")<home.indexOf("home-card-features"));
 assert.match(home,/data-page="oalaPitch"/);
 assert.match(styles,/\.home-grid\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(styles,/\.home-grid \.action-card\.primary,\.home-grid \.action-card\.home-card-retirement\{grid-column:auto/);
 assert.match(styles,/\.home-grid \.action-card\.home-card-oala\{background:#fff6e9/);
 assert.match(styles,/@media\(max-width:650px\)\{[\s\S]*?\.home-grid\{grid-template-columns:1fr\}/);
});
test('OALA promotional opener precedes eligibility requirements and never promises allowance approval',()=>{
 const pitch=segment('renderOalaPitch','renderOalaIntro');
 const intro=segment('renderOalaIntro','oalaMinimumInput');
 assert.match(pitch,/爭取長者生活津貼，同時每月多一份年金/);
 assert.match(pitch,/符合規定的年金安排/);
 assert.doesNotMatch(pitch,/<small>|form-note/);
 assert.match(intro,/最終以社署審批為準/);
 assert.match(pitch,/data-action="oala-intro"/);
 assert.doesNotMatch(pitch,/社署財務限額/);
 assert.match(intro,/社署財務限額/);
 assert.match(source,/state\.page==="oalaIntro"\?"oalaPitch"/);
});

test('OALA minimum result and retirement premium share official high-tier hint logic',()=>{
 const plan=segment('renderPlan','getDisplayFxRate');
 const oala=segment('renderOalaMinimumResult','renderOala');
 const hints=segment('renderPremiumFeatureHints','renderIntegratedOalaRange');
 assert.match(plan,/renderRetirementPlanPreview\(\)/);
 const badge=segment('renderRetirementPremiumBadge','renderRetirementPlanPreview');
 assert.match(badge,/premiumFeatureEligibility\(amount,getDisplayFxRate\(\)\)/);
 assert.match(badge,/check\.valid&&check\.highTier/);
 assert.match(oala,/renderPremiumFeatureHints\(r\.minimum\)/);
 assert.match(oala,/r\.minimalAvailable\?/);
 assert.match(hints,/premiumFeatureEligibility\(premiumHkd,getDisplayFxRate\(\)\)/);
 assert.match(hints,/US\$250,000/);
 assert.match(hints,/額外20節/);
 assert.match(hints,/基本5節/);
 assert.match(hints,/部分退保後級別可改變/);
 assert.match(hints,/AIA 官方產品簡介/);
});

test('already eligible OALA customers are not told an annuity purchase is mandatory',()=>{
 const result=segment('renderOalaMinimumResult','renderOala');
 assert.match(result,/r\.assessment\?\.before\?\.within/);
 assert.match(result,/毋須先購買年金先可以申請長者生活津貼/);
 assert.match(result,/唔係政府申請必需保費/);
});
