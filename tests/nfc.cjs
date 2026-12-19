// Interface tests only. No physical NFC and no traffic to the test domain.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const target='https://shinian.test',local=process.env.TEST_ORIGIN||'http://127.0.0.1:19633'
assert.ok(/^http:\/\/127\.0\.0\.1:\d+$/.test(local)&&!local.endsWith(':18633'))
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true})
 try{
  const ctx=await b.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true})
  const p=await ctx.newPage();p.setDefaultTimeout(8000)
  await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin!==target)return r.abort()
   const opts={method:req.method(),headers:{origin:local,...(req.postData()?{'content-type':'application/json'}:{})}}
   if(req.postData())opts.data=req.postData()
   const result=await ctx.request.fetch(local+u.pathname,opts)
   await r.fulfill({response:result})
  })
  await p.addInitScript(()=>{window.NDEFReader=class{
   async write(data,options){
    window.received={data,overwrite:options.overwrite}
    if(!window.allowTag)throw new Error('denied')
   }
  }})
  await p.goto(target)
  const click=id=>p.click('#'+id)
  await click('demo');await click('use')
  for(let i=0;i<3;i++)await click('next')
  await click('next')
  await p.fill('#pass','NFC-Simulate-88');await p.fill('#repeat','NFC-Simulate-88');await click('consent');await click('next')
  await p.waitForSelector('#code');const id=await p.innerText('#code')
  await click('card');assert.ok(await p.isEnabled('#writeCard'));await click('writeCard')
  assert.match(await p.innerText('#result'),/未写入/)
  await p.evaluate(()=>window.allowTag=true);await click('writeCard')
  const result=await p.evaluate(()=>window.received)
  assert.deepEqual(result,{overwrite:false,data:{records:[{recordType:'url',data:target+'/#read/'+id}]}})
  assert.match(await p.innerText('#result'),/回读/)
  console.log('模拟 HTTPS + Web NFC 接口通过，拒绝、成功、禁止覆盖、只含取信 URL。未碰实体卡。')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
