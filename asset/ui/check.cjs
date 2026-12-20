const { chromium }=require('playwright-core'),fs=require('fs'),assert=require('assert')
;(async()=>{
const b=await chromium.launch({channel:'msedge',headless:true})
try{
const p=await b.newPage({viewport:{width:1600,height:900}}),errors=[]
p.setDefaultTimeout(3000);p.on('pageerror',e=>{console.log(e.message.slice(0,190));errors.push(e)})
await p.goto(require('url').pathToFileURL(process.cwd()+'/BeatForge.html').href)
await p.waitForSelector('.current');await p.evaluate(()=>document.fonts.ready)
fs.mkdirSync('screens',{recursive:true})
let pages=['home','menu','detail','login','register','studio','band','lobby','invite','forum','thread','creator','admin','profile','settings','play','live','over','results','countdown']
for(let width of [1600,375]){
 await p.setViewportSize({width,height:width===1600?900:812})
 for(let name of pages){
 let layout=await p.evaluate(async n=>{go(n);await Promise.all(Array.from(document.images,x=>x.decode()))
 return [...document.querySelectorAll('.leaf,.book,#desk,#stage,.scorePanel,.tabs,.ctrl,header')].filter(e=>e.clientWidth>0&&(e.scrollWidth-e.clientWidth>3||(e.classList.contains('leaf')&&e.scrollHeight-e.clientHeight>3))).map(e=>[e.id||e.className||e.tagName,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight])},name)
 if(layout.length)console.log(width,name,JSON.stringify(layout))
 if(name==='play'||name==='live')await p.evaluate(()=>{cancelAnimationFrame(clockId);run.start=performance.now()-1320;drawRun();cancelAnimationFrame(clockId)})
 await p.screenshot({path:'screens/'+width+'-'+name+'.png'})
 }
}
assert(!errors.length)
}finally{await b.close()}})()
