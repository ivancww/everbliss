import test from 'node:test';
import assert from 'node:assert/strict';
import {createRetirementPoster, shareRetirementPoster} from '../src/app/retirement-poster.js';

test('poster renders customer rows and highlighted cashflows into a high resolution PNG blob', async () => {
  const written=[];
  const context={
    measureText:value=>({width:Array.from(value).length*18}),
    scale(){}, beginPath(){}, roundRect(){}, fill(){}, createLinearGradient(){return {addColorStop(){}};},
    fillText:value=>written.push(value)
  };
  const canvas={getContext:()=>context,toBlob:(callback,type)=>callback(new Blob(['png'],{type}))};
  const original=globalThis.document;
  globalThis.document={createElement:()=>canvas};
  try {
    const blob=await createRetirementPoster({title:'退休現金流總結',rows:[['資產','HK$4,000'],['首7年',''],['第8年','']],flows:{deferred:false,first:{guaranteedMonthly:4000,guaranteedAnnual:48000},later:{totalMonthly:5000,totalAnnual:60000,guaranteedMonthly:4000,guaranteedAnnual:48000,extraMonthly:1000,extraAnnual:12000}}});
    assert.equal(blob.type,'image/png');assert.equal(canvas.width,1440);assert.ok(canvas.height>0);
    assert.ok(written.includes('退休現金流總結'));assert.ok(written.includes('HK$4,000'));
    assert.ok(written.includes('HK$4,000／月'));
    assert.ok(written.includes('HK$5,000／月'));
    assert.ok(written.includes('第8保單年起'));
  } finally {globalThis.document=original;}
});

test('PNG download fallback removes the temporary link', async () => {
  const events=[];
  const link={click(){events.push('click');},remove(){events.push('remove');}};
  const original=globalThis.document, timer=globalThis.setTimeout;
  globalThis.document={createElement:()=>link,body:{append(){events.push('append');}}};
  globalThis.setTimeout=fn=>{fn();return 0;};
  try {
    assert.equal(await shareRetirementPoster(new Blob(['png'],{type:'image/png'}),false),'downloaded');
    assert.equal(link.download,'EverBliss-退休現金流總結.png');
    assert.deepEqual(events,['append','click','remove']);
  } finally {globalThis.document=original;globalThis.setTimeout=timer;}
});

test('native sharing starts during the click call and cancellation does not download', async () => {
  const navigatorDescriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  let called=false;
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
    canShare:()=>true,
    share:()=>{called=true;return Promise.reject(Object.assign(new Error('Cancelled'),{name:'AbortError'}));}
  }});
  try {
    const pending=shareRetirementPoster(new Blob(['png'],{type:'image/png'}),true);
    assert.equal(called,true);
    await assert.rejects(pending,{name:'AbortError'});
  } finally {
    if(navigatorDescriptor)Object.defineProperty(globalThis,'navigator',navigatorDescriptor);
    else delete globalThis.navigator;
  }
});

test('custom OALA highlights apply the monthly suffix once and leave cumulative totals unsuffixed', async () => {
  const written=[];
  const context={measureText:v=>({width:v.length*12}),scale(){},beginPath(){},roundRect(){},fill(){},
    createLinearGradient(){return {addColorStop(){}};},fillText:v=>written.push(v)};
  const original=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>context,toBlob:(cb,type)=>cb(new Blob(['png'],{type}))})};
  try {
    await createRetirementPoster({title:'長者生活津貼及每月收入總結',rows:[],highlights:[
      {label:'每月年金收入',amount:'HK$4,000',suffix:'／月',lines:[]},
      {label:'累積領取年金',amount:'HK$48,000',suffix:'',lines:[]}]});
    assert.ok(written.includes('HK$4,000／月'));
    assert.ok(written.includes('HK$48,000'));
    assert.ok(!written.includes('HK$4,000／月／月'));
  } finally {globalThis.document=original;}
});
