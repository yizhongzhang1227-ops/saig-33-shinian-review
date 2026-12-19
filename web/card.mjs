// Standard 1.6:1 card. Deliberately no custom images, sender, passphrase or letter text.
export async function cardPng(id,url,local,theme='river'){
 const c=document.createElement('canvas');c.width=1440;c.height=900
 const ctx=c.getContext('2d')
 ctx.fillStyle='#fcf8ed';ctx.fillRect(0,0,c.width,c.height)
 const scene=['moon','lake'].includes(theme)?theme:'river'
 const river=new Image();river.src=scene+'.jpg';await river.decode()
 ctx.drawImage(river,0,105,1774,660,28,28,1384,515)
 ctx.fillStyle='#174c46'
 ctx.font='bold 59px "Songti SC",serif';ctx.fillText('拾年   ·   Mark印时间胶囊',62,655)
 ctx.font='30px "PingFang SC",sans-serif';ctx.fillText('取信码     /     口令请分开保管',67,721)
 ctx.font='35px monospace';ctx.fillText(id,64,782)
 ctx.fillStyle='#973719';ctx.font='27px "PingFang SC",sans-serif'
 ctx.fillText(local?'本机体验卡   ·   请在原电脑输入取信码，手机无法直接回读。':'已配对手机扫码取信，需口令。请另存离线信件。',66,845)
 ctx.textAlign='right';ctx.font='19px "PingFang SC",sans-serif'
 ctx.fillStyle='#fff';ctx.fillText('AI 插画 · '+({river:'江城落日',moon:'黄鹤月夜',lake:'东湖樱雨'})[scene],1388,517)
 const qr=qrcode(0,'M');qr.addData(url);qr.make()
 const n=qr.getModuleCount(),scale=Math.floor(324/(n+8))
 ctx.fillStyle='white';ctx.fillRect(1078,560,322,322);ctx.fillStyle='#102c29'
 const startX=1239-Math.floor(n*scale/2),startY=721-Math.floor(n*scale/2)
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.isDark(i,j))ctx.fillRect(startX+j*scale,startY+i*scale,scale,scale)
 return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('PNG'))))
}
