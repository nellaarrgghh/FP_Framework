// Package native SVG artwork and the UI into the offline Figma importer.
const fs=require('fs'),vm=require('vm')
module.exports=frames=>{
 const ctx=vm.createContext({})
 vm.runInContext(fs.readFileSync('ui/sprites.js','utf8'),ctx)
 const art=vm.runInContext(`[
  tones.map((_,i)=>['Sleeve '+(i+1),scene(i)]),
  tones.map((_,i)=>['Portrait '+(i+1),face(i)]),
  tones.map((_,i)=>['Headphones '+(i+1),cat(i,'',true)]),
  [['Paused',face(2,'','nap')],['Game over',face(1,'','lost')],['Cheering',face(0,'','cheer')]],
  ['star','heart','note','paw'].map((n,i)=>[n,badge(i)])
 ]`,ctx)
 for(const name of ['menu','search','sliders-horizontal','x','music','clock-3','pencil','trophy','users','play','music-2','arrow-down-wide-narrow','settings-2','volume-x','volume-2'])art[4].push([name,require('./icons.cjs')(name).replace('currentColor','#302339')])
 const code='const screens='+JSON.stringify(frames)+';\nconst pixelArt='+JSON.stringify(art)+';\n'+fs.readFileSync('BeatForge-Figma/import.js','utf8')
 fs.writeFileSync('BeatForge-Figma/code.js',code)
}

