const fs=require('fs'),assert=require('assert'),{chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({channel:'msedge',headless:true,timeout:90000})
try{
const p=await b.newPage({viewport:{width:1600,height:900}})
p.on('pageerror',console.log)
p.setDefaultTimeout(60000)
await p.goto(require('url').pathToFileURL(process.cwd()+'/BeatForge.html').href)
// Static exports include the complete song list. Pin the footer to its final edge.
await p.addStyleTag({content:'@media(max-width:819px) and (orientation:portrait){#stage footer{position:absolute}}'})
const frames=[]
async function capture(name,path){
await p.evaluate(()=>window.scrollTo(0,0))
await p.evaluate(async()=>{await document.fonts.ready;await document.getElementById('cover').decode()})
await p.screenshot({path,fullPage:true})
let tree=await p.evaluate(()=>{
const bounds=r=>[r.left,r.top,r.width,r.height].map(x=>Math.round(x*100)/100)
function walk(n){
let s=getComputedStyle(n),r=n.getBoundingClientRect(),b=bounds(r),tag=n.tagName,name=n.id||n.getAttribute('class')||tag
if(!r.width||!r.height||s.visibility==='hidden'||s.display==='none'||r.top>=document.documentElement.scrollHeight||n.id==='atmos')return null
if(tag==='svg'||tag==='IMG'){
let svg=tag==='IMG'?decodeURIComponent(n.src.split(',')[1]):n.outerHTML.replaceAll('currentColor',s.color)
if(svg.includes('currentColor'))svg=svg.replaceAll('currentColor',s.color)
if(tag==='svg')svg=svg.replace(/fill="rgb\((\d+), (\d+), (\d+)\)"/g,(_,r,g,b)=>'fill="#'+[r,g,b].map(v=>(+v).toString(16).padStart(2,'0')).join('')+'"')
if(!svg.includes('xmlns='))svg=svg.replace('<svg','<svg xmlns="http://www.w3.org/2000/svg"')
return {b,name,svg}
}
if(n.classList.contains('ear'))return {name:'Ear',b,svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 35"><path fill="#382c43" d="M0 35V28H6V21H12V14H18V7H24V0H36V7H42V14H48V21H54V28H60V35Z"/><path fill="#fff9ed" d="M6 35V29H12V23H18V16H24V11H36V16H42V23H48V29H54V35Z"/><path fill="#ffb9c0" d="M15 35V29H21V23H27V18H33V23H39V29H45V35Z"/></svg>'}
let o={name,b,fill:s.backgroundColor,rad:parseFloat(s.borderRadius)||0,kids:[]}
if(n.matches('input:not([type=file]),textarea,select')){
 const value=tag==='SELECT'?n.selectedOptions[0]?.textContent:n.value||n.placeholder
 if(value){
  let size=parseFloat(s.fontSize),center=s.textAlign==='center'
  o.kids.push({text:value,b:[center?b[0]+(b[2]-size*.7)/2:b[0]+11,b[1],center?size:b[2]-22,b[3]],size,family:s.fontFamily.split(',')[0],weight:+s.fontWeight,color:s.color,space:0})
 }
}
if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')o.stroke=['rgb(151,127,148)',2]
if(n.classList.contains('song'))o.name='Song / '+n.querySelector('.stext b').innerText
if(tag==='MAIN'&&!mobile())o.fill='rgb(255,250,238)'
if(s.boxShadow!=='none'&&o.fill!=='rgba(0, 0, 0, 0)'){o.shadow=true;o.stroke=['rgb(50,36,59)',2]}
if(parseFloat(s.borderBottomWidth))o.bottom=s.borderBottomColor
if(parseFloat(s.borderTopWidth))o.top=s.borderTopColor
if(n.matches('.song.current,.song .rank,.tabs button,#diff button')){
let q=getComputedStyle(n,'::before'),[x,y,w,h]=b
if(n.classList.contains('rank')){x+=(w-parseFloat(q.width))/2;y+=(h-parseFloat(q.height))/2;w=parseFloat(q.width);h=parseFloat(q.height)}
if(n.classList.contains('current')){x-=5;y+=4;w+=9;h-=8}
if(q.backgroundColor!=='rgba(0, 0, 0, 0)')o.kids.push({name:'Button fill',b:[x,y,w,h],fill:q.backgroundColor,stroke:['rgb(57,42,63)',2],shadow:true,kids:[]})
}
for(let child of n.childNodes){
if(child.nodeType===1){let sub=walk(child);if(sub)o.kids.push(sub)}
else if(child.nodeType===3&&child.textContent.trim()){
let range=document.createRange();range.selectNodeContents(child)
o.kids.push({text:child.textContent.trim(),b:bounds(range.getBoundingClientRect()),size:parseFloat(s.fontSize),family:s.fontFamily.split(',')[0],weight:+s.fontWeight,color:s.color,space:parseFloat(s.letterSpacing)||0,outline:parseFloat(s.webkitTextStrokeWidth)?s.webkitTextStrokeColor:null})
}}
return o}
return walk(document.getElementById('stage'))
})
let style=await p.addStyleTag({content:'header,main,footer,#desk{visibility:hidden!important}'})
tree.bg=(await p.screenshot({type:'png',fullPage:true})).toString('base64')
await style.evaluate(n=>n.remove())
tree.name=name;tree.b=[0,0,p.viewportSize().width,await p.evaluate(()=>document.documentElement.scrollHeight)]
let count=0;
function check(o){assert(o.b.every(Number.isFinite));if(o.text)count++;(o.kids||[]).forEach(check)}
check(tree);console.log(name,count);frames.push(tree)
}
const layouts=[
 ['home','Songbook'],['menu','Navigation'],['login','Sign in'],['register','Register'],['detail','Song details'],['studio','Beatmap studio'],
 ['play','Solo 4K'],['hard','Solo 8K'],['pause','Paused'],['over','Game over'],['results','Results'],
 ['band','Open rooms'],['lobby','Band lobby'],['invite','Invitation'],['countdown','Countdown'],['live','Live band'],
 ['profile','Player'],['friend','Mapper'],['settings','Settings'],['creator','Creator request'],['forum','Community'],['thread','Discussion'],['admin','Creator review'],['flags','Flagged chart'],['guest','Guest songbook'],['guestResults','Guest results']
]
fs.mkdirSync('screens',{recursive:true})
for(const width of [1600,375,844]){
 await p.setViewportSize({width,height:width===1600?900:width===375?812:390})
 for(let [id,label] of layouts){
 if(width===844&&!['play','hard','pause','live'].includes(id))continue
 await p.evaluate(async id=>{
 if(id==='guest')setRole('guest')
 if(id==='results')summary={score:92640,max:42,xp:120,bonus:36,best:32,hits:42,total:46,band:false}
 if(id==='guestResults')summary={score:42750,max:30,best:32,hits:43,total:48,band:false}
 if(id!=='guest'&&id!=='guestResults'&&guest())setRole('player')
 active=4;d=id==='hard'?2:1;review=id==='flags'?1:0;other=id==='friend'
 go(({guest:'home',guestResults:'results',pause:'play',hard:'play',friend:'profile',flags:'admin'})[id]||id)
 if(id==='countdown')clearInterval(countTimer)
 if(['play','live','hard','pause'].includes(id)){
 const keys=[...document.querySelectorAll('.keyCap')]
 if(document.querySelectorAll('.lane').length!==laneCount(d)||new Set(run.notes.map(n=>n.lane)).size!==laneCount(d)||document.querySelectorAll('.hitLine').length!==1)throw Error('Lane or hit line mismatch')
 if(mobile()?keys.length!==0:keys.map(k=>k.textContent).join('')!==run.keys.join('')||new Set(keys.map(el=>el.getBoundingClientRect().top)).size!==1)throw Error('Wrong input mode')

 cancelAnimationFrame(clockId)
 const time=run.fall+run.step*16+150
 for(let note of run.notes)if(note.at<time)judgeNote(note,'PERFECT')
 run.start=performance.now()-time;drawRun();cancelAnimationFrame(clockId)
 if(document.querySelector('#runCombo').textContent!==run.combo+' combo')throw Error('Inconsistent combo'); if(id==='pause')freeze()
 }
 await document.fonts.ready
 await Promise.all(Array.from(document.images,x=>x.decode()))
 },id)
 await capture((width===1600?'Desktop / ':width===375?'Phone / ':'Landscape / ')+label,'screens/'+width+'-'+id+'.png')
 if(width===375&&id==='guest'){
 await p.click('.current')
 await capture('Phone / Guest difficulty','screens/375-guest-detail.png')
 }
 if(width===375&&id==='home'){
 await p.click('.current')
 await capture('Phone / Difficulty','details.png')
 }
 }
}
fs.copyFileSync('details.png','screens/375-difficulty.png')
fs.copyFileSync('screens/1600-home.png','Music-Select.png')
fs.copyFileSync('screens/375-home.png','phone.png')

require('./figma.cjs')(frames)
await p.setViewportSize({width:1600,height:900})
await p.reload()
await p.waitForSelector('.current')
await p.keyboard.press('ArrowRight')
assert.equal((await p.locator('#keys').innerText()).trim()[0],'8')
await p.keyboard.press('ArrowDown')
assert.equal(await p.locator('h1').innerText(),'Sea Glass')
await p.keyboard.press('h');await p.keyboard.press('/')
await p.fill('#term','Turbo Paws');await p.keyboard.press('Enter')
assert.equal(await p.locator('h1').innerText(),'Turbo Paws!')
await p.keyboard.press('Enter');assert(await p.locator('.highway').isVisible())
console.log('Keyboard, favorites, search, solo OK')
}finally{await b.close()}})()
