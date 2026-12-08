const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const http=require('node:http');
async function ready(){for(let i=0;i<100;i++){try{await new Promise((ok,no)=>http.get('http://127.0.0.1:4173/',r=>{r.resume();ok()}).on('error',no));return}catch{await new Promise(r=>setTimeout(r,100))}}throw Error('server unavailable')}
async function run(browser,name,viewport){const ctx=await browser.newContext({viewport,serviceWorkers:'block'}),page=await ctx.newPage();try{
 await page.goto('http://127.0.0.1:4173/');await page.locator('.home-card-oala').click();await page.locator('[data-action=oala-intro]').click();await page.locator('[data-action=oala-inputs]').click();
 await page.locator('#oala-currentAssets').fill('2000000');await page.locator('#oala-currentMonthlyIncome').fill('0');await page.locator('#oala-monthlySpending').fill('1000');await page.locator('[data-action=oala-results]').click();
 const panel=page.locator('.oala-minimum-panel');await panel.waitFor();await page.getByText('目前試算保費：HK$1,585,000',{exact:true}).waitFor();
 const text=await page.locator('.oala-longevity').innerText();assert.match(text,/每月收入足夠至100歲/);assert.match(text,/假設每月持續獲批長者生活津貼/);assert.match(text,/並非保證收入/);
 assert.equal(await page.getByText('目前社署財務限額比較',{exact:true}).count(),0);
 const cards=await page.locator('.oala-minimum-panel .oala-half-cards > *').evaluateAll(es=>es.map(e=>({x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().y,width:e.getBoundingClientRect().width})));if(viewport.width>600){assert.equal(cards.length,2);assert.ok(Math.abs(cards[0].width-cards[1].width)<1);assert.ok(Math.abs(cards[0].y-cards[1].y)<1)}
 await page.locator('[data-oala-year="2"]').click();await page.locator('.oala-income-at-age').getByText('67歲 · 第2年').waitFor();assert.match(await page.locator('.oala-income-at-age').innerText(),/保證每月年金/);assert.match(await page.locator('.oala-income-at-age').innerText(),/非保證/);
 await page.locator('#oala-manual-premium').fill('1500000');await page.locator('[data-action=oala-apply-premium]').click();assert.equal(await page.locator('#notice-dialog').evaluate(el=>el.open),true);await page.locator('#notice-dialog [data-action=close-dialog]').click();
 await page.locator('#oala-manual-premium').fill('1600000');await page.locator('[data-action=oala-apply-premium]').click();await page.getByText('目前試算保費：HK$1,600,000',{exact:true}).waitFor();await page.locator('[data-action=oala-reset-premium]').click();await page.getByText('目前試算保費：HK$1,585,000',{exact:true}).waitFor();
 await page.locator('[data-action=oala-inputs]').last().click();await page.locator('#oala-monthlySpending').fill('20000');await page.locator('[data-action=oala-results]').click();await page.locator('.oala-longevity').waitFor();assert.doesNotMatch(await page.locator('.oala-longevity').innerText(),/每月收入足夠至100歲/);assert.match(await page.locator('.oala-longevity').innerText(),/不足生活費的月份/);
 console.log('PASS '+name+': OALA minimum, override, reset, age selector, conditional and insufficient income');
 }finally{await ctx.close()}}
(async()=>{const server=spawn(process.execPath,['scripts/serve.js'],{stdio:'ignore'});let b;try{await ready();b=await chromium.launch({headless:true});for(const [name,viewport] of [['iPad',{width:1024,height:768}],['mobile',{width:390,height:844}],['HONOR unfolded',{width:884,height:1104}]])await run(b,name,viewport)}finally{await b?.close();server.kill()}})().catch(e=>{console.error(e);process.exitCode=1});
