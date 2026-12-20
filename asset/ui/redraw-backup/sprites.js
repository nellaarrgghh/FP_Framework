// BeatForge • each actor is drawn on one 32-square grid, including props.
// Letters index the common ramps. The last three slots change with the coat.
const ink='#503248', tones=[
 ['#ffbf78','#ea865e','#ffe19c'],['#9da3ce','#7674a4','#cdd8f2'],
 ['#c4a2ed','#9578cb','#e9d3ff'],['#ffdb71','#f0a34f','#fff4ae'],
 ['#91e0be','#53b9a8','#d2f6d8'],['#f68774','#c5535b','#ffbd88'],
 ['#98c6fc','#718fdf','#cbeaff'],['#ffb5c9','#e67799','#ffe3df'],
 ['#dcac87','#af7662','#ffdeb0'],['#8ad8e4','#578ec2','#c5f6ef'],
 ['#9387d1','#645999','#c9bcfc'],['#eda8e4','#b376c3','#ffd2ec']]
const swatch={k:ink,d:'#845172',u:'#b77993',w:'#fff9e9',s:'#f0cdd2',c:'#ffe5cf',W:'#ffffff',
 p:'#ff9aaf',P:'#ef6086',r:'#c04c69',f:'#ffd2cf',g:'#ffe075',G:'#ec9852',y:'#fff6b3',
 m:'#81e6cf',M:'#3eaaa9',t:'#cbffe7',b:'#88c9fa',B:'#5b84c4',a:'#d3f3ff',
 l:'#c4a6fa',L:'#8874c5',v:'#efe0ff',n:'#554675',N:'#372d56',h:'#8cd887',H:'#4fa889',j:'#dbf694'}
const sticker=s=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s).replace(/'/g,'%27')
function grid(w=32,h=32,i=0){
 const cells=Array.from({length:h},()=>Array(w).fill(''))
 const [o,q,e]=tones[i],pal=Object.assign({o,q,e},swatch)
 function fill(x,y,a,b,c){
   for(let j=Math.max(y,0);j<Math.min(h,y+b);j++)for(let k=Math.max(x,0);k<Math.min(w,x+a);k++)cells[j][k]=pal[c]||c
 }
 const dot=(x,y,c)=>fill(x,y,1,1,c)
 function stamp(x,y,rows,flip=false){
   rows.split('/').forEach((row,j)=>{for(let z=0;z<row.length;z++)if(row[z]!=='.')dot(x+(flip?row.length-1-z:z),y+j,row[z])})
 }
 function svg(cls=''){
   const paths={}
   cells.forEach((row,y)=>{for(let x=0;x<w;){let color=row[x],end=x+1;while(end<w&&row[end]===color)end++
    if(color)paths[color]=(paths[color]||'')+'M'+x+' '+y+'h'+(end-x)+'v1H'+x+'Z';x=end}})
   return '<svg xmlns="http://www.w3.org/2000/svg" class="'+cls+'" viewBox="0 0 '+w+' '+h+'" shape-rendering="crispEdges">'+Object.entries(paths).map(([c,p])=>'<path fill="'+c+'" d="'+p+'"/>').join('')+'</svg>'
 }
 return {fill,dot,stamp,svg,cells,pal}
}
function kitten(i,full=false,mood=''){
 const g=grid(32,32,i),{fill:f,dot,stamp:s}=g
 const both=(x,y,w,h,c)=>{f(x,y,w,h,c);f(32-x-w,y,w,h,c)}
 const pair=(x,y,a)=>{s(x,y,a);s(32-x-a.split('/')[0].length,y,a,true)}
 // Puffy cheeks and a little double tuft. The outer contour is a 4-connected edge.
 const shape=[9,6,5,4,4,3,3,2,2,2,2,2,3,3,4,6,9]
 const fur=Array.from({length:32},()=>Array(32).fill(''))
 const solid=[1,5,8,10].includes(i)
 for(let y=3;y<=24;y++)for(let x=2;x<=29;x++){
   const a=Math.min(x,31-x), ear=y<13&&a>=Math.max(4,8-y)&&a<=y+3
   if(!ear&&!(y>=8&&a>=shape[y-8]))continue
   let col=solid?'o':'w'
   if(y<15&&a<=12-Math.max(0,y-9)+(x<16?1:0))col='o'
   if(i===0||i===8||i===3){
    if(x>19&&y<14&&y>=6&&x-y>=12)col=i===0?'n':i===3?'w':'q'
    if(x<12&&y===14&&x>5&&x<9)col='o'
   }
   if([4,6,9].includes(i)&&x<13&&y<=12)col='w'
   if(i===2&&x>19&&y>10&&y<19&&x<27)col='o'
   if([1,8].includes(i)&&y>=15&&Math.abs(x-15.5)<Math.min(9,y-13))col='w'
   if(i===10&&y>18&&x>9&&x<22)col='e'
   fur[y][x]=col
 }
 for(let y=2;y<26;y++)for(let x=1;x<31;x++){
   let c=fur[y][x]
   if(!c){if(fur[y+1][x]||fur[y-1][x]||fur[y][x+1]||fur[y][x-1])dot(x,y,'k');continue}
   if(!fur[y+1][x]||(!fur[y][x+1]&&y>=10)||(!fur[y+2]?.[x]&&y>20&&x>12))c=c==='w'?'s':c==='n'?'N':'q'
   else if(y>6&&!fur[y-1][x]&&x<22)c=c==='o'?'e':'W'
   dot(x,y,c)
 }
 pair(5,5,'.d../.pf./.ppf/pppp/rpp./r...')
 if(solid){both(11,9,2,2,'q');f(15,8,2,4,'q');both(3,16,3,1,'q');both(4,18,2,1,'q')}
 else if([0,2,3,7,11].includes(i)){s(7,10,'qo../.qqo');if(i===7)s(19,10,'..oq/.qq.')}
 if(i===6||i===9)s(5,10,'..ww./.www./wwww./wwwss/.ws..')
 // Soft muzzle, round glassy eyes and two short whiskers on each cheek.
 pair(5,18,'.ppp./ppfpp/.ppp.')
 if(!full){both(0,17,4,1,'k');both(1,21,4,1,'k')}else{both(3,20,4,1,'k');both(5,21,2,1,'k')}
 if(mood==='lost'){
   pair(7,14,'...k/.kk./k.../kkkk/.aa./.bb./.Wa./.ab.')
   s(14,19,'.kk./k..k')
 }else{
   const shut=[2,5,11].includes(i)||mood==='nap'
   const eye=shut?'..kk./.k..k/k...k':'.kk./kWkk/kkkk/kddk/.kk.'
   if(mood==='nap')pair(8,15,'k..k/.kk.')
   else if(i===4||i===7||mood==='cheer'){s(8,14,eye);s(20,15,'kk../..kk/kk..')}
   else pair(8,shut?15:14,eye)
   if([3,5,7,11].includes(i)||mood==='cheer')s(13,18,'k.kk.k/.kkkk./.kPPk./..kk..')
   else s(13,18,'k.kk.k/.k..k.')
 }
 if(full){
   // Mint studio cans, brass fittings, padded ear cups.
   f(10,2,12,1,'k');f(10,3,12,2,'m');f(10,3,8,1,'t');f(10,5,12,1,'k')
   pair(3,3,'.....kkk/....kttm/...ktmmk/..ktmmk./.ktmmk../.kmmk.../ktmMk.../kmMMk.../kggGk...')
   if(i===0)s(20,6,'..kk../.kwwk./kwggwk/kwGGwk/.kwwk./..kk..')
   if(i===7||i===11)s(18,5,'.kk...kk./kppkkkppk/kpPkfkPpk/.kkkPkkk.')
   if(i===6||i===10)s(19,6,'..k../.kyk./kyggk/.kgk./..k..')
   if(i===2||i===4)s(10,0,'..kk...kk./.kjhk.khjk/..kHkhHkk./...kkk....')
   pair(0,12,'..kkkk/.ktmmk/ktmmMk/kmwwMk/kmwwMk/kmmMMk/kMMMMk/.kLLLk/..kkk.')
 }else{
   // A different silhouette for each song, including at 1×.
   const clip=[
    [19,5,'..kkk../.kwwwk./kkwgwkk/kWgGgwk/kwwgwwk/.kwkwk./..k.k..'],
    [7,0,'...kkkkkk.... /..kbWWbbBkk../.kbbbbbbbBBk./.knnnggnnnnk./.kNNgygNNNNk./..kkkkkkkkkkk/...knnnnnnnnk/....kkkkkkkk. '.split(' ').join('')],
    [18,3,'.kk.....kk./kvlk...klvk/klllk.klLlk/.kllkkkLlk./.kLvkgkvLk./kvlkkkklllk/.kk....kkk.'],
    [10,0,'.k...k...k./kyk.kyk.kyk/kggkgggkggk/.kgGgPgGgk./.kyggggggk./.kGGGGGGGk./..kkkkkkk..'],
    [11,0,'.kk........kk/ktmk......kmk/kmmmk....kmMk/.kMMmk..kmMk./..kkkMkkMkk../.....kHk...../.....kHk...../.....kHk.....'],
    [20,3,'....kkkk/...kygk./..kyGk../.kyggkk./kkGGgk../..kGk.../.kgk..../.kk.....'],
    [19,4,'...kk.../...kyk../.kkggkk./kygggGgk/.kggGGk./..kgGk../.kgkkGk./.kk..kk.'],
    [17,4,'.kkk...kkk./kffpk.kpfpk/kfppkkkppPk/kpPpkykpPPk/kppPkkkPppk/.kkk...kkk.'],
    [9,2,'...kkkkk.../..kgggggk../.kGGggggGk./kGGGGGGGGGk/.kkkkkkkkk.'],
    [19,3,'..kk...kk./.kmmk.kmmk/ktmmkkmMMk/kMMkmMkMMk/.kkkmmkkk./...kMMk.../...kMMk.../....kk....'],
    [19,2,'...kkk../..kygk../.kygk.../kyggk.../kgggkk.k/kgGGggkk/.kGGGGk./..kkkk..'],
    [18,3,'..kk.kk../.kppkppk./.kpfppPk./..kpPPk../...kPk.../....k....']
   ][i];s(...clip)
 }
 const scarf=['m','b','l','p','g','b','l','m','p','g','p','l'][i]
 if(full){
  // Open book, alternating pages, spine, ribbon and kitten paws.
  s(1,24,'.kkkkkkkkkkkk....kkkkkkkkkkkk./kwwwwwwwwwwwwkkkkwwwwwwwwwwwwk/kwccccccccccwwkkwwccccccccccwk/kwuuuuuwuuuwcwddwcwuuuwuuuuuwk/ksccccccccccssddssccccccccccsk/kBBBBBBBBBBBBBkkBBBBBBBBBBBBBk/.kkkkkkkkkkkkkkkkkkkkkkkkkkkk.')
  f(22,28,2,3,'P');dot(22,31,'r')
  if([1,6,9].includes(i)){
    f(0,24,32,8,'');s(3,24,'.kkkkkkkkkkkkkkkkkkkkkkkk./kbyyyyyyyyyyyyyyyyyyyyyyBk/kbgGGGGGGGGGGGGGGGGGGGGGBk/kbwwwwwwwknnnnnnwwwwwwwwBk/kbwbwbwbwknppppnwbwbwbwwBk/kBBBBBBBBBBBBBBBBBBBBBBBBk/.kkkkkkkkkkkkkkkkkkkkkkkk.')
    s(13,26,'kkkkkk/kwwwwk/kpkppk/kkkkkk')
  }else if([3,5,8,11].includes(i)){
    f(0,24,32,8,'');f(2,24,28,7,'k');f(3,25,26,5,'l')
    for(let x=4;x<28;x+=3){f(x,26,2,4,'w');if(x!==10&&x!==22)f(x+1,26,2,2,'n')}
    f(3,25,26,1,'p')
  }else if([4,7].includes(i)){
    f(0,24,32,8,'');f(4,25,24,5,'k');f(5,26,22,3,'c');f(6,28,20,1,'G')
    s(11,22,'..k....k../..Pk..Pk../.kkkkkkkk./.kwwwwwsk./.kpffppPk./.kpPPPkPk./.kwkwkwsk./.kskksksk./..kkkkkk..')
  }
  pair(5,22,'..kkkk./.kwwwwk/kwuwuwk/.kccck./..kkk..')
  const cups=[['m','M','t'],['b','B','a'],['p','P','f'],['l','L','v']][i%4]
  for(let y=2;y<21;y++)for(let x=0;x<32;x++){let z=[g.pal.m,g.pal.M,g.pal.t].indexOf(g.cells[y][x]);if(z>=0)dot(x,y,cups[z])}
 }else{
  f(9,24,14,4,'k');f(10,25,12,2,scarf)
  s(13,25,'.kkkk./kyyggk/kggGGk/.kGkk./..kk..')
  pair(5,23,'..kkkk./.kwwwwk/kwuwuwk/kccccsk/.ksssk./..kkk..')
 }
 return g
}
function cat(i,cls='',full=false){return kitten(i,full).svg(cls)}
function face(i,cls='',mood=''){return kitten(i,false,mood).svg(cls)}


// A pair of 32px scenery tiles and one 32px cat share the same pixel pitch.
function scene(i){
 const g=grid(64,32,i),{fill:f,dot,stamp:s}=g
 const sky=[
 ['#85cbf8','#abe5ff','#dcf7ff'],['#978ad9','#ffb8c6','#ffdeaa'],
 ['#c19de5','#ebc9ff','#ffdee9'],['#78cbea','#b7eeff','#fff6c4'],
 ['#82d5e9','#b2f5ee','#fff7cb'],['#df7586','#ff977d','#ffe0a4'],
 ['#515698','#887ed1','#dcb9fc'],['#ffb1c0','#ffd7ce','#fff3cb'],
 ['#8c91cd','#c5abe9','#ffcec7'],['#528aca','#87c9fb','#fbe4ce'],
 ['#434777','#746ab9','#f5a6c3'],['#6763a3','#9f83ce','#ffb5ce']][i]
 const night=[6,10,11].includes(i)
 f(0,0,64,32,sky[0]);f(0,8,64,10,sky[1]);f(0,18,64,14,sky[2])
 for(const [x,y,w,c] of [[8,7,11,1],[4,8,9,0],[46,8,10,0],[0,17,7,2],[9,18,13,1],[51,17,9,2],[3,6,3,1]])f(x,y,w,1,sky[c])
 function rainbow(cx,cy){
  const arc=night?['B','L','l','p','g']:['p','#ffbd88','y','m','b','l']
  for(let y=0;y<cy;y++)for(let x=0;x<64;x++){
   let j=Math.floor((26-Math.hypot(x-cx,y-cy))/2)
   if(arc[j])dot(x,y,arc[j])
  }
 }
 function glint(x,y){s(x,y,'.W./WyW/.W.')}
 function cloud(x,y){s(x,y,'.....WWW......./....WWWWW.WW.../..WWWWWWWWWWW../.WWWWWWWWWWWWW./WWWWWWWWWWWWWWW/.aaaaaaaaaaaaa.')}
 function bloom(x,y,c){s(x,y,'.ff./fggf/fGGf/.ff.'.replaceAll('f',c));s(x,y+4,'..H../h.Hh./.HH..')}
 function lawn(){
  for(let x=0;x<64;x++){
   const y=Math.round(22+2*Math.sin(x*.28-1.5))
   f(x,y,1,12,'H');f(x,y+1,1,11,'h');f(x,Math.round(27+1.5*Math.sin(x*.38)),1,7,'j')
  }
  for(let x of [0,7,13,49,55,61])s(x,24+x%3,'h.h/.H.')
  for(const [x,y,c] of [[2,22,'w'],[10,26,'p'],[14,21,'y'],[47,24,'p'],[54,22,'w'],[60,27,'y']])bloom(x,y,c)
  for(let x of [0,6,15,49,57]){dot(x,30,'h');dot(x+1,29,'w')}
 }
 function city(){
  for(let x=-2;x<64;x+=5){
   const y=13+((x+4)*11%7)
   f(x,y,5,26-y,x%2?'L':'B');f(x+1,y-1,2,1,'L')
   for(let k=y+2;k<24;k+=3){f(x+1,k,1,1,'y');f(x+3,k,1,1,(k+x)%2?'p':'a')}
  }
 }
 if([0,2,4,7,10].includes(i))rainbow(32,27)
 if(!night){cloud(-5,8);cloud(46,5);cloud(53,13);cloud(6,15)}
 else{
  s(49,4,'..yyy../.yyg.../yyg..../yyg..../yggg..y/.ygggy./..yyy..')
  for(let [x,y] of [[1,7],[4,17],[6,3],[12,5],[17,1],[52,13],[56,1],[58,9],[62,6],[61,17]])dot(x,y,'w')
 }
 if([1,9].includes(i)){
  city();f(0,24,64,8,'n');f(0,24,64,1,'k')
  for(let x of [-1,11,45,57])s(x,16,'.kkkkkkkkkkk/kvvvvvvvvvvv/kwwwwwwwwwww/kwBBkwBBkwBB/kwbakwbakwba/kwwwwwwwwwww/kPPPPPPPPPPP/ksssssssssss')
  for(let x of [4,13,49,58]){f(x,25,2,7,'L');f(x,26,2,1,'g')}
 }else if(i===4){
  f(0,18,64,6,'M');f(0,19,64,5,'b');f(0,22,64,5,'m');f(0,26,64,6,'y')
  for(let x of [0,8,13,49,57]){f(x,20+x%4,4,1,'W');f(x,26+x%2,6,1,'w')}
  s(50,11,'...k..../..wkP.../.wwkwp../wwwkwwp./wwwkwwwp/..kk..../kkkkkkkk/.PGGGP..')
  s(4,25,'..P.../..p.../PppppP/.pgp../.p.p../P...P.')
 }else if(i===3||i===5){
  f(0,19,64,13,'h');f(0,22,64,9,'n');f(0,23,64,7,'L');f(0,29,64,1,'w')
  for(let x=-2;x<64;x+=8)f(x,26,5,1,'g')
  for(let x of [3,51]){
   f(x,9,1,14,'k')
   for(let u=0;u<5;u++)for(let v=0;v<3;v++)f(x+1+2*u,9+2*v,2,2,(u+v)%2?'w':'n')
  }
 }else if(i===6||i===10){
  if(i===6)s(2,8,'.....gggg..../...ggyyyyg.../..gyyyyygg..w/..yyyygggwwW./..ggggwwWgg../..gwwWgggGG../wwWgggGGGG.../..GGGGGGG..../....GGG......')
  for(let x of [-6,3,11,43,55]){s(x,20+x%3,'.....vvv......./....vvvvl.ll.../..vvvvvvvllll../.vvvvvvvvlllll./vvvvvvvvvllllll/.lllllllllllll.');f(x,27,16,5,'L')}
  for(let x of [4,11,50,57])glint(x,24+x%4)
 }else if(i===8||i===11){
  city();f(0,25,64,7,'n')
  for(let x=1;x<64;x+=3){let ht=2+x*11%9;f(x,31-ht,2,ht,x%2?'m':'p');dot(x,30-ht,'y')}
 }else{
  lawn()
  if(i===7||i===2){
   for(let x of [1,58]){f(x,11,3,15,'u');f(x,13,1,13,'d')
    for(let [a,b] of [[-5,6],[-6,11],[-1,9],[-3,3]])s(x+a,b,'..ffffp../.ffWfffp./fffffpfpp/ppffppppP/.pPPpPP..')
   }
  }
 }
 for(let [x,y] of [[3,15],[13,4],[45,2],[59,17]])glint(x,y)
 // A musical cue and a few specular flecks link each sleeve to the band.
 for(let [x,y] of [[10,10],[48,12]]){
   if(i!==4&&i!==6)s(x,y,'..kk./..kpk/..kP./.kk../kpk../.k...'.replaceAll('p',x===10?'p':'g'))
 }
 const actor=kitten(i,true)
 actor.cells.forEach((r,y)=>r.forEach((c,x)=>{if(c)dot(x+16,y,c)}))
 return g.svg('backdrop')
}

// Buttons share a two-cell plum edge so glyphs stay legible down to 16 CSS px.
function trinket(name,cls=''){
 const g=grid(),{fill:f,dot,stamp:s}=g
 function rim(size=2){
  for(let n=0;n<size;n++){
   const prev=g.cells.map(row=>row.slice())
   for(let y=0;y<32;y++)for(let x=0;x<32;x++)
    if(!prev[y][x]&&(prev[y][x+1]||prev[y][x-1]||prev[y-1]?.[x]||prev[y+1]?.[x]))dot(x,y,'k')
  }
 }
 function oval(x,y,a,b,c){
  for(let j=-b;j<=b;j++){let dx=Math.round(a*Math.sqrt(1-j*j/((b+.25)*(b+.25))));f(x-dx,y+j,dx*2+1,1,c)}
 }
 function bar(x,y,w,h,c){f(x+2,y,w-4,h,c);f(x,y+2,w,h-4,c);f(x+1,y+1,w-2,h-2,c)}
 function rows(y,spans,c){spans.forEach((a,j)=>f(16-a,y+j,a*2,1,c))}
 function plus(x,y,h,c){f(x-1,y-h,2,2*h,c);f(x-h,y-1,2*h,2,c)}
 switch(name){
 case 'heart-empty':case 'heart':
  bar(4,6,11,11,'p');bar(17,6,11,11,'p')
  rows(10,[12,12,12,12,12,12,11,10,9,8,7,6,5,4,3,2,1],'P')
  rows(10,[12,12,12,12,11,11,10,9,8,7,6,5,4,3],'p')
  s(7,8,'..WWW/.WWWW/WWW../WW.../WW...');f(20,8,4,2,'f');if(name==='heart-empty')for(let row of g.cells)for(let x=0;x<32;x++){if(row[x])row[x]=row[x]===g.pal.P?'#f0cdd2':'#ffffff'}break
 case 'star':
  rows(3,[1,2,3,3,4,4,5,5,11,13,13,12,11,10,9,8,8,8,8,9,9,9,9,9,9],'G')
  rows(3,[1,2,3,3,4,4,5,5,11,13,12,11,10,9,8,8,8,8,8,8,8,8,8],'g')
  for(let j=0;j<6;j++)f(16-j*2,23+j,4*j,1,'')
  f(14,8,3,4,'y');f(7,12,7,2,'W');f(11,15,2,4,'k');f(19,15,2,4,'k');f(14,19,4,1,'k');break
 case 'paw':
  for(const [x,y] of [[5,14],[12,7],[20,7],[27,14]]){oval(x,y,2,3,'p');f(x-1,y-2,2,2,'w')}
  oval(16,21,6,6,'p');oval(12,24,4,3,'p');oval(20,24,4,3,'p');f(12,19,3,2,'f');break
 case 'music':case 'note':case 'music-2':
  if(name==='music'){
   f(16,4,4,20,'l');for(let j=0;j<6;j++)f(19+j,4+j,2,5,'l')
   oval(12,23,7,4,'l');f(9,21,5,2,'v')
  }else{
   for(let x=10;x<28;x++)f(x,7-Math.floor((x-10)/5),1,5,'l')
   for(const [x,y] of [[10,24],[24,20]]){f(x,x===10?7:4,4,17,'l');oval(x-2,y,5,4,'l');f(x-5,y-2,4,2,'v')}
  }break
 case 'menu':
  for(const y of [5,14,23]){f(4,y,24,4,'n');f(5,y,5,4,'p')}break
 case 'search':
  for(let a=0;a<10;a++)f(17+a,17+a,4,4,'p')
  oval(12,12,9,9,'b');oval(12,12,7,7,'a');s(6,6,'...WW/..WWW/.WWW./WWW../WW...');break
 case 'settings-2':case 'sliders-horizontal':
  for(const [x,y] of [[9,9],[22,22]]){f(4,y-1,24,3,'n');bar(x-4,y-4,9,9,x===9?'p':'m');f(x-2,y-2,3,3,'w')}break
 case 'x':
  for(let j=5;j<24;j++){f(j,j,4,4,'p');f(28-j,j,4,4,'p')}break
 case 'clock-3':case 'circle-help':
  oval(16,16,12,12,'b');oval(16,15,10,10,'w')
  if(name==='clock-3'){f(14,7,3,11,'k');f(16,15,7,3,'k')}
  else {bar(11,8,10,8,'k');f(10,12,7,5,'w');f(14,14,4,5,'k');f(14,21,4,3,'k')}break
 case 'pencil':
  for(let j=0;j<18;j++){f(21-j,4+j,7,7,j<4?'p':j<6?'m':'g');f(21-j,4+j,2,2,'w')}
  f(4,25,3,3,'n');break
 case 'trophy':
  bar(3,6,26,10,'G');bar(5,8,22,6,'');f(14,17,4,9,'G');bar(9,24,14,4,'g')
  rows(4,[8,8,8,8,8,8,8,8,8,8,7,7,6,5,4,3],'g');f(9,5,14,2,'y')
  f(10,7,2,6,'W');plus(17,12,3,'G');break
 case 'users':
  for(let [x,y,c] of [[19,11,'l'],[8,16,'m']]){
   bar(x-5,y-4,12,11,c);f(x-5,y-8,3,7,c);f(x+4,y-8,3,7,c)
   f(x-2,y,2,3,'k');f(x+3,y,2,3,'k')
   bar(x-5,y+6,13,5,c)
  }break
 case 'play':
  for(let j=0;j<22;j++)f(8,5+j,3+Math.floor((10.5-Math.abs(j-10.5))*1.6),1,'m')
  f(10,10,2,9,'t');break
 case 'arrow-down-wide-narrow':
  f(7,5,3,20,'n');for(let j=0;j<5;j++)f(3+j,21+j,11-2*j,1,'n')
  for(let j=0;j<3;j++)f(16,6+7*j,12-3*j,3,'n');break
 case 'volume-2':case 'volume-x':
  f(3,12,8,8,'b');for(let j=0;j<7;j++)f(9+j,12-j,1,8+2*j,'b')
  if(name==='volume-x'){for(let j=0;j<7;j++){f(20+j,12+j,2,2,'P');f(20+j,18-j,2,2,'P')}}
  else{f(20,13,2,6,'k');f(26,11,2,10,'k');f(24,9,2,3,'k');f(24,20,2,3,'k')}break
 default:throw Error('Missing sprite '+name)
 }
 rim(name==='volume-2'?1:2)
 return g.svg(cls)
}
function badge(i,cls=''){return trinket(['star','heart','note','paw'][i],cls)}
