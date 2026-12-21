const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const http=require('node:http');
async function ready(){for(let i=0;i<100;i++){try{await new Promise((ok,no)=>http.get('http://127.0.0.1:4173/',r=>{r.resume();ok()}).on('error',no));return}catch{await new Promise(r=>setTimeout(r,100))}}throw Error('server unavailable')}
async function run(browser,name,viewport){
 const ctx=await browser.newContext({viewport}),page=await ctx.newPage();
 try{
 await page.goto('http://127.0.0.1:4173/');
 await page.locator('.home-card-oala').click();
 if(name==='iPad')assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+2),'01 fits iPad viewport');
 await page.locator('[data-action=oala-inputs]').click();
 assert.equal(await page.locator('.oala-asset-grid > .field').count(),6);
 assert.equal(await page.locator('.oala-asset-grid [data-oala="bankAnnualInterestPct"]').count(),0);
 if(name==='iPad'){
  const columns=await page.locator('.oala-asset-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
  assert.equal(columns,3);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+2),'asset inputs fit iPad viewport');
 }
 await page.locator('#oala-currentAssets').fill('2000000');
 await page.locator('#oala-currentMonthlyIncome').fill('0');
 await page.locator('[data-action=oala-results]').click();
 await page.getByRole('heading',{name:'同一筆資產，如何制造長者生活津貼＋每月收入！？'}).waitFor();
 assert.equal(await page.locator('.oala-half-cards').count(),0);
 await page.locator('[data-oala-spending]').fill('10000');
 assert.equal(await page.locator('.oala-input-comparison .oala-spending-panel [data-oala-spending]').count(),1);
 assert.equal(await page.locator('.oala-input-comparison .oala-minimum-panel').count(),1);
 assert.equal(await page.locator('.oala-result-page .oala-settings').count(),0);
 assert.equal(await page.locator('.oala-result-page [data-action=oala-inputs]').count(),0);
 assert.match(await page.locator('.oala-after').innerText(),/長生津每月津貼/);
 assert.match(await page.locator('.oala-after').innerText(),/長生津每年津貼/);
 assert.equal(await page.locator('.oala-before .oala-runway-age').count(),1);
 assert.match(await page.locator('.oala-operation').innerText(),/保留資產/);
 assert.doesNotMatch(await page.locator('.oala-projection-cards').innerText(),/假設獲批/);
 const note=page.locator('.oala-balance-note');
 assert.equal(await note.evaluate(el=>el.open),false);
 await note.locator('summary').click();
 assert.match(await note.innerText(),/起始流動備用現金＝現有資產/);
 await note.locator('summary').click();
 const left=await page.locator('.oala-before .oala-runway-age').boundingBox();
 const right=await page.locator('.oala-annuity-duration').boundingBox();
 assert.ok(Math.abs(left.y-right.y)<3,'comparison duration rows align');


 await page.locator('[data-oala-year="1"]').click();
 const first=await page.locator('.oala-before .projection-amount').innerText();
 assert.equal(await page.locator('[data-oala-range]').count(),1);
 await page.locator('[data-oala-range]').evaluate(el=>{el.value='8';el.dispatchEvent(new Event('input',{bubbles:true}));});
 assert.match(await page.locator('[data-oala-age-label]').innerText(),/73歲/);
 assert.equal(await page.locator('[data-oala-year="8"]').getAttribute('aria-pressed'),'true');
 await page.locator('[data-oala-year="8"]').click();
 assert.equal(await page.locator('[data-oala-year="8"]').getAttribute('aria-pressed'),'true');
 assert.match(await page.locator('.oala-annuity-duration').innerText(),/終身/);
 assert.doesNotMatch(await page.locator('.oala-after').innerText(),/至 100 歲仍未耗盡/);
 const later=await page.locator('.oala-before .projection-amount').innerText();
 assert.ok(Number(later.replace(/\D/g,''))<Number(first.replace(/\D/g,'')));
 assert.match(await page.locator('.oala-after').innerText(),/額外收入/);
 assert.match(await page.locator('.oala-after').innerText(),/累積領取/);
 assert.equal(await page.locator('[data-action=oala-toggle-year]').count(),0);
 await page.locator('[data-oala-mode=deferred]').click();
 await page.waitForFunction(()=>document.querySelector('[data-oala-year="6"]')?.getAttribute('aria-pressed')==='true');
 assert.match(await page.locator('[data-oala-year="6"]').innerText(),/71歲/);
 await page.locator('[data-oala-mode=immediate]').click();
 await page.waitForFunction(()=>document.querySelector('[data-oala-year="1"]')?.getAttribute('aria-pressed')==='true');
 await page.locator('[data-oala-custom-premium]').fill('1600000');
 await page.locator('[data-action=oala-benefits]').click();
 assert.equal(await page.locator('.oala-benefit-image').count(),4);
 if(name==='iPad')assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+2),'04 fits iPad viewport');
 await page.waitForFunction(()=>[...document.querySelectorAll('.oala-benefit-image')].every(el=>el.complete&&el.naturalWidth===1067));
 const choices=page.locator('[data-oala-benefit]');
 await choices.nth(0).click();
 await choices.nth(1).click();
 assert.equal(await page.locator('[data-oala-benefit][aria-pressed=true]').count(),2);
 await page.locator('[data-action=oala-summary]').click();
 await page.getByRole('heading',{name:'長者生活津貼及每月收入總結'}).waitFor();
 assert.equal(await page.locator('.oala-summary-benefits figure').count(),2);
 assert.equal(await page.locator('.oala-summary-comparison .oala-after .projection-amount').innerText(),'終身');
 assert.ok(await page.locator('.oala-summary-benefits').evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('.oala-summary-periods')) & Node.DOCUMENT_POSITION_FOLLOWING)));
 await page.waitForFunction(()=>[...document.querySelectorAll('.oala-summary-images img')].every(img=>img.complete&&img.naturalWidth>0));
 assert.equal(await page.locator('.oala-summary-timepoints .oala-timepoint small').count(),0);
 await page.locator('[data-oala-summary-year]').selectOption('2');
 await page.locator('[data-action=oala-toggle-year]').click();
 await page.locator('[data-oala-summary-year]').selectOption('3');
 await page.locator('[data-action=oala-toggle-year]').click();
 await page.locator('[data-oala-summary-year]').selectOption('4');
 assert.equal(await page.locator('[data-action=oala-toggle-year]').isDisabled(),true);
 assert.equal(await page.locator('.oala-summary-timepoints .oala-timepoint').count(),4);
 const cards=page.locator('.oala-summary-comparison .oala-projection-cards > article');
 const before=await cards.nth(0).boundingBox(),after=await cards.nth(1).boundingBox();
 assert.ok(before.x<after.x && Math.abs(before.y-after.y)<3,'summary cards appear side by side');
 assert.match(await page.locator('.customer-summary').innerText(),/1,600,000/);
 assert.equal(await page.locator('.oala-period').count(),2);
 assert.equal(await page.locator('.oala-period-total').count(),4);
 assert.match(await page.locator('.oala-period').first().innerText(),/每年總額/);
 assert.match(await page.locator('.oala-period').first().innerText(),/首7年/);
 assert.match(await page.locator('.oala-period').last().innerText(),/第8保單年起/);
 assert.match(await page.locator('.oala-projection-cards').innerText(),/現有資產＋年金/);
 assert.doesNotMatch(await page.locator('.customer-summary').innerText(),/預計結餘/);
 const pending=page.waitForEvent('download');await page.locator('[data-action=poster-download]').click();
 const download=await pending;assert.match(download.suggestedFilename(),/長者生活津貼總結.png$/);
 if(process.env.CI){require('node:fs').mkdirSync('qa-screenshots',{recursive:true});await page.screenshot({path:'qa-screenshots/'+name+'-oala-summary.png',fullPage:true});}
 await page.locator('[data-action=oala-back]').click();
 await page.locator('[data-action=oala-back]').click();
 await page.locator('[data-oala-range]').waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 console.log('PASS '+name+': OALA projection, timing, custom premium and PNG');
 }finally{await ctx.close()}
}
async function offline(browser){const ctx=await browser.newContext(),page=await ctx.newPage();try{
 await page.goto('http://127.0.0.1:4173/');await page.locator('.home-card-oala').waitFor();
 await page.evaluate(()=>navigator.serviceWorker.ready);await ctx.setOffline(true);await page.reload();
 await page.locator('.home-card-oala').click();await page.locator('[data-action=oala-inputs]').click();
 await page.getByRole('heading',{name:'了解長生津資格'}).waitFor();
 assert.equal(await page.evaluate(async()=>!!await(await caches.open((await caches.keys()).find(x=>x.startsWith('everbliss-shell-')))).match('./src/app/oala-projection.js')),true);
 assert.equal(await page.evaluate(async()=>!!await(await caches.open((await caches.keys()).find(x=>x.startsWith('everbliss-shell-')))).match('./src/app/oala-poster.js')),true);
 console.log('PASS offline: OALA projection and poster cached');
 }finally{await ctx.close()}}
(async()=>{const server=spawn(process.execPath,['scripts/serve.js'],{stdio:'ignore'});let browser;
 try{await ready();browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
 for(const [name,viewport] of [['iPad',{width:1024,height:768}],['mobile',{width:390,height:844}],['HONOR',{width:884,height:1104}]])await run(browser,name,viewport);
 await offline(browser);
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});


