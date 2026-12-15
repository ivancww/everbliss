import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCloudJourney,fetchCloudJourney} from '../src/data/presentation/cloud-journey.js';
const values={concerns:['a','b','c','d'],incomeSources:['a','b','c','d'],questions:['a','b','c','d'],benefits:['a','b','c','d'],sourcesLead:'a',reflectionLead:'b',importanceTitle:'c',importanceLead:'d',oalaTitle:'e',oalaLead:'f',benefitsLead:'g',retirementRouting:['concern','sources','reflection','importance','concept','liquidity','timing','plan','result','summary'],oalaRouting:['oalaPitch','oalaInputs','oalaResult','oalaBenefits'],imageAsset:'./assets/retirement-scenarios.webp',concernScenes:[0,1,2,3],incomeScenes:[4,5,6,7],benefitScenes:[8,9,10,11]};
Object.assign(values,{concernTitle:'a',sourcesTitle:'b',reflectionTitle:'c',oalaInputsTitle:'d',oalaResultTitle:'e',oalaBenefitsTitle:'f',oalaSupport:'g',importanceChoices:['a','b','c'],heroScene:8});
const packet=v=>({success:true,presentation:{schema:'everbliss-journey-presentation-v1',values:v}});
test('valid sheet presentation loads without mutating its input',async()=>{const r=await fetchCloudJourney('https://example.com/exec',async u=>{assert.equal(u.searchParams.get('action'),'getJourneyPresentation');return {ok:true,json:async()=>packet(values)}});assert.deepEqual(r,values);assert.notEqual(r,values);});
test('partial, malformed and unsafe cloud payloads are rejected',()=>{for(const patch of [{concerns:['a']},{imageAsset:'https://remote/image'},{incomeScenes:[1,2,3,99]},{retirementRouting:['concern']},{questions:null}])assert.equal(validateCloudJourney(packet({...values,...patch})),null);});
test('offline or old GAS responses never replace local fallback',async()=>{assert.equal(await fetchCloudJourney('https://example.com/exec',async()=>{throw Error('offline')}),null);assert.equal(await fetchCloudJourney('https://example.com/exec',async()=>({ok:true,json:async()=>({success:false})})),null);});

test('GAS reads all configured rows from the existing Sheet without touching product data',async()=>{
  const fs=await import('node:fs');const vm=await import('node:vm');
  const script=fs.readFileSync('gas/Code.gs','utf8');
  const rows=[['欄位','內容（JSON）','說明'],...Object.entries(values).map(([k,v])=>[k,JSON.stringify(v),''])];
  const ss={getSheetByName:n=>n==='旅程呈現'?{getDataRange:()=>({getValues:()=>rows})}:null};
  const ctx=vm.createContext({SpreadsheetApp:{openById:()=>ss},PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'sheet-id'})}});
  vm.runInContext(script,ctx);
  const result=vm.runInContext("publicAction_('getJourneyPresentation')",ctx);
  assert.equal(result.success,true);assert.equal(result.presentation.schema,'everbliss-journey-presentation-v1');
  assert.deepEqual(JSON.parse(JSON.stringify(result.presentation.values)),values);
});

test('journey Admin publish checks authorization, detects conflicts and restores failed writes',async()=>{
 const fs=await import('node:fs');const vm=await import('node:vm');
 const rows=[['欄位','內容（JSON）','說明'],...Object.entries(values).map(([k,v])=>[k,JSON.stringify(v),''])];let failRow=null;
 const sh={getDataRange:()=>({getValues:()=>structuredClone(rows)}),getRange:(row,col)=>({setValue:v=>{if(failRow===row){failRow=null;throw Error('injected failure')}rows[row-1][col-1]=v;}})};
 const ss={getSheetByName:n=>n==='旅程呈現'?sh:null};const ctx=vm.createContext({SpreadsheetApp:{openById:()=>ss},PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'sheet-id'})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})}});
 vm.runInContext(fs.readFileSync('gas/Code.gs','utf8'),ctx);ctx.snapshotAuditState_=()=>({});ctx.restoreAuditState_=()=>{};ctx.verifyAuditState_=()=>true;ctx.appendAudit_=()=>{};
 ctx.requireAdmin_=()=>{throw Error('ADMIN_SESSION_REQUIRED')};assert.throws(()=>ctx.adminPublishJourney_({}),/ADMIN_SESSION_REQUIRED/);
 ctx.requireAdmin_=()=>({sessionId:'test',subject:'test'});const prior=JSON.parse(JSON.stringify(values));const changed=JSON.parse(JSON.stringify(values));changed.sourcesLead='已更改';
 assert.equal(ctx.adminPublishJourney_({expectedValues:{},values:changed}).status,'CONFLICT');
 failRow=4;assert.throws(()=>ctx.adminPublishJourney_({expectedValues:prior,values:changed}),/injected failure/);assert.deepEqual(JSON.parse(JSON.stringify(ctx.readJourneyPresentation_().values)),prior);
 const result=ctx.adminPublishJourney_({expectedValues:prior,values:changed});assert.equal(result.status,'PUBLISHED');assert.equal(result.presentation.values.sourcesLead,'已更改');
});

test('Admin journey editor is rendered only with data and the publish action honors the verified session',async()=>{
 const {renderAdminSurface}=await import('../src/admin/admin-view.js');
 const d={datasetMeta:{dataset_version:'v1'},journeyPresentation:{values}};
 const enabled=renderAdminSurface({activeDomain:'journey',dataset:d,canPublish:true});assert.match(enabled,/data-admin-journey-json/);assert.match(enabled,/data-admin-journey-publish/);assert.match(enabled,/發布旅程設定/);
 const locked=renderAdminSurface({activeDomain:'journey',dataset:d,canPublish:false});assert.match(locked,/data-admin-journey-publish disabled/);
});
test('unsupported page routes and unbundled images are rejected before publishing',()=>{
 assert.equal(validateCloudJourney(packet({...values,retirementRouting:['plan','concern','sources','reflection','importance','concept','liquidity','timing','result','summary']})),null);
 assert.equal(validateCloudJourney(packet({...values,oalaRouting:['oalaResult','oalaPitch','oalaInputs','oalaBenefits']})),null);
});
