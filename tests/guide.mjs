import assert from 'node:assert/strict'
import {dates,compose,topic,questions} from '../web/guide.mjs'
assert.equal(compose(['  我没有决定去。  ','','也许以后？\n 等等。']),'我没有决定去。\n\n也许以后？\n 等等。')
assert.deepEqual(dates(new Date(2024,1,29)),['2024.02.29','2034.02.28'])
assert.equal(questions(1,['我在武汉江边散步。'])[0],'想把眼前的哪一处细节，带到十年后？')
assert.equal(questions(1,['🌻'])[0],'这一刻，为什么对你特别？')
for (let x of ['好','✨🎈','unfamiliar phrase',''])assert.equal(topic(x),'')
const rows=[['和奶奶包了饺子','人'],['朋友们来看我了','人'],['小孩今天和爸爸牵手过马路','人'],['站在长江大桥上等天亮','路'],['我把晚霞拍下来了','路'],['终于到海边了','路'],['我已经毕业三年','事'],['刚刚收到面试的消息','事'],['我第一次自己开店','事'],['好累啊','心'],['明天让我有点害怕','心'],['现在很孤独','心']]
const misses=rows.filter(([s,t])=>topic(s)!==t)
console.log('自编追问方向样例',rows.length-misses.length,'/',rows.length,'偏差',misses)
assert.ok(misses.length<=2)
