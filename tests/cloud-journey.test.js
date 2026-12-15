import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCloudJourney,fetchCloudJourney} from '../src/data/presentation/cloud-journey.js';
const values={concerns:['a','b','c','d'],incomeSources:['a','b','c','d'],questions:['a','b','c','d'],benefits:['a','b','c','d'],sourcesLead:'a',reflectionLead:'b',importanceTitle:'c',importanceLead:'d',oalaTitle:'e',oalaLead:'f',benefitsLead:'g',retirementRouting:['concern','sources','reflection','importance','concept','liquidity','timing','plan','result','summary'],oalaRouting:['oalaPitch','oalaInputs','oalaResult','oalaBenefits'],imageAsset:'./assets/retirement-scenarios.webp',concernScenes:[0,1,2,3],incomeScenes:[4,5,6,7],benefitScenes:[8,9,10,11]};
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
