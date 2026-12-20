const fs=require('fs'),root=(process.env.BF_MODULES||require('path').resolve(__dirname,'node_modules'))+'/',read=f=>fs.readFileSync(f,'utf8'),url=(f,mime)=>'data:'+mime+';base64,'+fs.readFileSync(f).toString('base64');
let fonts='';
for(const [family,file,weights] of [['Nunito','nunito',[600,700,800,900]],['Pixelify','pixelify-sans',[500,600,700]]]){
for(const weight of weights){let w=Math.abs(weight),s=weight<0?'italic':'normal';
fonts+='@font-face{font-family:'+family+';font-style:'+s+';font-weight:'+w+';src:url('+url(root+'@fontsource/'+file+'/files/'+file+'-latin-'+w+'-'+s+'.woff2','font/woff2')+')}\n'}}
// Use the compact layout on short landscape phones, including after rotation.
const css=['arcade','candy','songbook','pixel','pages'].map(k=>read('ui/'+k+'.css')).join('\n')
.replaceAll('@media(max-width:819px) and (orientation:portrait){','@media(max-width:819px) and (orientation:portrait),(max-width:1024px) and (max-height:540px) and (orientation:landscape){')
.replaceAll('@media(min-width:820px),(orientation:landscape){','@media(min-width:820px) and (min-height:541px),(min-width:1025px),(orientation:landscape) and (min-height:541px){')
let html=read('ui/screen.html').replace('CSS_UI',css).replace('LOGIC_JS',()=>['sprites','select','pages','play'].map(k=>read('ui/'+k+'.js')).join('\n')).replace(/@([a-z0-9-]+)@/g,(_,i)=>require('./icons.cjs')(i));
const imgs={};
fs.writeFileSync('BeatForge.html',html.replace('</html>',()=>'<pre hidden>'+['@fontsource/pixelify-sans','@fontsource/nunito','lucide-static'].map(f=>read(root+f+'/LICENSE')).join('\n')+'</pre></html>').replace('FONTS_CSS',()=>fonts).replace('ASSETS_JS',()=> 'const assets='+JSON.stringify(imgs)+';'))
