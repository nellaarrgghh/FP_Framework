const {Resvg}=require('@resvg/resvg-js'),fs=require('fs')
module.exports=name=>{
const icon=name==='circle-help'?'circle-question-mark':name
const svg=fs.readFileSync(require.resolve('lucide-static/icons/'+icon+'.svg'),'utf8').replaceAll('currentColor','#302339').replace('stroke-width="2"','stroke-width="2.2"')
const rgba=new Resvg(svg,{fitTo:{mode:'width',value:32}}).render().pixels
let paths=''
for(let y=0;y<32;y++)for(let x=0;x<32;){
if(rgba[(y*32+x)*4+3]<115){x++;continue}
let x0=x
while(x<32&&rgba[(y*32+x)*4+3]>=115)x++
paths+='M'+x0+' '+y+'H'+x+'v1H'+x0+'Z'
}
return '<svg class="icon '+name+'" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" shape-rendering="crispEdges"><path fill="currentColor" d="'+paths+'"/></svg>'
}
