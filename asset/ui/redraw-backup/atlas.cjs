const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),{Resvg}=require('@resvg/resvg-js')
const ctx=vm.createContext({})
vm.runInContext(fs.readFileSync('ui/sprites.js','utf8'),ctx)
const shapes=vm.runInContext(`Object.fromEntries([...tones.flatMap((t,i)=>[['cat-'+i,cat(i)],['cat-book-'+i,cat(i,'',true)]]),...['star','heart','note','paw'].map((n,i)=>[n,badge(i)])])`,ctx)
for(const [,name] of fs.readFileSync('ui/screen.html','utf8').concat(fs.readFileSync('ui/select.js','utf8')).matchAll(/@([a-z0-9-]+)@/g)){
 shapes['icon-'+name]=require('./icons.cjs')(name)
}
fs.mkdirSync('sprites32',{recursive:true})
Object.assign(shapes,vm.runInContext("({'cat-nap':face(2,'','nap'),'cat-lost':face(1,'','lost'),'cat-cheer':face(0,'','cheer'),'icon-heart-empty':trinket('heart-empty')})",ctx))
const paint=new Set()
fs.mkdirSync('sprites32/covers',{recursive:true})
const coverSvgs=vm.runInContext('tones.map((_,i)=>scene(i))',ctx)
coverSvgs.forEach((svg,i)=>{
 const png=new Resvg(svg).render()
 assert.equal(png.width,64);assert.equal(png.height,32)
 fs.writeFileSync('sprites32/covers/'+i+'.svg',svg)
 fs.writeFileSync('sprites32/covers/'+i+'.png',png.asPng())
})
let parts=[]
for(const [name,svg] of Object.entries(shapes)){
 assert.match(svg,/viewBox="0 0 32 32"/)
 const rendered=new Resvg(svg).render()
 assert.equal(rendered.width,32);assert.equal(rendered.height,32)
 fs.writeFileSync('sprites32/'+name+'.png',rendered.asPng())
 fs.writeFileSync('sprites32/'+name+'.svg',svg)
 const i=parts.length
 parts.push('<g transform="translate('+32*(i%8)+' '+32*Math.floor(i/8)+')">'+svg.slice(svg.indexOf('>')+1,-6)+'</g>')
}
const sheet='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="'+Math.ceil(parts.length/8)*32+'" shape-rendering="crispEdges">'+parts.join('')+'</svg>'
fs.writeFileSync('sprites32/atlas.png',new Resvg(sheet).render().asPng())
fs.writeFileSync('sprites32/atlas.json',JSON.stringify({cell:32,columns:8,sprites:Object.keys(shapes)},null,2))
fs.writeFileSync('Sprite-sheet.png',new Resvg(sheet,{fitTo:{mode:'zoom',value:3},background:'#fff7ed'}).render().asPng())
for(const svg of [...Object.values(shapes),...coverSvgs]){
 assert.doesNotMatch(svg,/NaN|undefined|<image/)
 for(const m of svg.matchAll(/fill="([^"]+)"/g)){assert.match(m[1],/^#[0-9a-f]{6}$/i);paint.add(m[1])}
}
fs.writeFileSync('sprites32/palette.json',JSON.stringify([...paint],null,2))
const strip='<svg xmlns="http://www.w3.org/2000/svg" width="'+16*paint.size+'" height="24">'+[...paint].map((c,i)=>'<rect x="'+i*16+'" width="16" height="24" fill="'+c+'"/>').join('')+'</svg>'
fs.writeFileSync('sprites32/palette.png',new Resvg(strip).render().asPng())
const sleeves='<svg xmlns="http://www.w3.org/2000/svg" width="200" height="138" shape-rendering="crispEdges">'+coverSvgs.map((s,i)=>'<g transform="translate('+(2+66*(i%3))+' '+(2+34*Math.floor(i/3))+')">'+s.slice(s.indexOf('>')+1,-6)+'</g>').join('')+'</svg>'
fs.writeFileSync('Cover-sheet.png',new Resvg(sleeves,{fitTo:{mode:'zoom',value:6},background:'#fff9ed'}).render().asPng())
console.log('Verified',parts.length,'sprites at 32x32')
