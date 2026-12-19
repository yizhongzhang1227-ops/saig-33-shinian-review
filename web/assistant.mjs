import {localHint} from './nudge.mjs'
import {access,needPair} from './connect.mjs'
const $=id=>document.getElementById(id)
const dialog=$('assistant')
const target=dialog.querySelector('.inner')
const options={
 inspire:['找灵感','写一个不含姓名的主题，看看从哪里落笔。','我想写下毕业前最后一次坐轮渡的心情。'],
 follow:['问我一句','告诉我你想聊的主题，我会试着问一个更具体的问题。','想记住第一次独自旅行时的一场雨。'],
 polish:['理顺句子','只调整断句、空格和标点，保留原有字词与语序。','我还没想好以后去哪里 但今天的风我会记很久'],
 help:['使用帮助','问问配对、换图、封存、取信或离线文件怎么用。','换了手机，怎么读之前写的信？']
}
const issues={
 private:'可能包含隐私。请去掉姓名、联系方式、编号和口令，只保留一个普通主题。',
 unsafe:'这段内容不适合交给写信助手。请改写为一个简短的写信问题。',
 busy:'当前请求较多，请稍后再试。',offline:'这台电脑没有配置模型通道，可以继续用本机三问写信。',
 timeout:'本次等待超时。原稿未改，你可以稍后重试。',unavailable:'暂时连不上模型。原稿不受影响，请稍后重试。',
 unverified:'模型的回复没有通过核对，未采用。可缩短文字再试一次。'
}
// Keep obvious identifiers off the LAN as well as out of the upstream model.
function sensitive(value){
 const s=value.normalize('NFKC').replace(/[\s\u200b-\u200d\ufeff]/gu,'')
 return /[0-9](?:[-·]?[0-9]){5,}|[a-zA-Z0-9_-]{24,}|https?:\/\/|www\.|@|身份证|手机号|护照号|联系方式|详细住址|门牌号|银行卡|(?:取信码|密码|口令|密钥|配对码)(?:为|是|[:=])(?!(?:什么|几位|多少|怎样|怎么))\S{2,}/u.test(s)
}
export let completed=0
let task=null
dialog.addEventListener('close',()=>{task?.abort();task=null;target.replaceChildren()})
export function assistant({step,view,content,onFollow,onPolish,defaultMode}){
 if(access.mobile&&!access.paired)return needPair()
 let mode=defaultMode||({write:'inspire',review:'polish'}[view]||'help')
 const isEditor=['write','review'].includes(view)
 target.innerHTML=`<div class="row"><h2 id="assistantTitle">大模型助手</h2><button class="close" aria-label="关闭大模型助手" id="aiClose">×</button></div>
 <div class="aiModel"><span class="indicator"></span><span id="modelName"></span></div>
 <div class="aiModes" aria-label="选择帮助类型">${Object.entries(options).map(([id,v])=>'<button id="mode-'+id+'" type="button">'+v[0]+'</button>').join('')}</div>
 <section class="nudge" aria-label="本机提示">
  <div class="row"><strong id="localBadge">本机提示 · 未联网</strong><button id="newHint" type="button">换一句</button></div>
  <p id="hintLine"></p>
  <button id="adoptHint" type="button">用这个问题，继续写</button>
 </section>
 <p id="aiHint"></p>
 <div class="row askLabel"><label for="aiInput">只发送下框文字</label><button id="aiUse" class="buttonLink small" type="button">用本段填入</button></div>
 <textarea rows="3" id="aiInput" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="600"></textarea>
 <div class="wordline"><button type="button" id="aiExample">填入虚构示例</button><span id="aiCount"></span></div>
 <p class="aiPrivacy" id="aiPrivacy"></p>
 <button class="main wide" id="aiSend" type="button">确认发送给 DeepSeek</button>
 <section class="aiResult" id="aiResult" role="status" hidden><strong id="aiSource"></strong><p id="aiAnswer"></p><div id="aiOptions" class="tools"></div></section>`
 const area=$('aiInput'),send=$('aiSend'),result=$('aiResult'),output=$('aiAnswer'),source=$('aiSource'),dest=$('aiOptions'),hint=$('aiHint')
 $('modelName').textContent=access.model?'DeepSeek V4.1 Flash 1214 · 联网使用 [4]':'通道未配置 · 可用本机三问'
 if(!access.model)target.querySelector('.indicator').classList.add('off')
 $('aiPrivacy').textContent='点击确认才会把上框文字、功能与第几问发给外部模型。不会自动带上信件、照片、口令或历史。请先去掉私人信息。'+(access.mobile&&location.protocol==='http:'?' 手机到电脑为 HTTP，仅用虚构内容。':'')
 let index=0
 function refreshHint(){
  const a=localHint(mode,area.value.trim(),step,index)
  $('localBadge').textContent='本机'+a.label+' · 不联网'
  $('hintLine').textContent=a.text
  const writing=mode==='inspire'||mode==='follow'
  $('newHint').hidden=!writing
  $('adoptHint').hidden=!(view==='write'&&writing)
 }
 $('newHint').onclick=()=>{index++;refreshHint()}
 $('adoptHint').onclick=()=>{
  const text=$('hintLine').textContent
  dialog.close()
  onFollow(text,'local')
 }
 function update(){
  index=0;refreshHint()
  $('aiCount').textContent=area.value.length+' / 600'
  send.disabled=!access.model||!area.value.trim()||!!task
  if(!access.model)send.textContent='未配置联网模型，可直接用本机提示'
  result.hidden=true;dest.replaceChildren()
 }
 function select(k){
  if(task)return
  mode=k;hint.textContent=options[k][1];area.placeholder=options[k][2]
  for(const name in options)$('mode-'+name).setAttribute('aria-pressed',String(name===k))
  $('aiUse').hidden=!(isEditor&&content.trim()&&k!=='help'&&content.length<=600)
  $('aiUse').textContent=view==='review'?'填入正文供核对':'填入本题回答'
  if(k==='polish'&&content.length>600)hint.textContent+=' 正文较长，请复制其中一段，最多 600 个字符。'
  update()
 }
 for(const key in options)$('mode-'+key).onclick=()=>select(key)
 $('aiClose').onclick=()=>dialog.close()
 $('aiUse').onclick=()=>{area.value=content;update();area.focus()}
 $('aiExample').onclick=()=>{area.value=options[mode][2];update();area.focus()}
 area.oninput=update
 function action(label,fn){
  const el=document.createElement('button');el.type='button';el.className='other';el.textContent=label
  el.onclick=()=>{dialog.close();fn()};dest.append(el)
 }
 function lock(state){
  area.readOnly=state;send.disabled=state
  for(const el of target.querySelectorAll('.aiModes button,#aiUse,#aiExample'))el.disabled=state
  send.textContent=state?'正在向 DeepSeek 提问…':'再次确认发送'
 }
 send.onclick=async()=>{
  const text=area.value.trim()
  if(task||!text||!access.model)return
  if(sensitive(text)){
   result.hidden=false;source.textContent='已在本页拦截，未发送';output.textContent=issues.private
   dest.replaceChildren();result.scrollIntoView({block:'nearest'});return
  }
  const current=new AbortController();task=current;lock(true);result.hidden=false;dest.replaceChildren()
  source.textContent='已发送这一次提问';output.textContent='正在等回复。可以先用上方的本机提示继续写。'
  const gentle=setTimeout(()=>{
   if(task===current&&dialog.open)output.textContent='服务回复较慢。你可以用本机提示继续，迟到的回复不会改动你的信稿。'
  },3500)
  const timer=setTimeout(()=>current.abort(),19000)
  try{
   const r=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode,text,step}),signal:current.signal})
   if(task!==current||!dialog.open)return
   if(r.status===401){dialog.close();needPair();return}
   if(!r.ok)throw Error('request')
   const reply=await r.json()
   if(task!==current||!dialog.open)return
   if(!reply.answer||!reply.model||reply.reason){
    source.textContent='本次未获得可用的联网回复'
    output.textContent=(issues[reply.reason]||issues.unavailable)+' 本机提示仍可用。'
   }else{
    completed++
    source.textContent=mode==='help'?'DeepSeek · 匹配本机说明':mode==='inspire'?'DeepSeek · 写作示例，未加入信稿':'DeepSeek · '+options[mode][0]
    output.textContent=reply.answer
    if(mode==='follow'&&view==='write')action('用它替换本题提问',()=>onFollow(reply.answer))
    if(mode==='polish'&&isEditor&&text===content.trim()&&reply.answer.length<=(view==='write'?360:1600))action('采用断句，保留原词',()=>onPolish(reply.answer))
    action('返回'+(isEditor?'信稿':'页面'),()=>{})
   }
  }catch(e){
   if(task===current&&dialog.open){source.textContent='本次未收到回复';output.textContent=e.name==='AbortError'?issues.timeout:issues.unavailable}
  }finally{
   clearTimeout(timer);clearTimeout(gentle)
   if(task===current){task=null;lock(false);if(dialog.open&&result.isConnected)result.scrollIntoView({block:'nearest'})}
  }
 }
 select(mode);dialog.showModal();dialog.scrollTop=0
}
