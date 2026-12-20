// Original notebook sprites. All coordinates use whole 32px cells.
const ink='#2b2037', tones=['#ffbc88','#a0a5b9','#b9a0ed','#ffe38e','#8ed6b5','#fb946f','#a1c4f5','#ffb8c9','#dbc69d','#a6dfdf','#f3a2bb','#bcaff5']
const sticker=s=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s).replace(/'/g,'%27')
function grid(w=32,h=32){
 const cells=Array.from({length:h},()=>Array(w).fill(''))
 function fill(x,y,a,b,color){for(let j=y;j<y+b;j++)for(let k=x;k<x+a;k++)if(cells[j]&&k>=0&&k<w)cells[j][k]=color}
 function block(x,y,a,b,c){fill(x,y,a,b,ink);fill(x+1,y+1,a-2,b-2,c)}
 function svg(cls=''){
 let paths={}
 cells.forEach((row,y)=>{for(let x=0;x<w;){let color=row[x],i=x+1;while(i<w&&row[i]===color)i++;if(color)paths[color]=(paths[color]||'')+'M'+x+' '+y+'h'+(i-x)+'v1H'+x+'Z';x=i}})
 return '<svg xmlns="http://www.w3.org/2000/svg" class="'+cls+'" viewBox="0 0 '+w+' '+h+'" shape-rendering="crispEdges">'+Object.entries(paths).map(([c,p])=>'<path fill="'+c+'" d="'+p+'"/>').join('')+'</svg>'
 }
 return {fill,block,svg,cells}
}
function cat(i,cls='',full=false){
 const g=grid(),{fill:f,block:b}=g,t=tones[i],white='#fffdf6',pink='#ffa3ac',coat=i%4===1?t:white
 const y0=full?1:4
 function pair(x,y,w,h,c){f(x,y,w,h,c);f(32-x-w,y,w,h,c)}
 for(let j=0;j<23;j++){
 let edge=[4,3,3,3,3,3,3,3,3,2,2,1,1,1,1,1,1,2,3,4,6,9,12][j],y=y0+j
 if(j<6){pair(edge,y,4+j,1,ink);if(j)pair(edge+1,y,2+j,1,t);if(j>1)pair(5,y,j-1,1,pink);continue}
 f(edge,y,32-edge*2,1,ink)
 if(j<22)f(edge+1,y,30-edge*2,1,coat)
 if(j===6)f(10,y,12,1,ink)
 if(j<14){f(edge+1,y,14-edge-(j-6),1,t);f(17+j-6,y,14-edge-(j-6),1,i%4===3?white:t)}
 }
 f(11,y0+5,10,1,ink);f(11,y0+6,10,1,coat)
 pair(4,y0+19,2,1,ink);pair(6,y0+20,3,1,ink);pair(9,y0+21,3,1,ink)
 pair(0,y0+14,5,1,ink);pair(1,y0+17,4,1,ink)
 if(i%3===2){pair(8,y0+13,4,1,ink);pair(8,y0+14,1,1,ink);pair(11,y0+14,1,1,ink)}
 else pair(9,y0+12,2,3,ink)
 pair(6,y0+15,3,1,pink);f(15,y0+14,2,2,'#ec8285')
 if(i%4===1)pair(12,y0+7,2,3,'#70637c')
 if(full){
 if(i%3===1){
 for(let x of [6,18]){f(x,12,8,1,ink);f(x,17,8,1,ink);f(x,13,1,4,ink);f(x+7,13,1,4,ink)}
 f(14,14,4,1,ink);b(22,4,6,4,'#cfb2fc');b(21,5,3,5,'#cfb2fc');b(18,8,6,4,'#cfb2fc')
 }else{
 f(9,4,14,4,ink);f(9,5,14,2,'#8eeedb')
 for(let j=0;j<6;j++)pair(8-j,5+j,3,4,ink)
 for(let j=0;j<6;j++)pair(9-j,6+j,2,2,'#8eeedb')
 for(let x of [0,26]){b(x,11,6,9,'#72dacd');f(x+2,13,2,3,'#c4fff0')}
 }
 for(let k=0;k<2;k++){let x=2+13*k;b(x,23,15,7,'#fff5df');f(x+2,26,10,1,'#deb9a5');f(x+1,28,13,1,'#638acc');b(6+14*k,20,6,5,white)}
 f(15,29,2,2,ink)
 }
 return g.svg(cls)
}
function face(i,cls=''){return cat(i,cls)}
function badge(id,cls=''){
 const {fill:f,block:b,svg}=grid(),gold='#ffde70',pink='#ff9db5'
 if(id===0){
 const a=[15,15,14,14,13,12,10,9,8,7,6,5,4,4,3]
 for(let j=0;j<30;j++){let w=a[Math.abs(14.5-j)-.5];f(16-w,j+1,2*w,1,ink)}
 for(let j=2;j<28;j++){let w=a[Math.abs(14.5-j)+1.5]-2;f(16-w,j+1,2*w,1,gold)}
 f(13,13,3,4,'#ffffff')
 }
 if(id===1){
 for(let j=0;j<24;j++){let e=Math.max(2,j-8,6-j);f(e,4+j,32-2*e,1,ink);if(j>1&&j<21)f(e+2,4+j,28-2*e,1,pink)}
 for(let j=0;j<5;j++){f(11+j,4+j,10-2*j,2,ink);if(j<3)f(13+j,4+j,6-2*j,1,'')}
 f(7,9,4,3,'#ffffff')
 }
 if(id===2){b(10,6,18,7,'#cfacff');b(10,8,5,16,'#cfacff');b(23,8,5,14,'#cfacff');b(3,19,12,9,'#cfacff');b(16,17,12,9,'#cfacff')}
 if(id===3){
 function pad(x,y,w,h){f(x+1,y,w-2,h,ink);f(x,y+1,w,h-2,ink);f(x+2,y+2,w-4,h-4,pink)}
 for(let [x,y] of [[1,11],[8,3],[17,3],[24,11]])pad(x,y,7,8)
 pad(7,19,18,10);pad(11,14,10,10);f(9,21,14,5,pink)
 }
 return svg(cls)
}
function scene(i){
 const {fill:f,svg}=grid(64,32)
 f(0,0,64,32,['#aee5ff','#ffd7bc','#e7d4ff','#ffedb0','#c1f7db','#ffd0dd'][i%6])
 const rainbow=['#ff9aa9','#ffc48b','#ffec8a','#a1e7ab','#8ec6ff','#cbb3fc']
 for(let y=0;y<26;y++)for(let x=0;x<64;x++){let r=Math.hypot(x-32,y-26);if(r>=12&&r<24)f(x,y,1,1,rainbow[Math.floor((24-r-.001)/2)]||'#cbb3fc')}
 for(let [x,y] of [[-3,9],[50,12],[5,18],[47,5]]){f(x,y,15,3,'#fffef6');f(x+3,y-2,8,2,'#fffef6');f(x+6,y-3,4,1,'#fffef6')}
 for(let x=0;x<64;x++){let y=24+Math.round(Math.sin(x*.38));f(x,y,1,9,'#a0dfa7');f(x,y+3,1,8,'#d1efaa')}
 for(let [x,y] of [[3,26],[11,28],[52,26],[59,29],[14,6],[47,16],[5,15]]){f(x,y-1,1,3,'#ffffff');f(x-1,y,3,1,'#ffffff');f(x,y,1,1,'#ffbc63')}
 return svg('backdrop').replace('</svg>','<g transform="translate(16 0)">'+cat(i,'',true).split('crispEdges">')[1].replace('</svg>','</g></svg>'))
}

// Black cat used in the classic Figma page's header.
function brandCat(){
 const g=grid(),palette={'#':'#000000',P:'#f29cd9',p:'#e271b8',y:'#e0c128',n:'#363427'}
 const silhouette=[
 '.......##...............##',
 '......####.............####',
 '.....###P##...........##P###',
 '.....##PPP##.........##PPP##',
 '.....##Ppp###.......###ppP##',
 '.....##pPp#############pPp##',
 ...Array(5).fill('.....#######################'),
 '.....######yyy#####yyy######',
 '....######yy##y###y##yy######',
 '....######yy##y###y##yy######',
 '...#######yy##y###y##yy#######',
 '...########yyy#####yyy########',
 '...###########################',
 '...############nnn############',
 '...###########################',
 '....##########################',
 '....#########################',
 '.....#######################',
 '......#####################',
 '........#################',
 '......####################',
 '.......###################',
 '........#################',
 '.........###.........###'
 ]
 silhouette.forEach((r,y)=>[...r].forEach((c,x)=>{if(palette[c])g.fill(x,y+2,1,1,palette[c])}))
 return g.svg('bun')
}
