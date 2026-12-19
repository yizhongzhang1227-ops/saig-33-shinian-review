// Chrome with an isolated test letterbox only. Do not point this at a personal inbox.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),{pathToFileURL}=require('node:url')
const base=process.env.TEST_ORIGIN||'http://127.0.0.1:19533'
assert.match(base,/^http:\/\/127\.0\.0\.1:19\d{3}$/)
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shinian-studio-'))
const scenes={river:'江城落日',lake:'东湖樱雨',moon:'黄鹤月夜',custom:'随信照片'}
const capture=async(p,n)=>{
 if(!process.env.CAPTURE)return
 fs.mkdirSync(process.env.CAPTURE,{recursive:true})
 await p.screenshot({path:path.join(process.env.CAPTURE,n+'.png')})
}
;(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
 const errors=[]
 async function page(width,offline=false){
  const p=await b.newPage({viewport:{width,height:844},isMobile:width<=820,hasTouch:width<=820,offline,reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(9000)
  return p
 }
 try{
 const p=await page(390)
 await p.goto(base);await p.waitForSelector('#words')
 for(const width of [320,360,375,390,440,640,700,768,820,821,870,980,1024,1280,1440]){
  await p.setViewportSize({width,height:844})
  const positions=await p.evaluate(()=>{
   const nav=['home','boatPreview','get','coach'].map(i=>document.getElementById(i).getBoundingClientRect())
   return [document.documentElement.scrollWidth,nav.every(r=>r.left>=0&&r.right<=innerWidth&&r.width>0&&r.height>0),Math.max(...nav.map(r=>r.y))-Math.min(...nav.map(r=>r.y))]
  })
  assert.ok(positions[0]<=width+1&&positions[1]&&positions[2]<10,[width,...positions].join('/'))
 }
 console.log('320 至 1440 像素共 15 档，四项主导航同排、无横向溢出')
 await p.setViewportSize({width:390,height:844})
 const phrase='这一段要留到十年以后。'
 await p.fill('#words',phrase);await p.tap('#flipCard');await p.waitForSelector('#unflip')
 assert.equal(await p.innerText('#excerpt'),phrase);assert.ok(await p.$eval('#flipCard',el=>el.inert))
 await p.tap('#unflip');await p.waitForTimeout(350)
 const client=await p.context().newCDPSession(p)
 const box=await p.locator('#flipCard').boundingBox()
 for(let i=0;i<9;i++)await client.send('Input.dispatchTouchEvent',{type:i===0?'touchStart':i===8?'touchEnd':'touchMove',touchPoints:i===8?[]:[{x:box.x+258-i*24,y:box.y+83}]})
 assert.equal(await p.innerText('#artName'),scenes.lake)
 assert.equal(await p.getAttribute('#paper','aria-hidden'),'true')
 await p.press('#flipCard','ArrowRight');assert.equal(await p.innerText('#artName'),scenes.moon)
 await p.tap('#expand');assert.equal(await p.getAttribute('#expand','aria-pressed'),'true')
 await p.keyboard.press('Escape');assert.equal(await p.getAttribute('#expand','aria-pressed'),'false')
 await p.tap('#next');await p.fill('#words','一阵风吹过我的左耳。')
 await p.click('[data-step="0"]');assert.equal(await p.inputValue('#words'),phrase)
 await p.tap('#cover-lake');await p.tap('#flipCard');await p.waitForSelector('#unflip');assert.ok((await p.innerText('#excerpt')).includes(phrase))
 assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k!=='shinian-theme')),[])
 console.log('模拟触摸横滑切景、翻面、方向键、专注与 Esc、跳回改稿后切景保留原文通过')
 await p.close()
 for(const [name,title] of Object.entries(scenes)){
  const ctx=await page(name==='lake'?390:1366),click=id=>ctx.click('#'+id)
  const pass='Offline-'+Math.random().toString(36)
  await ctx.goto(base);await click('cover-'+(name==='custom'?'moon':name))
  if(name==='custom'){
   const upload=()=>ctx.setInputFiles('#upload',path.resolve(__dirname,'../web/lake-sm.jpg'))
   await upload();await click('resetArt');assert.equal(await ctx.innerText('#artName'),scenes.moon)
   await upload();await ctx.waitForSelector('#resetArt')
  }
  await click('demo');await click('use');for(let i=0;i<3;i++)await click('next')
  const original=await ctx.inputValue('#body')
  if(name==='lake'){
   await ctx.fill('#body',original+phrase);await click('cover-river');await click('cover-lake')
   await click('flipCard');assert.ok((await ctx.innerText('#excerpt')).includes(phrase))
  }
  await click('addTrip');await ctx.fill('#myQuestion','还会记得这一天吗？');await ctx.fill('#myGuess','我猜，我会记住这一天。');await click('attachTrip');await click('next')
  await ctx.fill('#pass',pass);await ctx.fill('#repeat',pass);await ctx.check('#consent');await click('next')
  await ctx.waitForSelector('#code')
  assert.equal(await ctx.getAttribute('#picture','src'),'/'+(name==='custom'?'river':name)+'.jpg')
  const file=path.join(dir,name+'.html')
  const [dl]=await Promise.all([ctx.waitForEvent('download'),click('backup')]);await dl.saveAs(file)
  await click('readNow');await ctx.fill('#key',pass);await click('unlock');await ctx.waitForSelector('#tripAnswer')
  const off=await page(390,true)
  await off.goto(pathToFileURL(file).href);await off.fill('#pass',pass);await off.click('#open button')
  await off.waitForSelector('#tripAnswer')
  for(const t of [ctx,off]){
   assert.ok((await t.innerText('#tCity')).includes(title))
   await t.$eval('#riverArt',img=>img.decode())
  }
  assert.equal(await ctx.getAttribute('#riverArt','src'),await off.getAttribute('#riverArt','src'))
  await capture(off,'offline-'+name)
  await ctx.close();await off.close();console.log(name,'封存回执、在线盲答、独立断网读回图文一致')
 }
 const demo=await page(390,true)
 await demo.goto(pathToFileURL(path.resolve(__dirname,'../十年往返票-互动样票.html')).href)
 for(const key of ['river','moon','lake']){
  await demo.waitForSelector('#tripAnswer')
  assert.ok((await demo.innerText('#tCity')).includes(scenes[key]))
  await demo.$eval('#riverArt',img=>img.decode())
  await demo.click('#tSkip')
 }
 assert.deepEqual(errors,[]);console.log('独立样票中三张武汉封面离线切换通过，无页面异常')
 }finally{await b.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(String(e.stack).slice(0,760));process.exitCode=1})
