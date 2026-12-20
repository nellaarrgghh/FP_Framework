(async()=>{
const fonts=(await figma.listAvailableFontsAsync()).map(x=>x.fontName)
const used=new Map()
function fontFor(o){
if(/[←↑→↓]/.test(o.text))return {family:'Inter',style:'Bold'}
let desired=o.weight>=900?'Black':o.weight>=800?'ExtraBold':o.weight>=700?'Bold':o.weight>=600?'SemiBold':'Medium'
const same=fonts.filter(f=>f.family===(o.family==='Pixelify'?'Pixelify Sans':o.family))
return same.find(f=>f.style.replace(/ /g,'')===desired)||same.find(f=>f.style==='Bold')||{family:'Inter',style:'Bold'}
}
function scan(o){if(o.text){o.font=fontFor(o);used.set(o.font.family+o.font.style,o.font)}for(const k of o.kids||[])scan(k)}
screens.forEach(scan);await Promise.all(Array.from(used.values()).map(f=>figma.loadFontAsync(f)))
function paints(value){
let a=(value||'').match(/[0-9.]+/g)
if(!a||a.length<3||a[3]==='0')return []
return [{type:'SOLID',color:{r:+a[0]/255,g:+a[1]/255,b:+a[2]/255},opacity:a.length>3?+a[3]:1}]
}
const page=figma.currentPage
const first=page.children.find(n=>n.type==='FRAME'&&n.name==='Desktop / Songbook')
const edition='BeatForge pixels · 32×32'
const sheetName='BeatForge / Sprite sheet · 32×32'
const insert=(parent,svg,x,y,scale,name)=>{
 const art=figma.createNodeFromSvg(svg)
 art.name=name;parent.appendChild(art)
 art.rescale(scale);art.x=x;art.y=y
 return art
}
function sheet(){
 const existing=page.children.find(n=>n.name===sheetName)
 if(existing)return
 const board=figma.createFrame()
 board.name=sheetName;board.x=page.children.reduce((x,n)=>n!==board?Math.max(x,n.x+n.width+300):x,0);board.y=0
 board.resize(1344,1544);board.fills=paints('rgb(255,249,237)')
 for(let row=0;row<pixelArt.length;row++){
  const cols=[3,12,12,3,10][row],size=[6,3,3,3,2][row],y0=[48,928,1040,1152,1296][row]
  const width=[384,96,96,96,64][row],gap=[32,8,8,16,48][row],step=row===0?216:96
  let start=Math.round((board.width-(width+gap)*cols+gap)/2)
  pixelArt[row].forEach(([name,svg],i)=>insert(board,svg,start+(i%cols)*(width+gap),y0+Math.floor(i/cols)*step,size,name))
 }
}
// Refresh only the classic notebook. Preserve custom logos, links and the other page.
if(first){
 if(page.name.toLowerCase()!=='versi lama')throw Error('Open Versi lama before updating the notebook')
 const revision='Classic · guest and 8K v1'
 const top=name=>page.children.find(n=>n.type==='FRAME'&&n.name===name)
 const source=name=>screens.find(s=>s.name===name)
 const all=(n,name)=>{let a=[];function walk(o){if(o.name===name)a.push(o);for(let c of o.kids||[])walk(c)}walk(n);return a}
 const isNew=s=>s.name.startsWith('Landscape / ')||s.name.includes(' / Guest ')
 const pairs=screens.filter(s=>!isNew(s)).map(s=>[s,top(s.name)||top(s.name.replace('8K','6K'))])
 const missing=pairs.filter(p=>!p[1])
 if(missing.length)throw Error('Missing '+missing.map(p=>p[0].name).join(', '))
 const visible=(root,name)=>root.findOne(n=>n.name===name&&n.visible)
 const activeNodes=(root,name)=>{
  const found=[]
  function visit(n){
   if(!n.visible)return
   if(n.name===name)found.push(n)
   if('children' in n)for(const c of n.children)visit(c)
  }
  visit(root)
  return found
 }
 const bgCache=new Map()
 function matchSize(root,s){
  if(Math.abs(root.height-s.b[3])<1)return
  root.resize(s.b[2],s.b[3])
  if(!bgCache.has(s.bg))bgCache.set(s.bg,figma.createImage(figma.base64Decode(s.bg)).hash)
  root.fills=[{type:'IMAGE',scaleMode:'FILL',imageHash:bgCache.get(s.bg)}]
 }
 function swap(old,def,where){
  if(!def||!old)throw Error('Missing '+where)
  const parent=old.parent,index=parent.children.indexOf(old)
  const next=build(def,parent,0,0)
  parent.insertChild(index,next)
  next.x=old.x;next.y=old.y
  old.visible=false;old.name='Previous · '+old.name
  return next
 }
 let edited=0
 // Load each font used by existing labels before changing the text.
 const textEdits=[]
 for(const [s,root] of pairs){
  if(root.children.some(n=>n.name===revision))continue
  const phone=s.name.startsWith('Phone / ')
  for(const t of root.findAll(n=>n.type==='TEXT'&&n.visible&&!n.id.startsWith('I'))){
   let value=t.characters.replace(/sora\.wav/g,'nel.wav').replace(/6-key/g,'8-key').replace(/6 keys/g,'8 keys').replace(/6K/g,'8K')
   if(phone&&s.name==='Phone / Difficulty'&&value==='keys')value='lanes'
   if(phone&&s.name==='Phone / Song details')value=value.replace('4 keys','4 lanes')
   if(value!==t.characters){
    for(const font of t.getRangeAllFontNames(0,t.characters.length))used.set(font.family+font.style,font)
    textEdits.push([t,value])
   }
  }
 }
 await Promise.all(Array.from(used.values()).map(f=>figma.loadFontAsync(f)))
 for(const [t,v] of textEdits)t.characters=v
 for(const [s,root] of pairs){
  if(root.children.some(n=>n.name===revision))continue
  const phone=s.name.startsWith('Phone / ')
  if(s.name.endsWith('/ Register')){const profile=visible(root,'profile');if(profile)profile.visible=false}
  if(s.name.endsWith('/ Sign in')){
   matchSize(root,s)
   const leaves=activeNodes(root,'leaf'),defs=all(s,'leaf'),desk=visible(root,'desk'),book=visible(root,'book')
   if(leaves.length!==2||!book)throw Error('Check sign-in pages')
   const newDesk=all(s,'desk')[0],newBook=all(s,'book')[0]
   desk.resize(newDesk.b[2],newDesk.b[3]);book.resize(newBook.b[2],newBook.b[3])
   const right=swap(leaves[1],defs[1],'login form')
   if(phone){
    right.y=0;leaves[0].y=defs[0].b[1]-newBook.b[1]
    leaves[0].resize(defs[0].b[2],defs[0].b[3])
    const photo=leaves[0].children.find(c=>c.name.includes('poster'))
    const next=all(defs[0],'poster')[0]
    if(photo&&next)photo.y=next.b[1]-defs[0].b[1]
    for(const c of leaves[0].children){
     if(c.name==='H3')c.visible=false
     if(c.name==='P'&&all(defs[0],'P')[0])c.y=all(defs[0],'P')[0].b[1]-defs[0].b[1]
     if(c.name==='chapter')for(const child of c.children)if(child.name==='SPAN')child.visible=false
    }
   }
   const profile=visible(root,'profile');if(profile)profile.visible=false
  }else if(s.name.endsWith('/ Settings')||s.name.endsWith('/ Beatmap studio')){
   matchSize(root,s)
   swap(visible(root,'desk'),all(s,'desk')[0],s.name)
  }else if(phone&&['Solo 4K','Solo 8K','Live band','Paused'].includes(s.name.split(' / ')[1])){
   const desk=visible(root,'desk'),def=all(s,'desk')[0]
   desk.resize(def.b[2],def.b[3]);desk.x=def.b[0];desk.y=def.b[1]
   const game=swap(visible(desk,'game'),all(def,'game')[0],s.name)
   game.x=0;game.y=0
   const veil=visible(desk,'veil')
   if(veil)veil.resize(desk.width,desk.height)
   const header=visible(root,'HEADER')
   if(header)header.y=-5
  }else if(s.name==='Desktop / Solo 8K'){
   swap(visible(root,'highway'),all(s,'highway')[0],s.name)
   const row=visible(root,'keyRows')
   if(row)swap(row,all(s,'keyRows')[0],'keys')
  }
  root.name=s.name
  if(s.name.endsWith('/ Sign in')||s.name.endsWith('/ Settings')||s.name.endsWith('/ Beatmap studio')||s.name.endsWith('/ Solo 8K')||(phone&&['Solo 4K','Paused','Live band'].includes(s.name.split(' / ')[1]))){
   const marker=figma.createFrame();marker.name=revision;marker.visible=false;marker.resize(1,1);root.appendChild(marker)
  }
  edited++
 }
 const add=screens.filter(isNew)
 const reserved=page.children.filter(n=>!add.some(s=>s.name===n.name))
 const x0=reserved.reduce((right,n)=>Math.max(right,n.x+n.width),0)+260
 const y0=first.y
 const positions=[[0,0],[1700,0],[0,1040],[475,1040],[950,1040],[1570,1040],[2514,1040],[1570,1560],[2514,1560]]
 for(let i=0;i<add.length;i++){
  const s=add[i]
  if(top(s.name))continue
  const frame=build(s,page,0,0);frame.x=x0+positions[i][0];frame.y=y0+positions[i][1]
  const oldMark=visible(top(s.name.startsWith('Phone')?'Phone / Songbook':'Desktop / Songbook'),'mark')
  const mark=visible(frame,'mark')
  if(mark&&oldMark){
   const logo=oldMark.clone();mark.parent.appendChild(logo);logo.x=mark.x;logo.y=mark.y
   mark.visible=false;mark.name='Default mark'
  }
 }
 // Full-height phone frames show the entire list, including the last track.
 for(const name of ['Phone / Songbook','Phone / Guest songbook']){
  const root=top(name),footer=visible(root,'FOOTER')
  if(footer&&footer.parent===root)footer.y=root.height-footer.height
 }
 const report=[]
 for(const s of screens){
  const f=top(s.name)
  if(!f)throw Error('Missing view '+s.name)
  const lanes=activeNodes(f,'lane')
  if(lanes.length){
   const keys=activeNodes(f,'keyCap')
   const desktop=s.name.startsWith('Desktop / ')
   const expected=s.name.endsWith('8K')?8:4
   if(lanes.length!==expected||activeNodes(f,'hitLine').length!==1||keys.length!==(desktop?expected:0))throw Error('Check controls in '+s.name)
   if(expected===8&&desktop&&keys.map(k=>k.children[0].characters).join('')!=='AWDS←↑→↓')throw Error('Keyboard mismatch')
  }
  if(s.name.includes('Solo 8K')||s.name.includes('Sign in')||s.name.includes('Guest songbook')||s.name==='Desktop / Songbook')report.push(s.name+'  '+f.id)
 }
 for(const s of screens){
  const root=top(s.name)
  const stale=activeNodes(root,'FOOTER')
  if(stale.length&&s.name.startsWith('Phone / ')&&stale[0].y+stale[0].height<root.height-2)throw Error('Check footer on '+s.name)
  if(s.name.endsWith('/ Sign in')&&!root.findOne(n=>n.type==='TEXT'&&n.characters==='Log in as guest'))throw Error('Check login')
  function checkLabel(n){
   if(!n.visible)return
   if(n.type==='TEXT'&&/sora\.wav|6K\b|6 keys|6-key/.test(n.characters))throw Error('Check label in '+s.name+' '+n.characters)
   if('children' in n)for(const child of n.children)checkLabel(child)
  }
  checkLabel(root)
 }
 const focus=top('Phone / Guest songbook')
 page.selection=[focus]
 figma.viewport.scrollAndZoomIntoView([focus])
 figma.showUI('<body style="font:14px/1.6 system-ui;color:#392940;background:#fff9ee;margin:16px"><b>Versi lama · '+screens.length+' screens</b><br>Verified desktop keys and touch lanes.<br>'+report.join('<br>')+'<p><button style="padding:6px 16px" onclick="parent.postMessage({pluginMessage:1},\'*\')">Done</button></p></body>',{width:340,height:334,title:'BeatForge'})
 figma.ui.onmessage=()=>figma.closePlugin()
 return
}
function build(o,parent,X,Y){
let [x,y,w,h]=o.b
if(w<=0||h<=0)return null
let n
if(o.text){
n=figma.createText();n.fontName=o.font;n.fontSize=o.size;n.characters=o.text;n.fills=paints(o.color)
n.letterSpacing={unit:'PIXELS',value:o.space}
if(n.width>w+2)n.fontSize=Math.max(5,o.size*w/n.width)
if(o.outline){n.strokes=paints(o.outline);n.strokeWeight=1.5;n.strokeAlign='OUTSIDE'}
y+=(h-n.height)/2
}else if(o.svg){
n=figma.createNodeFromSvg(o.svg);n.name=o.name
let factor=Math.min(w/n.width,h/n.height)
n.rescale(factor);x+=(w-n.width)/2;y+=(h-n.height)/2
}else{
n=figma.createFrame();n.name=o.name;n.resize(w,h);n.clipsContent=!!o.bg||o.name==='lane'
n.fills=o.bg?[{type:'IMAGE',scaleMode:'FILL',imageHash:figma.createImage(figma.base64Decode(o.bg)).hash}]:paints(o.fill)
n.cornerRadius=Math.min(o.rad||0,w/2,h/2)
if(o.stroke){n.strokes=paints(o.stroke[0]);n.strokeWeight=o.stroke[1];n.strokeAlign='INSIDE'}
if(o.shadow)n.effects=[{type:'DROP_SHADOW',color:{r:.45,g:.23,b:.19,a:.22},offset:{x:0,y:3},radius:0,visible:true,blendMode:'NORMAL'}]
for(let key of ['top','bottom']){
if(!o[key])continue
let ln=figma.createRectangle();n.appendChild(ln);ln.resize(w,1);ln.fills=paints(o[key]);ln.y=key==='top'?0:h-1;ln.x=0;ln.name='Divider'
}
if(o.name==='coils')for(let c of o.kids)for(let x1 of [0,w-12]){
let dot=figma.createEllipse();n.appendChild(dot);dot.resize(15,15);dot.x=x1;dot.y=c.b[1]-y;dot.fills=paints('rgb(147,105,92)');dot.name='Binding hole'
}
for(let c of o.kids||[])build(c,n,x,y)
}
parent.appendChild(n);n.x=x-X;n.y=y-Y;return n
}
const origin=figma.currentPage.children.reduce((right,node)=>Math.max(right,node.x+node.width+300),0)
let frames=[],origX=origin,origY=0
let nextY=origY,cols=0;for(let view of screens){
if(cols===4||view.name==="Phone / Songbook"||view.name==="Landscape / Solo 4K"){origX=origin;origY=nextY;cols=0}
let frame=build(view,figma.currentPage,0,0);frame.x=origX;frame.y=origY;frames.push(frame);origX+=frame.width+100;nextY=Math.max(nextY,origY+frame.height+140);cols++
}
sheet();figma.currentPage.selection=frames;figma.viewport.scrollAndZoomIntoView(frames.slice(0,2));figma.closePlugin('Created '+frames.length+' BeatForge frames')
})().catch(e=>{
 const detail=String(e)+' '+String(e.stack||'').slice(0,260)
 figma.showUI('<p style="font:16px system-ui">'+detail.replace(/</g,'&lt;')+'</p>',{width:470,height:216,title:'BeatForge review'})
})
