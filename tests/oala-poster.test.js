import test from 'node:test';
import assert from 'node:assert/strict';
import {createOalaPoster} from '../src/app/oala-poster.js';

test('OALA PNG includes paired asset cards and each selected cumulative time point', async () => {
  const drawn = [], rectangles = [];
  const ctx = {
    font:'', measureText: value => ({width: String(value).length * 9}),
    beginPath(){}, roundRect(...args){rectangles.push(args)}, fill(){},
    fillRect(){}, scale(){}, fillText(value,x,y){drawn.push({value,x,y})}
  };
  const canvas = {getContext:()=>ctx, toBlob:(callback,type)=>callback(new Blob(['png'],{type}))};
  const original = globalThis.document;
  globalThis.document = {createElement:()=>canvas};
  try {
    const blob = await createOalaPoster({
      title:'長者生活津貼及每月收入總結',
      phases:[{label:'首7年',points:[{year:1,total:10000,guaranteedMonthly:6000,
        extraMonthly:0,allowance:4000,annualTotal:120000}]}],
      comparison:[['現有資產','約 80 歲'],['現有資產＋年金','至 100 歲仍未耗盡']],
      points:[1,8,15,25].map(year=>({year,age:65+year,guaranteed:year*12000,extra:0,total:year*12000})),
      rows:[['現有資產','HK$2,000,000']], benefits:['保持生活質素']
    });
    assert.equal(blob.type,'image/png');
    const before=drawn.find(v=>v.value==='現有資產');
    const after=drawn.find(v=>v.value==='現有資產＋年金');
    assert.equal(before.y,after.y);
    assert.ok(before.x<after.x);
    for (const year of [1,8,15,25]) assert.ok(drawn.some(v=>v.value===`${65+year}歲 · 第${year}年`));
    assert.ok(drawn.some(v=>v.value==='保持生活質素'));
    const pointLabels=drawn.filter(v=>/歲 · 第/.test(v.value));
    assert.ok(pointLabels.every(v=>v.y===pointLabels[0].y));
    assert.ok(rectangles.length>=8);
    assert.ok(canvas.height>0);
  } finally { globalThis.document=original; }
});
