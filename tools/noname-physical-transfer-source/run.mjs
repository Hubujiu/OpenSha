// SPDX-License-Identifier: GPL-3.0-only
import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const endpoint='http://127.0.0.1:8081';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH??'/usr/bin/google-chrome',args:['--no-sandbox','--disable-background-networking','--mute-audio']});
let deniedExternal=0,deniedMedia=0;
try{
 const context=await browser.newContext({serviceWorkers:'block',permissions:[]});
 await context.route('**/*',async route=>{const url=new URL(route.request().url());if(url.origin!==endpoint){deniedExternal++;return route.abort()};if(/\.(?:mp3|wav|ogg|m4a|aac|flac|webm|mp4|opus|png|jpe?g|webp|svg|ico|bmp|woff2?|ttf|otf)$/i.test(url.pathname)||['media','image','font'].includes(route.request().resourceType())){deniedMedia++;return route.abort()};return route.continue()});
 if(typeof context.routeWebSocket==='function')await context.routeWebSocket('**/*',ws=>ws.close());
 const page=await context.newPage(),errors=[],consoleErrors=[];
 page.on('pageerror',e=>errors.push(String(e.message)));
 page.on('console',m=>{if(m.type()==='error'&&consoleErrors.length<30)consoleErrors.push(m.text().slice(0,500))});
 await page.goto(endpoint+'/physical-transfer-oracle.html',{waitUntil:'domcontentloaded',timeout:30000});
 await page.waitForSelector('#result',{timeout:45000});
 const raw=await page.locator('#result').textContent();
 const prefix=raw.split(' ')[0],data=JSON.parse(raw.slice(prefix.length+1));
 console.log('SOURCE_PHYSICAL_TRANSFER '+JSON.stringify({prefix,data,errors,consoleErrors,deniedExternal,deniedMedia,digest:createHash('sha256').update(JSON.stringify(data)).digest('hex')}));
 if(prefix!=='NATIVE_PHYSICAL_TRANSFER_OK')process.exitCode=2;
 else assert.equal(deniedExternal,0,'unexpected external network');
 await context.close();
}finally{await browser.close()}
