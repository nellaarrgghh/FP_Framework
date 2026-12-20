// Contact sheet of the same captures the Figma export uses.
const fs=require('fs'),{chromium}=require('playwright-core'),{pathToFileURL}=require('url')
;(async()=>{
 fs.copyFileSync('details.png','screens/375-difficulty.png')
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try{
  const p=await browser.newPage({viewport:{width:2000,height:900}})
  const list=fs.readdirSync('screens').filter(s=>/^(1600|375|844)-.*\.png$/.test(s))
  const group=prefix=>list.filter(s=>s.startsWith(prefix)).map(s=>'<figure><img src="'+pathToFileURL('screens/'+s).href+'"><figcaption>'+s.slice(s.indexOf('-')+1,-4).replaceAll('-',' ')+'</figcaption></figure>').join('')
  await p.goto(pathToFileURL('BeatForge.html').href)
  await p.setContent('<style>body{background:#fff9ed;color:#503248;margin:32px;font:bold 20px system-ui}section{display:grid;gap:20px;grid-template-columns:repeat(4,1fr)}.wide{grid-template-columns:repeat(2,1fr)}.phone{grid-template-columns:repeat(9,1fr)}figure{margin:0}img{width:100%;display:block}figcaption{margin-top:5px;text-transform:capitalize}</style><h2>BeatForge · Desktop</h2><section>'+group('1600')+'</section><h2>Landscape</h2><section class=wide>'+group('844')+'</section><h2>Phone</h2><section class=phone>'+group('375')+'</section>')
  await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())))
  await p.screenshot({path:'screens/grid.png',fullPage:true})
  await p.goto(pathToFileURL("BeatForge.html").href)
  await p.waitForSelector('.current')
  const assert=require('node:assert/strict')
  const key=()=>p.locator('#fav').getAttribute('aria-pressed')
  const before=await p.locator('#fav').innerHTML()
  assert.equal(await key(),'false');await p.click('#fav');assert.equal(await key(),'true')
  assert.notEqual(await p.locator('#fav').innerHTML(),before)
  assert.equal(await p.locator('.current .heart').evaluate(x=>getComputedStyle(x).stroke),'none')
  await p.click('#fav');assert.equal(await key(),'false')
  const covers=new Set()
  for(let i=0;i<12;i++){await p.keyboard.press('ArrowDown');covers.add(await p.locator('#cover').evaluate(async x=>{await x.decode();return x.src}))}
  assert.equal(covers.size,12)
  console.log('Verified both heart states, 12 distinct sleeves and '+list.length+' captures')
 }finally{await browser.close()}
})()
