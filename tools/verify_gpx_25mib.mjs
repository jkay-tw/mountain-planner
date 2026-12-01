import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE}),results=[];
const limit=25*1024*1024;
function gpx(points,bytes=0,waypoints=0){const tracks=Array.from({length:points},(_,i)=>`<trkpt lat="${24+i*.00000001}" lon="121"><ele>${2000+i%100}</ele></trkpt>`).join(''),wpts=Array.from({length:waypoints},(_,i)=>`<wpt lat="24" lon="121"><name>W${i}</name></wpt>`).join('');let value=`<gpx version="1.1">${wpts}<trk><trkseg>${tracks}</trkseg></trk></gpx>`;if(bytes){const padding=bytes-Buffer.byteLength(value)-7;assert.ok(padding>=0);value=value.replace('</gpx>','<!--'+' '.repeat(padding)+'--></gpx>');}return Buffer.from(value);}
try{
 for(const width of [1280,390]){
  const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(process.argv[2]||'http://127.0.0.1:56333/preview/unified-editor.html');
  await page.waitForFunction(()=>document.querySelector('#appVersion')?.textContent.includes('v0.10.1'));assert.match(await page.locator('#appVersion').innerText(),/v0\.10\.1/);
  await page.locator('#itineraryGeometry > summary').click();await page.locator('.gpx-comparison > summary').click();
  await page.evaluate(()=>{window.progress=[];new MutationObserver(()=>window.progress.push(document.querySelector('#review-status').textContent)).observe(document.querySelector('#review-status'),{childList:true,subtree:true});});
  const plan=await page.evaluate(()=>sessionStorage.getItem(document.body.dataset.mode==='production'?'mountain-planner.global-autosave.v1.tab':'mountain-planner.idea003-autosave.v1.tab'));
  const upload=async(name,bytes,expect)=>{const start=Date.now();await page.setInputFiles('#review-file',{name,mimeType:'application/gpx+xml',buffer:bytes});await page.waitForFunction(expected=>document.querySelector('.gpx-comparison').getAttribute('aria-busy')!=='true'&&document.querySelector('#review-status').textContent.includes(expected),expect,{timeout:120000});return Date.now()-start;};
  await upload('baseline.gpx',gpx(3),'baseline.gpx');
  const largeMs=await upload('25MiB-100000.gpx',gpx(100000,limit),'25MiB-100000.gpx');
  assert.match(await page.locator('#import-profile').innerText(),/100000/);
  const previous=await page.locator('#import-profile').innerHTML(),state=await page.locator('[data-import-state]').innerText();
  for(const [name,data,message]of [['too-large.gpx',gpx(2,limit+1),'超過 25 MiB'],['too-many.gpx',gpx(100001),'超過 100,000 點'],['invalid.gpx',Buffer.from('<gpx><bad>'),'無效 GPX'],['entity.gpx',Buffer.from('<!DOCTYPE gpx><gpx/>'),'不接受含外部實體']]){await upload(name,data,message);assert.equal(await page.locator('#import-profile').innerHTML(),previous);assert.equal(await page.locator('[data-import-state]').innerText(),state);assert.match(await page.locator('#review-status').innerText(),/已保留/);}
  await upload('invalid.gpx',Buffer.from('<gpx><bad>'),'無效 GPX'); // same-file retry
  const waypointsMs=await upload('many-waypoints.gpx',gpx(1000,0,1000),'many-waypoints.gpx');
  // A late read/error must never replace the result of a newer selection.
  await page.evaluate(()=>{const input=document.querySelector('#review-file');window.slowImport=input.onchange({target:{files:[{name:'slow.gpx',size:100,text:()=>new Promise(r=>window.finishSlow=r)}]}});});
  await upload('newer.gpx',gpx(3),'newer.gpx');
  await page.evaluate(async()=>{window.finishSlow('<invalid>');await window.slowImport;});
  assert.match(await page.locator('#review-status').innerText(),/newer.gpx/);
  await page.evaluate(()=>{const input=document.querySelector('#review-file');window.slowImport=input.onchange({target:{files:[{name:'removed.gpx',size:100,text:()=>new Promise(r=>window.finishSlow=r)}]}});});
  assert.equal(await page.evaluate(()=>sessionStorage.getItem(document.body.dataset.mode==='production'?'mountain-planner.global-autosave.v1.tab':'mountain-planner.idea003-autosave.v1.tab')),plan);
  assert.ok(await page.evaluate(()=>window.progress.some(s=>s.includes('正在讀取'))&&window.progress.some(s=>s.includes('正在解析'))));
  await page.locator('#review-remove').click();assert.equal(await page.locator('[data-import-state]').innerText(),'未匯入');assert.equal(await page.locator('#import-profile').innerHTML(),'');
  await page.evaluate(async()=>{window.finishSlow('<invalid>');await window.slowImport;});assert.equal(await page.locator('#review-status').innerText(),'匯入資料已移除');assert.equal(await page.locator('.gpx-comparison').getAttribute('aria-busy'),'false');
  assert.deepEqual(errors,[]);results.push({width,bytes:limit,points:100000,largeMs,waypoints:1000,waypointsMs,errors});await context.close();
 }
 await mkdir('.route-validator/gpx-25mib',{recursive:true});await writeFile('.route-validator/gpx-25mib/acceptance.json',JSON.stringify({result:'PASS',results},null,2));console.log(JSON.stringify({result:'PASS',results},null,2));
}finally{await browser.close();}
