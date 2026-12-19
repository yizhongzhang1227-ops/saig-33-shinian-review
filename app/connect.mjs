// Standalone HTTPS edition. This module does not make any network requests.
export const access = Object.freeze({mobile:false,paired:true,model:'',url:''})
export const portableOrigin=()=>new URL('./',location.href).href.slice(0,-1)
export const readCode=(str,parse)=>parse(str)
export const reachable=()=>true
export const connectionLabel=()=>'本浏览器'
export const setup=()=>{document.getElementById('phonespan').textContent='手机体验'}
export function showConnect(){
 const dialog=document.getElementById('connect'), panel=dialog.querySelector('.inner')
 const url=portableOrigin()+'/'
 const q=qrcode(0,'M');q.addData(url);q.make()
 panel.innerHTML='<div class="row"><h2 id="connectName">在手机上写信</h2><button id="dismiss" class="close" aria-label="关闭">×</button></div><p>用相机扫码即可打开写信台。这个码不含草稿、信件或口令。</p><img alt="拾年写信台" style="width:min(210px,90%);margin:20px auto;display:block;image-rendering:pixelated"><p class="notice">网页版将密文保存在各自的浏览器。换设备读信，请带上下载的加密 HTML，在另一台设备的浏览器中打开。需要手机与电脑共享信箱，可从评审页下载双端版。</p><p><a href="../" target="_blank" rel="noopener noreferrer">评审材料、源码和运行说明 ↗</a></p>'
 panel.querySelector('img').src=q.createDataURL(7,28)
 panel.querySelector('#dismiss').onclick=()=>dialog.close()
 dialog.showModal()
}
export const needPair=showConnect
const store='letters'
function transaction(mode,action){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('saig-33-shinian-1',1)
  open.onupgradeneeded=()=>open.result.createObjectStore(store)
  open.onblocked=()=>reject(Error('storage blocked'))
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
   const db=open.result
   try{
    const tx=db.transaction(store,mode)
    const request=action(tx.objectStore(store))
    tx.oncomplete=()=>{db.close();resolve(request.result)}
    tx.onabort=()=>{db.close();reject(tx.error)}
   }catch(e){db.close();reject(e)}
  }
 })
}
export async function saveEnvelope(envelope){
 const {v,salt,iv,box}=envelope
 const bytes=crypto.getRandomValues(new Uint8Array(16))
 const id=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
 await transaction('readwrite',s=>s.add({v,salt,iv,box},id))
 return id
}
export const readEnvelope=id=>transaction('readonly',s=>s.get(id))
export const countEnvelopes=()=>transaction('readonly',s=>s.count())
