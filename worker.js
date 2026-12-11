export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // --- PIN API - uses D1 ---
    if (path.startsWith("/api/")) {
      const DB = env.DB;
      const json = (o, s=200) => new Response(JSON.stringify(o), {status:s, headers:{"Content-Type":"application/json", "Access-Control-Allow-Origin":"*"}});
      if (request.method === "OPTIONS") return new Response(null, {headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type"}});
      if (!DB) return json({ok:false, error:"D1 DB binding missing - check wrangler.toml"}, 500);
      await DB.prepare(`CREATE TABLE IF NOT EXISTS pins (code TEXT PRIMARY KEY, subject TEXT, used INTEGER DEFAULT 0, bound_device TEXT, created_at INTEGER)`).run();
      if (path === "/api/generate-pin" && request.method === "POST") {
        const b = await request.json().catch(()=>({}));
        if (b.admin !== env.ADMIN_PIN) return json({ok:false, error:"wrong admin"}, 403);
        const code = "QZ-" + Math.random().toString(36).slice(2,7).toUpperCase();
        await DB.prepare(`INSERT INTO pins (code, subject, created_at) VALUES (?,?,?)`).bind(code, b.subject || "ALL", Date.now()).run();
        return json({ok:true, pin:code});
      }
      if (path === "/api/list-pins") {
        const {results} = await DB.prepare(`SELECT * FROM pins ORDER BY created_at DESC LIMIT 100`).all();
        return json({ok:true, pins:results});
      }
      if (path === "/api/bind-pin" && request.method === "POST") {
        const b = await request.json().catch(()=>({}));
        const row = await DB.prepare(`SELECT * FROM pins WHERE code=?`).bind(b.pin).first();
        if (!row) return json({ok:false, error:"Invalid PIN"});
        if (row.used && row.bound_device !== b.deviceId) return json({ok:false, error:"PIN already used on another device"});
        if (!row.used) await DB.prepare(`UPDATE pins SET used=1, bound_device=? WHERE code=?`).bind(b.deviceId, b.pin).run();
        return json({ok:true, subject:row.subject});
      }
      if (path === "/api/validate-pin" && request.method === "POST") {
        const b = await request.json().catch(()=>({}));
        const row = await DB.prepare(`SELECT * FROM pins WHERE code=?`).bind(b.pin).first();
        if (!row) return json({ok:false, error:"Invalid PIN"});
        return json({ok:true, subject:row.subject});
      }
      return json({ok:false, error:"not found"}, 404);
    }
    // --- END PIN API - your old quiz code continues below ---
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QUIZORA Premium</title><style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui;background:#0a0f1e;color:#e2e8f0;min-height:100vh}
.top{padding:12px 16px;background:#111a33;display:flex;justify-content:space-between;position:sticky;top:0;z-index:10}
.logo{font-weight:800;color:#6c5cff}.btn{border:none;border-radius:12px;padding:10px 16px;font-weight:700;cursor:pointer}
.btn-p{background:#6c5cff;color:#fff}.btn-g{background:#22f5a3;color:#000}.btn-d{background:#162044;border:1px solid #22305e;color:#fff}
.card{background:#111a33;border:1px solid #22305e;border-radius:16px;padding:16px;margin:12px}
.tab{display:none}.tab.active{display:block}.center{display:flex;align-items:center;justify-content:center;min-height:70vh}
input,select{width:100%;padding:12px;border-radius:12px;border:1px solid #22305e;background:#0c132b;color:#fff;margin:5px 0}
.qopt{width:100%;text-align:left;padding:12px;margin:6px 0;border-radius:12px;border:1px solid #22305e;background:#0c132b;color:#fff;cursor:pointer}
.qopt.sel{border-color:#6c5cff;background:rgba(108,92,255,.2)} .qopt.correct{border-color:#22f5a3;background:rgba(34,245,163,.2)} .qopt.wrong{border-color:#ff4d6d;background:rgba(255,77,109,.15)}
.qnum{display:inline-flex;width:36px;height:36px;margin:3px;border-radius:8px;border:1px solid #22305e;align-items:center;justify-content:center;font-weight:700;cursor:pointer}
.qnum.ans{background:#22f5a3;color:#000}.qnum.skip{background:#ff4d6d;color:#fff}.qnum.curr{outline:2px solid #6c5cff}
.timer{font-size:26px;font-weight:800;padding:6px 14px;border-radius:12px;background:#0c132b;border:1px solid #22305e}
.timer.green{color:#22f5a3}.timer.yellow{color:#ffde59}.timer.red{color:#ff4d6d;animation:pulse .8s infinite}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}.flash{animation:flash .6s infinite;color:#ff4d6d;font-weight:800}@keyframes flash{0%,100%{opacity:1}50%{opacity:.2}}
.pill{display:inline-block;padding:5px 10px;border-radius:999px;background:#162044;border:1px solid #22305e;font-size:11px;margin:2px}
.fab{position:fixed;right:12px;bottom:80px;width:64px;height:64px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-weight:800;cursor:pointer;z-index:30}
.fab-admin{background:linear-gradient(135deg,#6c5cff,#a78bfa);color:#fff}.fab-student{background:linear-gradient(135deg,#22f5a3,#06d6a0);color:#000}
.leader{padding:8px 0;border-bottom:1px solid #22305e;display:flex;justify-content:space-between}
.scroll{max-height:400px;overflow:auto}
</style></head><body>
<div class="top"><div class="logo">QUIZORA CBT</div><div><span id="liveCount" class="pill">0 candidates</span> <button class="btn btn-d" onclick="go('home')">Home</button></div></div>
<div id="home" class="tab active"><div class="center"><div style="max-width:520px;width:92%"><div class="card" style="text-align:center"><h1 style="color:#6c5cff">QUIZORA</h1><p>Premium CBT - JAMB/WAEC/NECO/Cambridge - 1000 Qs per subject</p><button class="btn btn-p" style="width:100%;margin:6px 0" onclick="go('student')">Enter as Student</button><button class="btn btn-g" style="width:100%" onclick="go('admin-auth')">Enter as Admin</button><div style="margin-top:10px"><span class="pill">14 Subjects</span><span class="pill">Free 1-20 Unlimited</span><span class="pill">Premium 21-1000</span></div></div><div class="card"><h3>Premium ₦2000/year</h3><p style="font-size:12px">Opay: <b style="color:#22f5a3">8147699555</b> Ekpo Bassey<br>WhatsApp 08147699555 for proof. Admin generates device-locked ID.</p><button class="btn btn-d" style="width:100%" onclick="window.open('https://wa.me/2348147699555?text=QUIZORA%20premium','_blank')">Chat WhatsApp</button></div></div></div></div>
<div id="admin-auth" class="tab"><div class="center"><div class="card" style="max-width:420px;width:92%"><h2 id="auth-title">Admin Login</h2><div id="setup-box" style="display:none"><input id="new-pass" type="password" placeholder="Create password min 6"><input id="new-pass2" type="password" placeholder="Confirm"><button class="btn btn-g" style="width:100%;margin-top:8px" onclick="createAdminPass()">Create & Save</button></div><div id="login-box"><input id="admin-pass" type="password" placeholder="Your password"><button class="btn btn-p" style="width:100%;margin-top:8px" onclick="adminLogin()">Login</button><button class="btn btn-d" style="width:100%;margin-top:6px" onclick="resetAdmin()">Reset</button></div><p id="auth-msg" style="color:#ff6b8a"></p></div></div></div>
<div id="admin" class="tab"><div class="card"><button class="btn btn-p" onclick="openATab('aq')">Questions</button> <button class="btn btn-d" onclick="openATab('as')">Subjects</button> <button class="btn btn-d" onclick="openATab('ar')">Results/Leaderboard</button> <button class="btn btn-d" onclick="openATab('ap')">Premium IDs</button> <button class="btn btn-d" onclick="openATab('asec')">Security</button> <span id="adminInfo" class="pill"></span></div>
<div idmputer Studies","Marketing","Civic education","Literature in English","CRS","Government"];
const BODIES=["JAMB","WAEC","NECO","Cambridge"];
const LS_Q='quizora_v2_q', LS_R='quizora_v2_results', LS_P='quizora_admin_pass', LS_PREM='quizora_prem_ids', LS_DEV='quizora_dev_id', LS_PREM_ACT='quizora_prem_active';
let DB=JSON.parse(localStorage.getItem(LS_Q)||'null');
if(!DB){DB={}; BODIES.forEach(b=>{DB[b]={}; SUBJECTS.forEach(s=>{DB[b][s]=[];});}); function seed(b,s,n){return {q:'['+b+'-'+s+'] Q'+n+': Sample syllabus question '+n+'?',opts:['Opt A'+n,'Opt B'+n,'Opt C'+n,'Opt D'+n],ans:n%4,num:n,diff:b=='JAMB'||b=='Cambridge'?'Hardest':'Hard'};} BODIES.forEach(b=>{SUBJECTS.forEach(s=>{for(let i=1;i<=25;i++) DB[b][s].push(seed(b,s,i));});}); localStorage.setItem(LS_Q,JSON.stringify(DB));}
const GH_BASE = "https://raw.githubusercontent.com/ekpobassey01-glitch/quizora/refs/heads/main/Json/";
async function loadFromGitHub(body, subject){
  const file = body + "-" + subject + ".json";
  const res = await fetch(GH_BASE + encodeURIComponent(file));
  if(!res.ok){ alert("Not found: " + file); return; }
  const data = await res.json();
  const arr = Array.isArray(data) ? data : (data.questions || []);
  DB[body][subject] = arr.map((q,i)=>{
    let ans = typeof q.correct === "number" ? q.correct : q.opts.indexOf(q.correct);
    if(typeof q.ans === "number") ans = q.ans;
    return { q:q.q, opts:q.opts, ans:ans, num:i+1, diff:"Hard" };
  });
  saveDB(); initSel(); renderAdminGrid(); renderQPreview();
  alert("Loaded " + arr.length + " Qs for " + body + "/" + subject);
}
function saveDB(){localStorage.setItem(LS_Q,JSON.stringify(DB));}
let curBody='JAMB', curSub='Mathematics', curQIndex=0;
let exam={qs:[],idx:0,answers:{},skipped:{},name:'',phone:'',duration:20,timeLeft:0,timer:null,body:'',sub:''};
let devId=localStorage.getItem(LS_DEV)||('DEV-'+Math.random().toString(36).slice(2,7).toUpperCase()+'-'+Date.now().toString().slice(-4)); localStorage.setItem(LS_DEV,devId);
function initSel(){let as=document.getElementById('asub'), ss=document.getElementById('ssub'); as.innerHTML=''; ss.innerHTML=''; SUBJECTS.forEach(s=>{as.innerHTML+='<option>'+s+'</option>'; ss.innerHTML+='<option>'+s+'</option>';}); document.getElementById('subList').innerHTML=SUBJECTS.map(s=>'<div class="pill" style="padding:8px;margin:3px;display:inline-block">'+s+' - '+(DB[curBody][s]?.length||0)+' Qs</div>').join('');}
initSel();
function go(id){document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active')); document.getElementById(id).classList.add('active'); if(id=='admin-auth') checkAuth(); if(id=='student') renderLB(); updateFab(id);}
function openATab(id){['aq','as','ar','ap','asec'].forEach(x=>{let e=document.getElementById(x); if(e) e.classList.remove('active');}); document.getElementById(id).classList.add('active'); if(id=='ar') renderResults(); if(id=='ap') renderPrem();}
function adminBodyChange(){curBody=document.getElementById('abody').value; document.getElementById('adminBody').innerText=curBody; curQIndex=0; renderQPreview(); renderAdminGrid(); initSel();}
function adminSubChange(){function addQ(){let b=document.getElementById('abody').value, s=document.getElementById('asub').value, num=parseInt(document.getElementById('aqnum').value)||1, q=document.getElementById('aq').value, a=document.getElementById('aa').value, bb=document.getElementById('ab').value, c=document.getElementById('ac').value, d=document.getElementById('ad').value, corr=parseInt(document.getElementById('acorr').value), diff=document.getElementById('adiff').value; if(!q){alert('Enter Q');return} let obj={q:q,opts:[a,bb,c,d],ans:corr,num:num,diff:diff}; let list=DB[b][s]; let idx=list.findIndex(x=>x.num==num); if(idx>=0) list[idx]=obj; else list.push(obj); list.sort((x,y)=>x.num-y.num); saveDB(); document.getElementById('aqmsg').innerText='Saved Q'+num+' '+b+'/'+s; curBody=b; curSub=s; curQIndex=list.findIndex(x=>x.num==num); renderQPreview(); renderAdminGrid(); ['aq','aa','ab','ac','ad'].forEach(id=>document.getElementById(id).value='');}
function editQ(){let q=DB[curBody][curSub][curQIndex]; if(!q) return; document.getElementById('aq').value=q.q; document.getElementById('aa').value=q.opts[0]; document.getElementById('ab').value=q.opts[1]; document.getElementById('ac').value=q.opts[2]; document.getElementById('ad').value=q.opts[3]; document.getElementById('acorr').value=q.ans; document.getElementById('aqnum').value=q.num||curQIndex+1;}
function delQ(){if(!confirm('Delete?')) return; DB[curBody][curSub].splice(curQIndex,1); saveDB(); if(curQIndex>=DB[curBody][curSub].length) curQIndex=DB[curBody][curSub].length-1; renderQPreview(); renderAdminGrid();}
function autoGen(){BODIES.forEach(b=>{SUBJECTS.forEach(s=>{for(let i=DB[b][s].length+1;i<=100;i++){DB[b][s].push({q:'['+b+'-'+s+'] Syllabus Q'+i+': Which is correct for topic '+i+'?',opts:['A'+i,'B'+i,'C'+i,'D'+i],ans:i%4,num:i,diff:b=='JAMB'||b=='Cambridge'?'Hardest':'Hard'});}});}); saveDB(); document.getElementById('genMsg').innerText='Generated 100 per subject! Now '+DB['JAMB']['Mathematics'].length+' Qs. Click again to reach 1000.'; initSel(); renderAdminGrid(); renderQPreview();}
function genPrem(){let name=document.getElementById('premName').value||'Student'; let id='QUIZORA-'+Math.random().toString(36).slice(2,7).toUpperCase()+'-'+Date.now().toString().slice(-5); let list=JSON.parse(localStorage.getItem(LS_PREM)||'[]'); list.push({id:id,name:name,created:new Date().toLocaleString(),expiry:new Date(Date.now()+365*24*60*60*1000).toLocaleDateString(),device:null}); localStorage.setItem(LS_PREM,JSON.stringify(list)); document.getElementById('premName').value=''; renderPrem();}
function renderPrem(){let list=JSON.parse(localStorage.getItem(LS_PREM)||'[]'); document.getElementById('premList').innerHTML=list.map(x=>'<div class="pill" style="display:block;padding:8px;margin:4px 0"><b>'+x.id+'</b><br>'+x.name+' | Exp:'+x.expiry+' | Dev:'+(x.device||'Not bound')+' <button onclick="delPrem(\''+x.id+'\')">Del</button></div>').join('')||'No IDs';}
function delPrem(id){let list=JSON.parse(localStorage.getItem(LS_PREM)||'[]').filter(x=>x.id!=id); localStorage.setItem(LS_PREM,JSON.stringify(list)); renderPrem();}
function activatePrem(){let inp=document.getElementById('prem-id').value.trim(); let list=JSON.parse(localStorage.getItem(LS_PREM)||'[]'); let f=list.find(x=>x.id==inp); if(!f){document.getElementById('premStatus').innerText='❌ Invalid'; return;} if(f.device && f.device!=devId){document.getElementById('premStatus').innerText='❌ Bound to another device!'; return;} if(!f.device){f.device=devId; localStorage.setItem(LS_PREM,JSON.stringify(list));} localStorage.setItem(LS_PREM_ACT,JSON.stringify({id:f.id,device:devId,expiry:f.expiry})); document.getElementById('premStatus').innerText='✅ Premium active! Dev:'+devId+' Exp:'+f.expiry;}
function isPrem(){return !!localStorage.getItem(LS_PREM_ACT);}
function startExam(){let name=document.getElementById('st-name').value.trim(), phone=document.getElementById('st-phone').value.trim(), body=document.getElementById('sbody').value, sub=document.getElementById('ssub').value, dur=parseInt(document.getElementById('sdur').value); if(!name){alert('Name');return} let all=DB[body][sub]||[]; if(!all.length){alert('No Qs for '+body+'/'+sub);return} let prem=isPrem(); let avail=prem?all:all.slice(0,20); if(!prem && all.length>20){if(!confirm('FREE mode only Q1-20 unlimited. Q21-1000 needs premium ₦2000 Opay 8147699555. Continue FREE?')) return;} exam={qs:avail,idx:0,answers:{},skipped:{},name:name,phone:phone,duration:dur,timeLeft:dur*60,timer:null,body:body,sub:sub}; document.getElementById('result-box').style.display='none'; document.getElementById('exam-nav').style.display='block'; renderExam(); clearInterval(exam.timer); exam.timer=setInterval(()=>{exam.timeLeft--; updateTimer(); if(exam.timeLeft<=0) submitExam();},1000); updateTimer(); renderQGrid(); renderLB();}function updateTimer(){let t=exam.timeLeft, m=Math.floor(t/60), s=t%60, el=document.getElementById('timer'); if(!el) return; el.innerText=m+':'+String(s).padStart(2,'0'); let total=exam.duration*60, perc=t/total; el.className='timer '+(perc>0.5?'green':perc>0.25?'yellow':perc>0.08?'orange':'red'); if(perc<=0.08){document.getElementById('flashMsg').style.display='block'; beep();} else document.getElementById('flashMsg').style.display='none'; if(t<30 && t%2==0) beep();}
let audioCtx=null; function beep(){try{if(!audioCtx) audioCtx=new (window.AudioContext||window.webkitAudioContext)(); let o=audioCtx.createOscillator(), g=audioCtx.createGain(); o.frequency.value=exam.timeLeft<10?1200:800; o.connect(g); g.connect(audioCtx.destination); g.gain.setValueAtTime(0.3,audioCtx.currentTime); o.start(); o.stop(audioCtx.currentTime+0.15);}catch(e){}}
function renderExam(){let q=exam.qs[exam.idx]; if(!q) return; let ans=exam.answers[exam.idx]; let h='<h3>Q'+(exam.idx+1)+'/'+exam.qs.length+' - '+exam.body+'/'+exam.sub+'</h3><p style="font-size:17px">'+q.q+'</p>'; q.opts.forEach((o,i)=>{h+='<button class="qopt '+(ans==i?'sel':'')+'" onclick="choose('+i+')">'+String.fromCharCode(65+i)+'. '+o+'</button>';}); document.getElementById('qarea').innerHTML=h; document.getElementById('prog').innerText=(exam.idx+1)+'/'+exam.qs.length; document.getElementById('freeBadge').innerText=isPrem()?'PREMIUM':'FREE 1-20'; renderQGrid();}
function choose(i){exam.answers[exam.idx]=i; delete exam.skipped[exam.idx]; renderExam(); renderQGrid();}
function prevExam(){if(exam.idx>0){exam.idx--; renderExam();}}
function nextExam(){if(exam.idx<exam.qs.length-1){if(exam.answers[exam.idx]==undefined) exam.skipped[exam.idx]=true; exam.idx++; renderExam();}}
function skipQ(){exam.skipped[exam.idx]=true; if(exam.idx<exam.qs.length-1){exam.idx++; renderExam();} renderQGrid();}
function renderQGrid(){let h=''; for(let i=0;i<exam.qs.length;i++){let cls=''; if(exam.answers[i]!=undefined) cls='ans'; else if(exam.skipped[i]) cls='skip'; if(i==exam.idx) cls+=' curr'; h+='<span class="qnum '+cls+'" onclick="jumpExam('+i+')">'+(i+1)+'</span>';} document.getElementById('qgrid').innerHTML=h;}
function jumpExam(i){if(exam.answers[exam.idx]==undefined) exam.skipped[exam.idx]=true; exam.idx=i; renderExam();}
function submitExam(){clearInterval(exam.timer); let total=exam.qs.length, correct=0; exam.qs.forEach((q,i)=>{if(exam.answers[i]==q.ans) correct++;}); let perc=Math.round(correct/total*100); let comment=perc>=90?'Super':perc>=80?'Excellent':perc>=70?'Merit':perc>=60?'Credit':perc>=50?'Pass':perc>=40?'Fair':'Failed'; let list=JSON.parse(localStorage.getItem(LS_R)||'[]'); list.push({name:exam.name,phone:exam.phone,body:exam.body,sub:exam.sub,score:correct,total:total,percent:perc,comment:comment,date:new Date().toLocaleString(),duration:exam.duration}); localStorage.setItem(LS_R,JSON.stringify(list)); document.getElementById('exam-nav').style.display='none'; let last={qs:exam.qs,answers:exam.answers}; exam._last=last; document.getElementById('result-box').innerHTML='<h2>'+exam.name+' - '+perc+'%</h2><p>'+correct+'/'+total+' - <b>'+comment+'</b></p><p>'+exam.body+'/'+exam.sub+' | '+exam.duration+'min</p><button class="btn btn-p" onclick="reviewExam()">Review Correct Answers</button> <button class="btn btn-d" onclick="go(\'home\')">Home</button>'; document.getElementById('result-box').style.display='block'; renderResults(); renderLB();}function reviewExam(){let data=exam._last; if(!data) return; let h='<h3>Review - Correct Answers (Only after submit)</h3>'; data.qs.forEach((q,i)=>{let u=data.answers[i]; h+='<div style="border-bottom:1px solid #22305e;padding:10px 0"><b>Q'+(i+1)+': '+q.q+'</b><br>'; q.opts.forEach((o,oi)=>{let cls=''; if(oi==q.ans) cls='correct'; else if(oi==u && u!=q.ans) cls='wrong'; h+='<div class="qopt '+cls+'">'+String.fromCharCode(65+oi)+'. '+o+(oi==q.ans?' ✓ Correct':oi==u?' ← Your answer':'')+'</div>';}); h+='</div>';}); h+='<button class="btn btn-p" onclick="document.getElementById(\'result-box\').style.display=\'none\';go(\'home\')">Done</button>'; document.getElementById('result-box').innerHTML=h;}
function renderResults(){let list=JSON.parse(localStorage.getItem(LS_R)||'[]'); document.getElementById('resCount').innerText=list.length; document.getElementById('allResults').innerHTML=list.slice().reverse().map(r=>'<div style="padding:6px 0;border-bottom:1px solid #22305e"><b>'+r.name+'</b> '+r.body+'/'+r.sub+' '+r.score+'/'+r.total+' ('+r.percent+'%) '+r.comment+'<br><small>'+r.date+'</small></div>').join('')||'No results'; let sorted=[...list].sort((a,b)=>b.percent-a.percent).slice(0,20); document.getElementById('leaderboard').innerHTML=sorted.map((r,i)=>'<div class="leader"><span>#'+(i+1)+' '+r.name+' ('+r.body+'-'+r.sub+')</span><b>'+r.percent+'% '+r.comment+'</b></div>').join('')||'No data'; document.getElementById('liveCount').innerText='👥 '+new Set(list.map(x=>x.name)).size+' candidates';}
function renderLB(){let body=document.getElementById('sbody').value; let list=JSON.parse(localStorage.getItem(LS_R)||'[]'); let filtered=body?list.filter(x=>x.body==body):list; let sorted=[...filtered].sort((a,b)=>b.percent-a.percent).slice(0,15); document.getElementById('lbStudent').innerHTML=sorted.map((r,i)=>'<div class="leader"><span>#'+(i+1)+' '+r.name+'</span><span>'+r.sub+' '+r.percent+'% '+r.comment+'</span></div>').join('')||'No leaderboard - be first!';}
function clearResults(){if(confirm('Clear all?')){localStorage.removeItem(LS_R); renderResults(); renderLB();}}
function toggleFab(){let cur=document.querySelector('.tab.active')?.id; if(cur=='admin'||['aq','as','ar','ap','asec'].includes(cur)||cur=='admin-auth') go('student'); else go('admin');}
function updateFab(id){let fab=document.getElementById('fab'); if(id=='admin'||['aq','as','ar','ap','asec'].includes(id)){fab.innerText='👁 Student'; fab.className='fab fab-student'; fab.style.display='flex';} else if(id=='student'){fab.innerText='🔐 Admin'; fab.className='fab fab-admin'; fab.style.display='flex';} else fab.style.display='none';}
checkAuth(); renderQPreview(); renderAdminGrid(); renderResults(); renderLB(); renderPrem();
</script></body></html>`;
    return new Response(html, { headers: { "Content-Type": "text/html" } });
  }
};
