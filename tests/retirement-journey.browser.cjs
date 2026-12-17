const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const http=require('node:http');

async function ready(){for(let i=0;i<100;i++){try{await new Promise((resolve,reject)=>http.get('http://127.0.0.1:4173/',r=>{r.resume();resolve();}).on('error',reject));return;}catch{await new Promise(r=>setTimeout(r,100));}}throw Error('test server unavailable');}
const heading=async(page,title,step)=>{await page.getByRole('heading',{level:1,name:title,exact:true}).waitFor();if(step)assert.equal(await page.locator('.progress-text').first().innerText(),step+' / 10');};
const next=page=>page.locator('[data-action=next]').first().click();
const back=page=>page.locator('[data-action=back]').first().click();
async function testJourney(browser,name,viewport){
 const ctx=await browser.newContext({viewport});const page=await ctx.newPage();
 try{
 await page.goto('http://127.0.0.1:4173/');await page.locator('[data-action=start]').click();
 await heading(page,'退休後，你最擔心甚麼？',1);if(process.env.CI){require('node:fs').mkdirSync('qa-screenshots',{recursive:true});await page.screenshot({path:`qa-screenshots/${name.replace(/ /g,'-')}-retirement.png`,fullPage:true});}const concern=page.locator('[data-multi-choice=concerns]');assert.equal(await concern.count(),4);await concern.nth(0).click();await page.waitForFunction(()=>document.querySelectorAll('[data-multi-choice=concerns]')[0]?.getAttribute('aria-pressed')==='true');await concern.nth(1).click();await page.waitForFunction(()=>document.querySelectorAll('[data-multi-choice=concerns]')[1]?.getAttribute('aria-pressed')==='true');await concern.nth(0).click();await page.waitForFunction(()=>document.querySelectorAll('[data-multi-choice=concerns]')[0]?.getAttribute('aria-pressed')==='false');await next(page);await heading(page,'退休後，你打算如何維持每月收入？',2);if(process.env.CI)await page.screenshot({path:`qa-screenshots/${name.replace(/ /g,'-')}-sources.png`,fullPage:true});const sources=page.locator('[data-multi-choice=incomeSources]');await sources.nth(0).click();await page.waitForFunction(()=>document.querySelectorAll('[data-multi-choice=incomeSources]')[0]?.getAttribute('aria-pressed')==='true');await sources.nth(1).click();await page.waitForFunction(()=>document.querySelectorAll('[data-multi-choice=incomeSources]')[1]?.getAttribute('aria-pressed')==='true');await next(page);await heading(page,'現有安排能否支持你的退休生活？',3);assert.match(await page.locator('#app').innerText(),/空置或需要維修/);assert.match(await page.locator('#app').innerText(),/續期息率/);await next(page);await heading(page,'每月穩定現金流，對你有多重要？',4);
 const hero=await page.locator('.scenario-hero').boundingBox();assert.ok(Math.abs(hero.width-hero.height)<2);
 assert.equal(await page.locator('.step-card > .button-row [data-action=back]').count(),1);
 await next(page);await heading(page,'有冇想過，累積嘅資產可以轉化成每月收入？',5);
 assert.equal(await page.locator('.step-card .callout').count(),0);await next(page);await heading(page,'如何安排你的退休資產？',6);
 await page.locator('#totalRetirementAssets').fill('3000000');await page.locator('#liquidReserve').fill('500000');await page.locator('#journeyDesiredPensionHkd').fill('3000');
 assert.equal(await page.locator('#totalRetirementAssets').inputValue(),'3,000,000');assert.match(await page.locator('#liquidity-available-value').innerText(),/2,500,000/);
 await page.locator('#liquidReserve').fill('-500');await next(page);assert.equal(await page.locator('#notice-dialog').evaluate(el=>el.open),true);await page.locator('#notice-dialog [data-action=close-dialog]').click();await page.locator('#liquidReserve').fill('4000000');await next(page);assert.equal(await page.locator('#notice-dialog').evaluate(el=>el.open),true);await page.locator('#notice-dialog [data-action=close-dialog]').click();await page.locator('#liquidReserve').fill('500000');
 const cards=await page.locator('.retirement-asset-cards .panel').evaluateAll(els=>els.map(el=>({x:el.getBoundingClientRect().x,y:el.getBoundingClientRect().y,width:el.getBoundingClientRect().width})));
 if(viewport.width>600){assert.ok(Math.abs(cards[0].y-cards[1].y)<1);assert.ok(Math.abs(cards[0].width-cards[1].width)<1);}else assert.ok(cards[1].y>cards[0].y);
 await next(page);await heading(page,'你希望幾時開始領取長糧？',7);await next(page);await heading(page,'建立你的退休長糧',8);
 assert.equal(await page.locator('#premiumHkd').inputValue(),'2,500,000');assert.equal(await page.locator('.premium-service-badge').count(),1);
 await page.locator('#premiumHkd').fill('1949999');assert.equal(await page.locator('.premium-service-badge').count(),0);await page.locator('#premiumHkd').fill('1950000');assert.equal(await page.locator('.premium-service-badge').count(),1);await page.locator('#premiumHkd').fill('300000');assert.equal(await page.locator('.premium-service-badge').count(),0);
 await page.locator('[data-plan-calculation=income]').click();assert.equal(await page.locator('#desiredLifetimeMonthlyHkd').inputValue(),'3,000');
 await page.locator('#desiredLifetimeMonthlyHkd').fill('4000');assert.match(await page.locator('#retirement-plan-preview').innerText(),/保證每月長糧/);
 await page.locator('[data-plan-calculation=premium]').click();assert.equal(await page.locator('#premiumHkd').inputValue(),'300,000');
 await page.locator('#premiumHkd').fill('500000');await page.locator('[data-plan-calculation=income]').click();await page.locator('[data-plan-calculation=premium]').click();assert.equal(await page.locator('#premiumHkd').inputValue(),'500,000');
 await page.locator('[data-plan-calculation=income]').click();assert.equal(await page.locator('#desiredLifetimeMonthlyHkd').inputValue(),'4,000');await next(page);await heading(page,'每月退休現金流',9);
 assert.match(await page.locator('[data-action=summary]').innerText(),/一鍵客戶總結/);
 await page.locator('[data-action=summary]').click();await heading(page,'退休現金流總結',10);assert.match(await page.locator('#app').innerText(),/未提供生活費/);
 assert.match(await page.locator('.customer-summary').innerText(),/額外收入（浮動）/);
 const downloadPromise=page.waitForEvent('download');await page.locator('[data-action=poster-download]').click();const download=await downloadPromise;
 assert.match(download.suggestedFilename(),/\.png$/);const png=await require('node:fs/promises').readFile(await download.path());assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 await back(page);await heading(page,'每月退休現金流',9);await back(page);await heading(page,'建立你的退休長糧',8);assert.equal(await page.locator('#desiredLifetimeMonthlyHkd').inputValue(),'4,000');
 await page.locator('[data-plan-calculation=premium]').click();assert.equal(await page.locator('#premiumHkd').inputValue(),'500,000');await back(page);await heading(page,'你希望幾時開始領取長糧？',7);await back(page);await heading(page,'如何安排你的退休資產？',6);await back(page);await heading(page,'有冇想過，累積嘅資產可以轉化成每月收入？',5);await back(page);await heading(page,'每月穩定現金流，對你有多重要？',4);await back(page);await heading(page,'現有安排能否支持你的退休生活？',3);await back(page);await heading(page,'退休後，你打算如何維持每月收入？',2);await back(page);await heading(page,'退休後，你最擔心甚麼？',1);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 console.log(`PASS ${name}: 7-page forward/back, asset validation, defaults, overrides, target and threshold`);
 }finally{await ctx.close();}
}
async function migration(browser){const ctx=await browser.newContext({serviceWorkers:'block'});const page=await ctx.newPage();try{
 await page.goto('http://127.0.0.1:4173/');await page.locator('[data-action=start]').waitFor();await page.evaluate(async()=>{let db=await new Promise((res,rej)=>{let q=indexedDB.open('ava-everbliss-local',2);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)});await new Promise((res,rej)=>{let t=db.transaction('appState','readwrite');t.objectStore('appState').put({page:'income',journeyStep:'income',desiredMonthlySpending:20000,existingStableIncome:5000,totalRetirementAssets:1000000,liquidReserveMode:'years',liquidReserveYears:2,premiumHkd:300000,desiredLifetimeMonthlyHkd:7000},'everbliss');t.oncomplete=res;t.onerror=rej});db.close()});await page.reload();await heading(page,'如何安排你的退休資產？',6);
 assert.equal(await page.locator('#liquidReserve').inputValue(),'480,000');assert.equal(await page.locator('#journeyDesiredPensionHkd').inputValue(),'7,000');assert.match(await page.locator('#liquidity-available-value').innerText(),/520,000/);
 await next(page);await next(page);assert.equal(await page.locator('#premiumHkd').inputValue(),'300,000');await next(page);await page.locator('[data-action=summary]').click();await heading(page,'退休現金流總結',10);assert.match(await page.locator('#app').innerText(),/15,000/);console.log('PASS migration: page, reserve years, customer premium and living-expense data');
 }finally{await ctx.close();}}
(async()=>{const server=spawn(process.execPath,['scripts/serve.js'],{stdio:'ignore'});let browser;try{await ready();browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});for(const [name,viewport] of [['iPad',{width:1024,height:768}],['mobile',{width:390,height:844}],['HONOR unfolded',{width:884,height:1104}]])await testJourney(browser,name,viewport);await migration(browser);}finally{await browser?.close();server.kill();}})().catch(error=>{console.error(error);process.exitCode=1});
