// Shinian Topic NB 1.0 · curated, non-personal training phrases, uniform priors.
// A character bigram multinomial model selects a question. It never composes a fact.
const samples = {
  人: '我和爸爸妈妈一起回家 父母陪我 女儿和儿子 爷爷奶奶做饭 亲人团聚 外婆外公 爸妈做菜 陪着家人 朋友的笑 好朋友相聚 朋友拥抱 男友女友 相爱的人 她握着我的手 和他在一起 爱人牵手 孩子长大 家里人 我们一家 兄弟姐妹 我和同学聊天 老师陪我 爱上一个人 想念故乡 婚礼结婚 见到你',
  路: '武汉长江大桥 江边散步 汉口江滩日落 江面和渡船 乘坐轮渡 江城旅行 山顶看日出 海边看日落 一个人看海 河边吹风 远方的城市 上海街道 夜色晚霞 出发去旅行 独自旅游 路上的风景 独自远行 外出游玩 看见风景 走过街角 街头散步 去了西藏 去北京旅游 看到夕阳落下 在路上 天空下雨 坐火车出发',
  事: '拿到录取通知书 大学毕业 考研上岸 论文答辩 找到工作 第一次上班 成为设计师 签下客户 学校考试完了 拿到offer 创业开店 面试成功 新的起点 收到录取通知 参加比赛获奖 完成比赛项目 写完程序 坚持跑步 实现目标 学会弹琴 努力学习 新的工作 我做到了 换工作 离职了 入职新公司 毕业典礼',
  心: '最近好累 很难过 害怕失败 有点疲惫 失去希望 特别焦虑 心里迷茫 不知道该怎么办 很孤单 坚持不下去 压力很大 不再害怕 委屈想哭 有些遗憾 今天哭了 难熬的一天 感到孤独 一切都很糟糕 心情不好 我好害怕 独自撑着 有点紧张 突然崩溃 担心未来 我不开心 心里很乱 感到失落'
}
export const prompts = [
 ['今天的你，想记住哪一刻？','此刻抬起头，你看见了什么？','最近哪件小事，值得记上十年？'],
 ['这一刻，为什么对你特别？','关于今天，还有什么想留下？','如果再多写一个细节，会是什么？'],
 ['十年后，你想问自己什么？','给未来的自己，留一句叮嘱吧。','有什么话，想让未来的你听见？']
]
const follow = {
 人:['如果能把一句话留给对方，你会说什么？','十年后，你希望和谁再聚一次？'],
 路:['想把眼前的哪一处细节，带到十年后？','如果故地重游，你想问那时的自己什么？'],
 事:['走到这一步，最想记得自己的哪份努力？','十年后，你想怎样回看今天的选择？'],
 心:['如果愿意，现在的你想听到哪句话？','你想给未来的自己，留一句怎样的安慰？']
}
const grams = s => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).flatMap(word=>{
 const cs=Array.from(word); return cs.slice(1).map((c,i)=>cs[i]+c)
})
const vocab=new Set()
const weights=Object.entries(samples).map(([name,s])=>{
 const freq=new Map(), all=grams(s)
 for(const gram of all){vocab.add(gram);freq.set(gram,1+(freq.get(gram)||0))}
 return {name,freq,n:all.length}
})
export function topic(text){
 const terms=grams(text).filter(g=>vocab.has(g))
 if(!terms.length)return ''
 const result=weights.map(({name,freq,n})=>[name,terms.reduce((x,g)=>x+Math.log(((freq.get(g)||0)+0.2)/(n+vocab.size*0.2)),0)]).sort((a,b)=>b[1]-a[1])
 return result[0][1]-result[1][1]>0.85?result[0][0]:''
}
export function questions(step,answers){
 const key=step && (topic(answers[step-1]) || topic(answers[0]))
 return key?[follow[key][step-1],...prompts[step]]:prompts[step]
}
export function compose(answers){return answers.map(x=>x.trim()).filter(Boolean).join('\n\n')}
export function dates(d=new Date()){
 const year=d.getFullYear(),m=d.getMonth(),day=d.getDate()
 function render(y){const last=new Date(y,m+1,0).getDate()
  return [y,m+1,Math.min(last,day)].map(v=>String(v).padStart(2,'0')).join('.')}
 return [render(year),render(year+10)]
}
