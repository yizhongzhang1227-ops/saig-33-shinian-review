// A phone session authorizes the API, never the contents of any letter.
const $=id=>document.getElementById(id)
const box=$('connect')
const panel=box.querySelector('.inner')
const origin=location.origin
const inBrowser=['127.0.0.1','localhost','[::1]'].includes(location.hostname)
export const access={mobile:!inBrowser,paired:inBrowser,model:'',url:'',ttl:0}
export function portableOrigin(){return access.url?new URL(access.url).origin:origin}
export function reachable(){return !['127.0.0.1','localhost','[::1]'].includes(new URL(portableOrigin()).hostname)}
export const connectionLabel=()=>!reachable()?'仅本机':portableOrigin().startsWith('https:')?'已配对设备':'同网配对设备'
export function readCode(str,parse){
 const result=parse(str)
 if(result)return result
 try{
  const u=new URL(str)
  if(u.origin===portableOrigin()&&!u.username&&!u.password&&!u.search&&u.pathname==='/'&&/^#read\/[0-9a-f]{32}$/.test(u.hash))return u.hash.slice(6)
 }catch{}
 return ''
}
let timer, refreshInProgress=false
async function request(path,data){
 const o={cache:'no-store',signal:AbortSignal.timeout(6000)}
 if(data!==undefined)Object.assign(o,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const res=await fetch('/api/'+path,o)
 if(!res.ok)throw Error(String(res.status))
 return res.json()
}
function nav(){
 $('phonespan').textContent=access.mobile?(access.paired?'已配对':'配对手机'):'手机连接'
 $('phone').classList.toggle('connected',access.mobile&&access.paired)
}
async function status(){
 const {mobile,paired,model,url,ttl,code}=await request('access')
 if(typeof mobile!=='boolean'||typeof paired!=='boolean')throw Error('access')
 Object.assign(access,{mobile,paired,model,url,ttl});nav()
 return code
}
function frame(title,content){
 clearInterval(timer)
 panel.innerHTML='<div class="row"><h2 id="connectName">'+title+'</h2><button id="dismiss" class="close" aria-label="关闭连接窗口">×</button></div>'+content+'<p id="pairStatus" role="status"></p>'
 $('dismiss').onclick=()=>box.close()
 if(!box.open)box.showModal()
 box.scrollTop=0
}
function advice(){
 return location.protocol==='https:'?'请只在你信任的设备上配对。':'仅限可信 Wi-Fi 或个人热点。局域网使用 HTTP，演示请用虚构内容，勿输入真实隐私或常用密码。'
}
box.addEventListener('close',()=>{clearInterval(timer);panel.replaceChildren()})
function mobilePrompt(code=''){
 frame('连接电脑上的拾年',`<p>两台设备先连入同一网络。在电脑点「手机连接」，用这里的输入框填写六位配对码。</p>
  <div class="notice pairNote">${advice()}</div>
  <label class="pairLabel">一次性配对码<input id="pairNumber" type="text" autocomplete="off" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="· · · · · ·"></label>
  <button class="main wide" id="pairSubmit">配对这台手机</button>
  <p>配对只授权访问服务，读信仍需取信码和口令。配对最长有效 8 小时。</p>`)
 const input=$('pairNumber'),btn=$('pairSubmit'),feedback=$('pairStatus')
 input.value=code
 if(code)feedback.textContent='已从二维码填入配对码，确认网络后点上方按钮。'
 input.oninput=()=>input.value=input.value.replace(/[^0-9]/g,'').slice(0,6)
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)btn.click()}
 btn.onclick=async()=>{
  if(!/^\d{6}$/.test(input.value)){feedback.textContent='请输入六位数字。';return}
  btn.disabled=true;feedback.textContent='正在核对配对码…'
  try{
   await request('pair',{code:input.value});await status()
   if(!access.paired)throw Error('cookies')
   box.close();$('phone').focus({preventScroll:true})
  }catch(e){
   feedback.textContent=e.message==='429'?'尝试过多，请稍后再试。':e.message==='401'?'配对码已过期、已使用或不正确。请查看电脑上的新码。':e.message==='cookies'?'浏览器未保存会话，请允许此站点的 Cookie。':'连不上电脑，请检查同一网络及电脑服务。'
   btn.disabled=false
  }
 }
}
function paired(){
 frame('已连接这台手机',`<p>你可以使用同一个信箱、独立写信或凭码取信。配对不会同步草稿或自动打开信件。</p><p class="notice">${advice()}</p>
 <p>断开连接会清空本页未保存的草稿，请先保管好自己的信。</p><div class="actions"><button id="stay">保持连接</button><button class="other" id="stopPair">断开并清空本页</button></div>`)
 $('stay').onclick=()=>box.close()
 $('stopPair').onclick=async()=>{
  try{await request('unpair',{});location.replace('/')}catch{$('pairStatus').textContent='未能断开连接，请从电脑撤销。'}
 }
}
function desktop(code){
 if(!access.url||!code){
  frame('手机连接','<p>当前没有可用的手机端口。请让电脑连接可信的局域网，再重新启动拾年。测试和单机模式可以只开放电脑端。</p><div class="stack"><button id="reloadPair" class="main">重新检查</button></div>')
  $('reloadPair').onclick=showConnect;return
 }
 frame('手机接着用',`<p>电脑和手机连接同一 Wi-Fi 或个人热点。用手机相机扫码，确认配对后就能写信和取信。</p>
 <div class="scanBox"><img id="pairQr" alt="拾年手机配对二维码"><div><div class="tag">也可手动输入配对码</div><strong id="pairCode"></strong><div class="muted small" id="expires"></div></div></div>
 <div class="urlLine"><code id="pairUrl"></code><button class="sub" id="copyPair">复制网址</button></div>
 <p class="notice">配对码仅用一次，切勿转发。配对不传草稿或口令。局域网 HTTP 仅供可信网络演示，避免输入真实隐私。</p>
 <div class="actions"><button id="revoke" class="sub">撤销已配对设备</button><button id="pairEnd" class="main">完成</button></div>`)
 const label=$('expires'),qr=$('pairQr'),res=$('pairStatus')
 let last='',expires=0,tick=0
 function paint(key){
  if(!qr.isConnected)return
  if(last!==key){
   const q=qrcode(0,'M')
   q.addData(new URL('/#pair/'+key,access.url).href);q.make()
   qr.src=q.createDataURL(6,24)
   $('pairUrl').textContent=access.url;$('pairCode').textContent=key
   if(last)res.textContent='原配对码已失效，已为下一台设备更新。'
   last=key
  }
  expires=Date.now()+access.ttl*1000;label.textContent='约 '+access.ttl+' 秒有效'
 }
 paint(code)
 $('copyPair').onclick=async()=>{
  try{await navigator.clipboard.writeText(access.url);res.textContent='已复制手机网址，不含配对码。'}
  catch{const r=document.createRange();r.selectNodeContents($('pairUrl'));const s=getSelection();s.removeAllRanges();s.addRange(r);res.textContent='请复制选中的网址。'}
 }
 $('pairEnd').onclick=()=>box.close()
 $('revoke').onclick=()=>{
  const revoke=$('revoke');revoke.textContent='确认断开所有手机'
  revoke.onclick=async()=>{try{await request('revoke',{});await showConnect();if($('pairStatus'))$('pairStatus').textContent='所有旧配对已撤销。'}catch{res.textContent='未能撤销，请重试。'}}
 }
 timer=setInterval(async()=>{
  const left=Math.max(0,Math.ceil((expires-Date.now())/1000))
  label.textContent=left?'约 '+left+' 秒有效':'正在更新…'
  if((++tick%4!==0&&left>0)||refreshInProgress||!qr.isConnected)return
  refreshInProgress=true
  try{const n=await status();if(n)paint(n)}catch{res.textContent='电脑服务暂时不可用。'}
  finally{refreshInProgress=false}
 },1000)
}
export async function showConnect(){
 try{
  const code=await status()
  if(access.mobile)return access.paired?paired():mobilePrompt()
  desktop(code)
 }catch{
  frame('未能连接服务','<p>请检查电脑是否在运行新版拾年，手机和电脑是否连接同一网络。恢复后重新检查。</p><button class="main" id="retryConnect">重新检查</button>')
  $('retryConnect').onclick=showConnect
 }
}
export function needPair(){access.paired=false;nav();mobilePrompt()}
export async function setup(){
 const match=location.hash.match(/^#pair\/(\d{6})$/)
 if(match)history.replaceState(null,'','/')
 nav()
 try{await status()}catch{
  if(!inBrowser){await showConnect()}return
 }
 if(access.mobile&&!access.paired)mobilePrompt(match?.[1])
}
