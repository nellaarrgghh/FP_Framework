// A short local rhythm exercise. Score and XP are illustrative.
let run,clockId,countTimer,trackAudio,summary={score:92640,max:42,xp:120,bonus:36,best:32,hits:42,total:46,band:false}
function stopRun(){cancelAnimationFrame(clockId);clearInterval(countTimer);if(trackAudio){trackAudio.close().catch(()=>{});trackAudio=null}}
function fillMeter(id,v){$(id).style.width=Math.max(0,Math.min(100,v))+'%'}
function gauge(id,label,c){return '<div class="gauge">'+label+'<b id="'+id+'Val"></b></div><div class="barTrack"><div id="'+id+'" style="background:'+c+'"></div></div>'}
function syncControls(){
 const touch=mobile()
 document.querySelectorAll('.lane').forEach((el,i)=>{
  const key=run.keys[i]
  el.setAttribute('aria-label',touch?'Tap lane '+(i+1):'Hit '+key)
  const cap=el.querySelector('.keyCap')
  if(touch)cap?.remove()
  else if(!cap)el.insertAdjacentHTML('beforeend','<span class="keyCap">'+key+'</span>')
 })
 $('desk').querySelector('.keyRows').textContent=touch?'':run.keys.join(' ')
 $('pauseButton').textContent=touch?'Pause':'Pause · Esc'
}
function begin(to){
 let s=current(),band=to!=='play',keys=guest()?[...(d===2?'AWDS←↑→↓':'DFJK')]:binds[Number(d===2)]
 if(to==='countdown'){
 $('desk').innerHTML='<div class="countPanel">'+face(s.art)+'<h2>'+s.title+'</h2><p>Get ready · '+parts[part]+'</p><h2 id="tick">3</h2>'+link('Cancel','lobby')+'</div>'
 let n=3;countTimer=setInterval(()=>{if(!--n)go('live');else $('tick').textContent=n},1000);return}
 const beat=60000/s.bpm,step=beat*(d===0?2:1),count=d===0?24:48,fall=1600*2.5/speed
 run={band,keys,health:100,fever:0,max:0,combo:0,score:0,perfect:0,hits:0,total:count,step,fall,beat,nextBeat:0,duration:fall+count*step+400,start:performance.now(),pause:0,notes:[]}
 let roster=[1,3,2,0].filter(i=>i!==part).slice(0,2)
 $('desk').innerHTML='<div class="game"><div class="scorePanel">'+art(s.art)+'<h3>'+s.title+'</h3><p>'+labels[d]+' · '+keys.length+'K · '+(band?parts[part]:'Solo')+'</p>'+gauge('life',band?'Band health':'Health','#9fe8b8')+gauge('progress','Song progress','#8dd3ff')+'<p id="ramp">Combo ramp · 0 / 10</p>'+'<button class="ctrl" id="pauseButton" onclick="freeze()">Pause</button>'+'</div><div class="highway" style="--keys:'+keys.length+'">'+keys.map((key,i)=>'<button class="lane" aria-label="Hit '+key+'" onpointerdown="strike('+i+')"></button>').join('')+'<div class="hitLine"></div><div id="judge" aria-live="polite"></div><div id="floatCombo"></div></div><div class="scorePanel rightScore"><div class="label">Score</div><h2 id="totalScore">000000</h2><h3 id="runCombo">0 combo</h3>'+(band?gauge('fever','Band fever','#ffb1cd')+roster.map((i,j)=>item(face(j+3)+' '+['nori','mira'][j],parts[i],'<span id="mate'+j+'"></span>')).join(''):'<div class="cheer">'+face(0,'','cheer')+'</div><p>Tap each note on the pink line.</p>')+'<div class="keyRows"></div></div></div><div id="veil" hidden></div>'
 syncControls()
 for(let i=0;i<count;i++){
 let lane=keys.length===8?[0,5,2,7,1,4,3,6,7,2,5,0,6,3,4,1][i%16]:[0,1,2,1,3,2,0,3,0,1,2,0][i%12]
 let el=document.createElement('div');el.className='falling';el.style.background=['#a8e7ff','#ffccdd','#ffe496','#b2edd2','#dbbbff','#ffbc95','#98e7df','#f7acde'][lane]
 document.querySelectorAll('.lane')[lane].appendChild(el);run.notes.push({lane,at:fall+i*step,el,done:false})
 }
 if(navigator.userActivation.isActive&&page!=='countdown')try{trackAudio=new AudioContext()}catch{}
 run.start=performance.now();drawRun()
}
function playBeat(t){
 if(!trackAudio||t<run.nextBeat)return
 const a=trackAudio,o=a.createOscillator(),g=a.createGain()
 let index=Math.floor(t/run.beat)
 o.type='triangle';o.frequency.value=[262,330,392,523,440,392,330,294][index%8];g.gain.value=.085;g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+.19);o.connect(g).connect(a.destination);o.start();o.stop(a.currentTime+.2)
 run.nextBeat=(index+1)*run.beat
}
function judgeNote(note,label){
 let r=run;note.done=true;note.el.hidden=true
 if(label==='MISS'){r.health=Math.max(0,r.health-10);r.combo=0;r.fever=Math.max(0,r.fever-5)}
 else{r.combo++;r.hits++;if(label==='PERFECT')r.perfect++;r.max=Math.max(r.max,r.combo);r.health=Math.min(100,r.health+3);r.fever=Math.min(100,r.fever+6);r.score+=Math.round(({PERFECT:1000,GOOD:750,EARLY:450,LATE:450})[label]*(1+Math.min(r.combo,Math.floor(note.at/r.duration*10)*5)/100))}
 $('judge').textContent=label;$('judge').style.color=label==='MISS'?'#ffadc9':'#fff3a8';$('floatCombo').textContent=r.combo>1?r.combo+'×':'';r.last=performance.now()
}
function strike(i){
 if(!['play','live'].includes(page)||run.pause||i<0)return
 let t=performance.now()-run.start,n=run.notes.find(n=>!n.done&&n.lane===i&&Math.abs(t-n.at)<=155)
 let lane=document.querySelectorAll('.lane')[i]
 lane.animate([{background:'#fff7cf9c'},{background:'transparent'}],{duration:125})
 if(n){let delta=t-n.at;judgeNote(n,Math.abs(delta)<48?'PERFECT':Math.abs(delta)<92?'GOOD':delta<0?'EARLY':'LATE')}
}
function drawRun(){
 let r=run;if(r.pause)return
 let t=performance.now()-r.start,pc=Math.min(100,100*t/r.duration)
 for(let n of r.notes){if(n.done)continue
 let remain=n.at-t;n.el.style.top=(80-80*remain/r.fall)+'%'
 if(remain< -155)judgeNote(n,'MISS')
 if(!r.health){go('over');return}}
 playBeat(t)
 if(performance.now()-r.last>520)$('judge').textContent=''
 for(let [id,val] of [['life',r.health],['progress',pc],['fever',r.fever]])if($(id)){fillMeter(id,val);$(id+'Val').textContent=Math.floor(val)+'%'}
 $('ramp').textContent='Combo ramp · '+Math.floor(pc/10)+' / 10';$('totalScore').textContent=String(r.score).padStart(6,'0');$('runCombo').textContent=r.combo+' combo'
 if(r.band)for(let i=0;i<2;i++){let a=Math.max(0,Math.floor((t-r.fall)/r.step)-i);$('mate'+i).textContent=a+'× · '+a*(860+i*70)}
 if(t>=r.duration){summary={score:r.score,max:r.max,xp:guest()?0:r.hits*5,bonus:guest()?0:r.perfect*2,best:r.perfect,hits:r.hits,total:r.total,band:r.band};if(!guest())historyRows.unshift([current().title,labels[d],Math.round(r.hits/r.total*100)+'%']);go('results');return}
 clockId=requestAnimationFrame(drawRun)
}
function freeze(){
 if(run.pause){run.start+=performance.now()-run.pause;run.pause=0;$('veil').hidden=true;drawRun();return}
 run.pause=performance.now();cancelAnimationFrame(clockId);$('veil').hidden=false
 $('veil').innerHTML='<div>'+face(2,'','nap')+'<h2>Paused</h2><p>'+current().title+'</p>'+foot(action('Resume','freeze()','mint'),link('Retry',page),link('Exit',run.band?'lobby':'home','pink'))+'</div>'
}
function failure(){return '<div class="countPanel">'+face(1,'','lost')+'<h2>Game over</h2><p>'+current().title+' · '+run.score+' points · '+run.max+' max combo</p>'+foot(link('Try again',run.band?'live':'play','pink'),link('Exit',run.band?'lobby':'home'))+'</div>'}
function resultsPage(){let r=summary
return pairPage(title('Song complete',r.band?'Band':'Solo')+art(current().art)+'<h3>'+current().title+'</h3><h2>'+r.score.toLocaleString('en-US')+' pts</h2>'+foot(link('Play again',r.band?'live':'play','mint'),link('Songbook','home','pink')),title('Results',labels[d])+item('Max combo',r.hits+' / '+r.total+' notes',r.max+'×')+item('Perfect hits','',String(r.best))+(guest()?'<h3>Guest play</h3><p>This score won’t be saved. Sign in before your next song to keep your progress.</p>'+foot(link('Sign in','login','mint')):item('Base XP','','+'+r.xp)+item('Bonus XP','','+'+r.bonus)+'<h3>'+(r.xp+r.bonus>=120?'Level up!　24 → 25':'Level 24 · '+(120-r.xp-r.bonus)+' XP to go')+'</h3>'))}
document.addEventListener('keydown',e=>{
 if(page==='home'||pop.open||e.target.matches('input,textarea,select')||e.altKey||e.ctrlKey||e.metaKey)return
 if(['play','live'].includes(page)){const lane=run.keys.indexOf(inputKey(e))
  if(lane>=0||e.key==='Escape')e.preventDefault()
  if(e.repeat)return
  if(e.key==='Escape')freeze();else if(lane>=0)strike(lane)}
 else if(e.key==='Escape')go(page==='countdown'?'lobby':'home')
})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&['play','live'].includes(page)&&!run.pause)freeze()})
