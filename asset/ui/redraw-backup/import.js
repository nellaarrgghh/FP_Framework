(async()=>{
const fonts=(await figma.listAvailableFontsAsync()).map(x=>x.fontName)
const used=new Map()
function fontFor(o){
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
// A second run on an existing songbook updates artwork in place. Keep old art
// hidden inside its original wrapper, including the linked component masters.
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
if(first){
 const plan=[],backs=[]
 for(let screen of screens){
  const roots=page.children.filter(n=>n.name===screen.name&&n.type==='FRAME')
  if(roots.length!==1)throw Error('Check frame count for '+screen.name)
  const root=roots[0],source=[],target=[]
  function scanSource(n){if(n.svg)source.push(n);else for(let c of n.kids||[])scanSource(c)}
  function scanTarget(n){
   if(n.type==='COMPONENT'||n.type==='INSTANCE'||(n.type==='FRAME'&&(['cover','poster','IMG','svg','Ear','candy'].includes(n.name)||n.name.startsWith('bun')||n.name.startsWith('icon ')))){
    target.push(n);return
   }
   if('children' in n)for(let c of n.children)scanTarget(c)
  }
  scanSource(screen);scanTarget(root)
  if(source.length!==target.length)throw Error('Check artwork in '+root.name+' ('+source.length+' vs '+target.length+')')
  for(let i=0;i<source.length;i++){
   const n=target[i],src=source[i]
   if(n.type==='INSTANCE'||n.name==='Ear'||n.children.some(c=>c.name===edition))continue
   if(n.name.split(' ')[0]!==src.name.split(' ')[0]&&!n.name.startsWith('Sprite / '))throw Error('Check '+root.name+' / '+n.name)
   plan.push({n,svg:n.name==='Sprite / Cheer cat'?pixelArt[3][2][1]:src.svg})
  }
  const bg=root.fills
  if(root.width===1600&&root.height===900&&bg.length===1&&bg[0].type==='IMAGE'&&['923bf960ab24d26ef48085cfff011ae08f7a1e54','ed5219d0adc9bf21855a7ffb8e23e711ea2595d6','60a93070a13ce3c7798c3256fd6d6ebd35178974'].includes(bg[0].imageHash))backs.push({root,screen})
 }
 const cache=new Map()
 for(const {n,svg} of plan){
  const old=n.children.slice()
  let art=cache.has(svg)?cache.get(svg).clone():figma.createNodeFromSvg(svg)
  cache.set(svg,art)
  art.name=edition;n.appendChild(art)
  art.rescale(Math.min(n.width/art.width,n.height/art.height))
  art.x=(n.width-art.width)/2;art.y=(n.height-art.height)/2
  art.constraints={horizontal:'SCALE',vertical:'SCALE'}
  for(let item of old)item.visible=false
 }
 const textures=new Map()
 for(const {root,screen} of backs){
  if(!textures.has(screen.bg))textures.set(screen.bg,figma.createImage(figma.base64Decode(screen.bg)).hash)
  root.fills=[{type:'IMAGE',scaleMode:'FILL',imageHash:textures.get(screen.bg)}]
 }
 sheet()
 figma.viewport.scrollAndZoomIntoView([first])
 figma.closePlugin('Updated '+plan.length+' illustrations across '+screens.length+' screens')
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
if(cols===4||view.name==="Phone / Songbook"){origX=origin;origY=nextY;cols=0}
let frame=build(view,figma.currentPage,0,0);frame.x=origX;frame.y=origY;frames.push(frame);origX+=frame.width+100;nextY=Math.max(nextY,origY+frame.height+140);cols++
}
sheet();figma.currentPage.selection=frames;figma.viewport.scrollAndZoomIntoView(frames.slice(0,2));figma.closePlugin('Created '+frames.length+' BeatForge frames')
})().catch(e=>figma.closePlugin(String(e)))
