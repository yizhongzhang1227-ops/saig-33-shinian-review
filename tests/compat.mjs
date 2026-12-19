// node tests/compat.mjs [--browser]  (Chrome + Playwright for --browser)
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {readFile,writeFile,mkdtemp} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {lock,unlock,archive,ndef} from '../web/box.mjs'

const pass='测试-🪁-two-way-190'
const letter={to:'给十年后的我',body:'🪴 还记得 2026 年的渡轮吗？\n</script>',sign:'虚构人物',from:'2026',until:'2036',
              photo:'data:image/jpeg;base64,'+'ABCD'.repeat(150000)}
const native=await lock(letter,pass)
const descriptor=Object.getOwnPropertyDescriptor(globalThis,'crypto')
const random=globalThis.crypto.getRandomValues.bind(globalThis.crypto)
let mobile
try{
 // No Worker or SubtleCrypto. The async fallback should keep timers running.
 Object.defineProperty(globalThis,'crypto',{configurable:true,value:{getRandomValues:random}})
 let ticks=0
 const timer=setInterval(()=>ticks++,15)
 try{mobile=await lock(letter,pass)}finally{clearInterval(timer)}
 assert.ok(ticks>2,'PBKDF2 must yield on devices without Worker support')
 assert.notEqual(mobile.salt,native.salt)
 assert.notEqual(mobile.iv,native.iv)
 assert.deepEqual(await unlock(native,pass),letter)
 await assert.rejects(unlock(native,pass+'1'))
 await assert.rejects(unlock({...native,iv:mobile.iv},pass))
 await assert.rejects(unlock({...mobile,v:2},pass),/version/)
 Object.defineProperty(globalThis,'crypto',{configurable:true,value:{}})
 await assert.rejects(lock(letter,pass))
}finally{Object.defineProperty(globalThis,'crypto',descriptor)}
assert.deepEqual(await unlock(mobile,pass),letter)
assert.ok(!/mobileBox|worker|vendor|import\(/i.test(archive(mobile)))
assert.ok(!archive(mobile).includes(pass))
const id='f3'.repeat(16)
for(const prefix of ['http://192.168.1.20:18643','https://example.org']){
 const url=prefix+'/#read/'+id
 const record=ndef(url)
 assert.equal((record[4]===4?'https://':'http://')+new TextDecoder().decode(record.slice(5)),url)
 assert.equal(record[2],record.length-4)
}
console.log('Node 通过：600 KB 模拟图片字段，异步派生让出主线程，双向兼容，错误口令、IV 变化、未知版本、缺失安全随机源均拒绝。两种 NDEF 网址往返一致。')

if(process.argv.includes('--browser')){
 const {chromium}=createRequire(import.meta.url)('playwright')
 // Resolve a test hostname to loopback. The browser treats it as plain HTTP;
 // no fake crypto globals, network authorization or LAN listener are needed.
 const files=new Map([['/', Buffer.from('<!doctype html><title>HTTP test</title>')]])
 for(const file of ['box.mjs','trip.mjs','vendor/mobile-box.mjs','vendor/fast-box.mjs','river.jpg'])files.set('/'+file,await readFile(new URL('../web/'+file,import.meta.url)))
 const log=[]
 let noWasm=false
 const server=createServer((req,res)=>{
  if(req.url==='/favicon.ico'){res.writeHead(204).end();return}
  log.push([req.method,req.url])
  if(!files.has(req.url)){res.writeHead(404).end();return}
  res.setHeader('Content-Security-Policy',req.url==='/vendor/fast-box.mjs'&&!noWasm?
    "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'none'":
    "default-src 'none'; worker-src 'self'; script-src 'self'; img-src 'self'")
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Type',req.url==='/'?'text/html':req.url.endsWith('.jpg')?'image/jpeg':'text/javascript')
  res.end(files.get(req.url))
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 let browser
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args:['--host-resolver-rules=MAP shinian.test 127.0.0.1','--no-proxy-server']})
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const p=await ctx.newPage(),errors=[],workers=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('worker',w=>workers.push(w.url()))
  await p.goto('http://shinian.test:'+server.address().port+'/')
  assert.deepEqual(await p.evaluate(()=>[isSecureContext,!!crypto.subtle,!!crypto.getRandomValues]),[false,false,true])
  const result=await p.evaluate(async({native,pass,id})=>{
   const {lock,unlock,retrieveId,archive,fitPhoto}=await import('/box.mjs')
   const photo=await fitPhoto('/river.jpg')
   const events=[];addEventListener("shinian-crypto",e=>events.push(e.detail))
   let ticks=0
   const timer=setInterval(()=>ticks++,20)
   const t0=performance.now()
   const letter=await unlock(native,pass)
   const t1=performance.now()
   const envelope=await lock({...letter,photo},pass)
   const t2=performance.now()
   clearInterval(timer)
   let wrong=false
   try{await unlock(envelope,pass+'!')}catch{wrong=true}
   return {events,envelope,html:archive(envelope),ticks,wrong,timing:[Math.round(t1-t0),Math.round(t2-t1)],
    id:retrieveId(location.origin+'/#read/'+id)}
  },{native,pass,id})
  assert.equal(workers.length,3)
  assert.ok(result.ticks>2)
  assert.ok(result.wrong)
  assert.equal(result.id,id)
  const actual=await unlock(result.envelope,pass)
  assert.deepEqual({...actual,photo:letter.photo},letter)
  assert.ok(actual.photo.startsWith('data:image/jpeg;base64,/9j/'))
  assert.ok(log.every(([method,url])=>method==='GET'&&files.has(url)))
  assert.equal(log.filter(([,url])=>url==='/vendor/fast-box.mjs').length,3)
  assert.equal(log.filter(([,url])=>url==='/vendor/mobile-box.mjs').length,0)
  assert.deepEqual(result.events.map(e=>e.engine),['wasm','wasm','wasm'])
  assert.ok(result.events.every(e=>Object.keys(e).sort().join(',')==='engine,mode,ms'))
  // With WebAssembly disallowed by the worker's response policy, read a
  // letter produced by the new worker and write another one for native use.
  noWasm=true
  const fallback=await p.evaluate(async({pass,envelope})=>{
    const {lock,unlock}=await import('/box.mjs')
    const engines=[]
    addEventListener('shinian-crypto',e=>engines.push(e.detail.engine))
    const letter=await unlock(envelope,pass)
    const next=await lock(letter,pass)
    return {next,engines}
  },{pass,envelope:result.envelope})
  assert.deepEqual(fallback.engines,['compat','compat'])
  assert.deepEqual(await unlock(fallback.next,pass),actual)
  assert.equal(log.filter(([,url])=>url==='/vendor/mobile-box.mjs').length,2)
  console.log('WebAssembly 禁用时原 JS 路径仍能读新版信，重新封存后原生接口可读。')
  assert.doesNotMatch(result.html,/mobileBox|vendor|import\(/)
  const file=join(await mkdtemp(join(tmpdir(),'shinian-compat-')),'archive.html')
  await writeFile(file,result.html)
  await ctx.setOffline(true)
  await p.goto(pathToFileURL(file).href)
  await p.fill('#pass',pass)
  await p.click('#open button')
  await p.waitForSelector('#letter:not([hidden])',{timeout:8000})
  assert.equal(await p.textContent('#body'),letter.body)
  await p.locator('#photo').evaluate(img=>img.decode())
  assert.equal(await p.getAttribute('#photo','src'),actual.photo)
  assert.deepEqual(errors,[])
  console.log('Chrome HTTP 通过：移动视口，无 SubtleCrypto，3 次独立 WebAssembly Worker，错误口令拒绝，取信链接识别，断网 file: 原生解密。解密、加密用时（毫秒）',result.timing)
 }finally{
  if(browser)await browser.close()
  server.close()
 }
}
