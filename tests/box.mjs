import assert from 'node:assert/strict'
import {lock,unlock,archive,ndef} from '../web/box.mjs'
const l={to:'亲爱的我',body:'也许明天还不会好。🍃</script>',photo:'data:image/jpeg;base64,AAAA'},p='fictional-test-112'
const a=await lock(l,p),b=await lock(l,p)
assert.notEqual(a.box,b.box)
assert.deepEqual(await unlock(a,p),l)
await assert.rejects(unlock(a,'other'))
await assert.rejects(unlock({...a,box:b.box},p))
assert.ok(!archive(a).includes(l.body)&&!archive(a).includes(p))
const u='https://example.org/#read/'+'1'.repeat(32)
const buf=ndef(u)
assert.equal(buf[4],4);assert.equal(buf[2],buf.length-4)
assert.equal('https://'+new TextDecoder().decode(buf.slice(5)),u)
assert.throws(()=>ndef(u+'#more'));assert.throws(()=>ndef(u+'?password=1'));assert.throws(()=>ndef('file:///etc'))
console.log('加解密、口令错误、密文替换、离线文件与 NDEF 往返通过')
