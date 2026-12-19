// Both the browser and the portable reader run the same local ticket ceremony.
// Keep this function self-contained. The offline reader embeds its source.
export function voyage(data,opts={}){
 const {question,prediction}=data.trip
 const applied=!!opts.sample
 const d=new Date()
 const saved=data.trip.returned
 const completed=!applied&&!!saved&&typeof saved.answer==='string'&&saved.answer.trim().length>0&&saved.answer.length<=120&&typeof saved.when==='string'&&/^\d{4}\.\d{2}\.\d{2}$/.test(saved.when)
 const date=completed?saved.when:applied?data.until:[d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('.')
 const early=!applied && date<data.until
 const first=data.from.slice(0,4),last=data.until.slice(0,4)
 const place=applied?'模拟回程':early?'提前回信':'回程'
 const fromLabel=first+' · 当年的猜想'
 const toLabel=applied?'2036 · 你的模拟回答':date+' · '+place
 let answer=completed?saved.answer:(opts.answer||''),revealed=false,leaving=false,traveling=false,chosenSound=false,sound=null
 const stage=document.createElement('dialog')
 stage.id='tripStage'; stage.setAttribute('aria-label','拾年 · 十年往返票')
 stage.innerHTML=`<style>
#tripStage{width:100%;height:100%;height:100dvh;border:0;max-width:none;max-height:none;overflow:auto;overscroll-behavior:contain;inset:0;margin:0;border-radius:0;padding:0;background:#1a1817;color:#f8eedb;box-shadow:none;--tink:#3e3029;--tmuted:#725e4b;--taccent:#9c4127;--tbg:#fff9ee;--tfield:#fffefa;--tline:#d7c7b1;--print:"Songti SC",STSong,"Noto Serif CJK SC",SimSun,serif;--tnum:ui-monospace,"SFMono-Regular","Courier New",monospace;font:15px/1.6 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color-scheme:light}
#tripStage::backdrop{background:#151416}
#tripStage *{box-sizing:border-box}
#tripStage[data-mode=dark]{--tink:#fcf6e6;--tmuted:#bdcdc8;--taccent:#ffab7e;--tbg:#203e3f;--tfield:#172f30;--tline:#59716a;background:#0c181a;color-scheme:dark}
#tripStage[data-mode=light]{background:#e5edeb;color:#143f3e;--tbg:white;--tfield:#f9fbfa}
#tripStage .harbor{position:relative;isolation:isolate;overflow:hidden;min-height:100%;display:flex;flex-direction:column;padding:0 clamp(20px,5vw,88px) 0;align-items:center;background:radial-gradient(ellipse at 18% 66%,#e7a74b1e,transparent 63%),radial-gradient(circle at 80% -10%,#d5ab812a,transparent 60%)}
#tripStage .harbor:before{pointer-events:none;content:'';position:absolute;z-index:-1;inset:auto -10% 0;height:44%;background:repeating-radial-gradient(ellipse at 21% 0,transparent 0 18px,#e7bd841b 19px,transparent 20px 33px);mask-image:linear-gradient(transparent,#000);transform:scaleX(1.25)}
#tripStage :is(h1,h2,h3,p,figure){margin:0;padding:0;text-align:left;color:inherit;line-height:inherit;font:inherit;letter-spacing:normal}
#tripStage :is(button,select){font:inherit;color:inherit;background:none;border:0;display:inline-flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;margin:0;min-height:40px;padding:6px 0;border-radius:6px;box-shadow:none;text-decoration:none;touch-action:manipulation}
#tripStage button:not(:disabled):hover{text-decoration:underline;text-underline-offset:5px}
#tripStage :is(button,select,textarea):focus-visible{outline:3px solid #ed9144;outline-offset:3px}
#tripStage [hidden]{display:none!important}
#tripStage .tNav,#tripStage .tFoot{width:min(1190px,100%);display:flex;align-items:center;justify-content:space-between;gap:16px;padding:19px 0;font-size:14px;border-bottom:1px solid #9cb6a943;flex-wrap:wrap}
#tripStage .lockup{display:flex;align-items:center;gap:12px;letter-spacing:.08em}
#tripStage .lockup b{font:bold 25px var(--print);letter-spacing:.1em}
#tripStage .tTools{display:flex;align-items:center;gap:20px;font-size:13px}
#tripStage .tTools #exitTrip{padding:5px 15px;border-radius:40px;border:1px solid #91a99f99}
#tripStage .tTools svg{width:17px;height:17px}#tripStage .tTools select{appearance:auto;font-size:12px;padding:2px 0}
#tripStage .tTools option{color:#153c3d;background:white}
#tripStage .tArea{max-width:1040px;width:100%;margin:auto;padding:44px 0 34px;position:relative}
#tripStage .tIntro{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;width:100%;margin:0 0 20px}
#tripStage .tIntro h1{font:bold clamp(30px,3vw,42px)/1.35 var(--print);letter-spacing:.035em}
#tripStage .tTag{font:12px var(--tnum);letter-spacing:.1em;padding-bottom:6px;white-space:nowrap}
#tripStage .tPaper{display:grid;grid-template-columns:41% minmax(0,1fr);background:var(--tbg);color:var(--tink);border-radius:13px;box-shadow:0 35px 65px -27px #01171292;overflow:hidden;position:relative;min-height:440px;mask-image:radial-gradient(circle at 41% 0,transparent 12px,black 13px),radial-gradient(circle at 41% 100%,transparent 12px,black 13px);mask-composite:intersect}
#tripStage .tPaper:after{content:'';position:absolute;left:41%;top:17px;bottom:17px;border-left:2px dashed var(--tline);pointer-events:none}
#tripStage .tArt{display:flex;flex-direction:column;padding:16px 18px 16px 16px;min-width:0;position:relative}
#tripStage .voyageImage{position:relative;flex:1;min-height:275px;overflow:hidden;border-radius:4px;background:#244e50}
#tripStage .voyageImage img{position:absolute;display:block;inset:0;width:100%;height:100%;object-fit:cover;object-position:54% 50%}
#tripStage .voyageImage img.tPrivate{object-fit:contain}
#tripStage .tArt .imgCredit{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:flex-end;gap:8px;letter-spacing:.08em;padding:44px 13px 13px;color:#fff7e4;background:linear-gradient(transparent,#073632ba);font-size:11px}
#tripStage .imgCredit b{font:700 19px var(--print);letter-spacing:.1em}
#tripStage .tDock{display:flex;align-items:center;justify-content:space-between;margin:20px 4px 4px;gap:14px}
#tripStage .tDock b{font:600 31px Georgia,serif;line-height:1}
#tripStage .tDock small{display:block;font-size:11px;letter-spacing:.12em;color:var(--tmuted);margin-top:6px}
#tripStage .tDock div:last-child{text-align:right}
#tripStage .rail{flex:1;margin:1px 8px;position:relative;border-top:2px dotted var(--tline)}
#tripStage .rail:before,#tripStage .rail:after{content:'';width:6px;height:6px;position:absolute;top:-5px;background:var(--tbg);border:1px solid var(--tmuted);border-radius:50%}
#tripStage .rail:after{right:0}
#tripStage .rail svg{position:absolute;left:0%;top:-30px;width:43px;height:28px;transform:translateX(-30%);color:var(--taccent);transition:left 1.25s cubic-bezier(.35,.05,.38,1), transform 1.3s}
#tripStage .crossed .rail svg{left:100%;transform:translateX(-75%)}
#tripStage .tZone{position:relative;padding:36px clamp(25px,3.75vw,49px) 32px;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:16px}
#tripStage .tMeta,#tripStage .tCount,#tripStage .tActions,#tripStage .tLabels{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
#tripStage .tMeta{color:var(--taccent);font-size:13px;font-weight:550;letter-spacing:.09em}
#tripStage .tMeta span:nth-child(2){font:12px var(--tnum);color:var(--tmuted);letter-spacing:.04em}
#tripStage h2#tripQuestion{font:bold clamp(23px,2.15vw,31px)/1.55 var(--print);overflow-wrap:anywhere;letter-spacing:.03em;white-space:pre-wrap}
#tripStage .tNote{color:var(--tmuted);font-size:14px}
#tripStage .tInput{background:var(--tfield);border:1px solid var(--tline);border-radius:10px;padding:12px 16px 5px;margin:16px 0}
#tripStage #tripAnswer{background:none;display:block;border:none;border-radius:0;width:100%;font:16px/1.7 system-ui;color:var(--tink);box-shadow:none;outline:none;padding:0;margin:0;resize:vertical;min-height:78px}
#tripStage .tInput:focus-within{outline:2px solid var(--taccent);outline-offset:2px}
#tripStage #tripAnswer::placeholder{color:var(--tmuted);opacity:.8}
#tripStage .tCount{font-size:12px;color:var(--tmuted);min-height:31px}
#tripStage .tCount button{min-height:32px;font-size:13px;color:var(--taccent)}
#tripStage .crossBtn{background:#bc4926;color:#fffef9;border-radius:9px;font-weight:600;min-height:51px;width:100%;gap:14px;padding:10px 15px;letter-spacing:.04em}
#tripStage .crossBtn:hover{background:#a33e1d;text-decoration:none!important}
#tripStage .crossBtn:disabled{opacity:.75;cursor:wait}
#tripStage #tAlert{color:var(--taccent);font-weight:500;margin:6px 0;font-size:13px}
#tripStage #tAlert:empty{display:none}
#tripStage .answers{position:relative}
#tripStage .turn{padding:12px 0 17px;position:relative}
#tripStage .turn+.turn{border-top:1px dashed var(--tline);padding-bottom:10px}
#tripStage .turn b{font:600 13px/1.75 system-ui;color:var(--taccent);letter-spacing:.06em}
#tripStage .turn p{margin-top:6px;overflow-wrap:anywhere;white-space:pre-wrap;font:500 19px/1.75 var(--print)}
#tripStage .returnText{font-weight:700!important}
#tripStage .tActions{border-top:1px solid var(--tline);padding-top:14px;margin:0;gap:9px}
#tripStage .tActions button{font-size:14px;min-height:44px}
#tripStage .tActions .crossBtn{width:auto;flex:1;padding:8px 15px}
#tripStage .tActions .subtle{border:1px solid var(--tline);padding:8px 11px}
#tripStage .tReceipt{border:1px solid var(--tline);padding:13px 15px;border-radius:8px;font-size:14px}
#tripStage .tReceipt label{display:flex;align-items:flex-start;gap:9px}
#tripStage .tReceipt input{flex-shrink:0;width:18px;height:18px;margin:3px 0;accent-color:var(--taccent)}
#tripStage .tReceipt .tActions{border:0;padding-top:10px}
#tripStage .tBelow{display:flex;justify-content:space-between;align-items:center;gap:18px;margin-top:19px;font-size:13px;flex-wrap:wrap}
#tripStage .tBelow span{opacity:.85}
#tripStage .tBelow button{text-decoration:underline;text-underline-offset:5px}
#tripStage .tFoot{border-top:1px solid #9cb6a943;border-bottom:none;font:12px/1.6 var(--tnum);letter-spacing:.14em;opacity:.75}
#tripStage #ticketStamp{position:absolute;top:23px;left:24px;transform:rotate(-13deg);width:95px;height:95px;pointer-events:none;filter:drop-shadow(0 2px 3px #0022)}
#tripStage #ticketStamp svg{width:100%;height:100%}
#tripStage #ticketStamp:empty{display:none}
#tripStage #ticketStamp:not(:empty){animation:trip-stamp .55s ease-out}
#tripStage .tChime{display:inline-flex;align-items:center;gap:5px}
#tripStage .tAnswers:not([hidden]){animation:trip-show .55s ease-out}
@keyframes trip-stamp{0%{opacity:0;transform:scale(2) rotate(-26deg)}75%{opacity:1;transform:scale(.93) rotate(-11deg)}100%{transform:rotate(-13deg)}}
@keyframes trip-show{from{opacity:.1;transform:translateY(10px)}to{opacity:1;transform:none}}
@media(max-width:760px){
 #tripStage .harbor{padding:0 16px}
 #tripStage .tNav{gap:5px;padding:10px 0}
 #tripStage .lockup{gap:7px;font-size:13px}#tripStage .lockup b{font-size:20px}#tripStage .tTools{gap:9px;font-size:12px}
 #tripStage .tTools #exitTrip{padding:5px 10px;min-height:34px}
 #tripStage .tArea{padding:20px 0 25px}#tripStage .tIntro{display:block;margin-bottom:14px}
 #tripStage .tIntro h1{font-size:26px}#tripStage .tTag{display:block;font-size:11px;padding:6px 0 0}
 #tripStage .tPaper{display:block;min-height:0;mask-image:none}
 #tripStage .tPaper:after{display:none}
 #tripStage .tArt{padding:10px 10px 0}
 #tripStage .voyageImage{flex:none;min-height:0;height:clamp(116px,20svh,159px)}
 #tripStage .tDock{margin:16px 10px 13px}
 #tripStage .tDock b{font-size:23px}
 #tripStage .tDock small{font-size:10px;margin-top:3px}
 #tripStage .tDock .rail svg{width:35px;height:23px;top:-24px}
 #tripStage .tZone{padding:20px;gap:12px;border-top:2px dashed var(--tline)}
 #tripStage h2#tripQuestion{font-size:22px}
 #tripStage .turn p{font-size:18px}#tripStage .turn b{font-size:12px}
 #tripStage #ticketStamp{width:75px;height:75px;top:14px;left:15px}
 #tripStage .tBelow{margin-top:14px;gap:7px}
 #tripStage .tBelow button{min-height:32px}
 #tripStage .tInput{margin:12px 0}
 #tripStage .tFoot{font-size:10px;gap:6px}
 #tripStage .tNav .brandMini{display:none}
 #tripStage .voyageImage .imgCredit b{font-size:15px}
 #tripStage .tTools select{font-size:12px}
}
@media(max-width:360px){#tripStage .tZone{padding:16px}#tripStage .tNav{flex-wrap:wrap}#tripStage .lockup{letter-spacing:0}#tripStage .tTools{gap:6px}}
@media(max-width:520px){
 #tripStage .tNav{gap:5px;padding:8px 0;flex-wrap:nowrap}
 #tripStage .tNav .lockup{gap:6px;white-space:nowrap;font:600 15px var(--print)}
 #tripStage .tNav .lockup b{display:none}#tripStage .tNav .lockup svg{width:25px}
 #tripStage .tTools{gap:10px}#tripStage .tTools select{max-width:69px}
 #tripStage .tArea{padding-top:16px}
 #tripStage .tTag{padding-top:4px}
 #tripStage .tIntro{margin-bottom:10px}
 #tripStage .voyageImage{height:clamp(102px,16.5svh,145px)}
 #tripStage .tDock{margin:12px 8px}
 #tripStage .tZone{gap:10px;padding:17px}
 #tripStage .turn{padding:8px 0}
 #tripStage .turn p{font-size:17px;line-height:1.6}
 #tripStage .tBelow{margin-top:9px}
 #tripStage .tFoot{padding:14px 0}
}
@media(max-width:374px){
 #tripStage .tTools{gap:5px}#tripStage .tTools #exitTrip{padding:3px 6px}
 #tripStage .tNav .lockup svg{display:none}
 #tripStage .tZone{padding:15px}
}
@media(prefers-reduced-motion:reduce){#tripStage *{animation:none!important;transition:none!important}}
#tripStage .keeper{display:grid;gap:11px;margin-top:14px;background:var(--tfield);color:var(--tink)}
#tripStage .keeper h3{font:bold 20px/1.35 var(--print)}
#tripStage .keeper label{font-size:14px;display:block;min-width:0}
#tripStage .keeper label input[type=password]{display:block;width:100%;height:auto;min-height:45px;margin-top:5px;min-width:0;line-height:1.45;font-size:16px;padding:10px;border:1px solid var(--tline);color:var(--tink);background:var(--tbg);border-radius:8px}
#tripStage .keeper label.kCheck{display:flex;gap:7px;line-height:1.6}
#tripStage .keeper .tActions{margin-top:0;padding-top:0}
#tripStage .keeper .tActions button{min-height:42px}
#tripStage #kErr{color:var(--taccent);font-size:14px}
#tripStage .keeper #kErr:empty{display:none}
#tripStage #tSaved:not(:empty){font-size:14px;padding:10px 0}
#tripStage #tripHeading:focus,#tripStage #tripQuestion:focus{outline:none}
#tripStage #cross{touch-action:pan-y;user-select:none;-webkit-user-select:none;cursor:ew-resize;position:relative;overflow:hidden}
#tripStage #cross:before{content:'';position:absolute;top:0;bottom:0;left:0;background:#ffe1a940;width:var(--tProgress,0%);pointer-events:none}
#tripStage #cross:after{content:'';position:absolute;top:50%;left:18px;width:4px;height:4px;border-radius:50%;background:#ffe5c5;box-shadow:0 -7px #ffe5c5,0 7px #ffe5c5,7px 0 #ffe5c5,7px -7px #ffe5c5,7px 7px #ffe5c5}
#tripStage #cross:not(:disabled):hover{background:#ae401f}
#tripStage #cross:disabled{cursor:wait}
#tripStage #cross:focus-visible{outline-offset:2px}
#tripStage .rail svg{transition-duration:var(--sail,1.25s)}
@media(prefers-reduced-motion:reduce){#tripStage .rail svg{transition:none}}
#tripStage .tIntro h1{letter-spacing:.04em}
#tripStage .tIntro .tTag{color:#e8c89d}
#tripStage[data-mode=light] .tIntro .tTag{color:#7e4f2b}
#tripStage .tNav,#tripStage .tFoot{border-color:#e6c2963b}
#tripStage[data-mode=native] .tTools #exitTrip{border-color:#987854}
#tripStage .tPaper{box-shadow:0 28px 75px -20px #0008}
#tripStage .tArt{background:linear-gradient(130deg,#eec5881c,transparent)}
#tripStage .tDock small{letter-spacing:.09em}
#tripStage .tDock b{font-family:Georgia,serif}
#tripStage .tTucked{color:var(--tmuted);font-size:12px}
#tripStage #cross{background:#87412c}
#tripStage #cross:not(:disabled):hover{background:#9e4b34}
#tripStage #cross:before{background:#eeb96f70}
#tripStage #cross:after{background:#fce7b6}
#tripStage .tActions .crossBtn{background:#82422f}
#tripStage .tActions .crossBtn:hover{background:#a2482d}
#tripStage[data-mode=dark] #cross,#tripStage[data-mode=dark] .tActions .crossBtn{background:#f0ce9f;color:#201912}
#tripStage[data-mode=dark] #cross:after{background:#73402b;box-shadow:0 -7px #73402b,0 7px #73402b,7px 0 #73402b,7px -7px #73402b,7px 7px #73402b}
#tripStage .tTools option{background:#fff8eb;color:#49321e}
#tripStage h2#tripQuestion{text-wrap:pretty}
#tripStage .harbor{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
#tripStage .tArea{padding-block:30px}
@media(max-width:520px){#tripStage .tArea{padding-block:15px}#tripStage .tTools#tiny{gap:7px}#tripStage .tIntro h1{font-size:24px}#tripStage .tZone{padding:17px 19px}#tripStage .tActions button{min-height:44px}}
</style>
<div class="harbor">
 <div class="tNav"><div class="lockup"><svg width="36" height="36" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none">
 <rect x="1.5" y="1.5" width="45" height="45" rx="12" fill="#27201c" stroke="#dab897" stroke-width="1.6"/>
 <path d="M13 21C13 7 35 7 35 21" fill="#e9b578"/>
 <path d="M8 19 24 29 40 19M8 19v16h32V19M10 35l10-9m18 9-10-9" stroke="#f5ddbc" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"/>
 <path d="m35 8 1.1 3 3 1.1-3 1-1.1 3-1.1-3-3-1 3-1.1Z" fill="#f9dfb0"/>
</svg><b>拾年</b><span class="brandMini"> / </span>十年往返票</div>
 <div class="tTools"><button class="tChime" id="tripAudio" aria-pressed="false">汽笛关</button><select id="tripMode" aria-label="船票外观"><option value="native">原生风格</option><option value="system">跟随系统</option><option value="light">浅色（白）</option><option value="dark">深色（黑）</option></select><button id="exitTrip"></button></div></div>
 <div class="tArea">
  <div class="tIntro"><h1 id="tripHeading" tabindex="-1" autofocus></h1><span class="tTag" id="tTag"></span></div>
  <div class="tPaper">
   <div class="tArt"><div class="voyageImage"><img id="riverArt" alt="随票配图"><div class="imgCredit"><b id="tCity">武汉 · 江城落日</b><span id="tCredit">AI 生成插画</span></div></div><div id="ticketStamp"></div>
    <div class="tDock"><div><b id="depart"></b><small>去程 · 发问</small></div>
     <div class="rail"><svg viewBox="0 0 55 36" fill="currentColor" aria-hidden="true"><path d="m2 25 10 1h34l8-4-5 10H10Z"/><path d="M9 24V12h36v12h-4v-8h-4v8h-5v-8h-4v8h-5v-8h-4v8h-5v-8h-2v8ZM15 6h24v5H15zM28 1h4v6h-4zM42 9h3v5h-3zM8 34h40v1H8z"/></svg></div>
     <div><b id="arrive"></b><small>约定 · 回答</small></div></div>
   </div>
   <div class="tZone">
    <div class="tMeta"><span id="tSender"></span><span id="tSerial"></span></div>
    <h2 id="tripQuestion"></h2>
    <div id="askPane">
     <label class="tNote" for="tripAnswer">先写你的答案。写完，再看当年的你猜了什么。</label>
     <div class="tInput"><textarea id="tripAnswer" rows="3" maxlength="120" placeholder="现在的我，想这样回答……" spellcheck="false" autocomplete="off"></textarea><div class="tCount"><button id="tryReply">用一句虚构示例</button><span id="tCount"></span></div></div>
     <p role="alert" id="tAlert"></p>
     <button class="crossBtn" id="cross">点击或右滑开船　→</button>
    </div>
    <div id="showPane" class="tAnswers" hidden>
     <div class="turn"><b id="thenLabel"></b><p id="thenWords"></p></div>
     <div class="turn"><b id="nowLabel"></b><p class="returnText" id="nowWords"></p></div>
     <div class="tActions"><button id="tKeep" class="crossBtn" hidden>加密留存</button><button id="tSave" class="crossBtn">留一张纪念票</button><button id="tRead" class="subtle"></button></div>
     <div class="tReceipt" id="exportPane" hidden><label><input id="tConsent" type="checkbox" autocomplete="off"><span>这张 PNG 包含问题、两段回答和配图。它没有加密，我确认保存到自己的设备。</span></label>
      <div class="tActions"><button id="tExport" class="crossBtn" disabled>确认下载 PNG</button><button id="tCancel">取消</button></div></div>
     <div class="tReceipt keeper" id="tKeeper" hidden>
      <h3>把这两次回答一起留住。</h3>
      <p class="tNote">离线 HTML 包含原信、图、猜想和本次回答。另设一把锁，原信和卡片不变。忘记新口令无法恢复。</p>
      <label>新文件口令 · 至少 10 个字符<input type="password" id="keepPass" autocomplete="new-password" maxlength="128"></label>
      <label>再输入一次<input type="password" id="keepAgain" autocomplete="new-password" maxlength="128"></label>
      <label class="kCheck"><input id="keepAgree" type="checkbox" autocomplete="off">我确认将本次回答一起加密并仅下载到这台设备。</label>
      <p id="kErr" role="alert"></p>
      <div class="tActions"><button id="keepDownload" class="crossBtn" disabled>加密并下载</button><button id="keepCancel">取消</button></div>
     </div>
     <p id="tSaved" role="status" class="tNote"></p>
    </div>
    <div id="originalPane" class="tAnswers" hidden>
     <div class="turn"><b>写于 2026 年 12 月 19 日 · 虚构信件</b><p id="tOriginal"></p></div>
     <div class="tActions"><button class="subtle" id="tToSlip">回看船票</button><button class="crossBtn" id="tFinish"></button></div>
    </div>
   </div>
  </div>
  <div class="tBelow"><span id="tPrivacy"></span><div class="tTools"><button type="button" id="tJoin" hidden>扫码试玩</button><button id="tSkip"></button></div></div>
 </div><div class="tFoot"><span>MARK印　 /　TIME CAPSULE</span><span>拾年　·　长江轮渡纪念票</span></div>
</div>`
 const $=id=>stage.querySelector('#'+id), txt=(id,v)=>{$(id).textContent=v}
 const theme=matchMedia('(prefers-color-scheme:dark)')
 function paint(){
  const m=$('tripMode').value
  stage.dataset.mode=m==='system'?(theme.matches?'dark':'light'):m
 }
 try{$('tripMode').value=localStorage.getItem('shinian-theme')||'native'}catch{}
 paint()
 $('tripMode').onchange=()=>{
  paint()
  try{localStorage.setItem('shinian-theme',$('tripMode').value)}catch{}
  opts.onTheme?.($('tripMode').value)
 }
 theme.addEventListener?.('change',paint)
 const personal=!!data.personal
 const sceneName=data.scene==='lake'?'东湖樱雨':data.scene==='moon'?'黄鹤月夜':'江城落日'
 txt('tCity','武汉 · '+sceneName)
 $('riverArt').src=data.photo
 if(personal){$('riverArt').className='tPrivate';txt('tCity','随信照片');txt('tCredit','本人配图')}
 txt('depart',first);txt('arrive',last)
 txt('tSender',first+' 年的你问');txt('tSerial','№ '+data.from.replaceAll('.',''))
 txt('tripQuestion',question)
 txt('tTag',applied?'虚构体验票　 /　 模拟十年后':early?'提前拆信　 /　 约定 '+data.until:'回程日期　 /　 '+date)
 txt('tripHeading',applied?'假如今天是 2036 年。':early?'先答一问，再看那封信。':'当年的你，留了一问。')
 txt('exitTrip',applied?(opts.leaveLabel||'去写信'):'重新锁好')
 txt('tSkip',applied?'换张样票':'跳过回答，直接读原信')
 txt('tPrivacy',applied?'体验票只在本页打开，不写入信箱。':'回答不自动保存。揭晓后可将原信和回信一起加密留存。')
 txt('tRead',applied?'读去程信':'读当年的信')
 if(applied&&opts.invite){
  $('tJoin').hidden=false
  $('tJoin').onclick=opts.invite
 }
 $('tryReply').hidden=!applied
 const input=$('tripAnswer')
 const count=()=>{txt('tCount',input.value.length+' / 120');txt('tAlert','')}
 input.oninput=count;count()
 $('tryReply').onclick=()=>{input.value=data.demoReply;count();input.focus()}
 function chime(){
  if(!chosenSound||!sound)return
  try{
   const now=sound.currentTime
   for(const [f,vol] of [[174.61,.085],[261.63,.042],[349.23,.025],[442,.011]]){
    const a=sound.createOscillator(),g=sound.createGain()
    a.frequency.setValueAtTime(f*.988,now);a.frequency.linearRampToValueAtTime(f,now+.23)
    g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(vol,now+.16);g.gain.exponentialRampToValueAtTime(.0001,now+1.35)
    a.connect(g).connect(sound.destination);a.start(now);a.stop(now+1.4)
   }
  }catch{}
 }
 $('tripAudio').onclick=async()=>{
  try{
   if(!sound)sound=new (window.AudioContext||window.webkitAudioContext)()
   if(!chosenSound)await sound.resume()
   chosenSound=!chosenSound
   txt('tripAudio',chosenSound?'汽笛开':'汽笛关');$('tripAudio').setAttribute('aria-pressed',chosenSound)
   if(!chosenSound)await sound.suspend()
  }catch{chosenSound=false;txt('tripAudio','汽笛不可用')}
 }
 let timer,serial=0
 function clearKeeper(){
  serial++
  $('tKeeper').hidden=true
  for(const id of ['keepAgain','keepPass']){$(id).value='';$(id).disabled=false}
  $('keepAgree').checked=false;$('keepAgree').disabled=false
  $('keepDownload').disabled=true;txt('keepDownload','加密并下载');txt('kErr','')
 }
 function remove(){
  clearKeeper()
  clearTimeout(timer);theme.removeEventListener?.('change',paint)
  if(sound)sound.close().catch(()=>{})
  window.removeEventListener('pagehide',away);stage.close();stage.remove()
 }
 function away(){leaving=true;remove()}
 function exit(route){
  if(leaving)return
  leaving=true;remove()
  if(route==='next')opts.next?.()
  else if(route==='read')opts.read?.(revealed?answer:'')
  else opts.exit?.()
 }
 function close(){
  if((answer||input.value.trim())&&!completed&&!applied&&!$('tSaved').textContent.startsWith('已请求')&&!window.confirm('重新锁好会清空本页的回答，原信仍会保留。确认锁好？'))return
  exit('exit')
 }
 stage.oncancel=e=>{e.preventDefault();close()}
 $('exitTrip').onclick=close
 $('tSkip').onclick=()=>exit(applied?'next':'read')
 $('tRead').onclick=()=>{
  if(!applied){exit('read');return}
  $('showPane').hidden=true;$('originalPane').hidden=false
  txt('tOriginal',data.demoNote);txt('tSender','2026 年寄出的信');txt('tripQuestion','致 2036 年的我')
  txt('tripHeading','还有一封信，在票的背面。')
  txt('tFinish',opts.leaveLabel==='结束体验'?'再换一张票':'我也写一封')
  $('tToSlip').onclick=()=>{
   $('originalPane').hidden=true;$('showPane').hidden=false
   txt('tSender','同一个问题，两次回答');txt('tripQuestion',question);txt('tripHeading','那时的你，猜对了吗？')
   stage.scrollTop=0
  }
  $('tFinish').onclick=()=>exit(opts.leaveLabel==='结束体验'?'next':'exit')
  stage.scrollTop=0
 }
 function show(){
  if(leaving)return
  revealed=true;traveling=false
  $('askPane').hidden=true;$('showPane').hidden=false
  txt('thenLabel',fromLabel);txt('nowLabel',toLabel)
  txt('thenWords',prediction);txt('nowWords',answer)
  txt('tSender','同一个问题，两次回答');txt('tripHeading',applied?'那时的你，猜对了吗？':'去程和回程，终于在一起。')
  txt('tSkip',applied?'换张样票':'修改我的回答')
  txt('tPrivacy',applied?'虚构体验 · 只能由你写下回程这一半。':'回答只在本页。点「加密留存」下载带回信的离线文件，不改原信。')
  $('ticketStamp').innerHTML='<svg viewBox="0 0 100 100" fill="#fff5dc" stroke="#be4429" stroke-width="2"><circle cx="50" cy="50" r="47"/><circle fill="none" cx="50" cy="50" r="42" stroke-dasharray="2 2"/><path d="M14 36H86M14 64H86"/><g stroke="none" fill="#b43e25" text-anchor="middle" font-family="serif" font-weight="bold"><text x="50" y="29" font-size="11" letter-spacing="2">拾 年</text><text x="50" y="57" font-size="20" id="tMark"></text><text x="50" y="78" font-size="12" id="tMarkDate"></text></g></svg>'
  txt('tMark',applied?'体验票':early?'提前抵达':'已靠岸');txt('tMarkDate',date.slice(0,4))
  if(completed){
   txt('tripHeading','这一趟，去程和回程都齐了。')
   txt('tSender','已留存的两次回答');txt('tPrivacy','这是你另存的加密往返文件。回信时间按保存当天显示。')
   $('tSkip').hidden=true
  }
  if(!applied&&!completed)$('tSkip').onclick=()=>{
   clearKeeper()
   $('askPane').hidden=false;$('showPane').hidden=true;$('ticketStamp').replaceChildren()
   $('thenWords').textContent='';$('nowWords').textContent=''
   $('exportPane').hidden=true;$('tConsent').checked=false;$('tExport').disabled=true
   txt('tSaved','');$('cross').disabled=false;txt('cross','重新对照两次回答')
   txt('tSender','你已经看过当年的猜想');txt('tripHeading','再写一句回信。')
   $('tSkip').onclick=()=>exit('read');txt('tSkip','读原信')
   input.value=answer;count();input.readOnly=false;input.focus()
  }
  stage.scrollTop=0
  $('tripQuestion').tabIndex=-1;$('tripQuestion').focus({preventScroll:true})
 }
 // Direct tap and keyboard activation stay available alongside the drag gesture.
 const cross=$('cross'),bar=stage.querySelector('.rail svg')
 const less=matchMedia('(prefers-reduced-motion: reduce)')
 let drag=null,untilClick=0
 function release(success){
  if(!drag)return
  const {moved}=drag;drag=null
  if(moved)untilClick=performance.now()+450
  if(!moved)return
  bar.style.setProperty('--sail',success?'0.35s':'0.22s')
  if(success)startVoyage(370)
  bar.style.removeProperty('left');bar.style.removeProperty('transform')
  cross.style.removeProperty('--tProgress')
  txt('arrive',last)
  txt('tSerial','№ '+data.from.replaceAll('.',''))
 }
 cross.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||traveling||revealed||!input.value.trim())return
  drag={start:e.clientX,p:0,moved:false,id:e.pointerId}
  try{cross.setPointerCapture(e.pointerId)}catch{}
 }
 cross.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const dx=e.clientX-drag.start
  if(Math.abs(dx)<9&&!drag.moved)return
  drag.moved=true
  const p=drag.p=Math.max(0,Math.min(1,dx/(cross.getBoundingClientRect().width*.70)))
  cross.style.setProperty('--tProgress',Math.round(p*100)+'%')
  if(!less.matches){
   bar.style.setProperty('--sail','0s')
   bar.style.left=p*100+'%'; bar.style.transform='translateX(-'+(30+p*45)+'%)'
  }
  txt('tSerial',p>=.8?'松手靠岸':'航程　'+(Number(first)+Math.round(p*(Number(last)-Number(first)))))
 }
 cross.onpointerup=e=>{if(drag?.id===e.pointerId)release(drag.p>=.8)}
 cross.onpointercancel=()=>release(false)
 cross.onlostpointercapture=()=>release(false)
 cross.onclick=e=>{
  if(e.detail!==0&&performance.now()<untilClick)return
  bar.style.removeProperty('--sail');startVoyage(1260)
 }
 function startVoyage(ms){
  if(traveling)return
  if(!input.value.trim()){txt('tAlert','用自己的话，先写下一个答案。');input.focus();return}
  answer=input.value.trim();traveling=true;input.readOnly=true;$('cross').disabled=true
  txt('cross','渡轮正在靠岸…')
  stage.querySelector('.tPaper').classList.add('crossed');chime()
  timer=setTimeout(show,less.matches?0:revealed?140:ms)
 }
 input.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&!e.isComposing)$('cross').click()}
 const canKeep=!applied&&!completed&&typeof opts.preserve==='function'
 if(canKeep){
  $('tKeep').hidden=false
  $('tSave').className='subtle';txt('tSave','图片留念')
  $('tKeep').onclick=()=>{
   clearKeeper()
   $('exportPane').hidden=true;$('tConsent').checked=false;$('tExport').disabled=true
   $('tKeeper').hidden=false
   $('tKeeper').scrollIntoView({block:'nearest'})
   $('keepPass').focus({preventScroll:true})
  }
  for(const id of ['keepAgain','keepPass'])$(id).oninput=()=>{txt('kErr','');$('keepAgree').checked=false;$('keepDownload').disabled=true}
  $('keepCancel').onclick=clearKeeper
  $('keepAgree').onchange=()=>{$('keepDownload').disabled=!$('keepAgree').checked}
  $('keepDownload').onclick=async()=>{
   const pass=$('keepPass').value
   if(!revealed||leaving||!$('keepAgree').checked||$('keepDownload').disabled||$('tKeeper').hidden)return
   if(Array.from(pass.trim()).length<10||/^(.)\1+$/u.test(pass)||pass==='1234567890'){
    txt('kErr','请用至少 10 个字符的独特口令。');return
   }
   if(pass!==$('keepAgain').value){txt('kErr','两次口令不同，请再检查一次。');return}
   txt('kErr','');txt('keepDownload','正在加密…')
   const token=++serial
   for(const id of ['keepAgain','keepPass','keepAgree','keepDownload'])$(id).disabled=true
   try{
    const file=await opts.preserve({...data,trip:{question,prediction,returned:{answer,when:date}}},pass)
    if(leaving||serial!==token)return
    const anchor=document.createElement('a')
    const object=URL.createObjectURL(new Blob([file],{type:'text/html;charset=utf-8'}))
    anchor.href=object;anchor.download='拾年-加密往返-'+date+'.html'
    anchor.click();setTimeout(()=>URL.revokeObjectURL(object),30000)
    clearKeeper();txt('tSaved','已请求下载加密往返文件。请确认文件已保存，用新口令断网试开。原信没有改动。')
   }catch{
    if(leaving||serial!==token)return
    for(const id of ['keepAgain','keepPass','keepAgree','keepDownload'])$(id).disabled=false
    txt('keepDownload','加密并下载');txt('kErr','保存未完成。请检查浏览器是否支持加密或下载。')
   }
  }
 }
 $('tSave').onclick=()=>{
  clearKeeper()
  $('tConsent').checked=false;$('tExport').disabled=true;$('exportPane').hidden=false
  $('exportPane').scrollIntoView({block:'nearest'});$('tConsent').focus({preventScroll:true})
 }
 $('tCancel').onclick=()=>{$('exportPane').hidden=true;$('tConsent').checked=false;$('tExport').disabled=true}
 $('tConsent').onchange=()=>{$('tExport').disabled=!$('tConsent').checked}
 $('tExport').onclick=async()=>{
  if(!$('tConsent').checked||!revealed)return
  $('tExport').disabled=true
  try{
   await opts.make({question,prediction,answer,from:data.from,until:data.until,date,fromLabel,toLabel,personal,applied,place,sceneName},$('riverArt'),()=>!leaving&&$('tConsent').checked&&!$('exportPane').hidden)
   if(!leaving){txt('tSaved','已请求下载。请在下载目录确认，图片含明文，请单独保管。');$('exportPane').hidden=true}
  }catch{if(!leaving){txt('tSaved','未完成下载。请确认配图已加载后重试。');$('tExport').disabled=false}}
 }
 document.body.append(stage);window.addEventListener('pagehide',away)
 stage.showModal()
 if(answer){stage.querySelector('.tPaper').classList.add('crossed');show()}
 return stage
}

// A flat keepsake carries just the chosen question and the two answers.
// Never include the full letter, retrieval code, URL or passphrase.
export async function keepTicket(v,image,permitted){
 await image.decode()
 const w=1420, canvas=document.createElement('canvas'),g=canvas.getContext('2d')
 const song='"Songti SC",STSong,"Noto Serif CJK SC",serif'
 const sans='-apple-system,"PingFang SC","Microsoft YaHei",sans-serif'
 const ink='#143f3e',rust='#ac4023',ivory='#fffaf0',muted='#4f6b63'
 const measure=(message,font,max)=>{
  g.font=font
  const lineList=[]
  for(const paragraph of message.replace(/\r\n?/g,'\n').split('\n')){
   let line=''
   const chars=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(paragraph),v=>v.segment):Array.from(paragraph)
   // Balance Chinese lines and keep closing punctuation with its text.
   const closing=/^[，。？！、：；”’」』）…,.!?;:]/u
   const opening=/[“‘「『（《]$/u
   let index=0
   while(index<chars.length){
    const remaining=chars.slice(index).join('')
    const total=g.measureText(remaining).width
    if(total<=max){lineList.push(remaining);break}
    const ideal=total/Math.ceil(total/max)
    let best=index+1,cost=Infinity
    for(let end=index+1;end<=chars.length;end++){
     const bit=chars.slice(index,end).join('')
     const pixels=g.measureText(bit).width
     if(pixels>max&&end>index+1)break
     const penalty=(closing.test(chars[end]||'')||opening.test(bit))?max*3:0
     const score=Math.abs(pixels-ideal)+penalty-(closing.test(chars[end-1])?max*.19:0)
     if(score<cost){cost=score;best=end}
    }
    lineList.push(chars.slice(index,best).join(''));index=best
   }
   if(!chars.length)lineList.push('')
  }
  return lineList
 }
 const questionFont='bold 50px '+song,bodyFont='39px '+song
 const q=measure(v.question.replace(/\s*\n+\s*/g,' '),questionFont,w-208)
 const answers=[v.prediction,v.answer].map(t=>measure(t.replace(/\s*\n+\s*/g,' '),bodyFont,545))
 const mid=738+q.length*78
 const h=mid+Math.max(2,...answers.map(a=>a.length))*65+316
 canvas.width=w;canvas.height=h
 const rect=(x,y,width,height,color)=>{g.fillStyle=color;g.fillRect(x,y,width,height)}
 const label=(s,x,y,font,color=ink,align='left',limit=w-150)=>{
  g.fillStyle=color;g.textAlign=align;g.font=font;g.fillText(s,x,y,limit)
 }
 const rule=(x1,y1,x2,y2,color,dash=[])=>{
  g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.lineWidth=2;g.strokeStyle=color;g.setLineDash(dash);g.stroke();g.setLineDash([])
 }
 rect(0,0,w,h,ink);rect(40,40,w-80,h-80,ivory)
 label('拾年   /   十年往返票',94,133,'bold 51px '+song)
 label('MARK印     ·     '+(v.applied?'体验票':'私人纪念票'),w-90,129,'27px '+sans,muted,'right')
 const aw=w-126,ah=466
 rect(63,184,aw,ah,'#143f3e')
 const scale=(v.personal?Math.min:Math.max)(aw/image.naturalWidth,ah/image.naturalHeight)
 const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale
 g.save();g.beginPath();g.rect(63,184,aw,ah);g.clip()
 g.drawImage(image,63+(aw-iw)/2,184+(ah-ih)/2,iw,ih)
 const shade=g.createLinearGradient(0,495,0,650)
 shade.addColorStop(0,'#08262700');shade.addColorStop(1,'#082627ce');g.fillStyle=shade;g.fillRect(63,495,aw,155)
 label(v.personal?'本人配图':'武汉 · '+(v.sceneName||'江城落日')+'　/　AI 生成插画',100,614,'24px '+sans,'white')
 label(v.from+'   →   '+v.until,w-97,614,'30px monospace','white','right')
 g.restore()
 g.save()
 g.translate(1214,308);g.rotate(.18)
 g.beginPath();g.arc(0,0,95,0,Math.PI*2);g.fillStyle=ivory;g.fill();g.lineWidth=4;g.strokeStyle=rust;g.stroke()
 g.setLineDash([5,4]);g.beginPath();g.arc(0,0,84,0,Math.PI*2);g.lineWidth=2;g.stroke();g.setLineDash([])
 label('拾   年',0,-41,'bold 21px '+song,rust,'center')
 rule(-72,-27,72,-27,rust);rule(-72,27,72,27,rust)
 label(v.applied?'模拟回程':v.place,0,12,'bold 34px '+song,rust,'center',140)
 label(v.date.slice(0,4),0,57,'bold 24px Georgia',rust,'center');g.restore()
 q.forEach((s,i)=>label(s,98,748+i*78,questionFont,ink,'left',w-196))
 rule(65,mid,w-65,mid,'#a7b6a7',[9,11])
 for(const x of [40,w-40]){g.beginPath();g.arc(x,mid,24,0,Math.PI*2);g.fillStyle=ink;g.fill()}
 rule(w/2,mid+42,w/2,h-178,'#a9bcb0',[7,10])
 for(let i=0;i<2;i++){
  const x=i===0?98:w/2+57
  label(i?v.toLabel:v.fromLabel,x,mid+77,'bold 28px '+sans,rust,'left',550)
  answers[i].forEach((s,j)=>label(s,x,mid+152+j*65,bodyFont,ink,'left',550))
 }
 rule(97,h-153,w-97,h-153,'#a8b9ae')
 label((v.applied?'虚构体验   /   模拟十年后':'本人回信   /   '+v.date)+'      ·      请私下保管',97,h-87,'25px '+sans,muted)
 label('SHI NIAN     /     RETURN',w-95,h-87,'24px monospace',muted,'right')
 const blob=await new Promise(ok=>canvas.toBlob(ok,'image/png'))
 if(!blob||!permitted())throw Error('cancelled')
 const a=document.createElement('a'),u=URL.createObjectURL(blob)
 a.download='拾年-'+(v.applied?'体验':'私人')+'往返票-'+v.date+'.png';a.href=u
 a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)
}
export const sampleTrips=[
 ['十年后的你，还会为了看一场日落，特意绕一段路吗？','大概不会了。等我有了工作，应该每天都赶着回家。','还会。昨天女儿指着水面说，整条江都变成橘子汽水了。'],
 ['你后来，做了自己喜欢的工作吗？','我猜会开一家小书店，门口放两把躺椅。','书店没开成。我当了老师，把两把躺椅搬进了班级图书角。'],
 ['到了 2036 年，我们还和大学室友联系吗？','应该只剩下过年时，在群里互道一声新年好吧。','不常聊天。可是上周搬家，门一开，四个人都来了。']
]
export function demoVoyage(photo,exit,onTheme,leaveLabel,i=0,invite){
 const [question,prediction,demoReply]=sampleTrips[i]
 const demoNote=[
  '今天我一个人坐了趟轮渡。快靠岸的时候，夕阳落进水里，整条江都变成了橘子汽水。\n\n我本来想拍张照，后来又把手机收了起来。等以后有人陪我坐这趟船，我想听听对方会怎么形容这一刻。',
  '我画了一家小书店的平面图，门口摆两把躺椅。一把给我，另一把，给那个放学后没有地方去的小孩。\n\n不知道你现在在做什么。那把留给小孩的椅子，还在吗？',
  '宿舍四个人今天吃了散伙饭，谁也不肯先叫车。最后我们一人拎着一个箱子，又沿着操场走了一圈。\n\n下次再见，也不知道会是什么时候。'
 ][i]
 const sample={from:'2026.12.19',until:'2036.12.19',photo:Array.isArray(photo)?photo[i]:photo,scene:Array.isArray(photo)?['river','moon','lake'][i]:'river',demoReply,demoNote,trip:{question,prediction}}
 return voyage(sample,{sample:true,make:keepTicket,onTheme,exit,leaveLabel,invite,next:()=>demoVoyage(photo,exit,onTheme,leaveLabel,(i+1)%sampleTrips.length,invite)})
}
export function isTicket(t){
 return !!t&&typeof t.question==='string'&&typeof t.prediction==='string'&&t.question.trim().length>0&&t.prediction.trim().length>0&&t.question.length<=84&&t.prediction.length<=120
}
export function suggestQuestion(t){
 const lines=String(t||'').trim().split(/\n+/).map(x=>x.trim())
 return lines.reverse().find(l=>l.length<=84&&/[?？]$/.test(l))||''
}
