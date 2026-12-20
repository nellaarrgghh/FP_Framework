// The prototype holds sample account, lobby and moderation data in memory.
let page='home', part=0, roomCode='MINT42',host=true,ready=false,following=false,creator=false,forumCat=0,forumPage=0,thread=0,review=0,historyRows=[],photo='',nickname='nel.wav',bio='Learning bass and charting city pop after class.',other=false
const parts=['Lead','Guitar','Bass','Drums'], binds=[['D','F','J','K'],[...'AWDS←↑→↓']], cats=['General','Beatmap showcase','Band recruitment','Help']
const safe=x=>String(x).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const action=(text,fn,style='')=>`<button class="ctrl ${style}" onclick="${fn.replaceAll('"','&quot;')}">${text}</button>`
const link=(text,to,style)=>action(text,"go('"+to+"')",style)
const strip=(names,selected,fn)=>'<div class="strip">'+names.map((l,i)=>action(l,fn(i),i===selected?'picked':'')).join('')+'</div>'
const art=i=>'<img class="poster" alt="" src="'+sticker(scene(i))+'">'
const field=(label,id,extra='')=>'<label>'+label+'<input id="'+id+'" '+extra+'></label>'
const item=(a,b,c='')=>'<div class="entry"><div><strong>'+a+'</strong><small>'+b+'</small></div>'+c+'</div>'
const title=(a,b)=>'<div class="chapter"><h2>'+a+'</h2><span>'+b+'</span></div>'
const pairPage=(a,b)=>'<div class="book"><div class="leaf">'+a+'</div><div class="leaf">'+b+'</div></div>'
const foot=(...buttons)=>'<div class="buttons">'+buttons.join('')+'</div>'
const info=(a,b)=>modal(a,'<p>'+b+'</p>'+action('Okay','pop.close()','pink'))
const current=()=>library[active]||library[4]
const guestRoutes=new Set(['home','menu','login','register','play','over','results'])
function setRole(next){
 role=next
 const stage=$('stage')
 stage.dataset.role=role
 stage.querySelector('.profile b').textContent=guest()?'Guest':nickname
 $('avatar').innerHTML=guest()?face(1):photo?'<img src="'+photo+'" alt="">':face(7)
 $('nav').lastChild.textContent=guest()?' Guest':' Menu'
 active=4;d=1;order=0;run=null;summary=null
 clearFilters()
 go(next==='signedOut'?'login':'home')
}
function go(to){
 if(role==='signedOut'&&!['login','register'].includes(to))to='login'
 if(guest()){
  if(!guestRoutes.has(to))return
  if(!['results','over'].includes(to)){run=null;summary=null}
  if((to==='results'&&!summary)||(to==='over'&&!run))return
 }

 if(to!=='profile')other=false;
 if(pop.open)pop.close()
 if(typeof stopRun==='function')stopRun()
 if(active==null&&to!=='home')clearFilters()
 page=to
 const home=to==='home',stage=$('stage')
 stage.classList.remove('show')
 stage.classList.toggle('inside',!home)
 $('desk').hidden=home
 $('desk').innerHTML=''
 stage.dataset.page=to
 document.activeElement.blur()
 if(home){filter();window.scrollTo(0,0);return}
 const content={menu,detail:detailPage,login:()=>auth(false),register:()=>auth(true),studio,band:rooms,lobby,invite:invitePage,profile,settings:account,forum:topics,thread:discussion,admin,creator:applyCreator,results:resultsPage,over:failure,play:()=>'',live:()=>'',countdown:()=>''}
 $('desk').innerHTML=content[to]()
 const book=$('desk').querySelector('.book')
 if(book)book.insertAdjacentHTML('beforeend','<div class="bind" aria-hidden="true">'+'<i></i>'.repeat(10)+'</div>')
 if(['play','live','countdown'].includes(to))begin(to)
 $('desk').scrollTop=0;window.scrollTo(0,0)
}
function menu(){
if(guest())return pairPage(title('Guest play','Solo')+art(current().art)+foot(link('Open songbook','home','pink')),title('Play as a guest','')+'<p>Pick any map and play solo. Scores, favorites and progress won’t be saved.</p>'+foot(link('Sign in','login','mint'),link('Register','register'),action('Exit guest mode',"setRole('signedOut')")))

return pairPage(title('BeatForge','Player menu')+art(0)+'<h3>Pick your next song</h3><p>Choose a chart to play alone or take a part in a band.</p>'+foot(link('Open songbook','home','pink'),link('Song details','detail')),title('My notebook','Jump to a page')+
'<div class="dest">'+[['Songbook','home'],['Band rooms','band'],['Beatmap studio','studio'],['Community','forum'],['My profile','profile'],['Settings','settings'],['Sign in','login'],['Moderation','admin']].map(([a,b],i)=>link(face(i)+a,b)).join('')+'</div><p class="fine">Local demo · Sample accounts, scores and bandmates</p>')}
function auth(reg){
return pairPage(title('Welcome to BeatForge',reg?'New player':'Player sign-in')+art(reg?7:1)+'<h3>'+ (reg?'Make the first beat yours':'Your songbook is waiting')+'</h3><p>Save personal bests, share charts and find bandmates.</p>',title(reg?'Register':'Sign in','Demo account')+
'<form onsubmit="event.preventDefault();this.reset();setRole(\'player\')"><p>Use sample details only. This demo does not send or save credentials.</p>'+(reg?field('Username','user','required maxlength="24"'):'')+field('Email','email','type="email" required autocomplete="off"')+field('Password','password','type="password" required minlength="8" autocomplete="new-password"')+'<button class="ctrl pink">'+(reg?'Create account':'Sign in')+'</button></form>'+foot(action('Continue with Google',"info('Google sign-in','This preview uses a sample account. Google sign-in requires a connected account service.')"),link(reg?'Sign in instead':'Register',reg?'login':'register','mint'))+(reg?'':'<div class="guestLogin">'+action('Log in as guest',"setRole('guest')",'mint')+'<span>Solo play only. Scores and progress won’t be saved.</span></div>'))
}
function detailPage(){
 let s=current()
 return pairPage(title(s.title,s.artist)+art(s.art)+'<p>'+s.bpm+' BPM　 ·　'+s.time+'　 ·　'+s.source+'　 ·　'+(s.rank?'Ranked':'Unranked')+'</p>'+strip(labels.map((a,i)=>a+' '+s.lv[i]),d,i=>'d='+i+';go("detail")'.replaceAll('"',"'"))+foot(link('Play solo','play','pink'),s.band?action('Create band','roomCreate()','mint'):''),
 title('Leaderboard',labels[d]+' · '+laneLabel(d))+
 (s.band?strip(parts,part,i=>"part="+i+";go('detail')"):'')+
 (s.rank?['nori','mira','nel.wav','rei','tomo'].map((u,i)=>item(face([0,3,7,5,1][i])+'　'+(i+1)+'　'+u,['99.98%','99.94%','99.84%','98.04%','97.53%'][i],'<b>'+[999800,999400,998364,980400,975300][i].toLocaleString('en-US')+'</b>')).join(''):'<p>Unranked songs have no public leaderboard.</p>')+foot(link('Songbook','home'),action('Mapper · '+s.by,"other=true;go('profile')")))
}
let upload='Audio file',chartStatus='Draft',draftName='',chartData=null
function studio(){
return pairPage(title('Beatmap studio','New chart')+strip(['Audio file','YouTube'],upload==='YouTube'?1:0,i=>"draftName=$('songName').value;upload='"+['Audio file','YouTube'][i]+"';go('studio')")+
'<form id="editor" onsubmit="event.preventDefault();saveChart()">'+field('Song title','songName','required maxlength="40" value="'+safe(draftName)+'"')+(upload==='YouTube'?field('YouTube video ID','video','required pattern="[A-Za-z0-9_-]{11}"'):field('Audio','audioFile','type="file" accept="audio/*" required'))+field('Cover art','coverFile','type="file" accept="image/*"')+field('Tempo in BPM','tempo','type="number" min="30" max="400" value="150" required')+'</form>',
title('Note chart','JSON upload')+'<label>Difficulty<select id="chartDiff" onchange="chartPreview()"><option>Easy · 4 keys</option><option>Medium · 4 keys</option><option>Hard · 8 keys</option></select></label>'+field('Chart file','chartFile','type="file" accept=".json" onchange="chartPreview()" required form="editor"')+'<p id="validation" role="status">Select a JSON array of notes with time in milliseconds and a zero-based lane.</p><div id="chartStrip" class="previewNotes">'+Array.from({length:24},(_,i)=>'<i style="height:'+((7*i)%11*6+6)+'px"></i>').join('')+'</div><label>Visibility<select id="statusMap"><option>Draft</option><option>Published</option><option>Private</option></select></label>'+foot(link('My maps','profile'),'<button form="editor" class="ctrl pink">Save chart</button>'))
}
async function chartPreview(){
 chartData=null
 try{
 let file=$('chartFile').files[0];if(!file)return
 let a=JSON.parse(await file.text()),notes=a.notes||a,num=laneCount($('chartDiff').selectedIndex)
 if(!Array.isArray(notes)||!notes.length||notes.some(n=>!Number.isFinite(n.time)||n.time<0||!Number.isInteger(n.lane)||n.lane<0||n.lane>=num))throw Error()
 chartData=notes;$('validation').textContent=notes.length+' notes · '+num+' lanes checked'
 $('chartStrip').innerHTML=notes.slice(0,40).map(n=>'<i style="height:'+(n.lane+1)*8+'px"></i>').join('')
 }catch{if($('validation'))$('validation').textContent='Invalid chart. Check each note’s time and lane for this difficulty.'}
}
let created=[]
async function saveChart(){if(guest())return;await chartPreview();if(!chartData)return;created.unshift([safe($('songName').value),$('statusMap').value+' · '+chartData.length+' notes']);draftName='';other=false;go('profile')}
const sampleRooms=[['MINT42','Solar Bloom',4],['MEOW88','Sea Glass',5],['BEAT09','Turbo Paws!',3]]
function rooms(){
return pairPage(title('Band rooms','Up to four players')+art(4)+'<h3>Join with a code</h3><form class="inline" onsubmit="event.preventDefault();joinRoom($(\'code\').value.toUpperCase())"><input id="code" placeholder="MINT42" aria-label="Six-character room code" pattern="[A-Za-z0-9]{6}" maxlength="6" required><button class="ctrl mint">Join</button></form>',title('Open rooms','3 available')+sampleRooms.map(([code,s],i)=>item(face(i+2)+'　'+s,code+'　·　2 / 4 ready',action('Join',"joinRoom('"+code+"')"))).join('')+'<h3>Host a session</h3><p>Start with '+(current().band?current().title:'Solar Bloom')+' or pick a different band map.</p>'+foot(action('Band maps',"go('home');clearFilters();tabTo(2)"),action('Create room','roomCreate()','pink')))
}
function roomCreate(){if(guest())return;if(!current().band)active=4;host=true;ready=false;roomCode='CAT247';go('lobby')}
function joinRoom(code){if(guest())return;let room=sampleRooms.find(a=>a[0]===code);if(!room)return info('Room unavailable','Check the code or join one of the open demo rooms.');active=room[2];roomCode=code;host=false;ready=false;part=0;go('lobby')}
function lobby(){
let s=current()
return pairPage(title('Room '+roomCode,host?'You are hosting':'Host · nori')+art(s.art)+'<h3>'+s.title+'</h3><p>'+labels[d]+'　·　'+s.bpm+' BPM　·　'+s.artist+'</p>'+foot(link('Leave','band'),link('Invite by email','invite','mint')),
title('Choose your part',ready?'3 / 4 ready':'2 / 4 ready')+parts.map((a,i)=>{let me=part===i,taken=!me&&[1,3,2,0].filter(n=>n!==part).slice(0,2).includes(i)
return item(face([3,1,6,7][i])+'　'+a,me?'You':taken?(i===[1,3,2,0].find(n=>n!==part)?'nori':'mira'):'Open',me?'<b>'+(ready?'Ready':'Selected')+'</b>':taken?'<span>Ready</span>':action('Claim',"part="+i+";ready=false;go('lobby')"))}).join('')+foot(action(ready?'Unready':'Ready up',"ready=!ready;go('lobby')",'mint'),host?'<button class="ctrl pink" '+(!ready?'disabled':'')+' onclick="go(\'countdown\')">Start band</button>':ready?link('Simulate host start','countdown','pink'):'')+'<p class="fine">Demo bandmates are simulated on this device.</p>')
}
function invitePage(){return pairPage(title('Band invitation',roomCode)+art(5)+'<h3>'+current().title+'</h3>',title('Invite a player','Room '+roomCode)+'<form onsubmit="event.preventDefault();info(\'Invite preview\',\'Join room '+roomCode+' in BeatForge. No email was sent.\')">'+field('Friend’s email','inviteEmail','type="email" required')+'<button class="ctrl pink">Preview invite</button></form>'+foot(link('Back to room','lobby')))}

function profile(){
let name=other?current().by:nickname
return pairPage(title(safe(name),other?'Creator':'Level 24')+'<div class="portrait">'+(!other&&photo?'<img src="'+photo+'" alt="">':face(other?4:7))+'</div><p>'+safe(other?'Making drum charts for weekend jam sessions.':bio)+'</p><p><b>'+(212+(other&&following?1:0))+'</b> followers　　 <b>86</b> following</p>'+foot(other?action(following?'Following':'Follow',"following=!following;go('profile')",'mint'):link('Edit profile','settings'),other?link('Song details','detail'):link(creator?'Application pending':'Verify creator','creator','pink')),
title('Recent plays','Best grades')+historyRows.concat([['Solar Bloom','Medium · 4K','SS'],['Sea Glass','Easy · 4K','S'],['Redline','Hard · 8K','A']]).slice(0,3).map(([a,b,c])=>item(a,b,'<b>'+c+'</b>')).join('')+'<h3>Created maps</h3>'+(other?[[current().title,'Published']]:created.concat([['Soft Landing','Published · 432 notes'],['After School','Draft · 28 notes']])).slice(0,2).map(([a,b])=>item(a,b)).join('')+foot(link('Beatmap studio','studio','mint')))
}
function account(){
return pairPage(title('Player settings','Profile')+'<form onsubmit="event.preventDefault();saveProfile()" id="account">'+field('Display name','nickname','value="'+safe(nickname)+'" maxlength="22" required')+field('Avatar','photo','type="file" accept="image/png,image/jpeg"')+'<label>Bio<textarea id="bio" maxlength="125">'+safe(bio)+'</textarea></label></form>'+foot(action('Sign out',"setRole('signedOut')"),'<button form="account" class="ctrl pink">Save profile</button>'),
title('Key bindings','Keyboard')+'<p>Select a key, then press its replacement.</p>'+binds.map((keys,i)=>'<h3>'+keys.length+' keys</h3><div class="keyset">'+keys.map((k,j)=>'<input aria-label="Lane '+(j+1)+' of '+keys.length+'" maxlength="1" value="'+k+'" onfocus="this.select()" onkeydown="captureBinding(event)" oninput="this.value=this.value.toUpperCase()">').join('')+'</div>').join('')+foot(action('Reset',"binds[0]=[...'DFJK'];binds[1]=[...'AWDS←↑→↓'];go('settings')"),action('Save keys','saveKeys()','mint'))+foot(action('Play settings','settings()')))
}
function inputKey(e){
 return ({ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓'})[e.key]||e.key.toUpperCase()
}
function captureBinding(e){
 if(e.altKey||e.metaKey||e.ctrlKey)return
 const key=inputKey(e)
 if(/^[A-Z0-9←↑→↓]$/.test(key)){
  e.preventDefault()
  e.target.value=key
  e.target.select()
 }
}
function saveKeys(){if(guest())return;
let arr=Array.from(document.querySelectorAll('.keyset'),n=>Array.from(n.children,c=>c.value))
if(arr.some(a=>new Set(a).size!==a.length||a.some(k=>!/^[A-Z0-9←↑→↓]$/.test(k))))return info('Check bindings','Each lane in a layout needs a different letter, number or arrow.')
binds.splice(0,2,...arr);info('Bindings updated','Your next run will use these keys.')}
function saveProfile(){if(guest())return;
nickname=$('nickname').value;bio=$('bio').value
let file=$('photo').files[0];if(file&&['image/png','image/jpeg'].includes(file.type)){if(photo)URL.revokeObjectURL(photo);photo=URL.createObjectURL(file);$('avatar').innerHTML='<img alt="" src="'+photo+'">'}
document.querySelector('.profile b').textContent=nickname;go('profile')}
function applyCreator(){return pairPage(title('Verified creator','Application')+art(3)+'<h3>Share your work</h3><p>Choose a chart and tell moderators how you designed it.</p>',title('Creator request',creator?'Pending':'New')+(creator?'<p>Your demo application is waiting for review.</p>':'<form onsubmit="event.preventDefault();creator=true;go(\'profile\')"><label>Sample chart<select><option>Soft Landing</option></select></label><label>Creator statement<textarea required></textarea></label><button class="ctrl pink">Apply for verification</button></form>')+foot(link('Profile','profile')))}
let threads=[
['Welcome to the songbook',0,'nori','What song got you into rhythm games?',true],
['Solar Bloom is live',1,'aya','I added a 4-key chart. How does the bridge feel?',true],
['Bass player for Friday',2,'mira','We have two open songs. Room MINT42 is ready.'],
['How do I remap the keys?',3,'rei','I want to try a wider hand position.'],
['Favorite chart this week?',0,'tomo','I keep coming back to Sea Glass.'],
['First 8-key clear!',0,'kiko','Switching to a slower note speed helped.'],
['Weekend setlist',0,'sora','Which tracks should we play together?'],
['One more encore',0,'ren','Looking for a song below 120 BPM.']
].map(([name,cat,by,text,pin],id)=>({name,cat,by,text,pin,id,locked:false,replies:['Count me in!','I like the slower charts too.','My pick is Solar Bloom.']}))
let commentPage=0
function pages(n,idx,fn){return n>1?foot(...Array.from({length:n},(_,i)=>action(String(i+1),fn(i),idx===i?'picked':''))):''}
function topics(){
let list=threads.filter(t=>t.cat===forumCat).sort((a,b)=>Number(!!b.pin)-Number(!!a.pin))
return pairPage(title('Community','Forum')+art(2)+'<h3>Find your people</h3><div class="dest compact">'+cats.map((c,i)=>action(c,"forumCat="+i+";forumPage=0;go('forum')",forumCat===i?'picked':'')).join('')+'</div>',
title(cats[forumCat],list.length+' threads')+(list.slice(forumPage*4,forumPage*4+4).map(t=>item((t.pin?'Pinned · ':'')+safe(t.name),t.by+' · '+t.replies.length+' replies'+(t.locked?' · Locked':''),action('Read',"thread="+t.id+";commentPage=0;go('thread')"))).join('')||'<p>No threads here yet.</p>')+pages(Math.ceil(list.length/4),forumPage,i=>"forumPage="+i+";go('forum')")+foot(action('New thread','newThread()','mint')))}
function newThread(){modal('New thread','<form onsubmit="event.preventDefault();addThread()">'+field('Title','postTitle','required maxlength="48"')+'<label>Message<textarea id="message" required maxlength="230"></textarea></label><button class="ctrl pink">Post locally</button></form>')}
function addThread(){if(guest())return;thread=Date.now();threads.unshift({id:thread,cat:forumCat,name:$('postTitle').value,text:$('message').value,by:'nel.wav',replies:[]});commentPage=forumPage=0;go('thread')}
function discussion(){const t=threads.find(t=>t.id===thread)||threads[0]
return pairPage(title(cats[t.cat],t.locked?'Locked':'Open')+'<h3>'+safe(t.name)+'</h3><p>'+safe(t.text)+'</p>'+item(face(0)+'　'+t.by,'Original poster')+'<h3>Moderator tools</h3>'+foot(action(t.pin?'Unpin':'Pin','moderate("pin")'),action(t.locked?'Unlock':'Lock','moderate("locked")'),action('Delete','moderate("delete")','pink'))+foot(link('Back to forum','forum')),
 title('Replies',t.replies.length+' comments')+t.replies.slice(commentPage*2,commentPage*2+2).map((r,i)=>item(['mira','nori','kiko'][i+commentPage*2]||'nel.wav',safe(r))).join('')+pages(Math.ceil(t.replies.length/2),commentPage,i=>"commentPage="+i+";go('thread')")+(t.locked?'<p>Replies are closed.</p>':'<form onsubmit="event.preventDefault();reply()"><label>Write a reply<textarea id="msg" maxlength="120" required></textarea></label><button class="ctrl mint">Post reply</button></form>'))}
function reply(){if(guest())return;let t=threads.find(t=>t.id===thread);t.replies.push($('msg').value);commentPage=Math.floor((t.replies.length-1)/2);go('thread')}
function moderate(k){if(guest())return;let t=threads.find(t=>t.id===thread);if(k==='delete'){modal('Delete local thread?',action('Delete',"threads=threads.filter(t=>t.id!==thread);forumPage=0;go('forum')",'pink'));return}t[k]=!t[k];go('thread')}
let queue=[['nori','Creator application','12 published maps · 8 ranked','I make accessible charts for new players.'],['Night Call','Flagged map','Reported by 3 players','The notes run past the end of the audio.'],['aya','Creator application','7 published maps · 4 ranked','I focus on accurate timing for drum parts.']],decisions=[]
function admin(){return pairPage(title('Moderation',queue.length+' pending')+queue.map(([name,type],i)=>item(face(i)+'　'+name,type,action('Review',"review="+i+";go('admin')",i===review?'picked':''))).join('')+'<h3>Recent decisions</h3>'+(decisions.slice(0,2).map(a=>item(a.name,a.result+' · '+safe(a.note))).join('')||'<p>No decisions in this session.</p>'),queue.length?title(queue[review][1],queue[review][0])+'<h3>'+queue[review][2]+'</h3><p>'+queue[review][3]+'</p><label>Admin note<textarea id="adminNote" maxlength="170"></textarea></label>'+foot(...(queue[review][1]==='Flagged map'?['Keep','Hide']:['Approve','Reject']).map((a,i)=>action(a,'decide("'+a+'")',i?'pink':'mint'))):'<h3>Queue cleared</h3>')}
function decide(result){if(guest())return;decisions.unshift({result,name:queue[review][0],note:$('adminNote').value});queue.splice(review,1);review=0;go('admin')}
