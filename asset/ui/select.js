const $=id=>document.getElementById(id), labels=['Easy','Medium','Hard'],colors=['#aff2c1','#aee4ff','#ffbecd'];
const library=[
['Last Train Home','Tomo + Rei',128,'3:14',5,1,'City pop','ren',1,0,'A'],
['Metamorphosis','VIOLET',196,'2:48',9,2,'Trance','aya',1,1,'S'],
['Sweet Escape','DAYDREAM',154,'2:29',6,7,'Future bass','lulu',0,0,'–'],
['Turbo Paws!','Kiko',156,'2:15',8,3,'Happy hardcore','ren',1,1,'A'],
['Solar Bloom','Mika Aoi',174,'1:52',7,0,'Liquid drum & bass','nori',1,1,'SS'],
['Sea Glass','Nami',112,'3:32',4,4,'Lo-fi house','sora',0,1,'S'],
['REDLINE','Overdrive',182,'2:06',10,5,'Speedcore','aya',1,0,'B'],
['Low Gravity','NOVA',96,'3:22',3,6,'Ambient pop','nori',0,0,'A'],
['Phase Shift','re:coil',162,'2:57',8,8,'Techno','tomo',1,1,'S'],
['Last Train Home (Reprise)','Tomo + Rei',144,'2:13',7,1,'Synth pop','aya',1,1,'–'],
['Solar Bloom (Night Mix)','Mika Aoi',162,'3:05',8,0,'Drum & bass','kiko',0,1,'S'],
['After Hours','Nami',138,'2:55',6,4,'House','nori',1,0,'B']
].map(([title,artist,bpm,time,lv,art,genre,by,rank,band,grade],id)=>({id,title,artist,bpm,time,art:[1,2,7,3,0,4,5,6,8,9,10,11][id],genre,by,rank,band,source:id%3===0?'YouTube':'Upload',lv:[Math.max(1,lv-4),lv,lv+5],grades:[grade=='–'?'–':lv<7?'SS':'S',grade,id%2?'B':'–']}));
let active=4,d=1,tab=0,order=0,source='',unranked=false,query='',tracks=[],covers=[],favs=new Set([1,5]),sound=false,audio,speed=2.5,rows=new Map();
try{favs=new Set(JSON.parse(localStorage.bfFav||'[1,5]'))}catch{}
let role='player'
const guest=()=>role==='guest'
const mobile=()=>matchMedia('(max-width:819px) and (orientation:portrait), (max-width:1024px) and (max-height:540px) and (orientation:landscape)').matches
const laneCount=level=>level===2?8:4
const laneLabel=level=>laneCount(level)+(mobile()?' lanes':' keys')
function resize(){document.documentElement.style.setProperty('--scale',Math.min(innerWidth/1600,innerHeight/900))}
window.onresize=()=>{resize();if(covers.length===12){render();if($('desk').querySelector('.highway'))syncControls()}};resize()
function beep(freq){if(!sound)return;audio=audio||new AudioContext();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=freq;g.gain.value=.045;g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.095);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.1)}
function toggleSound(){sound=!sound;$('sound').setAttribute('aria-pressed',sound);$('sound').innerHTML=(sound?'@volume-2@ Menu sound on':'@volume-x@ Menu sound');beep(880)}
function filter(){
tracks=library.filter(s=>[true,s.rank,s.band,favs.has(s.id)][tab]&&(!source||source==s.source)&&(!unranked||!s.rank)&&[s.title,s.by,s.artist,s.genre].join(' ').toLowerCase().includes(query.toLowerCase()))
tracks.sort((a,b)=>[a.id-b.id,a.title.localeCompare(b.title),b.bpm-a.bpm,a.bpm-b.bpm,a.lv[d]-b.lv[d]][order])
if(!tracks.some(t=>t.id===active))active=tracks[0]?.id
document.querySelectorAll('.tabs button:not(#sorting)').forEach((b,i)=>b.setAttribute('aria-pressed',tab===i))
$('order').textContent=['Newest','Title A–Z','BPM ↓','BPM ↑','Level ↑'][order]
$('searchTitle').textContent=query?'“'+query.substring(0,16)+'”':'Search'
$('filterTitle').textContent=[source,unranked?'Unranked':''].filter(Boolean).join(' · ')||'Filters'
$('reason').textContent=tab==3&&!favs.size?'Use H to save a favorite from All tracks.':'Try a different artist, source or category.'
render()
}
function tabTo(i){if(guest()&&i>1)return;tab=i;if(i===1)unranked=false;filter()}
function clearFilters(){query=source='';unranked=false;tabTo(0)}
function cycleSort(){order=(order+1)%5;filter()}
function favorite(){if(guest())return;hop();if(active==null)return;favs.has(active)?favs.delete(active):favs.add(active);try{localStorage.bfFav=JSON.stringify([...favs])}catch{}filter();beep(720)}
function randomSong(){if(tracks.length<2)return;move(1+Math.floor(Math.random()*(tracks.length-1)))}
function index(){return tracks.findIndex(t=>t.id===active)}
function move(n){if(tracks.length)choose(tracks[(index()+n+tracks.length)%tracks.length].id)}
function hop(){let bunny=document.querySelector('.bun');bunny.classList.remove('hop');void bunny.offsetWidth;bunny.classList.add('hop')}
function choose(id){hop();active=id;render();beep(430+id*22)}
function diff(i){d=(i+3)%3;filter();beep(580+d*100)}
const gradeColor={'SS':'#b26530','S':'#c04771','A':'#248073','B':'#7461aa','–':'#908ea6'};
function render(){
let s=library[active],idx=index(),n=tracks.length
$('count').textContent='Song  '+String(idx+1).padStart(2,'0')+'  /  '+String(n).padStart(2,'0')
if(n>9&&!mobile())$('count').insertAdjacentHTML('beforeend',' <button title="Previous page" aria-label="Previous page" onclick="choose(tracks[0].id)">‹</button> <button title="Next page" aria-label="Next page" onclick="choose(tracks[9].id)">›</button>')
$('headLevel').textContent=labels[d]+' Lv.'
$('detail').style.visibility=s?'visible':'hidden';$('list').hidden=!s;$('empty').hidden=!!s
$('phonePlay').disabled=!s
if(!s){$('stage').classList.remove('show');return}
let used=new Set(),N=mobile()?n:Math.min(9,n),first=mobile()?-idx:-Math.floor(N/2)
for(let offset=first;offset<first+N;offset++){
let song=tracks[(idx+offset+n)%n],id=song.id,level=song.lv[d],grade=song.grades[d],el=rows.get(id)
if(!el){el=document.createElement('button');el.onclick=()=>{choose(id);if(mobile()){$("stage").classList.add("show");window.scrollTo(0,0)}};rows.set(id,el);$('list').append(el)}
used.add(id)
el.style.order=offset+idx;el.tabIndex=offset?-1:0
el.className='song'+(offset?'':' current');el.setAttribute('aria-pressed',!offset)
el.style.top=(offset===0?240:240+offset*60+(offset>0?21:0))+'px'
el.style.setProperty('--paperColor',['#ffe8bc','#ebdfff','#ffdbe2','#d6f0ec'][song.art%4]);el.style.setProperty('--accent',['#6ed0bb','#bc9dea','#ff9db5'][level<5?0:level<9?1:2]);el.style.setProperty('--r',gradeColor[grade])
let key=[d,role,favs.has(id)].join()
if(el.dataset.key!=key){
el.dataset.key=key;el.innerHTML=''+badge(0,'candy')+'<span class="thumb"><img alt="" src="'+covers[song.art]+'"></span><span class="stext"><b>'+song.title+'</b><span>'+song.artist+'</span></span>'+(!guest()&&favs.has(id)?'@heart@':'')+'<span class="bpm">'+song.bpm+'</span><span class="level"><b>'+level+'</b></span><span class="rank">'+(guest()?'':grade)+'</span>'}
}
for(let [id,el] of rows)if(!used.has(id)){el.remove();rows.delete(id)}
let g=s.grades[d],acc={SS:99.84,S:97.14,A:93.86,B:88.71}[g]
if($('cover').dataset.id!=active){$('cover').src=sticker(scene(s.art));$('cover').dataset.id=active}
$('fav').setAttribute('aria-pressed',favs.has(active))
$('fav').innerHTML=favs.has(active)?badge(1,'icon heart'):'@heart@'
$('titleText').style.fontSize=Math.min(45,734/s.title.length)+'px'
$('keys').innerHTML='<b>'+laneCount(d)+'</b> '+(mobile()?'lanes':'keys')
let detail={titleText:s.title,artist:s.artist,genre:s.genre,by:'Mapped by '+s.by,speed:s.bpm+' BPM',duration:s.time,grade:guest()?'':g,number:guest()?'':acc?Math.round(acc*10000-s.id*9).toLocaleString('en-US'):'Unplayed',accuracy:guest()?'':acc?(acc-s.id*.001).toFixed(2)+'%':'–',combo:guest()?'':acc?(s.bpm*3+s.lv[d]*14)+'x':'–',bandText:s.band?'Create band':'Solo only'}
for(let k in detail)$(k).textContent=detail[k]
$('ranked').hidden=false;$('band').disabled=guest()||!s.band
Array.from($('diff').children).forEach((b,i)=>{b.setAttribute('aria-pressed',i===d);b.lastElementChild.textContent=s.lv[i]})
}
const pop=$('pop')
function modal(title,content){pop.innerHTML='<button aria-label="Close" class="exit" onclick="pop.close()">@x@</button><h2>'+title+'</h2>'+content;if(!pop.open)pop.showModal()}
function searchBox(){modal('Find a track','<input type="search" id="term" placeholder="Track, artist, genre or mapper" aria-label="Search"><p id="hits"></p><div class="row"><button onclick="clearFilters();pop.close()">Reset all</button><button class="primary" onclick="pop.close()">View tracks</button></div>')
let q=$('term');q.value=query;q.oninput=()=>{query=q.value.trim();filter();$('hits').textContent=tracks.length+' matching tracks in this category'};q.onkeydown=e=>{if(e.key=='Enter'){e.preventDefault();pop.close()}};q.oninput();q.select()}
function filterBox(){modal('Filter tracks','<label>Source<select id="src"><option value="">All sources</option><option>Upload</option><option>YouTube</option></select></label><label>Map status<select id="status"><option>All</option><option>Ranked</option><option>Unranked</option></select></label><label>Difficulty<select id="mode">'+labels.map((name,i)=>'<option>'+name+' · '+laneLabel(i)+'</option>').join('')+'</select></label><div class="row"><button onclick="clearFilters();pop.close()">Reset all</button><button class="primary" id="apply">Apply</button></div>')
$('src').value=source;$('status').selectedIndex=tab===1?1:unranked?2:0;$('mode').selectedIndex=d;$('apply').onclick=()=>{source=$('src').value;unranked=$('status').selectedIndex===2;d=$('mode').selectedIndex;tabTo($('status').selectedIndex===1?1:tab===1?0:tab);pop.close()}}
function ranking(){go('detail')}
function settings(){if(guest())return;modal('Play settings','<label>Note speed <select id="speedSelect">'+[1,1.5,2,2.5,3,3.5,4].map(x=>'<option value="'+x+'">'+x+'×</option>').join('')+'</select></label><p>4 keys　 ' + binds[0].join('　') + '</p><p>8 keys　 ' + binds[1].join('　') + '</p>');$('speedSelect').value=speed;$('speedSelect').onchange=e=>speed=+e.target.value}
function help(){if(guest())return modal('Guest play','<p>Select a map and difficulty, then play solo. Tap a lane or press its key when the note reaches the pink line.</p><p>Scores disappear when you leave the results.</p>');modal('Controls','<p>Mouse wheel or ↑ ↓ &nbsp; Select a track</p><p>← → &nbsp; Change difficulty</p><p>/ &nbsp; Search　 F &nbsp; Filters　 H &nbsp; Favorite</p><p>R &nbsp; Random　 B &nbsp; Band　 Enter &nbsp; Solo</p><p>Esc &nbsp; Close panel or reset filters</p>')}
function start(band){if(active==null)return;if(band&&guest())return;if(band)roomCreate();else go('play')}
document.addEventListener('keydown',e=>{if(page!=="home"||pop.open||e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented)return
if(e.key==='Enter'&&e.target.closest('button')&&e.target.matches(':focus-visible')&&!e.target.closest('.song'))return
if(e.key==='Enter'&&e.target.closest('button')&&!e.target.matches(':focus-visible'))e.target.blur()
let action=({ArrowUp:()=>move(-1),ArrowDown:()=>move(1),ArrowLeft:()=>diff(d-1),ArrowRight:()=>diff(d+1),'/':searchBox,f:filterBox,h:favorite,m:()=>go('menu'),b:()=>start(true),Enter:()=>start(false),r:randomSong,Escape:()=>{$('stage').classList.remove('show');clearFilters()}})[e.key]
if(action){e.preventDefault();document.activeElement.blur();action()}})
let last=0
$('list').onwheel=e=>{if(page==='home'&&!mobile()&&!pop.open&&Date.now()-last>105&&Math.abs(e.deltaY)>3){last=Date.now();move(Math.sign(e.deltaY))}}
let y;$('list').ontouchstart=e=>y=e.touches[0].clientY;$('list').ontouchend=e=>{let delta=y-e.changedTouches[0].clientY;if(!mobile()&&Math.abs(delta)>24)move(Math.sign(delta))}

function init(){
for(let i=0;i<tones.length;i++)covers.push(sticker(face(i)))
$('diff').innerHTML=labels.map((l,i)=>'<button onclick="diff('+i+')" style="--accent:'+colors[i]+'">'+face([4,6,7][i])+l+'<b></b></button>').join('')
$('coils').innerHTML='<i></i>'.repeat(10)
$('confetti').innerHTML=Array.from({length:12},(_,i)=>'<span style="top:'+(121+Math.floor(i/2)*124+(i%2)*39)+'px;left:'+([11,1555][i%2])+'px">'+badge(i%4)+'</span>').join('')
$('brandCat').innerHTML=brandCat()
$('avatar').innerHTML=face(7)
filter()}
init()
