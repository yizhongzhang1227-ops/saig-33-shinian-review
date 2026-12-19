import assert from 'node:assert/strict'
import {localHint} from '../web/nudge.mjs'
for(const text of ['','我在武汉江边散步。','家人和朋友','我们毕业了','今天有点焦虑']){
 for(const step of [1,2,3]){
  const row=localHint('follow',text,step)
  assert.notEqual(row.text,localHint('follow',text,step,1).text)
  assert.ok(row.text.length>6)
 }
}
assert.match(localHint('help','忘了口令',1).text,/无法找回/)
assert.match(localHint('help','连手机',1).text,/同一/)
assert.match(localHint('help','想加回信',2).text,/往返票/)
assert.match(localHint('polish','我不知道',1).text,/犹豫/)
console.log('本地五类素材、三步提示换句、使用帮助和断句提醒通过')
