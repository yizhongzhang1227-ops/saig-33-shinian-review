// Deliberate response-delay simulation on an isolated local server.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const base=process.env.TEST_ORIGIN||'http://127.0.0.1:19533'
assert.match(base,/^http:\/\/127\.0\.0\.1:19\d{3}$/)
;(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
try{
const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
const errors=[],sent=[]
p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000)
await p.route('**/api/access',async r=>{const res=await r.fetch();await r.fulfill({response:res,json:{...await res.json(),model:'fixture'}})})
await p.route('**/api/assistant',async r=>{
 sent.push(r.request().postDataJSON());const first=sent.length===1
 if(first)await new Promise(ok=>setTimeout(ok,1400))
 await r.fulfill({json:first?{model:'fixture',answer:'迟到的测试回复？',reason:''}:{reason:'unavailable',answer:'',model:''}}).catch(()=>{})
})
await p.goto(base)
const draft='我不确定是否会回去。'
await p.fill('#words',draft);await p.click('#hintAI');await p.fill('#aiInput','武汉江边的日落')
const first=await p.innerText('#hintLine')
await p.click('#newHint');assert.notEqual(await p.innerText('#hintLine'),first)
assert.equal(sent.length,0)
await p.click('#aiSend');await p.waitForRequest('**/api/assistant',{timeout:200}).catch(()=>{})
const local=await p.innerText('#hintLine')
await p.click('#adoptHint')
await p.waitForTimeout(1600);assert.equal(await p.innerText('.question'),local)
assert.equal(await p.inputValue('#words'),draft);assert.equal(sent.length,1)
assert.ok(!JSON.stringify(sent).includes(draft))
await p.click('#coach');await p.click('#mode-follow');await p.fill('#aiInput','想留住毕业时的声音')
await p.click('#aiSend');await p.waitForFunction(()=>document.getElementById('aiSource')?.textContent.includes('未获得'))
assert.match(await p.textContent('#aiAnswer'),/本机/);await p.click('#adoptHint')
assert.equal(await p.inputValue('#words'),draft)
await p.route('**/api/access',async r=>{const res=await r.fetch();await r.fulfill({response:res,json:{...await res.json(),model:''}})})
await p.reload();await p.click('#coach');await p.click('#mode-help');await p.fill('#aiInput','如何打开回信')
assert.match(await p.textContent('#hintLine'),/加密留存/);assert.ok(await p.isDisabled('#aiSend'))
assert.equal(sent.length,2);assert.deepEqual(errors,[])
console.log('已测延迟返回、无服务及未配置三种状态。本地换题请求为零，原稿不被覆盖。')
}finally{await b.close()}})().catch(e=>{console.log(e);process.exitCode=1})
