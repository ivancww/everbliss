import test from 'node:test';
import assert from 'node:assert/strict';
import {createRetirementPoster, shareRetirementPoster} from '../src/app/retirement-poster.js';

test('poster renders customer rows and note into a high resolution PNG blob', async () => {
  const written=[];
  const context={
    measureText:value=>({width:Array.from(value).length*18}),
    scale(){}, beginPath(){}, roundRect(){}, fill(){},
    fillText:value=>written.push(value)
  };
  const canvas={getContext:()=>context,toBlob:(callback,type)=>callback(new Blob(['png'],{type}))};
  const original=globalThis.document;
  globalThis.document={createElement:()=>canvas};
  try {
    const blob=await createRetirementPoster({title:'退休現金流總結',rows:[['每月現金流','HK$4,000']],note:'額外收入並非保證。'});
    assert.equal(blob.type,'image/png');assert.equal(canvas.width,1440);assert.ok(canvas.height>0);
    assert.ok(written.includes('退休現金流總結'));assert.ok(written.includes('HK$4,000'));
    assert.ok(written.includes('額外收入並非保證。'));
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
