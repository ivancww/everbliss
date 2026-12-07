import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync('src/app/main.js','utf8');
const section=(a,b)=>source.slice(source.indexOf('function '+a+'('),source.indexOf('function '+b+'('));
test('OALA application preference is asked in opening retirement premise, not at premium entry',()=>{
 const concern=section('renderConcern','renderConcernOrderEditor');
 const preface=section('renderJourneyOalaPreface','renderConcern');
 const plan=section('renderPlan','getDisplayFxRate');
 assert.match(concern,/renderJourneyOalaPreface\(\)/);
 assert.match(preface,/會否考慮申請政府長者生活津貼/);
 assert.match(preface,/data-oala-intent="yes"/);
 assert.match(preface,/data-oala-intent="no"/);
 assert.doesNotMatch(plan,/data-integrated-oala-toggle/);
});
test('choosing yes exposes original SWD limits, official source notes and assessable finance fields',()=>{
 const preface=section('renderJourneyOalaPreface','renderConcern');
 assert.match(preface,/o\.includedInJourney===true/);
 assert.match(preface,/oalaData\.single/);
 assert.match(preface,/oalaData\.couple/);
 assert.match(preface,/oalaData\.monthlyBenefit/);
 assert.match(preface,/oalaNotes\(\)/);
 assert.match(preface,/oalaField\('currentAssets'/);
 assert.match(preface,/oalaField\('currentMonthlyIncome'/);
 assert.match(preface,/data-oala="household"/);
});
test('declining optional OALA does not interfere with ordinary retirement cashflow calculation',()=>{
 const panel=section('renderIntegratedOalaInputs','renderPlan');
 const result=section('renderJourneyOalaComparison','renderResult');
 assert.match(panel,/if\(o\.includedInJourney!==true\)return ''/);
 assert.match(result,/if\(!state\.oala\?\.includedInJourney\)return ''/);
 assert.match(source,/data-oala-intent/);
 assert.match(source,/includedInJourney=oalaIntentEl\.dataset\.oalaIntent==="yes"/);
});
test('manual/ideal OALA modes remain usable with one shared premium and age-linked result',()=>{
 const plan=section('renderIntegratedOalaInputs','renderPlan');
 const results=section('renderJourneyOalaComparison','renderResult');
 assert.match(plan,/data-integrated-oala-mode/);
 assert.match(plan,/renderIntegratedOalaRange\(\)/);
 assert.match(results,/premium:state\.premiumHkd/);
 assert.match(results,/oalaCard\('沒有安排'/);
 assert.match(results,/oalaCard\('投保年金後'/);
 assert.match(results,/allowanceIllustration\(r\)/);
});

test('OALA and retirement cashflow maintain separate age fields and state sources',()=>{
 const preface=section('renderJourneyOalaPreface','renderConcern');
 const income=section('renderIncome','currentReserveSummary');
 const plan=section('renderPlan','getDisplayFxRate');
 assert.match(preface,/id="oala-age" data-oala="age"/);
 assert.match(preface,/min="65" max="75"/);
 assert.match(income,/id="issueAge"/);
 assert.match(plan,/id="issueAge"/);
 assert.match(source,/function getOalaIssueAge\(\)/);
 assert.match(source,/issueAge:getOalaIssueAge\(\)/);
 assert.match(source,/function getCalc\(\)[\s\S]*?issueAge:n\(state.issueAge\)/);
});
test('all OALA premium ranges and OALA assessments use their own age',()=>{
 const range=section('renderIntegratedOalaRange','renderIntegratedOalaInputs');
 const result=section('renderJourneyOalaComparison','renderResult');
 const standalone=section('oalaCurrent','oalaCard');
 const ideal=section('idealInput','renderIdeal');
 assert.match(range,/issueAge:getOalaIssueAge\(\)/);
 assert.match(result,/issueAge:getOalaIssueAge\(\)/);
 assert.match(standalone,/issueAge:getOalaIssueAge\(\)/);
 assert.match(ideal,/issueAge:getOalaIssueAge\(\)/);
 assert.doesNotMatch(result,/issueAge:state\.issueAge/);
 assert.match(source,/if\(state\.oala\?\.includedInJourney===true&&!Number\.isFinite\(getOalaIssueAge\(\)\)\)/);
});

test('numeric OALA age bypasses text-caret formatting while money OALA fields retain formatting',()=>{
 assert.match(source,/el\.type==="number"\|\|el\.selectionStart!==el\.selectionEnd/);
 assert.match(source,/input\[data-oala\]:not\(\[type=number\]\)/);
 assert.match(source,/state\.oala\[el\.dataset\.oala\]/);
});
test('independent OALA year is bounded by its own age-100 schedule and explained',()=>{
 const comparison=section('renderJourneyOalaComparison','renderResult');
 assert.match(comparison,/Math\.min\(requestedYear,100-getOalaIssueAge\(\)\)/);
 assert.match(comparison,/adjustedYear\?/);
 assert.match(comparison,/兩者並非同一年齡或相同保單情境/);
});
