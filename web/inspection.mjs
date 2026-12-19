const $=id=>document.getElementById(id)
const sel=$('appearance')
function apply(){document.documentElement.dataset.theme=sel.value}
try{sel.value=localStorage.getItem('shinian-theme')||'native'}catch{}
apply()
sel.onchange=()=>{apply();try{localStorage.setItem('shinian-theme',sel.value)}catch{}}
const names={id:'随机编号',v:'格式版本',salt:'盐值',iv:'初始向量',box:'图文密文'}
let first=null
async function refresh(){
 if($('refresh').disabled)return
 $('refresh').disabled=true
 try{
  const res=await fetch('/api/inspection',{cache:'no-store',signal:AbortSignal.timeout(4000)})
  if(!res.ok)throw Error('unavailable')
  const {version,storage,session,channel}=await res.json()
  if(first===null)first=storage.rows
  for(const id of ['reads','writes','answered','unanswered'])$(id).textContent=String(session[id])
  $('rows').textContent=String(storage.rows)
  const delta=storage.rows-first
  $('change').textContent=delta===0?'与本页首次核对时一致':'比首次核对'+(delta>0?'增加 ':'减少 ')+Math.abs(delta)+' 封'
  $('fields').replaceChildren(...storage.columns.map(key=>{
   const el=document.createElement('div'),b=document.createElement('b')
   el.className='pill';b.textContent=key;el.append(b,document.createTextNode(names[key]));return el
  }))
  $('storageCheck').textContent=!storage.standard?'表结构与预期不符，请核对版本。':storage.rows===0?'信箱为空，未保存草稿。':storage.complete+' / '+storage.rows+' 条符合信封格式'
  $('model').textContent=channel||'未配置联网模型'
  $('range').textContent='拾年 '+version
  $('notice').textContent='核对完成　'+new Date().toLocaleTimeString('zh-CN',{hour12:false})
 }catch{
  for(const id of ['rows','writes','reads','answered','unanswered','model','change','storageCheck'])$(id).textContent='—'
  $('fields').replaceChildren()
  $('notice').textContent='请在运行服务的电脑上打开此页，检查连接后重试。'
 }finally{$('refresh').disabled=false}
}
$('refresh').onclick=refresh
addEventListener('pageshow',refresh)
