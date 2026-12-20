import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const main=fs.readFileSync('src/app/main.js','utf8');
const css=fs.readFileSync('src/ui/styles.css','utf8');
const sw=fs.readFileSync('src/pwa/sw-template.js','utf8');
const section=(a,b)=>main.slice(main.indexOf('function '+a+'('),main.indexOf('function '+b+'('));

test('scenario images lead the cards and reflection prompts have distinct highlights',()=>{
 assert.match(css,/scenario-choice\{display:flex;flex-direction:column/);
 assert.match(section('multiChoice','renderConcern'),/scenario-image[\s\S]*choice-label/);
 assert.match(css,/reflection-question\{background:#fff0d9/);
 assert.match(css,/reflection-concern\{background:#e9efff/);
});
test('result start selector resets the policy year to the first payment year',()=>{
 assert.match(section('resultCardStart','renderResult'),/data-result-mode="deferred"/);
 assert.match(section('selectResultMode','renderResult'),/mode==="deferred"\?6:1/);
 assert.match(main,/if\(resultMode\)\{if\(selectResultMode/);
});
test('OALA pitch assets are cached and initial inputs stay focused on assets',()=>{
 for(const name of ['allowance.jpeg','retirement-income.jpeg']){
  assert.ok(fs.statSync('assets/oala/'+name).size>0);
  assert.ok(sw.includes('./assets/oala/'+name));
  assert.ok(section('renderOalaPitch','renderOalaIntro').includes(name));
 }
 const inputs=section('renderOalaInputs','renderOalaSettings');
 assert.match(inputs,/優化資產達成雙贏/);
 assert.doesNotMatch(inputs,/<img|bankAnnualInterestPct/);
 assert.match(inputs,/monthlySpending/);
 assert.match(inputs,/oala-asset-grid/);
 assert.match(inputs,/data-oala="gender"/);
 assert.match(css,/\.oala-asset-grid\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
});

