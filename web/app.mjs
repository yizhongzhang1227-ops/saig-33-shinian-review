import {voyage,demoVoyage,keepTicket,isTicket,suggestQuestion} from './trip.mjs'
import {assistant,completed} from './assistant.mjs'
import {access,setup,showConnect,needPair,portableOrigin,readCode,connectionLabel,reachable} from './connect.mjs'
import {cardPng} from './card.mjs'
import {compose,dates,questions} from './guide.mjs'
import {packReply,lock,unlock,archive,fitPhoto,retrieveId,ndef} from './box.mjs'
const $=id=>document.getElementById(id)
const bind=(id,fn)=>{if($(id))$(id).onclick=fn}
const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const paths={
 expand:'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4',
 check:'m4 12 5 5L20 6',
 lock:'M5 10H19V21H5ZM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
 arrow:'M4 12h16M14 6l6 6-6 6',back:'M20 12H4M10 6l-6 6 6 6',
 mail:'M3 5h18v14H3zM3 6l9 7 9-7',key:'M16 11a5 5 0 1 0-4-4 5 5 0 0 0 4 4ZM13 10L3 20v1h4v-3h3v-3h3l3-4',
 change:'M3 11a9 9 0 0 1 15-6l2 2M20 2v5h-5M21 13a9 9 0 0 1-15 6l-2-2M4 22v-5h5',
 sun:'M17 12a5 5 0 1 0-10 0 5 5 0 0 0 10 0ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19',
 close:'M5 5l14 14M5 19 19 5',image:'M3 4h18v16H3zM3 17l5-6 5 5 3-3 5 5M16 9a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
 download:'M12 2v12M7 10l5 5 5-5M4 16v5h16v-5',
 spark:'M10 3C9 10 7 11 2 12c5 1 7 2 8 9 1-7 3-8 8-9-5-1-7-2-8-9ZM19 2v6M16 5h6',
 clock:'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0ZM12 6v6l4 2',
 note:'M15 5l4 4M4 20l5-1L21 7l-4-4L5 15z',copy:'M9 9h11v12H9zM5 16H3V3h11v2'
}
const icon=(k,n=17)=>`<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const button=(id,txt,cls='sub')=>`<button type="button" id="${id}" class="${cls}">${txt}</button>`
const back=txt=>button('back',icon('back')+txt)
const main=txt=>button('next',txt+icon('arrow'),'main')
const err='<div role="alert" id="error" class="error"></div>'
const field=(id,title,attr)=>`<label>${title}<input id="${id}" autocomplete="off" ${attr}></label>`
const pwd=(id,t)=>field(id,t,'type="password" maxlength="128" autocapitalize="off" spellcheck="false"')
const app=$('editor'),modal=$('modal')
let toastTimer,view='write',q=0,variant=[0,0,0],answers=['','',''],start=0,original='',photo='',custom=false,receipt=null,busy=false,ctl,epoch=0,changed=false
const [from,until]=dates()
const to='致 '+until.slice(0,4)+' 年的我'
let letter={from,until,to,sign:'今天的我',body:''}
const covers=[
 {key:'river',label:'江城落日',alt:'夕阳下，白色渡轮驶过长江大桥',ink:'夕阳映在江面上，我忽然想起……'},
 {key:'lake',label:'东湖樱雨',alt:'东湖春日，粉色樱花映在拱桥和划艇旁',ink:'有一件小事，想在春天告诉你……'},
 {key:'moon',label:'黄鹤月夜',alt:'蓝色月夜，江面倒映着黄鹤楼的灯火',ink:'当城市的灯慢慢亮起来，我想……'}
]
let chosen=0,faceBack=false,swapNonce=0,focused=false
function artIndex(key){return Math.max(0,covers.findIndex(c=>c.key===key))}
function artSrc(index=chosen){return '/'+covers[index].key+'.jpg'}
function syncSide(toBack,move=false){
 faceBack=toBack
 const editable=view==='write'||view==='review'
 const showCover=editable&&!toBack
 $('folio').classList.toggle('isBack',!showCover)
 $('flipCard').inert=!showCover;$('paper').inert=showCover
 $('flipCard').setAttribute('aria-hidden',String(!showCover))
 $('paper').setAttribute('aria-hidden',String(showCover))
 $('unflip').hidden=!editable
 if(move){
  const control=toBack?$('unflip'):$('flipCard')
  setTimeout(()=>{if(!control.inert&&faceBack===toBack&&document.activeElement===document.body)control.focus({preventScroll:true})},330)
  if(innerWidth<=820)$('folio').scrollIntoView({behavior:'auto',block:'nearest'})
 }
}
function setFocusMode(next){
 focused=next&&view==='write'
 document.body.classList.toggle('focusDraft',focused)
 if($('expand')){
  $('expand').setAttribute('aria-pressed',String(focused))
  $('expand').innerHTML=(focused?icon('close',17):icon('expand',17))+(focused?'退出专注':'专注写')
 }
}
document.addEventListener('keydown',event=>{
 if(focused&&event.key==='Escape'&&!document.querySelector('dialog[open]')){setFocusMode(false);$('expand')?.focus()}
})
let dragging=null,ignoreClick=0
function shiftCover(dir){
 if(!['write','review'].includes(view)||faceBack||custom)return
 const k=covers[(chosen+dir+covers.length)%covers.length].key
 $('cover-'+k)?.click()
 $('flipCard').focus({preventScroll:true})
}
$('flipCard').onpointerdown=e=>{
 // A new tap must be accepted even immediately after a swipe.
 ignoreClick=0
 if(e.button!==0||!e.isPrimary||custom)return
 dragging=[e.clientX,e.clientY,e.pointerId]
 try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}
}
$('flipCard').onpointerup=e=>{
 if(!dragging||dragging[2]!==e.pointerId)return
 const dx=e.clientX-dragging[0],dy=e.clientY-dragging[1]
 dragging=null
 if(Math.abs(dx)>34&&Math.abs(dx)>Math.abs(dy)*1.3){
  ignoreClick=performance.now()+460;shiftCover(dx<0?1:-1)
 }
}
$('flipCard').onpointercancel=()=>{dragging=null}
$('flipCard').onkeydown=e=>{
 if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();shiftCover(e.key==='ArrowLeft'?-1:1)}
}
bind('flipCard',e=>{if(!e.detail||performance.now()>=ignoreClick)syncSide(true,true)})
bind('unflip',()=>syncSide(false,true))
let guestQuestions=['','','']
function askAI(defaultMode){
 if(busy)return
 const field=view==='write'?$('words'):view==='review'?$('body'):null
 assistant({step:q+1,view,content:field?.value||'',defaultMode,
  onFollow:(question,source)=>{guestQuestions[q]=question;writing();notify(source==='local'?'已采用本机提示，原回答未改动':'已换成模型提问，原回答未改动')},
  onPolish:text=>{if(!field?.isConnected)return;field.value=text;field.dispatchEvent(new Event('input'));notify('已采用断句，可继续修改')}
 })
}
$('coach').insertAdjacentHTML('afterbegin',icon('spark',17))
bind('coach',()=>askAI())
const local=['127.0.0.1','localhost','[::1]'].includes(location.hostname)||location.protocol!=='https:'
const tone=(value)=>{document.documentElement.dataset.theme=value;$('theme').value=value}
try{tone(localStorage.getItem('shinian-theme')||'native')}catch{tone('native')}
$('theme').onchange=()=>{tone($('theme').value);try{localStorage.setItem('shinian-theme',$('theme').value)}catch{}}
$('get').insertAdjacentHTML('afterbegin',icon('mail',19))
document.querySelector('.appearance span').insertAdjacentHTML('afterbegin',icon('sun',16)+' ')
function notify(t){$('toast').textContent=t;$('toast').className='show';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').className='',3300)}
function error(t){if($('error'))$('error').textContent=t;else notify(t)}
function dialog(title,html){
 modal.querySelector('.inner').innerHTML=`<div class="row"><h2 id="dialogTitle">${title}</h2><button aria-label="关闭" id="close" class="close">${icon('close')}</button></div>${html}`
 if(!modal.open)modal.showModal()
 modal.scrollTop=0;bind('close',()=>modal.close())
}
modal.onclose=()=>{ctl?.abort();modal.querySelector('.inner').replaceChildren()}
const waitNote='<div class="waitNote" id="waitNote"><span id="waitTime" role="timer" aria-live="off"></span><span id="waitStatus" role="status" aria-atomic="true"></span></div>'
let stopWait=null
function startWait(id,label){
 const trigger=$(id),originalLabel=trigger.innerHTML,started=performance.now()
 const note=$('waitNote'),status=$('waitStatus'),seconds=$('waitTime')
 const controls=app.querySelectorAll('button:enabled,input:enabled')
 busy=true
 for(const control of controls)control.disabled=true
 trigger.setAttribute('aria-busy','true')
 trigger.textContent=label+'…'
 status.textContent=label
 // Announce the instruction once. The elapsed time remains available without
 // making screen readers repeat an announcement every second.
 let timer=setTimeout(tick,2000)
 function tick(){
  if(stopWait!==finish)return
  seconds.textContent='已等候 '+Math.max(2,Math.floor((performance.now()-started)/1000))+' 秒'
  if(!note.classList.contains('slow')){
   status.textContent='请勿重复点按'
   note.classList.add('slow')
   note.scrollIntoView({block:'nearest'})
  }
  timer=setTimeout(tick,1000)
 }
 function finish(){
  if(stopWait!==finish)return
  clearTimeout(timer)
  note.classList.remove('slow')
  status.textContent=seconds.textContent=''
  trigger.removeAttribute('aria-busy')
  trigger.innerHTML=originalLabel
  for(const control of controls)control.disabled=false
  busy=false
  stopWait=null
 }
 stopWait=finish
 return finish
}
function switchTo(name){
 stopWait?.()
 view=name;document.body.dataset.view=name
 if(name!=='write')setFocusMode(false)
 document.body.dataset.step=name==='write'?String(q):''
 document.body.classList.remove('expandedLetter')
 $('home').setAttribute('aria-current',['write','review','seal'].includes(name)?'page':'false')
 $('get').setAttribute('aria-current',['open','read'].includes(name)?'page':'false')
 if(name!=='write')window.scrollTo(0,0)
 clearTimeout(toastTimer);$('toast').className=''
 $('privacy').innerHTML=icon('lock')+(['read','done','open'].includes(name)?'需要取信口令 · 无公开信件列表':'不会自动保存草稿，联网提问需单独确认')
}
function stamp(year){
 return `<svg viewBox="0 0 152 119" fill="none" stroke="currentColor" stroke-width="1.4">
 <path d="M4 49q14-6 28 0t28 0M4 55q14-6 28 0t28 0M4 61q14-6 28 0t28 0M4 67q14-6 28 0t28 0"/>
 <circle cx="99" cy="58" r="48"/><circle cx="99" cy="58" r="43.5" stroke-dasharray="2 2"/><path d="M63 47h72M65 69h68M77 35l3 -2M118 33l3 2"/>
 <g font-family="Georgia,serif" font-weight="bold" text-anchor="middle" fill="currentColor" stroke="none"><text x="99" y="39" font-size="11">十 年</text><text x="99" y="64" font-size="18" letter-spacing="3">${safe(year)}</text><text x="99" y="85" font-size="10">M A R K</text></g></svg>`
}
function renderPaper(l,personal=custom){
 const datesEls=document.querySelectorAll('.year')
 datesEls[0].textContent=l.from;datesEls[1].textContent=l.until
 $('postmark').innerHTML=stamp(l.until.slice(0,4))
 $('recipient').textContent=l.to;$('signature').textContent=l.body?l.sign:''
 $('excerpt').scrollTop=0
 $('excerpt').textContent=l.body||'从此刻，寄往十年后的今天。'
 $('excerpt').className=l.body?'excerpt':'excerpt blank'
 const canEdit=['write','review'].includes(view)
 const active=canEdit||view==='seal'?chosen:artIndex(l.scene)
 const spec=covers[active]
 const design=personal?'我的照片':spec.label
 document.body.dataset.scene=personal?'custom':spec.key
 $('from').textContent=l.from;$('future').textContent=l.until
 $('artName').textContent=design
 $('series').textContent=personal?'PERSONAL  /  自选照片':'WUHAN    /    NO. 0'+(active+1)
 $('stampFront').innerHTML=stamp(l.until.slice(0,4))
 $('vessel').innerHTML=ferry
 $('legend').textContent=personal?'我的照片':'武汉 · '+design
 $('edition').textContent=personal?'本人配图':'AI 插画　 /　 0'+(active+1)
 const pic=$('picture'),src=l.photo||photo||artSrc(active)
 for(const img of [pic,$('landscape')]){
  if(img.getAttribute('src')!==src)img.src=src
  img.className=personal?'personal':'river';img.alt=personal?'本人选择的随信照片':spec.alt+'，AI 插画'
 }
 $('paper').className=view==='read'?'paper full':'paper'
 syncSide(canEdit?faceBack:true)
 if(!canEdit){
  $('caption').innerHTML='<span class="tag">'+(personal?'本人配图':'AI 插画 · '+spec.label)+'</span>'+(view==='seal'?button('showAll','展开整封信 ↓','viewLetter'):'')
  if(view==='seal')bind('showAll',()=>{
   const opened=document.body.classList.toggle('expandedLetter')
   $('showAll').setAttribute('aria-expanded',String(opened))
   $('showAll').textContent=opened?'收起预览 ↑':'展开整封信 ↓'
   if(!opened)window.scrollTo(0,0)
  })
  return
 }
 const selected=personal?'custom':spec.key
 if($('caption').dataset.selected===selected&&$('upload'))return
 $('caption').dataset.selected=selected
 $('caption').innerHTML=`<div id="coverSet" role="group" aria-label="选择信件封面">
 ${covers.map(c=>`<button type="button" id="cover-${c.key}" class="scene" aria-label="使用${c.label}封面" aria-pressed="${c.key===selected}"><span class="thumb"><img src="/${c.key}-sm.jpg" alt=""><span class="picked">${icon('check',14)}</span></span><span>${c.label}</span></button>`).join('')}
 <button type="button" class="scene" id="pick" aria-pressed="${personal}"><span class="thumb add">${icon('image',21)}</span><span>${personal?'更换照片':'我的照片'}</span></button>
 </div>
 <input id="upload" type="file" hidden accept="image/png,image/jpeg,image/webp">
 <div class="galleryHint">${personal?button('resetArt','移除照片','removePhoto'):'<span>武汉系列 · AI 插画</span>'}<button type="button" id="switchSide">预览整封信 ↗</button></div>`
 covers.forEach((c,index)=>bind('cover-'+c.key,()=>{
  swapNonce++;chosen=index;custom=false;photo=''
  document.body.dataset.custom='no';faceBack=false;renderPaper(view==='review'?letter:{...letter,body:compose(answers),sign:''},false)
  if($('words')&&q===0)$('words').placeholder=covers[chosen].ink
  $('cover-'+c.key).focus({preventScroll:true})
 }))
 bind('switchSide',()=>full(view==='review'?letter:{...letter,body:compose(answers)||'你的回答会出现在这里。',sign:''},photo||artSrc()))
 bind('resetArt',()=>$('cover-'+covers[chosen].key)?.click())
 bind('pick',()=>$('upload').click())
 $('upload').onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return
  const turn=++swapNonce;e.target.value=''
  if(file.size>12*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){notify('请选择 12 MB 以内的 JPG、PNG 或 WebP 图片');return}
  const at=view
  try{
   const data=await fitPhoto(file)
   if(turn!==swapNonce||view!==at||busy)return
   photo=data;custom=true;faceBack=false
   document.body.dataset.custom='yes';renderPaper(view==='review'?letter:{...letter,body:compose(answers),sign:''},true)
   if($('words')&&q===0)$('words').placeholder='照片里，你最想记住的是……'
   notify('已在本页处理照片，封存前不会上传')
  }catch{notify('照片读取失败，请换张小一点的图片')}
 }
}
function elapsed(){
 if(!start)return '约 3 分钟'
 const n=Math.floor((Date.now()-start)/1000)
 return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
}
setInterval(()=>{if($('clock'))$('clock').textContent=elapsed()},1000)
function begin(){if(!start)start=Date.now()}
function setAnswer(){
 const text=$('words').value;answers[q]=text
 if(text)begin()
 $('count').textContent=text.length+' / 360';$('error').textContent=''
 $('excerpt').textContent=compose(answers)||'从此刻，寄往十年后的今天。'
 $('excerpt').className=compose(answers)?'excerpt':'excerpt blank'
 $('excerpt').scrollTop=$('excerpt').scrollHeight
}
const ferry=`<svg viewBox="0 0 50 34" width="38" height="26" fill="currentColor" aria-hidden="true"><path d="m1 22 6 2h34l8-4-6 9H8zM8 22V11h32v11h-4v-7h-4v7h-5v-7h-4v7h-5v-7h-4v7h-3zM15 5h20v5H15zM24 1h3v5h-3zM5 32h38v1H5z"/></svg>`
function experience(){
 if(busy||$('tripStage'))return
 const end=()=>{
  if(location.search.includes('demo=boat'))history.replaceState(null,'','/')
  if(access.mobile&&!access.paired){showConnect();return}
  if($('words')&&innerWidth>820)$('words').focus({preventScroll:true})
 }
 const invite=access.mobile||!access.url?null:()=>{
  const u=new URL('/?demo=boat',portableOrigin())
  const qr=qrcode(0,'M');qr.addData(u.href);qr.make()
  dialog('请你当一次，十年后的我。',`<p>手机连同一网络，扫码直接体验虚构船票。无需配对，回答只留在参与者自己的页面。</p>
   <div style="display:flex;justify-content:center;margin:20px auto"><img alt="十年往返票虚构体验入口" id="demoQR" style="max-width:100%;width:240px;image-rendering:pixelated" src="${qr.createDataURL(8,32)}"></div>
   <p style="text-align:center;overflow-wrap:anywhere" id="demoAddress"></p>
   <p>本码只含样票地址，不含取信码、配对码或你的答案。请用虚构内容，在可信局域网内演示。</p>`)
  $('demoAddress').textContent=u.href
 }
 demoVoyage([artSrc(0),artSrc(2),artSrc(1)],end,tone,'回到写信',0,invite)
}
function addTrip(){
 const t=letter.trip
 const suggested=suggestQuestion(letter.body)
 dialog('加一张十年往返票',`
  <p>准备一个问题，猜猜未来的你会怎么答。拆信时先看到问题，答完才看到今天的猜想。</p>
  <div class="stack">
   <label>留给未来的问题<input id="myQuestion" maxlength="84" autocomplete="off" spellcheck="false" placeholder="十年后，我还会为了看日落绕路吗？"></label>
   <label>今天的猜想<textarea id="myGuess" rows="3" maxlength="120" autocomplete="off" spellcheck="false" placeholder="我猜那时的我……"></textarea></label>
  </div>
  <p class="notice">问题和猜想随原信一起加密。答题可跳过，不会自动保存回程答案。</p>
  <div class="error" role="alert" id="tripErr"></div>
  <div class="actions">${button('discardTrip',t?'移除这张票':'先不加')}${button('attachTrip',t?'更新往返票':'放进信里','main')}</div>`)
 $('myQuestion').value=t?.question||suggested
 $('myGuess').value=t?.prediction||''
 bind('attachTrip',()=>{
  const trip={question:$('myQuestion').value.trim(),prediction:$('myGuess').value.trim()}
  if(!isTicket(trip)){$('tripErr').textContent='请把问题和猜想都写完。';return}
  if(trip.question===trip.prediction){$('tripErr').textContent='猜想和问题相同。试着写下你觉得会发生的事。';return}
  letter.trip=trip;modal.close();review();$('addTrip').focus()
 })
 bind('discardTrip',()=>{delete letter.trip;modal.close();review()})
}
function previewTrip(){
 if(!isTicket(letter.trip))return ''
 return '<div class="ticketInfo"><b>十年往返票 · 随信封存</b><p>'+safe(letter.trip.question)+'</p><p>当年的猜想　'+safe(letter.trip.prediction)+'</p></div>'
}
function writing(){
 switchTo('write')
 if(window.innerWidth<=820)window.scrollTo(0,0)
 const options=questions(q,answers),prompt=guestQuestions[q]||options[variant[q]%options.length]
 const suggestions=[custom?'照片里，你最想记住的是……':covers[chosen].ink,'我想记得，是因为……','十年后的你，还……吗？']
 renderPaper({...letter,body:compose(answers),sign:''})
 app.innerHTML=`<div class="writeTitle"><div class="chapterId"><i></i>拾年手记<span>·</span>第 ${q+1} / 3 问</div><span class="inline small muted">${icon('clock',15)}<span id="clock">${elapsed()}</span></span></div>
 <h1>写给<em>十年后</em>的自己</h1>
 <p class="lead">${q===0?'三次回答，一封保留你原话的信。':q===1?'再写一个细节，让未来的你想起这一天。':'最后一句，留给 '+until.slice(0,4)+' 年的你。'}</p>
 <div class="stops" aria-label="写信进度">${['此刻','细节','未来'].map((label,i)=>`<button type="button" data-step="${i}" class="stop ${i===q?'here':i<q?'visited':''}" ${i===q?'aria-current="step"':''} ${i>q?'disabled':''}><span>${i<q?icon('check',16):'0'+(i+1)}</span>${label}</button>`).join('')}</div>
 ${q?'<button class="past" id="lastLine" title="返回修改上一问">上一句　“'+safe(answers[q-1])+'”</button>':''}
 <div class="askRow"><label for="words" class="question">${safe(prompt)}</label>${button('swap',icon('change',15)+'换个问法','')}</div>
 <div class="entry"><textarea id="words" spellcheck="false" autocorrect="off" autocomplete="off" rows="4" maxlength="360" placeholder="${suggestions[q]}" aria-describedby="count"></textarea>
 <div class="wordline">${button('hintAI',icon('spark',16)+'给我灵感','inspireBtn')}${button('expand',icon('expand',16)+'专注写','')}<span id="count"></span></div></div>
 ${err}<div class="actions">${q?back('上一问'):button('demo',icon('mail')+'试读示例')}${main(q===2?'整理成信':'下一问')}</div>
 <div class="draftNotice">${icon('lock',14)}<span>确认后才封存 · 刷新会清空本页草稿</span></div>`
 const jump=idx=>{if(idx<q){q=idx;writing()}else $('words').focus()}
 app.querySelectorAll('.stop').forEach(el=>el.onclick=()=>jump(+el.dataset.step))
 bind('lastLine',()=>jump(q-1))
 bind('expand',()=>{setFocusMode(!focused);$('words').focus({preventScroll:true});window.scrollTo(0,0)})
 setFocusMode(focused)
 $('words').value=answers[q];setAnswer()
 bind('swap',()=>{guestQuestions[q]='';variant[q]++;writing()});bind('hintAI',()=>askAI('inspire'))
 bind('boatPreview',experience);bind('demo',example);bind('back',()=>{q--;writing()})
 bind('next',()=>{
  if(!answers[q].trim()){error('只写一句也可以。请先写下你的回答。');$('words').focus();return}
  if(q<2){q++;writing()}
  else{
   const next=compose(answers)
   if(changed&&next!==original){
    dialog('要更新信稿吗？','<p>前面的回答变了。你可以按新回答重新整理，也可以保留手改的信稿。</p><div class="actions">'+button('keep','保留手改稿','other')+button('renew','按新回答整理','main')+'</div>')
    bind('keep',()=>{modal.close();review()});bind('renew',()=>{modal.close();letter.body=original=next;changed=false;review()});return
   }
   if(!changed)letter.body=original=next
   review()
  }
 })
 $('words').oninput=setAnswer
 $('words').onkeydown=e=>{if(!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.key==='Enter')$('next').click()}
 if(q&&window.innerWidth>820)$('words').focus({preventScroll:true})
}
function example(){
 const sample=['今天我一个人坐了趟轮渡。快靠岸的时候，整条江都变成了橘子汽水。','我没急着拍照。船靠了岸，我才发现，自己很久没这样发过呆了。','十年后的你，还会为了看一场日落，特意绕一段路吗？']
 dialog('一封示例信','<p>虚构示例 · 试读不会改动你的内容</p><div class="textBody">'+sample.map(s=>'<p>'+s+'</p>').join('')+'</div><div class="actions">'+button('leave','回到我的信')+button('use','用示例体验三问','main')+'</div><p>使用示例会替换本页的回答、手改稿和未封存的往返票。</p>')
 bind('leave',()=>modal.close());bind('use',()=>{answers=sample.slice();q=0;start=Date.now();letter={from,until,to,sign:'今天的我',body:''};changed=false;original='';variant=[0,0,0];guestQuestions=['','',''];modal.close();writing()})
}
function review(){
 switchTo('review');faceBack=innerWidth>820;renderPaper(letter)
 app.innerHTML=`<div class="row"><div class="kicker">校对信稿</div><div class="tag">尚未保存</div></div><h1>是你想说的话吗？</h1>
 <p class="lead">核对三段原话。你还可以加一张十年往返票。</p>
 <div class="stack">${field('to','称呼','maxlength="35"')}
 <label>正文<textarea rows="6" id="body" maxlength="1600" spellcheck="false" autocomplete="off"></textarea></label>
 ${field('sign','落款（选填）','maxlength="30"')}</div>
 <div class="tools">${button('punctuate',icon('spark',14)+'理顺断句','inspireBtn')}${button('originals','对照我的原话','buttonLink')}${button('full','预览整封信','buttonLink')}</div>
 <button id="addTrip" class="tripRibbon"><span class="ferryBlock">${ferry}</span><span class="tripCopy"><b>${letter.trip?'往返票已放进信里':'加一张十年往返票'}</b><small>${letter.trip?safe(letter.trip.question):'留下问题和猜想，等未来的你亲自来答。'}</small></span><span class="tripGo">${letter.trip?'编辑':'选填'} →</span></button>
 ${err}<div class="actions">${back('回到三问')}${main('设置取信口令')}</div>`
 for(const id of ['to','body','sign']){
  $(id).value=letter[id]
  $(id).oninput=()=>{letter[id]=$(id).value;if(id==='body')changed=letter.body!==original;renderPaper(letter)}
 }
 bind('addTrip',addTrip)
 bind('punctuate',()=>askAI('polish'))
 bind('originals',()=>{
  dialog('三次回答',answers.map((s,i)=>'<h3>第 '+(i+1)+' 问</h3><p style="white-space:pre-wrap;overflow-wrap:anywhere">'+safe(s)+'</p>').join('')+'<div class="actions">'+button('leave','保留信稿')+button('restore','正文恢复原话','main')+'</div>')
  bind('leave',()=>modal.close());bind('restore',()=>{letter.body=original=compose(answers);changed=false;modal.close();review()})
 })
 bind('full',()=>full(letter,photo||artSrc()));bind('back',writing)
 bind('next',()=>{if(!letter.to.trim()||!letter.body.trim())return error('请补上称呼和正文。');seal()})
}
function full(l,image){
 dialog('信件预览','<div class="art"><img id="fullImage" alt="信件配图" style="object-fit:contain"></div><h2>'+safe(l.to)+'</h2><div class="textBody">'+safe(l.body)+'</div><div class="signature">'+safe(l.sign)+'</div><p>'+safe(l.from)+'　→　'+safe(l.until)+'</p>'+previewTrip())
 $('fullImage').src=image
}
function reveal(ids){
 bind('show',()=>{const visible=$(ids[0]).type==='text';for(const id of ids)$(id).type=visible?'password':'text';$('show').textContent=visible?'显示口令':'隐藏口令'})
}
function seal(){
 switchTo('seal');renderPaper(letter)
 app.innerHTML=`<div class="kicker">仅本人取信</div><h1>给这封信上把锁。</h1>
 <p class="lead">口令请和卡片分开保管。遗忘后无法找回。</p>
 ${previewTrip()}
 <div class="stack">${pwd('pass','取信口令 · 至少 10 个字符')}${pwd('repeat','再输入一次')}
 <div class="row">${button('show','显示口令','small')}${button('full','再看一遍全文','small buttonLink')}</div>
 <div class="notice">图文先在本页加密，信箱只保存密文。十年是给自己的约定，持有取信码和口令即可提前读信。</div>
 <label class="check"><input id="consent" type="checkbox" autocomplete="off"><span>我已核对信件和配图，确认这是我的意思，同意加密保存，并已记好口令。</span></label></div>
 ${err}<div class="actions">${back('改信稿')}${button('next',icon('lock')+'确认封存','main')}</div>${waitNote}`
 reveal(['pass','repeat']);bind('full',()=>full(letter,photo||artSrc()));bind('back',review)
 $('next').disabled=true
 $('consent').onchange=()=>{$('next').disabled=!$('consent').checked}
 for(const id of ['pass','repeat'])$(id).oninput=()=>{$('error').textContent=''}
 bind('next',submit)
}
async function submit(){
 if(busy||!$('consent').checked)return
 const pass=$('pass').value
 if(Array.from(pass.trim()).length<10||/^(.)\1+$/u.test(pass)||/^1234567890$/.test(pass))return error('请用至少 10 个字符的独特口令，避免简单重复。')
 if(pass!==$('repeat').value)return error('两次口令不一致，请核对。')
 if(!globalThis.crypto?.getRandomValues)return error('此浏览器无法安全生成随机数。请换用新版浏览器。')
 if(access.mobile&&!access.paired)return needPair()
 const at=++epoch
 const finish=startWait('next','正在加密')
 try{
  const bundle={...letter,photo:photo||await fitPhoto(artSrc()),personal:custom,scene:custom?'custom':covers[chosen].key}
  const envelope=await lock(bundle,pass)
  if(at!==epoch)return
  const res=await fetch('/api/letters',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(envelope),signal:AbortSignal.timeout(30000)})
  if(res.status===401)needPair()
  if(!res.ok)throw Error(res.status)
  const {id}=await res.json()
  if(!/^[a-f0-9]{32}$/.test(id))throw Error('ID')
  if(at!==epoch)return
  receipt={envelope,id,time:elapsed(),trip:isTicket(letter.trip),scene:custom?'river':covers[chosen].key}
  answers=['','',''];original='';letter={from,until,to,sign:'今天的我',body:''};photo='';custom=false
  history.replaceState(null,'','/#read/'+id);done()
 }catch{if(at===epoch&&view==='seal'){
  error(access.mobile&&!access.paired?'需重新配对。草稿已保留，配对后请再次确认封存。':'未收到封存回执。请检查网络和电脑服务，当前草稿仍在本页。')
 }}finally{finish()}
}
function download(name,data,type){
 const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a')
 a.download=name;a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
const link=()=>portableOrigin()+'/#read/'+receipt.id
function backup(){download('拾年-加密信件-'+receipt.id.slice(0,8)+'.html',archive(receipt.envelope),'text/html;charset=utf-8')}
async function copyLink(){
 const url=link()
 try{await navigator.clipboard.writeText(url)
  if(modal.open)$('result').textContent='取信地址已复制，未包含口令。';else notify('取信地址已复制，未包含口令。')
 }catch{dialog('手动复制地址','<p>地址未包含口令，请选中并复制。</p><textarea id="copyText" readonly rows="3">'+safe(url)+'</textarea>');$('copyText').select()}
}
async function saveCard(){
 const {id}=receipt
 const btn=$('saveCard'),old=btn.innerHTML
 btn.disabled=true;btn.textContent='生成中…'
 try{download('拾年-取信卡-'+id.slice(0,8)+'.png',await cardPng(id,link(),!reachable(),receipt.scene),'image/png')}
 catch{notify('取信卡生成失败，请先复制取信地址。')}
 finally{btn.disabled=false;btn.innerHTML=old}
}
function done(){
 switchTo('done')
 renderPaper({from,until,scene:receipt.scene,to:'已封存 · 仅本人可读',body:'愿你在 '+until+'，见字如晤。',sign:''},false)
 $('caption').innerHTML='<span>Mark印　/　NFC 取信卡</span>'
 const qr=qrcode(0,'M');qr.addData(link());qr.make()
 app.innerHTML=`<div class="row"><div class="kicker">已加密保存</div><span class="tag">本次用时 ${receipt.time}</span></div>
 <h1>把这张卡留给未来。</h1>
 <p class="lead">先下载离线信件，再单独收好口令。卡上只放取信地址。</p>
 <div class="ticket"><img alt="取信地址二维码" src="${qr.createDataURL(5,20)}"><div><span class="tag">取信码 · ${connectionLabel()}</span><code id="code">${receipt.id}</code><div class="tools">${button('copy',icon('copy',15)+'复制地址','small')}${button('saveCard',icon('download',15)+'保存取信卡','small')}</div></div></div>
 <div class="pair">${button('backup',icon('download')+'离线信件','main')}${button('card','NFC 写卡','other')}</div>
 <p class="tail">${icon('lock',16)}${reachable()?'配对后可在同网手机上扫码取信。地址会随网络变化，请另存离线信件。':'本机码无法在另一台手机上直接打开。换设备请带走加密的 HTML 文件。'}</p>
 <div class="actions">${button('reset','再写一封')}${button('readNow',(receipt.trip?'体验回程':'试着取信')+icon('arrow'),'sub')}</div>`
 bind('saveCard',saveCard);bind('backup',backup);bind('copy',copyLink);bind('card',card);bind('readNow',()=>openLetter(receipt.id));bind('reset',reset)
}
function card(){
 const url=link(),bytes=ndef(url),hardware=('NDEFReader' in window)&&!local&&window.top===window
 dialog('Mark印 · NFC 写卡',`<p>下方是一条 NDEF 网址记录，${bytes.length} 字节。只写入自己的空白卡，确认卡片可用容量充足。</p>
 <p class="notice">${local?(reachable()?'这条网址可供同网的已配对手机取信，地址随网络变化。可以导出记录，浏览器直接写卡需要 HTTPS 和兼容手机。':'当前记录只供本机验收。跨设备使用需先开通手机连接。'):hardware?'将空白卡靠近手机，点击下方按钮。已有内容的标签不会覆盖。':'当前浏览器没有可用的 Web NFC 写入入口。可以复制地址，使用写卡工具添加网址记录。'}</p>
 <p><code>${safe(url)}</code></p><div class="actions">${button('export','导出 .ndef','other')}${button('copyUrl','复制网址','other')}</div>
 <div class="stack">${button('writeCard','写入空白 NFC 卡','main')}${button('simulate','从这条记录模拟取信','buttonLink')}</div>
 <p id="result" role="status"></p><p>实体卡需要支持 Web NFC 的安卓浏览器、可写标签和使用授权。请用另一台设备回读核对。</p>`)
 bind('copyUrl',copyLink);bind('export',()=>download('Mark-'+receipt.id.slice(0,8)+'.ndef',bytes,'application/octet-stream'))
 bind('simulate',()=>{
  const read=(bytes[4]===4?'https://':'http://')+new TextDecoder().decode(bytes.slice(5))
  if(read!==url)return
  modal.close();openLetter(readCode(read,retrieveId))
 })
 $('writeCard').disabled=!hardware
 bind('writeCard',async()=>{
  if(!hardware)return
  const btn=$('writeCard'),status=$('result')
  const current=new AbortController();ctl=current
  const timer=setTimeout(()=>current.abort(),30000);btn.disabled=true;status.textContent='等待读卡，请将空白卡靠近手机…'
  try{
   await new NDEFReader().write({records:[{recordType:'url',data:url}]},{overwrite:false,signal:current.signal})
   status.textContent='设备报告写入完成，请用另一台设备回读核对。'
  }catch{status.textContent='未写入。请核对授权、卡内是否为空、卡片是否可写并重新靠近。'}
  finally{clearTimeout(timer);btn.disabled=false}
 })
}
function retrieval(){
 if(busy)return
 if(receipt&&view!=='read')return openLetter(receipt.id)
 dialog('凭码取信',`<p>输入卡片上的 32 位取信码，或粘贴本站的取信地址。口令只在下一步使用。</p><div class="stack">${field('lookup','取信码或完整地址','placeholder="粘贴取信码或网址" spellcheck="false"')}${button('lookupBtn','找到我的信','main')}</div><p id="lookupError" role="alert"></p><p>如果保存了离线文件，直接在浏览器里打开那份 HTML 即可。</p>`)
 bind('lookupBtn',()=>{
  const id=readCode($('lookup').value,retrieveId)
  if(!id){$('lookupError').textContent='格式不对，请使用本站地址或 32 位取信码。';return}
  if(hasDraft()){guard(()=>openLetter(id));return}
  modal.close();openLetter(id)
 })
 $('lookup').onkeydown=e=>{if(e.key==='Enter')$('lookupBtn').click()}
}
function hasDraft(){return ['write','review','seal'].includes(view)&&(answers.some(s=>s.trim())||custom||letter.body)}
function guard(fn){
 dialog('离开这封草稿？','<p>尚未封存的文字和照片不会保存。离开后无法还原。</p><div class="actions">'+button('leave','继续写')+button('agree','放弃草稿并离开','main')+'</div>')
 bind('leave',()=>modal.close());bind('agree',()=>{modal.close();fn()})
}
function reset(){
 if(busy)return
 if(hasDraft())return guard(()=>{location.replace('/')})
 if(view==='done'){
  dialog('收好离线信件了吗？','<p>这里没有信件列表。请先下载加密副本或保存完整的取信地址。</p><div class="actions">'+button('again','下载离线信件','other')+button('go','开始新信','main')+'</div>')
  bind('again',backup);bind('go',()=>location.replace('/'));return
 }
 location.replace('/')
}
function openLetter(id){
 const session=++epoch
 switchTo('open')
 answers=['','',''];letter={from,until,to,body:'',sign:''};photo='';original='';custom=false;changed=false
 history.replaceState(null,'','/#read/'+id)
 receipt={id};renderPaper({from:'MARK',until:'PRIVATE',to:'给未来的自己',body:'凭取信口令，读一封只属于你的信。',sign:''},false)
 $('postmark').innerHTML=stamp('✦')
 app.innerHTML=`<div class="kicker">私人信件</div><h1>见字如晤。</h1><p class="lead">取信码 ${safe(id.slice(0,5))} … ${safe(id.slice(-5))}　·　口令只在浏览器内使用。</p>
 <div class="stack">${pwd('key','取信口令')}<div class="row">${button('show','显示口令','small')}<span class="tag">忘记口令无法找回</span></div></div>
 ${err}<div class="actions">${button('return','写一封新信')}${button('unlock',icon('mail')+'拆开信件','main')}</div>${waitNote}`
 bind('return',reset);reveal(['key'])
 $('key').onkeydown=e=>{
  if(e.key!=='Enter'||e.isComposing)return
  e.preventDefault()
  if(!busy&&!e.repeat)$('unlock').click()
 }
 bind('unlock',async()=>{
  if(busy||session!==epoch)return
  const pass=$('key').value
  if(!pass)return error('请输入封存时的口令。')
  $('error').textContent=''
  const finish=startWait('unlock','正在取信')
  let envelope
  try{
   // Only a failed read can be replayed. Never repeat a submission or
   // a failed password, and check the paired session on every attempt.
   for(let attempt=0;attempt<2;attempt++){
    try{
     const response=await fetch('/api/letters/'+id,{cache:'no-store',signal:AbortSignal.timeout(attempt?30000:15000)})
     if(session!==epoch)return
     if(response.status===401){needPair();return error('请在重新配对后再取信。')}
     if(response.status===404)return error('信箱里没有这封信。请核对地址，或直接打开离线文件。')
     if(!response.ok)return error('信箱暂时无法读取，请稍后再试。')
     envelope=await response.json()
     break
    }catch(e){
     if(session!==epoch)return
     if(attempt||!['AbortError','NetworkError','TimeoutError','TypeError'].includes(e.name))throw e
     $('unlock').textContent='连接中断，正在重试…'
    }
   }
   if(session!==epoch)return
   $('unlock').textContent='正在解密…'
   const l=await unlock(envelope,pass)
   if(session!==epoch)return
   $('key').value='';receipt.envelope=envelope;receipt.scene=l.personal?'river':covers[artIndex(l.scene)].key
   function ticketReveal(reply){
    voyage(l,{answer:reply,preserve:packReply,onTheme:tone,make:keepTicket,read:renderRead,exit:()=>openLetter(id)})
   }
   function renderRead(reply=''){
    if(session!==epoch)return
    switchTo('read');renderPaper(l,l.personal)
   app.innerHTML=`<div class="kicker">已在本页解密</div><h1>好久不见。</h1><p class="lead">写于 ${safe(l.from)}，约好 ${safe(l.until)} 再读。</p><div class="stack">${isTicket(l.trip)?button('seeTrip',ferry+(reply?'回看十年往返票':'打开十年往返票'),'other'):''}${button('full','展开信件' ,'other')}${button('backup',icon('download')+(reply?'下载原信（不含回信）':'下载加密离线信件'),'other')}<div class="pair">${button('saveCard','补存取信卡','other')}${button('card','NFC 写卡','other')}</div>${button('again',icon('lock')+'重新锁好','main')}</div><p class="tail">读完后记得锁好。照片和正文不会出现在浏览器的取信地址里。</p>`
   bind('seeTrip',()=>ticketReveal(reply));bind('saveCard',saveCard);bind('card',card);bind('backup',backup);bind('full',()=>full(l,l.photo));bind('again',()=>openLetter(id))
   }
   if(isTicket(l.trip))ticketReveal('')
   else renderRead()
  }catch{if(session===epoch)error(envelope?'未能解密，请检查口令或文件是否完整。':'暂时无法连接信箱，请检查本机服务。')}
  finally{finish()}
 })
}
bind('phone',()=>{if(!busy)showConnect()});bind('get',retrieval)
bind('boatPreview',experience)
bind('home',()=>{
 if(busy)return
 if(view==='write'){$('words').focus();return}
 if(view==='review'){$('body').focus();return}
 if(view==='seal'){review();return}
 reset()
})
bind('about',()=>dialog('如何保管这封信？',`<h3>01　留住原话</h3><p>三轮对话可随时换题，正文只按回答分段。草稿停留在内存，刷新会丢失。在共用设备上请使用虚构示例。</p><h3>02　分开放好卡和口令</h3><p>本人勾选并确认后，图文在浏览器加密。取信卡和地址不含口令。任何同时得到两者的人都能读信，请勿公开。这里没有公开或自动投递功能。</p><h3>03　给未来留一份离线副本</h3><p>封存后下载加密 HTML，用电脑浏览器断网打开测试。回程回答可在揭晓页点「加密留存」另存，不会改变原信。另存口令，定期检查文件。卡片网址依赖原服务和数据库持续可用。同网手机请先配对。换网后请凭取信码在新地址取信。</p><p>十年是约定阅读日期，随时可以凭口令取信。没有十年托管或定时投递承诺。</p>`))
bind('tech',async()=>{
 dialog('模型与运行状态',`<p>拾年 1.4.0　·　SAIG T06 #33</p><div class="route"><div><b>03</b>引导问题</div><div><b id="countBox">…</b>本库密文数</div><div><b>${completed}</b>本页模型回复</div></div><p class="notice" id="health" role="status">正在查询本机信箱…</p>
 <h3>实时追问　[1]</h3><p>拾年 Shinian Topic NB 1.0，自建中文双字多项式朴素贝叶斯分类器。随页训练四种话题，只建议下一问。判断可能偏离，可手动换题。成信只做分段。</p>
 <h3>预置插画　[2]</h3><p>《江城落日》《东湖樱雨》《黄鹤月夜》由 OpenAI 图像生成工具在制作期绘制，底层版本未披露。编码与测试由 OpenAI Codex 辅助。配图和取信口令不会发送给模型。</p>
 <h3>大模型助手　[4]</h3><p>DeepSeek V4.1 Flash 1214 · ${access.model?safe(access.model):'未配置'}。灵感、追问与断句仅在本人确认后联网。使用帮助从核实过的条目中选取。生成内容需本人检查。</p>
 <h3>封存路径　[3]</h3><p>本人确认后，浏览器优先使用原生 Web Crypto 加密图文。内网浏览器缺少该接口时，优先使用本机 WebAssembly 兼容库，加载失败则使用本地 JavaScript。Python 服务只将加密信封写入 SQLite。这里仅显示本库总数。</p>
 <p>[1] <a target="_blank" rel="noopener noreferrer" href="https://scikit-learn.org/stable/modules/naive_bayes.html#multinomial-naive-bayes">scikit-learn · Multinomial Naive Bayes</a>（方法参考）<br>[2] <a target="_blank" rel="noopener noreferrer" href="https://platform.openai.com/docs/guides/image-generation">OpenAI · Image generation</a><br>[3] <a target="_blank" rel="noopener noreferrer" href="https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/deriveKey">MDN · deriveKey</a><br>[4] <a target="_blank" rel="noopener noreferrer" href="https://api-docs.deepseek.com/quick_start/pricing/">DeepSeek · Models &amp; Pricing</a></p>`)
 const el=$('health'),n=$('countBox')
 try{const r=await fetch('/api/health',{cache:'no-store'}),s=await r.json()
 if(s.app!=='shinian')throw Error('app')
 n.textContent=s.count;el.textContent='信箱在线 · '+(access.mobile?'已配对手机':'电脑端')+' · '+(globalThis.crypto?.subtle?'Web Crypto':'本页兼容加密')
 }catch{el.textContent='无法连接本机信箱。请重启服务。'}
})
window.addEventListener('pagehide',()=>{
 epoch++;stopWait?.();ctl?.abort();$('assistant').close();$('connect').close();modal.close();modal.querySelector('.inner').replaceChildren()
 app.replaceChildren();$('paper').replaceChildren();$('caption').replaceChildren();$('landscape').removeAttribute('src')
 photo='';answers=[];original='';letter=null;receipt=null
})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
window.addEventListener('beforeunload',e=>{if(busy&&view==='seal'){e.preventDefault();e.returnValue=true}})
if(window.visualViewport){
 const keyboard=()=>document.body.classList.toggle('keyboardOpen',window.visualViewport.height<window.innerHeight*.76&&!!document.activeElement?.matches('input,textarea'))
 window.visualViewport.addEventListener('resize',keyboard)
 document.addEventListener('focusout',()=>setTimeout(keyboard,80))
}
await setup()
if(!access.mobile&&['127.0.0.1','localhost'].includes(location.hostname))$('inspector').hidden=false
const initial=retrieveId(location.href)
if(initial)openLetter(initial)
else{
 writing()
 if(new URLSearchParams(location.search).get('demo')==='boat'){
  // Only fictional, non-persistent material can be previewed without a paired phone.
  if($('connect').open)$('connect').close()
  experience()
 }
}
