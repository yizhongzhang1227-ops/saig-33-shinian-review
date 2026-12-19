// Exercise the entire round trip using synthetic data and disposable storage.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs')
const os=require('os'),path=require('path'),{pathToFileURL}=require('url')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shinian-return-'))
const base=process.env.TEST_ORIGIN||'http://127.0.0.1:19533'
assert.match(base,/^http:\/\/127\.0\.0\.1:19\d{3}$/)
const p1='One-'+Math.random().toString(36),p2='Two-'+Math.random().toString(36)
const guess='也许不会。我没想好。',ans='会。今天，我带上了两张船票。'
;(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
 let page
 const problems=[],posts=[]
 const setup=async (ctx,width=1366)=>{
  const p=page=await ctx.newPage()
  await p.setViewportSize({width,height:880});p.setDefaultTimeout(19000)
  p.on('pageerror',e=>{problems.push(e.message);console.log(e.message)})
  p.on('request',r=>{if(r.method()==='POST')posts.push([r.url(),r.postData()])})
  return p
 }
 const shot=async(p,name)=>{if(!process.env.CAPTURE)return;fs.mkdirSync(process.env.CAPTURE,{recursive:true});await p.screenshot({path:path.join(process.env.CAPTURE,name+'.png')})}
 const dl=async(p,id,f)=>{
  const [download]=await Promise.all([p.waitForEvent('download',{timeout:35000}),p.click('#'+id)])
  await download.saveAs(path.join(dir,f));const src=fs.readFileSync(path.join(dir,f),'utf8')
  for(const txt of [guess,ans,'橘子汽水',p1,p2])assert.ok(!src.includes(txt),'private content was present in the file')
  assert.ok(!/mobileBox|worker|vendor|import\(/i.test(src))
 }
 const offline=async(ctx,name,w=390)=>{const p=await setup(ctx,w);await p.goto(pathToFileURL(path.join(dir,name)).href);return p}
 const keep=async(p,f)=>{
  await p.click('#tKeep');assert.equal(await p.isEnabled('#keepDownload'),false)
  await p.fill('#keepPass',p2);await p.fill('#keepAgain','deliberate-mismatch');await p.check('#keepAgree')
  await p.click('#keepDownload');assert.match(await p.innerText('#kErr'),/不同/)
  await p.fill('#keepAgain',p2);assert.equal(await p.innerText('#kErr'),'');assert.ok(await p.isDisabled('#keepDownload'));await p.check('#keepAgree')
  assert.ok((await p.locator('#keepAgain').boundingBox()).height>=44)
  await shot(p,'02-另存前本人确认')
  await dl(p,'keepDownload',f);assert.equal(await p.inputValue('#keepPass'),'')
 }
 try{
 const ctx=await b.newContext({reducedMotion:'reduce',acceptDownloads:true})
 const p=await setup(ctx);await p.goto(base)
 const count=async()=>(await(await p.request.get(base+'/api/health')).json()).count
 const n=await count()
 await p.click('#demo');await p.click('#use')
 for(let i=0;i<3;i++)await p.click('#next')
 const original=await p.inputValue('#body')
 await p.click('#addTrip');await p.fill('#myGuess',guess);await p.click('#attachTrip');await p.click('#next')
 await p.fill('#pass',p1);await p.fill('#repeat',p1);await p.check('#consent')
 assert.equal(await count(),n);await p.click('#next');await p.waitForSelector('#code')
 await dl(p,'backup','start.html')
 await p.click('#readNow');await p.fill('#key',p1);await p.click('#unlock');await p.waitForSelector('#tripAnswer')
 assert.equal(await p.textContent('#thenWords'),'')
 await p.fill('#tripAnswer',ans);await p.click('#cross')
 await p.waitForSelector('#nowWords');await shot(p,'01-先答后揭')
 await p.click('#tKeep');await p.fill('#keepPass',p2);await p.click('#keepCancel')
 assert.equal(await p.inputValue('#keepPass'),'')
 await keep(p,'return.html')
 await p.click('#tRead');assert.equal(await p.innerText('#excerpt'),original)
 await p.click('#again');assert.ok(!(await p.innerText('body')).includes(ans))
 console.log('实存、盲答、取消清空、新口令两次一致才下载通过')
 const off=await b.newContext({offline:true,reducedMotion:'reduce',acceptDownloads:true})
 const a=await offline(off,'start.html',390)
 await a.fill('#pass',p1);await a.click('#open button');await a.waitForSelector('#tripAnswer')
 assert.equal(await a.inputValue('#tripAnswer'),'')
 await a.fill('#tripAnswer',ans);await a.click('#cross');await a.waitForSelector('#thenWords')
 await keep(a,'return2.html')
 for(const name of ['return.html','return2.html']){
  const t=await offline(off,name,name==='return.html'?1366:390)
  await t.fill('#pass',p1);await t.click('#open button')
  await t.waitForFunction(()=>document.getElementById('error').textContent.includes('核对'))
  assert.ok(!(await t.innerText('body')).includes(ans))
  await t.fill('#pass',p2);await t.click('#open button');await t.waitForSelector('#nowWords')
  assert.equal(await t.isVisible('#tKeep'),false)
  assert.equal(await t.innerText('#nowWords'),ans);assert.equal(await t.innerText('#thenWords'),guess)
  assert.ok(await t.evaluate(()=>document.getElementById('tripStage').scrollWidth<=innerWidth+1))
  await shot(t,name==='return.html'?'03-电脑断网回看':'04-手机宽度回看')
  await t.click('#tRead');assert.equal(await t.innerText('#body'),original)
  await t.click('#offlineTicket');await t.waitForSelector('#nowWords')
  assert.equal(await t.innerText('#nowWords'),ans)
  await t.click('#exitTrip');assert.equal(await t.inputValue('#pass'),'')
  assert.ok(!(await t.innerText('body')).includes(ans))
 }
 console.log('在线和断网两条留存路径、旧口令拒绝、新口令读回、再查看及重锁通过')
 assert.equal(await count(),n+1);assert.equal(posts.length,1)
 assert.ok(!JSON.stringify(posts).includes(ans));assert.deepEqual(problems,[])
 console.log('没有额外网络写入，原信独立，正文全等，两个文件均未含口令明文')
 }catch(e){if(page)await shot(page,'failure');throw e}
 finally{await b.close()}
})().catch(e=>{console.log(e.message,e.stack.split('\n')[1]);process.exitCode=1})
