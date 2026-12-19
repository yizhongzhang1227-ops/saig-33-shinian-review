// Application glue only. Run in a new dedicated worker, with no network imports.
import {sha256,gcm} from '@awasm/noble/wasm.js'
import {pbkdf2} from '@awasm/noble/kdf.js'

self.onmessage=({data:{mode,password,salt,iv,data}})=>{
 let key
 try{
  // An initialization failure can use the original JS implementation.
  try{
   key=pbkdf2(sha256)(password,salt,{c:600000,dkLen:32})
  }catch{
   self.postMessage('unavailable')
   return
  }
  const cipher=gcm(key,iv)
  const value=mode==='encrypt'?cipher.encrypt(data):cipher.decrypt(data)
  self.postMessage(value,[value.buffer])
 }catch{
  // In particular, never retry a failed authentication using another engine.
  self.postMessage(null)
 }finally{
  password.fill(0);key?.fill(0)
 }
}
