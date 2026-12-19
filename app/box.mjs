import {isTicket,keepTicket,voyage} from './trip.mjs'
// Stable v1 envelope. The offline reader embeds only the native Web Crypto path.
function un64(s){
 if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(s)
 const text=atob(s),a=new Uint8Array(text.length)
 for(let i=0;i<a.length;i++)a[i]=text.charCodeAt(i)
 return a
}
function to64(b){
 const a=b instanceof Uint8Array?b:new Uint8Array(b)
 if(typeof a.toBase64==='function')return a.toBase64()
 let s=''
 for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192))
 return btoa(s)
}
async function derive(pass,salt){
 const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
// Keep the worker one-shot. Never cache a passphrase, key or decrypted text.
function measured(mode,engine,t0){
 if(typeof window!=='undefined'&&typeof CustomEvent==='function'){
  window.dispatchEvent(new CustomEvent('shinian-crypto',{detail:{
   engine,mode,ms:Math.round(performance.now()-t0)
  }}))
 }
}
async function workerBox(url,message){
 let worker
 try{worker=new Worker(url,{type:'module'})}catch{return null}
 try{
  return await new Promise((resolve,reject)=>{
   worker.onmessage=({data})=>{
    if(data==='unavailable')return resolve(null)
    if(data instanceof Uint8Array)return resolve(data)
    reject(Error('box'))
   }
   worker.onmessageerror=()=>reject(Error('worker'))
   worker.onerror=event=>{event.preventDefault();resolve(null)}
   worker.postMessage(message)
  })
 }finally{worker.terminate()}
}
async function mobileBox(mode,pass,salt,iv,data){
 const password=new TextEncoder().encode(pass)
 const message={mode,password,salt,iv,data}
 const t0=performance.now()
 let engine='compat'
 try{
  if(typeof Worker==='function'){
   if(typeof WebAssembly==='object'){
    engine='wasm'
    const fast=await workerBox(new URL('./vendor/fast-box.mjs',import.meta.url),message)
    if(fast)return fast
   }
   engine='compat'
   const original=await workerBox(new URL('./vendor/mobile-box.mjs',import.meta.url),message)
   if(original)return original
  }
  const {processBox}=await import('./vendor/mobile-box.mjs')
  return await processBox(message)
 }finally{
  password.fill(0);measured(mode,engine,t0)
 }
}
// Use the same v1 envelope for standalone replies. The offline HTML receives
// only this native-capable function, never a network URL or script loader.
async function sealEnvelope(letter,pass,compat){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const data=new TextEncoder().encode(JSON.stringify(letter))
 const box=compat?await compat('encrypt',pass,salt,iv,data)
  :await crypto.subtle.encrypt({name:'AES-GCM',iv},await derive(pass,salt),data)
 return {v:1,salt:to64(salt),iv:to64(iv),box:to64(box)}
}
export async function lock(letter,pass){
 const t0=performance.now()
 const e=await sealEnvelope(letter,pass,crypto.subtle?null:mobileBox)
 if(crypto.subtle)measured('encrypt','native',t0)
 return e
}
async function openLetter(e,pass,compat){
 if(e.v!==1)throw Error('version')
 const iv=un64(e.iv),salt=un64(e.salt),box=un64(e.box)
 if(iv.length!==12||salt.length!==16||box.length<16)throw Error('format')
 const data=compat
  ?await compat('decrypt',pass,salt,iv,box)
  :await crypto.subtle.decrypt({name:'AES-GCM',iv},await derive(pass,salt),box)
 const l=JSON.parse(new TextDecoder().decode(data))
 if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(l.photo)||!l.body||!l.to)throw Error('format')
 return l
}
export async function unlock(e,pass){
 if(!crypto.subtle)return openLetter(e,pass,mobileBox)
 const t0=performance.now()
 try{return await openLetter(e,pass,null)}finally{measured('decrypt','native',t0)}
}
export function ndef(url){
 const u=new URL(url)
 if(!/^https?:$/.test(u.protocol)||u.username||u.password||u.origin!==location.origin||u.pathname!==new URL('./',location.href).pathname||u.search||!/^#read\/[a-f0-9]{32}$/.test(u.hash))throw Error('url')
 const scheme=u.protocol==='https:'?4:3
 const tail=new TextEncoder().encode(u.href.split('://')[1])
 if(tail.length>254)throw Error('length')
 return new Uint8Array([0xd1,1,tail.length+1,0x55,scheme,...tail])
}
export function retrieveId(s){
 const str=s.trim()
 if(/^[a-f0-9]{32}$/.test(str))return str
 try{const u=new URL(str);if(u.origin===location.origin&&u.pathname===new URL('./',location.href).pathname&&!u.search&&!u.username&&!u.password&&/^#read\/[a-f0-9]{32}$/.test(u.hash))return u.hash.slice(6)}catch{}
 return ''
}
export async function fitPhoto(file){
 const img=new Image()
 const url=typeof file==='string'?file:URL.createObjectURL(file)
 try{
  img.src=url;await img.decode()
  const c=document.createElement('canvas'),ctx=c.getContext('2d')
  const ratio=Math.min(1,1320/img.naturalWidth,1100/img.naturalHeight)
  c.width=Math.max(1,Math.round(img.naturalWidth*ratio));c.height=Math.max(1,Math.round(img.naturalHeight*ratio))
  ctx.fillStyle='#fbf6e9';ctx.fillRect(0,0,c.width,c.height)
  ctx.drawImage(img,0,0,c.width,c.height)
  for(const q of [0.88,0.78,0.65,0.5,0.35]){
   const data=c.toDataURL('image/jpeg',q)
   if(data.startsWith('data:image/jpeg;base64,')&&data.length<710000)return data
  }
  throw Error('size')
 }finally{if(url.startsWith('blob:'))URL.revokeObjectURL(url)}
}
export async function packReply(letter,pass){
 return archive(await lock(letter,pass))
}
function reader(e,source){
 const preserve=async(letter,pass)=>{
  const closed=await sealEnvelope(letter,pass,null)
  return filePage(closed,source)
 }
 const el=id=>document.getElementById(id)
 const style=el('style')
 try{style.value=localStorage.getItem('shinian-theme')||'native'}catch{}
 const theme=()=>{document.documentElement.dataset.theme=style.value}
 style.onchange=()=>{theme();try{localStorage.setItem('shinian-theme',style.value)}catch{}}
 theme()
 const reset=()=>{
  el('offlineTicket').onclick=null;el('offlineTicket').hidden=true
  el('pass').value='';el('photo').removeAttribute('src')
  for(const id of ['to','body','sign','error','date'])el(id).textContent=''
  el('letter').hidden=true;el('open').hidden=false
 }
 el('again').onclick=reset;window.addEventListener('pagehide',reset)
 el('open').onsubmit=async ev=>{
  ev.preventDefault();el('error').textContent='正在本机解密…'
  try{
   if(!window.crypto?.subtle){el('error').textContent='浏览器无法离线解密。请在电脑上用新版 Chrome 或 Safari 打开此文件。';return}
   const l=await openLetter(e,el('pass').value)
   el('pass').value=''
   const mode=v=>{style.value=v;theme()}
   function launch(reply){voyage(l,{answer:reply,make:keepTicket,preserve,read:show,exit:reset,onTheme:mode})}
   function show(reply=''){
    if(isTicket(l.trip)){el('offlineTicket').hidden=false;el('offlineTicket').onclick=()=>launch(reply)}
    for(const id of ['to','body','sign'])el(id).textContent=l[id]
   el('date').textContent=l.from+'   →   '+l.until
   el('photo').src=l.photo;el('pass').value='';el('open').hidden=true;el('letter').hidden=false
   }
   if(isTicket(l.trip)){el('open').hidden=true;el('error').textContent='';launch('')}
   else show()
  }catch{el('error').textContent='未能解密。请核对口令与文件。'}
 }
}
export function archive(e){
 const source=[un64,to64,derive,sealEnvelope,openLetter,isTicket,keepTicket,voyage,filePage,reader].map(fn=>fn.toString()).join('\n')
  +"\n;reader(JSON.parse(atob(document.getElementById('envelope').textContent)),document.currentScript.textContent)"
 return filePage(e,source)
}
function filePage(e,source){
 // The only variable data in this template is the encrypted, Base64-encoded
 // envelope. Never reserialize the current document, where form fields live.
 const endTag='</scr'+'ipt>'
 const packed=to64(new TextEncoder().encode(JSON.stringify(e)))
 return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>拾年 · 离线取信</title>
<style>
:root{--bg:#e9e5d9;--fg:#123c3a;--paper:#fffdf6;--button:#184e4b}
[data-theme=light],[data-theme=system]{--bg:#f3f4f6;--fg:#172a32;--paper:white}
[data-theme=dark]{--bg:#131819;--fg:#eaf7f0;--paper:#202929;color-scheme:dark}
@media(prefers-color-scheme:dark){[data-theme=system]{--bg:#131819;--fg:#eaf7f0;--paper:#202929;color-scheme:dark}}
body{margin:0;padding:5vw;background:var(--bg);color:var(--fg);font:16px/1.9 system-ui}main{max-width:610px;margin:auto}
form,article{background:var(--paper);padding:clamp(20px,5vw,48px);box-shadow:0 14px 45px #1231;border-radius:6px}h1,#body{font-family:STSong,Songti SC,serif;white-space:pre-wrap;overflow-wrap:anywhere}#body{font-size:19px}img,input{width:100%;box-sizing:border-box}b{font-size:20px}header{display:flex;justify-content:space-between;margin-bottom:24px}input,button,select{font:inherit;padding:8px 12px;border:1px solid #8887;border-radius:8px}button{background:var(--button);color:white;margin-top:12px;cursor:pointer}#sign{text-align:right}#date{letter-spacing:1px}p{overflow-wrap:anywhere}
[data-theme=native]{--bg:#1b1918;--fg:#f6e8cf;--paper:#28231f;--button:#edcb9c;color-scheme:dark}
[data-theme=native] button{color:#322317}
main>header b{font:700 24px "Songti SC",serif}
main>form,main>article{border:1px solid #af885e56;border-radius:19px}
main>form input{padding:15px;border-radius:11px}
main>form button{width:100%;padding:10px 18px;border-radius:10px;font-weight:600}
main>article img{border-radius:9px}main>article button{min-height:44px}
@media(max-width:480px){main>header{align-items:center;gap:8px;flex-wrap:wrap}main>header b{font-size:20px}main>article{padding:17px}}
</style>
<main><header><b>拾年　/　离线信件</b><label>外观 <select id="style"><option value="native">原生风格</option><option value="system">跟随系统</option><option value="light">浅色（白）</option><option value="dark">深色（黑）</option></select></label></header>
<form id="open" autocomplete="off"><h1>见字如晤。</h1><p>这封信和配图都在文件里。无需联网，输入封存时的口令即可打开。</p><label>取信口令<input id="pass" type="password" required autocomplete="off"></label><button>拆开这封信</button><p role="status" id="error"></p></form>
<article hidden id="letter"><img id="photo" alt="随信配图"><p id="date"></p><h1 id="to"></h1><div id="body"></div><p id="sign"></p><button id="offlineTicket" hidden>往返票</button> <button id="again">重新锁好</button></article></main>
<script type="application/octet-stream" id="envelope">${packed}${endTag}<script>${source}${endTag}</html>`
}
