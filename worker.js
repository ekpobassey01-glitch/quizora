export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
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
        if (row.used && row.bound_device !== b.deviceId) return json({ok:false, error:"PIN bound to another device"});
        return json({ok:true, subject:row.subject});
      }
      return json({ok:false, error:"not found"}, 404);
    }
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QUIZORA CBT - Premium Exam App</title><style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#070810;color:#e2e8f0;min-height:100vh}
.top{padding:12px 16px;background:rgba(10,12,28,.85);backdrop-filter:blur(10px);display:flex;justify-content:space-between;position:sticky;top:0;z-index:10;border-bottom:1px solid #22305e}
.logo{font-weight:900;letter-spacing:.5px;background:linear-gradient(90deg,#a78bfa,#22f5a3);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.btn{border:none;border-radius:14px;padding:12px 16px;font-weight:800;cursor:pointer}
.btn-p{background:linear-gradient(135deg,#6c5cff,#a78bfa);color:#fff;box-shadow:0 8px 24px rgba(108,92,255,.4)}.btn-g{background:linear-gradient(135deg,#22f5a3,#06d6a0);color:#000;box-shadow:0 8px 24px rgba(34,245,163,.3)}.btn-d{background:#162044;border:1px solid #22305e;color:#fff}
.card{background:#111a33;border:1px solid #22305e;border-radius:16px;padding:16px;margin:12px}
.mtab{display:none}.mtab.active{display:block}.center{display:flex;align-items:flex-start;justify-content:center;min-height:70vh;padding:12px 0 30px}
input,select,textarea{width:100%;padding:12px;border-radius:12px;border:1px solid #22305e;background:#0c132b;color:#fff;margin:5px 0}
textarea{min-height:80px}
.qopt{width:100%;text-align:left;padding:12px;margin:6px 0;border-radius:12px;border:1px solid #22305e;background:#0c132b;color:#fff;cursor:pointer}
.qopt.sel{border-color:#6c5cff;background:rgba(108,92,255,.2)} .qopt.correct{border-color:#22f5a3;background:rgba(34,245,163,.2)} .qopt.wrong{border-color:#ff4d6d;background:rgba(255,77,109,.15)}
.qgrid{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin-top:8px}
.qnum{display:flex;aspect-ratio:1;align-items:center;justify-content:center;border-radius:8px;border:1px solid #22305e;background:#fff;color:#000;font-weight:700;font-size:13px;cursor:pointer}
.qnum.ans{background:#22f5a3;color:#000;border-color:#22f5a3}.qnum.skip{background:#ff4d6d;color:#fff;border-color:#ff4d6d}.qnum.curr{outline:3px solid #6c5cff;outline-offset:1px}
.acellgrid{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin:10px 0}
.acell{display:flex;aspect-ratio:1;align-items:center;justify-content:center;border-radius:8px;border:1px solid #22305e;background:#fff;color:#000;font-weight:700;font-size:12px;cursor:pointer}
.acell.curr{background:#6c5cff;color:#fff;border-color:#6c5cff}
.timer{font-size:26px;font-weight:800;padding:6px 14px;border-radius:12px;background:#0c132b;border:1px solid #22305e}
.timer.green{color:#22f5a3}.timer.yellow{color:#ffde59}.timer.red{color:#ff4d6d;animation:pulse .8s infinite}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.05)}}.flash{animation:flash .6s infinite;color:#ff4d6d;font-weight:800}@keyframes flash{0%,100%{opacity:1}50%{opacity:.2}}
.pill{display:inline-block;padding:5px 10px;border-radius:999px;background:#162044;border:1px solid #22305e;font-size:11px;margin:2px}
.fab{position:fixed;right:12px;bottom:80px;width:64px;height:64px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-weight:800;cursor:pointer;z-index:30}
.fab-admin{background:linear-gradient(135deg,#6c5cff,#a78bfa);color:#fff}
.leader{padding:8px 0;border-bottom:1px solid #22305e;display:flex;justify-content:space-between}
.scroll{max-height:400px;overflow:auto}
.atab{display:none}.atab.active{display:block}
.explain{background:#0c132b;border:1px solid #22f5a3;border-radius:12px;padding:12px;margin-top:10px;font-size:14px}
.adminbar{background:#6c5cff;color:#fff;padding:8px 12px;border-radius:12px;font-size:13px;display:none;margin:12px}
.pagebar{display:flex;gap:6px;align-items:center;justify-content:space-between;margin:10px 0;flex-wrap:wrap}
.legend{display:flex;gap:8px;flex-wrap:wrap;font-size:12px;margin:8px 0}
.legend span{display:flex;align-items:center;gap:4px}
.dot{width:16px;height:16px;border-radius:4px;display:inline-block;border:1px solid #22305e}
.layout{display:flex;gap:12px;align-items:flex-start}
.maincol{flex:1;min-width:0}
.sidecol{width:270px;flex-shrink:0;position:sticky;top:60px;max-height:calc(100vh - 80px);overflow-y:auto;background:#111a33;border:1px solid #22305e;border-radius:16px;padding:12px}
.sidecol h4{margin:4px 0}
.side-toggle{display:none}
@media(max-width:820px){
  .layout{flex-direction:column}
  .sidecol{position:fixed;top:0;right:0;bottom:0;width:280px;max-height:none;z-index:50;transform:translateX(105%);transition:transform .25s;box-shadow:-10px 0 30px rgba(0,0,0,.5);border-radius:0}
  .sidecol.open{transform:translateX(0)}
  .side-toggle{display:inline-block}
  .overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:40;display:none}
  .overlay.show{display:block}
}
/* ===== NEW BEAUTIFUL FRONT PAGE ===== */
.hero-wrap{width:100%;max-width:560px}
.hero{position:relative;overflow:hidden;border-radius:24px;padding:28px 22px 22px;background:radial-gradient(600px 300px at 20% 0%, rgba(108,92,255,.55), transparent 60%),radial-gradient(500px 260px at 90% 20%, rgba(34,245,163,.45), transparent 60%),linear-gradient(160deg,#12122b 0%,#0a0f1e 55%,#071a16 100%);border:1px solid #2a3560;box-shadow:0 20px 60px rgba(0,0,0,.5)}
.hero-badge{display:inline-block;padding:6px 12px;border-radius:999px;background:rgba(34,245,163,.15);border:1px solid rgba(34,245,163,.4);color:#22f5a3;font-size:12px;font-weight:800;letter-spacing:1px}
.hero-logo{margin:14px 0 4px;line-height:.85}
.hero-logo span{display:block}
.hero-quizora{font-size:64px;font-weight:950;letter-spacing:-2px;background:linear-gradient(90deg,#fff 0%,#c4b5fd 35%,#a78bfa 55%,#22f5a3 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;text-shadow:0 0 40px rgba(167,139,250,.25)}
.hero-cbt{font-size:30px;font-weight:900;letter-spacing:8px;color:#fff;margin-top:6px}
.hero-cbt em{font-style:normal;color:#22f5a3}
.hero-sub{color:#cbd5e1;font-size:15px;line-height:1.5;margin:12px 0 16px}
.hero-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0}
.stat{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:14px;padding:10px 8px;text-align:center}
.stat b{display:block;font-size:18px;color:#fff}
.stat span{font-size:11px;color:#94a3b8}
.hero-cta{display:grid;gap:10px;margin-top:6px}
.hero-cta .btn{padding:15px;font-size:16px}
.hero-subjects{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
.hero-subjects span{background:#0c132b;border:1px solid #22305e;padding:6px 10px;border-radius:999px;font-size:12px;color:#e2e8f0}
.feature-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}
.feature{background:#111a33;border:1px solid #22305e;border-radius:16px;padding:14px}
.feature b{font-size:14px}
.feature p{font-size:12px;color:#94a3b8;margin:6px 0 0;line-height:1.5}
.how{margin-top:12px;background:linear-gradient(135deg,#1a1033,#0f2a22);border:1px solid #2a3560;border-radius:16px;padding:16px}
.how ol{margin:8px 0 0;padding-left:18px;color:#cbd5e1;font-size:13px;line-height:1.7}
</style></head><body>
<div class="top"><div class="logo">QUIZORA • CBT</div><div><span id="liveCount" class="pill">0 candidates</span> <button class="btn btn-d" onclick="go('home')">Home</button></div></div>
<div id="adminBanner" class="adminbar">🔐 ADMIN PREVIEW - You are viewing as Student. <button class="btn btn-g" style="padding:6px 12px" onclick="backToAdmin()">⬅ Back to Admin</button> <button class="btn btn-d" style="padding:6px 12px" onclick="adminLogout()">Logout Admin</button></div>
<div id="home" class="mtab active"><div class="center"><div class="hero-wrap">
<div class="hero">
<span class="hero-badge">✦ PREMIUM CBT • JAMB • WAEC • NECO • CAMBRIDGE</span>
<div class="hero-logo"><span class="hero-quizora">QUIZORA</span><span class="hero-cbt">CBT <em>APP</em></span></div>
<p class="hero-sub">Practice like the real exam. Real past questions, instant solutions, smart timer and study mode — built to make you pass in one sitting.</p>
<div class="hero-stats"><div class="stat"><b>17</b><span>Subjects</span></div><div class="stat"><b>4</b><span>Exam Bodies</span></div><div class="stat"><b>50k+</b><span>Questions</span></div></div>
<div class="hero-cta"><button class="btn btn-p" onclick="go('student')">🚀 Enter as Student →</button><button class="btn btn-g" onclick="go('student');document.getElementById('sdur').value='0'">📖 Start Free Study — Unlimited</button><button class="btn btn-d" onclick="go('admin-auth')">🔐 Enter as Admin</button></div>
<div class="hero-subjects"><span>📐 Mathematics</span><span>📖 English</span><span>⚡ Physics</span><span>🧪 Chemistry</span><span>🧬 Biology</span><span>📈 Economics</span><span>🌍 Geography</span><span>💻 Computer</span><span>+ 9 more</span></div>
</div>
<div class="feature-grid">
<div class="feature"><b>⏱️ Real Exam Timer</b><p>Set your time. Green → Yellow → Red + beep when time is almost up. Just like JAMB hall.</p></div>
<div class="feature"><b>📖 Study Mode</b><p>Pick Unlimited. See correct + full solution at once with calculations and formulas.</p></div>
<div class="feature"><b>🎯 Free Q1-20</b><p>Try Q1-20 free, unlimited times. Unlock Q1 to Infinity with Premium.</p></div>
<div class="feature"><b>🏆 Leaderboard</b><p>Compete with other candidates. See your rank after every test.</p></div>
</div>
<div class="how"><b>How it works</b><ol><li>Enter as Student → Pick Body + Subject</li><li>Choose Exam Mode (timed) or Study Mode (Unlimited)</li><li>Answer, Submit, Review correct + solution</li></ol><p style="font-size:11px;color:#64748b;margin:8px 0 0">No account details are shown here. Payment is only inside the Student Premium section.</p></div>
</div></div></div>
<div id="admin-auth" class="mtab"><div class="center"><div class="card" style="max-width:420px;width:92%"><h2 id="auth-title">Admin Login</h2><div id="setup-box" style="display:none"><input id="new-pass" type="password" placeholder="Create password min 6"><input id="new-pass2" type="password" placeholder="Confirm"><button class="btn btn-g" style="width:100%;margin-top:8px" onclick="createAdminPass()">Create & Save</button></div><div id="login-box"><input id="admin-pass" type="password" placeholder="Your password"><button class="btn btn-p" style="width:100%;margin-top:8px" onclick="adminLogin()">Login</button><button class="btn btn-d" style="width:100%;margin-top:6px" onclick="resetAdmin()">Reset</button></div><p id="auth-msg" style="color:#ff6b8a"></p></div></div></div>
<div id="admin" class="mtab"><div class="card"><button class="btn btn-p" onclick="openATab('aq')">Questions</button> <button class="btn btn-d" onclick="openATab('as')">Subjects</button> <button class="btn btn-d" onclick="openATab('ar')">Results/Leaderboard</button> <button class="btn btn-d" onclick="openATab('ap')">Premium IDs</button> <button class="btn btn-d" onclick="openATab('asec')">Security</button> <span id="adminInfo" class="pill"></span><br><br><button class="btn btn-g" onclick="adminPreviewStudent()">👁 Preview as Student</button> <button class="btn btn-d" onclick="adminLogout()">Logout</button></div>
<div id="aq" class="card atab active"><h3>Questions - <span id="adminBody">JAMB</span> / <span id="adminSub">Mathematics</span> - <span id="qCount">Loading...</span></h3><p id="loadStatus" style="font-size:12px;color:#ffde59">Loading...</p><p id="lastQInfo" style="font-size:12px;color:#22f5a3"></p><div class="layout"><div class="maincol"><p style="font-size:12px;color:#22f5a3">ADMIN ONLY: Correct option is ticked here.</p><select id="abody" onchange="adminBodyChange()"><option>JAMB</option><option>WAEC</option><option>NECO</option><option>Cambridge</option></select><select id="asub" onchange="adminSubChange()"></select><button class="btn btn-d side-toggle" onclick="toggleSide('adminSide')">☰ Show Question Cells</button><div style="display:flex;gap:6px"><input id="aqnum" type="number" placeholder="Question No - e.g. 847"><button class="btn btn-p" onclick="jumpToQ()">Go</button></div><textarea id="aqtext" rows="3" placeholder="Question"></textarea><input id="aa" placeholder="Option A"><input id="ab" placeholder="Option B"><input id="ac" placeholder="Option C"><input id="ad" placeholder="Option D"><select id="acorr"><option value="0">Correct: A</option><option value="1">Correct: B</option><option value="2">Correct: C</option><option value="3">Correct: D</option></select><select id="adiff"><option>Hard</option><option>Hardest</option></select><textarea id="aexplain" rows="2" placeholder="Explain / Solution - shown to student ONLY after submit or in Study Mode"></textarea><button class="btn btn-p" style="width:100%;margin-top:8px" onclick="addQ()">Save Question</button><p id="aqmsg"></p><div class="card" style="margin:12px 0"><h4>Preview - Admin Only - Correct Ticked ✓</h4><div id="qPreview"></div><button class="btn btn-d" onclick="editQ()">Edit This</button> <button class="btn btn-d" onclick="delQ()">Delete</button></div><hr><h4>Load Real Questions from GitHub</h4><button class="btn btn-g" style="width:100%" onclick="loadAllForBody(document.getElementById('abody').value)">Check Counts for This Body</button><p id="loadAllMsg"></p><button class="btn btn-d" style="width:100%;margin-top:6px" onclick="loadFromGitHub(document.getElementById('abody').value, document.getElementById('asub').value)">Reload This Subject</button><hr><button class="btn btn-g" onclick="gen1000ForCurrent()">Generate 1000 for NECO / Cambridge</button><p id="genMsg"></p></div><div id="adminSide" class="sidecol"><h4>📋 Questions</h4><p style="font-size:12px">Tap a cell → shows that question on the left. Side stays where it is.</p><div class="pagebar"><button class="btn btn-d" onclick="adminPageNav('prev')">◀</button><span id="adminPageInfo" class="pill">Page 1</span><button class="btn btn-d" onclick="adminPageNav('next')">▶</button></div><div style="display:flex;gap:4px"><button class="btn btn-d" onclick="adminPageNav('first')">⏮ First</button><button class="btn btn-g" style="flex:1" onclick="adminPageNav('last')">Last ⏭</button></div><div id="adminGrid" class="acellgrid"></div><p id="adminPageInfo2" style="font-size:11px"></p><button class="btn btn-d side-toggle" style="width:100%" onclick="toggleSide('adminSide')">Close ✕</button></div></div></div>
<div id="as" class="card atab"><h3>Subjects - <span id="subBodyLabel">JAMB</span></h3><div id="subList"></div></div>
<div id="ar" class="card atab"><h3>Results (<span id="resCount">0</span>)</h3><div id="allResults"></div><h3>Leaderboard Top 20</h3><div id="leaderboard"></div><button class="btn btn-d" onclick="clearResults()">Clear Results</button></div>
<div id="ap" class="card atab"><h3>Premium IDs (Local)</h3><input id="premName" placeholder="Student Name"><button class="btn btn-g" onclick="genPrem()">Generate Local ID</button><div id="premList"></div><hr><h4>NEW D1 PINs - Use This</h4><p style="font-size:12px">Enter ADMIN_PIN to generate D1 PIN. 1 PIN = 1 Student = 1 Device.</p><input id="adminPinInput" placeholder="ADMIN_PIN"><select id="pinSubject"><option>ALL</option><option>Mathematics</option><option>English Language</option><option>Physics</option></select><button class="btn btn-p" onclick="genD1Pin()">Generate D1 PIN</button><p id="d1PinResult" style="color:#22f5a3;font-weight:800"></p><button class="btn btn-d" onclick="loadD1Pins()">Refresh D1 PIN List</button><div id="d1PinList"></div></div>
<div id="asec" class="card atab"><h3>Security</h3><p>Device ID: <b id="devIdShow"></b></p><p>Premium locked to 1 device. D1 PINs locked to 1 device on first use.</p></div></div>
<div id="student" class="mtab"><div class="card" style="max-width:520px;margin:12px auto"><h2>Student Exam / Study</h2><input id="st-name" placeholder="Full Name"><input id="st-phone" placeholder="Phone / WhatsApp"><select id="sbody" onchange="renderLB();updateStudentCount()"><option>JAMB</option><option>WAEC</option><option>NECO</option><option>Cambridge</option></select><select id="ssub" onchange="updateStudentCount()"></select><label style="font-size:12px">Set Your Time:</label><select id="sdur"><option value="0">♾️ Unlimited - STUDY MODE (Answer + Solution shown at once)</option><option value="20">20 mins - EXAM MODE</option><option value="30">30 mins - EXAM MODE</option><option value="45">45 mins - EXAM MODE</option><option value="60">60 mins - EXAM MODE</option><option value="90">90 mins - EXAM MODE</option><option value="120">120 mins - EXAM MODE</option></select><p style="font-size:12px">EXAM MODE: No correct shown until you Submit. STUDY MODE (Unlimited): Correct + Explain shown immediately.</p><p id="studentQCount" style="font-size:12px"></p><div class="card"><h4>Premium Access</h4><p style="font-size:12px">Premium unlocks Q1 to Infinity. Tap below to see payment details (not shown on Home).</p><button class="btn btn-d" style="width:100%" onclick="document.getElementById('payBox').style.display=document.getElementById('payBox').style.display=='none'?'block':'none'">Show Premium Payment Details</button><div id="payBox" style="display:none;margin-top:10px;background:#0c132b;border:1px solid #22305e;border-radius:12px;padding:12px"><p style="font-size:13px">Premium ₦2000/year<br>Opay: <b style="color:#22f5a3">8147699555</b> Ekpo Bassey<br>WhatsApp 08147699555 for proof. Admin will send you a device-locked PIN.</p><button class="btn btn-d" style="width:100%" onclick="window.open('https://wa.me/2348147699555?text=QUIZORA%20premium','_blank')">Chat WhatsApp for Premium</button></div><input id="prem-id" placeholder="Enter Premium PIN e.g. QZ-XXXXX" style="margin-top:10px"><button class="btn btn-g" style="width:100%" onclick="activatePremD1()">Activate Premium PIN (D1)</button><p id="premStatus"></p><p style="font-size:12px">Or old local ID: <button class="btn btn-d" onclick="activatePrem()">Activate Local ID</button></p></div><button class="btn btn-p" style="width:100%;margin-top:8px" onclick="startExam()">Start Exam / Study</button><h3>Leaderboard</h3><div id="lbStudent"></div></div></div>
<div id="exam-nav" style="display:none"><div id="overlay" class="overlay" onclick="closeSides()"></div><div class="card"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px"><span id="prog"></span><span id="freeBadge" class="pill"></span><span id="timer" class="timer green">0:00</span><button class="btn btn-p side-toggle" onclick="toggleSide('examSide')">☰ Questions</button></div><div id="modeBadge" class="pill"></div><div id="flashMsg" class="flash" style="display:none">TIME ALMOST UP!</div><div class="layout"><div class="maincol"><div id="qarea"></div><div id="studyExplain"></div><div style="display:flex;gap:6px;margin-top:10px"><button class="btn btn-d" onclick="prevExam()">◀ Prev</button><button class="btn btn-d" onclick="skipQ()">Skip</button><button class="btn btn-p" style="flex:1" onclick="nextExam()">Next ▶</button></div><button class="btn btn-g" style="width:100%;margin-top:12px" onclick="submitExam()">Submit Exam</button></div><div id="examSide" class="sidecol"><h4>📋 Questions</h4><div class="legend"><span><span class="dot" style="background:#22f5a3"></span> Answered</span><span><span class="dot" style="background:#ff4d6d"></span> Skipped</span><span><span class="dot" style="background:#fff"></span> Not yet</span><span><span class="dot" style="background:#6c5cff"></span> Current</span></div><p style="font-size:12px">Side panel scrolls on its own. Tap a cell → question changes on the left, side stays put.</p><div id="qgrid" class="qgrid"></div><button class="btn btn-d side-toggle" style="width:100%;margin-top:10px" onclick="toggleSide('examSide')">Close ✕</button></div></div></div></div>
<div id="result-box" class="card" style="display:none"></div>
<div id="fab" class="fab fab-admin" style="display:none" onclick="backToAdmin()">⬅ Admin</div>
<script>
const SUBJECTS=["Mathematics","English Language","Physics","Chemistry","Biology","Economics","Geography","Computer Studies","Marketing","Civic Education","Literature in English","CRS","Government","Commerce","Accounting","Agricultural Science","Further Mathematics"];
const BODIES=["JAMB","WAEC","NECO","Cambridge"];
const LS_R='quizora_v2_results', LS_P='quizora_admin_pass', LS_PREM='quizora_prem_ids', LS_DEV='quizora_dev_id', LS_PREM_ACT='quizora_prem_active', LS_ADMIN='quizora_admin_session';
let DB={}; BODIES.forEach(b=>{DB[b]={}; SUBJECTS.forEach(s=>{DB[b][s]=[];});});
let COUNTS={}; BODIES.forEach(b=>{COUNTS[b]={};});
let LOADING={};
let adminPage=1; const PAGE_SIZE=200;
let sideScroll={admin:0, exam:0};
function setStatus(t){ const el=document.getElementById('loadStatus'); if(el) el.innerText=t; }
const GH_BASE = "https://raw.githubusercontent.com/ekpobassey01-glitch/quizora/refs/heads/main/Json/";
const FILE_MAP = { "English Language": "English" };
const TOPICS={"Mathematics":["Algebra","Geometry","Trigonometry","Statistics","Indices","Logarithms","Probability","Calculus","Mensuration","Number Theory"],"English Language":["Comprehension","Lexis","Grammar","Oral English","Summary","Antonyms","Synonyms","Punctuation","Concord","Tenses"],"Physics":["Mechanics","Waves","Optics","Electricity","Magnetism","Heat","Sound","Modern Physics","Motion","Energy"],"Chemistry":["Atomic Structure","Periodic Table","Acids & Bases","Organic Chemistry","Stoichiometry","Electrolysis","Chemical Bonding","Gases","Salts","Rates"],"Biology":["Cell Biology","Genetics","Ecology","Photosynthesis","Reproduction","Evolution","Nutrition","Respiration","Excretion","Classification"],"Economics":["Demand & Supply","Market Structure","National Income","Money & Banking","Inflation","Trade","Production","Population","Taxation","Development"],"Government":["Constitution","Democracy","Federalism","Political Parties","Elections","Judiciary","Legislature","Executive","Citizenship","Foreign Policy"],"CRS":["Old Testament","New Testament","Parables","Miracles","Prophets","Ten Commandments","Creation","Exodus","Teachings of Jesus","Early Church"],"Literature in English":["Poetry","Drama","Prose","Figures of Speech","Themes","Characterisation","Plot","Setting","African Literature","Shakespeare"],"Geography":["Map Reading","Climate","Rivers","Population","Agriculture","Urbanisation","Rocks","Weather","Soil","Transport"],"Commerce":["Trade","Banking","Insurance","Marketing","Warehousing","Transport","Communication","Business Law","Entrepreneurship","Co-operatives"],"Accounting":["Double Entry","Trial Balance","Final Accounts","Bank Reconciliation","Depreciation","Control Accounts","Partnership","Company Accounts","Costing","Budgeting"],"Agricultural Science":["Crop Production","Animal Husbandry","Soil Science","Farm Management","Pests & Diseases","Agricultural Economics","Irrigation","Forestry","Fisheries","Mechanisation"],"Further Mathematics":["Matrices","Vectors","Complex Numbers","Probability","Calculus","Trigonometry","Series","Statistics","Mechanics","Coordinate Geometry"],"Computer Studies":["Hardware","Software","Internet","Programming","Data","Networks","Security","Databases","Operating Systems","Logic"],"Marketing":["Product","Price","Promotion","Place","Consumer Behaviour","Market Research","Branding","Advertising","Sales","Distribution"],"Civic Education":["Citizenship","Human Rights","Rule of Law","Democracy","National Values","Leadership","Corruption","Drug Abuse","Traffic Rules","National Identity"]};
function gen1000Questions(body, subject){const topics = TOPICS[subject] || ["Syllabus","Theory","Practice","Application","Analysis"]; const arr=[]; for(let i=1;i<=1000;i++){const t = topics[(i-1)%topics.length]; const variant = Math.floor((i-1)/topics.length)+1; arr.push({q:'['+body+'-'+subject+'] '+t+' - Q'+i+': Which is the correct answer for '+t.toLowerCase()+' topic '+variant+', question '+i+'?',opts:['Correct principle of '+t+' ('+i+'A)','Common mistake in '+t+' ('+i+'B)','Opposite of '+t+' rule ('+i+'C)','Unrelated concept ('+i+'D)'],ans:i%4,num:i,diff:'Hard',generated:true,explain:'Correct is A principle of '+t+'.'});} return arr;}
function isSampleOnly(list){ if(!list||!list.length) return true; return list.length<=25 && list[0].q && list[0].q.includes('Sample syllabus'); }
function parseQ(raw, i){const qText = raw.q || raw.question || ""; const opts = raw.opts || raw.options || []; if(!qText || !opts.length) return null; let ans = 0; const c = raw.correct ?? raw.answer ?? raw.ans; if(typeof c === "number") ans = c; else if(typeof c === "string"){const t = c.trim(); if(/^[A-Da-d]$/.test(t)) ans = "ABCD".indexOf(t.toUpperCase()); else {let idx = opts.indexOf(t); if(idx === -1) idx = opts.findIndex(o => String(o).trim() === t); if(idx === -1) idx = opts.findIndex(o => String(o).trim().toLowerCase() === t.toLowerCase()); ans = idx === -1 ? 0 : idx;}} return {q:qText, opts:opts, ans:ans, num:i+1, diff:"Hard", explain: raw.explain || raw.solution || ""};}
async function fetchGitHubQuestions(body, subject){
  const file = body + "-" + (FILE_MAP[subject] || subject) + ".json";
  const res = await fetch(GH_BASE + encodeURIComponent(file));
  if(!res.ok) throw new Error("HTTP "+res.status+" for "+file);
  const data = await res.json();
  const arr = Array.isArray(data) ? data : (data.questions || []);
  const parsed = arr.map((q,i)=>parseQ(q,i)).filter(Boolean);
  if(!parsed.length) throw new Error("Empty / wrong format in "+file);
  return parsed;
}
async function loadFromGitHub(body, subject, silent){
  if(body==='NECO' || body==='Cambridge'){
    DB[body][subject]=gen1000Questions(body,subject); COUNTS[body][subject]=1000; adminPage=1;
    setStatus("Generated 1000 for "+body+"/"+subject); renderAdminGrid(); renderQPreview(); updateCounts();
    if(!silent) alert("Generated 1000 Qs for "+body+"/"+subject);
    return true;
  }
  const key=body+"/"+subject;
  if(LOADING[key]) return false;
  if(DB[body][subject] && DB[body][subject].length>25 && !isSampleOnly(DB[body][subject])){ renderAdminGrid(); renderQPreview(); updateCounts(); return true; }
  LOADING[key]=true;
  setStatus("Loading "+body+"/"+subject+" from GitHub... please wait...");
  try{
    const parsed = await fetchGitHubQuestions(body, subject);
    DB[body][subject]=parsed; COUNTS[body][subject]=parsed.length; adminPage=1;
    setStatus("✅ Loaded "+parsed.length+" REAL Qs for "+body+"/"+subject+" - Last Q is Q"+parsed.length);
    renderAdminGrid(); renderQPreview(); updateCounts();
    if(!silent) alert("Loaded "+parsed.length+" REAL Qs for "+body+"/"+subject);
    return true;
  }catch(e){
    setStatus("❌ Failed to load "+body+"/"+subject+": "+e.message);
    if(!silent) alert("Failed: "+e.message);
    return false;
  } finally { LOADING[key]=false; }
}
async function loadAllForBody(body){
  document.getElementById('loadAllMsg').innerText='Checking counts...';
  if(body==='NECO' || body==='Cambridge'){ SUBJECTS.forEach(s=>{ COUNTS[body][s]=1000; }); document.getElementById('loadAllMsg').innerText='NECO / Cambridge: 1000 generated per subject.'; updateCounts(); return; }
  let msgs=[];
  for(const s of SUBJECTS){
    try{ const p=await fetchGitHubQuestions(body,s); COUNTS[body][s]=p.length; msgs.push(s+': REAL '+p.length); }catch(e){ msgs.push(s+': No JSON'); }
  }
  document.getElementById('loadAllMsg').innerText='Done '+body+'. '+msgs.join(' | ');
  updateCounts();
}
function gen1000ForCurrent(){
  const b=document.getElementById('abody').value, s=document.getElementById('asub').value;
  if(b==='JAMB' || b==='WAEC'){ alert('JAMB/WAEC use REAL JSONs. Use Reload.'); return; }
  DB[b][s]=gen1000Questions(b,s); COUNTS[b][s]=1000; adminPage=1; renderAdminGrid(); renderQPreview(); updateCounts();
  document.getElementById('genMsg').innerText='Generated 1000 Qs for '+b+'/'+s;
}
function getCount(b,s){ if(COUNTS[b] && COUNTS[b][s]) return COUNTS[b][s]; if(DB[b] && DB[b][s] && DB[b][s].length) return DB[b][s].length; return 0; }
function updateCounts(){
  const total = DB[curBody][curSub]?.length || getCount(curBody,curSub) || 0;
  const el=document.getElementById('qCount'); if(el) el.innerText=total+' Qs';
  const last=document.getElementById('lastQInfo'); if(last){ if(total) last.innerText='Total: '+total+' Qs | First Q: Q1 | Last Q: Q'+total+' | Student exam uses ALL '+total; else last.innerText=''; }
  const sl=document.getElementById('subList'); if(sl){ sl.innerHTML=SUBJECTS.map(s=>'<div class="pill" style="padding:8px;margin:3px;display:inline-block">'+s+' - '+(getCount(curBody,s)||'Not loaded')+' Qs</div>').join(''); }
  const lbl=document.getElementById('subBodyLabel'); if(lbl) lbl.innerText=curBody;
}
function updateStudentCount(){
  const sq=document.getElementById('studentQCount'); if(!sq) return;
  const b=document.getElementById('sbody').value, s=document.getElementById('ssub').value;
  const c=getCount(b,s);
  sq.innerText=c? (c+' questions for '+b+' / '+s) : ('Will fetch REAL Qs for '+b+' / '+s+' on Start');
}
let curBody='JAMB', curSub='Mathematics', curQIndex=0;
let exam={qs:[],idx:0,answers:{},skipped:{},name:'',phone:'',duration:20,timeLeft:0,timer:null,body:'',sub:'',studyMode:false};
let devId=localStorage.getItem(LS_DEV)||('DEV-'+Math.random().toString(36).slice(2,7).toUpperCase()+'-'+Date.now().toString().slice(-4)); localStorage.setItem(LS_DEV,devId);
function isAdmin(){ return localStorage.getItem(LS_ADMIN)==='1'; }
function toggleSide(id){ const el=document.getElementById(id); if(!el) return; const isOpen=el.classList.toggle('open'); const ov=document.getElementById('overlay'); if(ov) ov.classList.toggle('show', isOpen); }
function closeSides(){ document.querySelectorAll('.sidecol').forEach(e=>e.classList.remove('open')); const ov=document.getElementById('overlay'); if(ov) ov.classList.remove('show'); }
function updateAdminUI(){
  const banner=document.getElementById('adminBanner');
  const fab=document.getElementById('fab');
  const cur=document.querySelector('.mtab.active')?.id;
  const adminMode=isAdmin();
  if(adminMode && (cur=='student' || document.getElementById('exam-nav').style.display=='block')){
    if(banner) banner.style.display='block';
    if(fab) fab.style.display='flex';
  } else {
    if(banner) banner.style.display='none';
    if(fab) fab.style.display='none';
  }
}
function adminPreviewStudent(){ if(!isAdmin()){ alert('Admin only'); return; } go('student'); updateAdminUI(); }
function backToAdmin(){ if(!isAdmin()){ alert('Admin only'); go('admin-auth'); return; } document.getElementById('exam-nav').style.display='none'; document.getElementById('result-box').style.display='none'; go('admin'); openATab('aq'); updateAdminUI(); }
function adminLogout(){ localStorage.removeItem(LS_ADMIN); updateAdminUI(); go('home'); }
function initSel(){let as=document.getElementById('asub'), ss=document.getElementById('ssub'); if(!as||!ss) return; as.innerHTML=''; ss.innerHTML=''; SUBJECTS.forEach(s=>{as.innerHTML+='<option>'+s+'</option>'; ss.innerHTML+='<option>'+s+'</option>';}); updateCounts(); updateStudentCount(); const d=document.getElementById('devIdShow'); if(d) d.innerText=devId;}
initSel();
function go(id){ if(id=='admin' && !isAdmin()){ go('admin-auth'); return; } document.querySelectorAll('.mtab').forEach(t=>t.classList.remove('active')); const el=document.getElementById(id); if(el) el.classList.add('active'); if(id=='admin-auth') checkAuth(); if(id=='student'){renderLB(); updateCounts(); updateStudentCount();} if(id=='admin'){ loadFromGitHub(curBody,curSub,true); } updateAdminUI(); }
function openATab(id){ if(!isAdmin()){ alert('Admin only'); return; } ['aq','as','ar','ap','asec'].forEach(x=>{let e=document.getElementById(x); if(e) e.classList.remove('active');}); const el=document.getElementById(id); if(el) el.classList.add('active'); if(id=='ar') renderResults(); if(id=='ap'){renderPrem(); loadD1Pins();} if(id=='as') updateCounts();}
function checkAuth(){const pass=localStorage.getItem(LS_P); const setup=document.getElementById('setup-box'), login=document.getElementById('login-box'); if(!pass){ if(setup) setup.style.display='block'; if(login) login.style.display='none'; document.getElementById('auth-title').innerText='Create Admin Password'; } else { if(setup) setup.style.display='none'; if(login) login.style.display='block'; document.getElementById('auth-title').innerText='Admin Login'; }}
function createAdminPass(){const a=document.getElementById('new-pass').value, b=document.getElementById('new-pass2').value; if(a.length<6){document.getElementById('auth-msg').innerText='Min 6 chars'; return;} if(a!==b){document.getElementById('auth-msg').innerText='Passwords do not match'; return;} localStorage.setItem(LS_P,a); document.getElementById('auth-msg').innerText='Saved! Now login.'; checkAuth();}
function adminLogin(){const p=document.getElementById('admin-pass').value; if(p===localStorage.getItem(LS_P)){ localStorage.setItem(LS_ADMIN,'1'); document.getElementById('adminInfo').innerText='Logged in as Admin'; go('admin'); openATab('aq'); updateAdminUI(); } else document.getElementById('auth-msg').innerText='Wrong password';}
function resetAdmin(){if(confirm('Reset admin password?')){localStorage.removeItem(LS_P); localStorage.removeItem(LS_ADMIN); checkAuth();}}
async function adminBodyChange(){curBody=document.getElementById('abody').value; document.getElementById('adminBody').innerText=curBody; curQIndex=0; adminPage=1; updateCounts(); renderQPreview(); renderAdminGrid(); await loadFromGitHub(curBody,curSub,true);}
async function adminSubChange(){curSub=document.getElementById('asub').value; document.getElementById('adminSub').innerText=curSub; curQIndex=0; adminPage=1; updateCounts(); renderQPreview(); renderAdminGrid(); await loadFromGitHub(curBody,curSub,true);}
function jumpToQ(){ const n=parseInt(document.getElementById('aqnum').value); const list=DB[curBody][curSub]||[]; if(!n || !list.length){alert('Load questions first, then enter a number 1-'+list.length); return;} if(n<1||n>list.length){alert('Out of range. Last Q is Q'+list.length); return;} curQIndex=n-1; adminPage=Math.ceil(n/PAGE_SIZE); renderQPreview(); renderAdminGrid(); document.getElementById('qPreview').scrollIntoView({behavior:'smooth'}); }
function adminPageNav(dir){ const el=document.getElementById('adminSide'); if(el) sideScroll.admin=el.scrollTop; const list=DB[curBody][curSub]||[]; const totalPages=Math.max(1, Math.ceil(list.length/PAGE_SIZE)); if(dir==='first') adminPage=1; if(dir==='last') adminPage=totalPages; if(dir==='next') adminPage=Math.min(totalPages, adminPage+1); if(dir==='prev') adminPage=Math.max(1, adminPage-1); renderAdminGrid(); }
function adminCellClick(idx){ const el=document.getElementById('adminSide'); if(el) sideScroll.admin=el.scrollTop; curQIndex=idx; renderQPreview(); renderAdminGrid(); }
function renderQPreview(){const list=DB[curBody][curSub]||[]; const el=document.getElementById('qPreview'); if(!el) return; if(!list.length){el.innerHTML='Loading '+curBody+' / '+curSub+'...'; return;} const q=list[curQIndex]; el.innerHTML='<b>Q'+(q.num||curQIndex+1)+' of '+list.length+': '+q.q+'</b><br>'+q.opts.map((o,i)=>String.fromCharCode(65+i)+'. '+o+(i==q.ans?' ✓ CORRECT - ADMIN ONLY':'')).join('<br>')+(q.explain?'<br><br><b>Solution:</b> '+q.explain:'');}
function renderAdminGrid(){const list=DB[curBody][curSub]||[]; const el=document.getElementById('adminGrid'); if(!el) return; if(!list.length){el.innerHTML=''; return;} const totalPages=Math.max(1, Math.ceil(list.length/PAGE_SIZE)); if(adminPage>totalPages) adminPage=totalPages; const start=(adminPage-1)*PAGE_SIZE; const end=Math.min(list.length, start+PAGE_SIZE); const info='Showing Q'+(start+1)+'-Q'+end+' of '+list.length+' | Page '+adminPage+' / '+totalPages; const i1=document.getElementById('adminPageInfo'); if(i1) i1.innerText=info; const i2=document.getElementById('adminPageInfo2'); if(i2) i2.innerText=info; let h=''; for(let i=start;i<end;i++){ const isCurr = (i===curQIndex); h+='<div class="acell '+(isCurr?'curr':'')+'" onclick="adminCellClick('+i+')">'+(i+1)+'</div>'; } el.innerHTML=h; const side=document.getElementById('adminSide'); if(side) side.scrollTop=sideScroll.admin; }
function addQ(){ if(!isAdmin()) return; let b=document.getElementById('abody').value, s=document.getElementById('asub').value, num=parseInt(document.getElementById('aqnum').value)||1, q=document.getElementById('aqtext').value, a=document.getElementById('aa').value, bb=document.getElementById('ab').value, c=document.getElementById('ac').value, d=document.getElementById('ad').value, corr=parseInt(document.getElementById('acorr').value), diff=document.getElementById('adiff').value, exp=document.getElementById('aexplain').value; if(!q){alert('Enter Q');return} let obj={q:q,opts:[a,bb,c,d],ans:corr,num:num,diff:diff,explain:exp}; let list=DB[b][s]; if(!list.length) list=DB[b][s]=[]; let idx=list.findIndex(x=>x.num==num); if(idx>=0) list[idx]=obj; else list.push(obj); list.sort((x,y)=>x.num-y.num); document.getElementById('aqmsg').innerText='Saved Q'+num+' '+b+'/'+s; curBody=b; curSub=s; curQIndex=list.findIndex(x=>x.num==num); adminPage=Math.ceil((curQIndex+1)/PAGE_SIZE); renderQPreview(); renderAdminGrid(); updateCounts(); ['aqtext','aa','ab','ac','ad','aexplain'].forEach(id=>document.getElementById(id).value='');}
function editQ(){ if(!isAdmin()) return; let q=DB[curBody][curSub][curQIndex]; if(!q) return; document.getElementById('aqtext').value=q.q; document.getElementById('aa').value=q.opts[0]; document.getElementById('ab').value=q.opts[1]; document.getElementById('ac').value=q.opts[2]; document.getElementById('ad').value=q.opts[3]; document.getElementById('acorr').value=q.ans; document.getElementById('aqnum').value=q.num||curQIndex+1; document.getElementById('aexplain').value=q.explain||'';}
function delQ(){ if(!isAdmin()) return; if(!confirm('Delete?')) return; DB[curBody][curSub].splice(curQIndex,1); if(curQIndex>=DB[curBody][curSub].length) curQIndex=DB[curBody][curSub].length-1; renderQPreview(); renderAdminGrid(); updateCounts();}
async function genD1Pin(){const admin=document.getElementById('adminPinInput').value.trim(); const subject=document.getElementById('pinSubject').value; const r=await fetch('/api/generate-pin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({admin,subject})}); const j=await r.json(); if(j.ok){document.getElementById('d1PinResult').innerText='NEW PIN: '+j.pin+' - Give this ONE PIN to ONE student only!'; loadD1Pins();} else document.getElementById('d1PinResult').innerText='Error: '+j.error;}
async function loadD1Pins(){const r=await fetch('/api/list-pins'); const j=await r.json(); const el=document.getElementById('d1PinList'); if(!el) return; if(!j.ok){el.innerHTML='Error: '+j.error; return;} el.innerHTML=j.pins.map(p=>'<div class="pill" style="display:block;padding:8px;margin:4px 0"><b>'+p.code+'</b> | '+p.subject+' | '+(p.used?'USED - Dev: '+p.bound_device:'NOT USED')+'</div>').join('')||'No PINs yet';}
async function activatePremD1(){const pin=document.getElementById('prem-id').value.trim().toUpperCase(); if(!pin){document.getElementById('premStatus').innerText='Enter PIN'; return;} const r=await fetch('/api/bind-pin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin,deviceId:devId})}); const j=await r.json(); if(!j.ok){document.getElementById('premStatus').innerText='❌ '+j.error; return;} localStorage.setItem(LS_PREM_ACT,JSON.stringify({id:pin,device:devId})); document.getElementById('premStatus').innerText='✅ Premium active! PIN locked to this device.';}
function genPrem(){let name=document.getElementById('premName').value||'Student'; let id='QUIZORA-'+Math.random().toString(36).slice(2,7).toUpperCase()+'-'+Date.now().toString().slice(-5); let list=JSON.parse(localStorage.getItem(LS_PREM)||'[]'); list.push({id:id,name:name,created:new Date().toLocaleString(),expiry:new Date(Date.now()+365*24*60*60*1000).toLocaleDateString(),device:null}); localStorage.setItem(LS_PREM,JSON.stringify(list)); document.getElementById('premName').value=''; renderPrem();}
function renderPrem(){let list=JSON.parse(localStorage.getItem(LS_PREM)||'[]'); const el=document.getElementById('premList'); if(el) el.innerHTML=list.map(x=>'<div class="pill" style="display:block;padding:8px;margin:4px 0"><b>'+x.id+'</b><br>'+x.name+' | Exp:'+x.expiry+' | Dev:'+(x.device||'Not bound')+' <button onclick="delPrem(\\''+x.id+'\\')">Del</button></div>').join('')||'No IDs';}
function delPrem(id){let list=JSON.parse(localStorage.getItem(LS_PREM)||'[]').filter(x=>x.id!=id); localStorage.setItem(LS_PREM,JSON.stringify(list)); renderPrem();}
function activatePrem(){let inp=document.getElementById('prem-id').value.trim(); let list=JSON.parse(localStorage.getItem(LS_PREM)||'[]'); let f=list.find(x=>x.id==inp); if(!f){document.getElementById('premStatus').innerText='❌ Invalid'; return;} if(f.device && f.device!=devId){document.getElementById('premStatus').innerText='❌ Bound to another device!'; return;} if(!f.device){f.device=devId; localStorage.setItem(LS_PREM,JSON.stringify(list));} localStorage.setItem(LS_PREM_ACT,JSON.stringify({id:f.id,device:devId,expiry:f.expiry})); document.getElementById('premStatus').innerText='✅ Premium active! Dev:'+devId+' Exp:'+f.expiry;}
function isPrem(){return !!localStorage.getItem(LS_PREM_ACT);}
async function ensureRealQuestions(body, sub){
  if(DB[body][sub] && DB[body][sub].length>25 && !isSampleOnly(DB[body][sub])) return true;
  if(body==='JAMB' || body==='WAEC'){
    const parsed = await fetchGitHubQuestions(body, sub).catch(()=>null);
    if(parsed){ DB[body][sub]=parsed; COUNTS[body][sub]=parsed.length; updateCounts(); return true; }
    return false;
  } else {
    DB[body][sub]=gen1000Questions(body,sub); COUNTS[body][sub]=1000; updateCounts(); return true;
  }
}
async function startExam(){let name=document.getElementById('st-name').value.trim(), phone=document.getElementById('st-phone').value.trim(), body=document.getElementById('sbody').value, sub=document.getElementById('ssub').value, dur=parseInt(document.getElementById('sdur').value); if(!name){alert('Name');return} const ok = await ensureRealQuestions(body, sub); let all=DB[body][sub]||[]; if(!all.length){alert('Could not fetch Qs for '+body+'/'+sub+'. Check network / GitHub.');return} let prem=isPrem(); let avail=prem?all:all.slice(0,20); let studyMode = (dur===0); if(!prem && all.length>20){if(!confirm('FREE mode only Q1-20. Q21 to Infinity needs premium ₦2000 Opay 8147699555. Continue FREE '+(studyMode?'STUDY':'EXAM')+'?')) return;} exam={qs:avail,idx:0,answers:{},skipped:{},name:name,phone:phone,duration:dur,timeLeft:dur*60,timer:null,body:body,sub:sub,studyMode:studyMode}; sideScroll.exam=0; document.getElementById('result-box').style.display='none'; document.getElementById('exam-nav').style.display='block'; renderExam(); clearInterval(exam.timer); if(!studyMode){exam.timer=setInterval(()=>{exam.timeLeft--; updateTimer(); if(exam.timeLeft<=0) submitExam();},1000);} updateTimer(); renderQGrid(); renderLB(); updateAdminUI();}
function updateTimer(){let el=document.getElementById('timer'); if(!el) return; if(exam.studyMode){el.innerText='♾️ Unlimited'; el.className='timer green'; document.getElementById('flashMsg').style.display='none'; return;} let t=exam.timeLeft, m=Math.floor(t/60), s=t%60; el.innerText=m+':'+String(s).padStart(2,'0'); let total=exam.duration*60, perc=t/total; el.className='timer '+(perc>0.5?'green':perc>0.25?'yellow':perc>0.08?'orange':'red'); if(perc<=0.08){document.getElementById('flashMsg').style.display='block'; beep();} else document.getElementById('flashMsg').style.display='none'; if(t<=60 && t%5==0) beep(); if(t<=10) beep();}
let audioCtx=null; function beep(){try{if(!audioCtx) audioCtx=new (window.AudioContext||window.webkitAudioContext)(); let o=audioCtx.createOscillator(), g=audioCtx.createGain(); o.frequency.value=exam.timeLeft<10?1200:800; o.connect(g); g.connect(audioCtx.destination); g.gain.setValueAtTime(0.3,audioCtx.currentTime); o.start(); o.stop(audioCtx.currentTime+0.15);}catch(e){}}
function renderExam(){let q=exam.qs[exam.idx]; if(!q) return; let ans=exam.answers[exam.idx]; document.getElementById('modeBadge').innerText=exam.studyMode?'📖 STUDY MODE - Unlimited - Answer shows at once':'📝 EXAM MODE - No answer until Submit'; let h='<h3>Q'+(exam.idx+1)+'/'+exam.qs.length+' - '+exam.body+'/'+exam.sub+'</h3><p style="font-size:17px">'+q.q+'</p>'; q.opts.forEach((o,i)=>{let cls=''; if(exam.studyMode && ans!==undefined){if(i==q.ans) cls='correct'; else if(i==ans) cls='wrong';} else if(ans==i) cls='sel'; h+='<button class="qopt '+cls+'" onclick="choose('+i+')">'+String.fromCharCode(65+i)+'. '+o+(exam.studyMode && ans!==undefined && i==q.ans?' ✓ CORRECT':'')+'</button>';}); document.getElementById('qarea').innerHTML=h; document.getElementById('prog').innerText=(exam.idx+1)+'/'+exam.qs.length; document.getElementById('freeBadge').innerText=isPrem()?'PREMIUM - Q1 to Infinity':'FREE Q1-20'; let se=document.getElementById('studyExplain'); if(exam.studyMode && ans!==undefined){se.innerHTML='<div class="explain"><b>✅ Correct: '+String.fromCharCode(65+q.ans)+'. '+q.opts[q.ans]+'</b><br>'+(ans==q.ans?'You got it right!':'Your answer: '+String.fromCharCode(65+ans)+'. '+q.opts[ans]+' - Wrong')+'<br><br><b>Why / Solution:</b><br>'+(q.explain||'This is the correct option.')+'</div>';} else {se.innerHTML=exam.studyMode?'<div style="font-size:12px;color:#94a3b8">Pick an answer to see correct + solution instantly (Study Mode only).</div>':'';} renderQGrid();}
function choose(i){exam.answers[exam.idx]=i; delete exam.skipped[exam.idx]; renderExam(); renderQGrid();}
function prevExam(){if(exam.idx>0){exam.idx--; renderExam();}}
function nextExam(){if(exam.idx<exam.qs.length-1){if(exam.answers[exam.idx]==undefined) exam.skipped[exam.idx]=true; exam.idx++; renderExam();}}
function skipQ(){exam.skipped[exam.idx]=true; if(exam.idx<exam.qs.length-1){exam.idx++; renderExam();} renderQGrid();}
function renderQGrid(){const side=document.getElementById('examSide'); if(side) sideScroll.exam=side.scrollTop; let h=''; for(let i=0;i<exam.qs.length;i++){let cls=''; if(exam.answers[i]!=undefined) cls='ans'; else if(exam.skipped[i]) cls='skip'; if(i==exam.idx) cls+=' curr'; h+='<div class="qnum '+cls+'" onclick="jumpExam('+i+')">'+(i+1)+'</div>';} document.getElementById('qgrid').innerHTML=h; if(side) side.scrollTop=sideScroll.exam;}
function jumpExam(i){ const side=document.getElementById('examSide'); if(side) sideScroll.exam=side.scrollTop; if(exam.answers[exam.idx]==undefined) exam.skipped[exam.idx]=true; exam.idx=i; renderExam(); if(window.innerWidth<=820) closeSides(); document.getElementById('qarea').scrollIntoView({behavior:'smooth', block:'start'}); }
function submitExam(){clearInterval(exam.timer); let total=exam.qs.length, correct=0; exam.qs.forEach((q,i)=>{if(exam.answers[i]==q.ans) correct++;}); let perc=Math.round(correct/total*100); let comment=perc>=90?'Super':perc>=80?'Excellent':perc>=70?'Merit':perc>=60?'Credit':perc>=50?'Pass':perc>=40?'Fair':'Failed'; let list=JSON.parse(localStorage.getItem(LS_R)||'[]'); list.push({name:exam.name,phone:exam.phone,body:exam.body,sub:exam.sub,score:correct,total:total,percent:perc,comment:comment,date:new Date().toLocaleString(),duration:exam.studyMode?'Unlimited-Study':exam.duration}); try{localStorage.setItem(LS_R,JSON.stringify(list));}catch(e){} document.getElementById('exam-nav').style.display='none'; let last={qs:exam.qs,answers:exam.answers}; exam._last=last; document.getElementById('result-box').innerHTML='<h2>'+exam.name+' - '+perc+'%</h2><p>'+correct+'/'+total+' - <b>'+comment+'</b></p><p>'+exam.body+'/'+exam.sub+' | '+(exam.studyMode?'Study Mode - Unlimited':'Exam '+exam.duration+'min')+'</p><button class="btn btn-p" onclick="reviewExam()">Review Correct Answers + Solutions</button> <button class="btn btn-d" onclick="go(\\'home\\')">Home</button>'; document.getElementById('result-box').style.display='block'; renderResults(); renderLB(); updateAdminUI();}
function reviewExam(){let data=exam._last; if(!data) return; let h='<h3>Review - Correct Answers + Why (Only After Submit)</h3>'; data.qs.forEach((q,i)=>{let u=data.answers[i]; h+='<div style="border-bottom:1px solid #22305e;padding:10px 0"><b>Q'+(i+1)+': '+q.q+'</b><br>'; q.opts.forEach((o,oi)=>{let cls=''; if(oi==q.ans) cls='correct'; else if(oi==u && u!=q.ans) cls='wrong'; h+='<div class="qopt '+cls+'">'+String.fromCharCode(65+oi)+'. '+o+(oi==q.ans?' ✓ Correct':oi==u?' ← Your answer':'')+'</div>';}); h+='<div class="explain"><b>Solution:</b> '+(q.explain||'Correct option is '+String.fromCharCode(65+q.ans)+'.')+'</div></div>';}); h+='<button class="btn btn-p" onclick="document.getElementById(\\'result-box\\').style.display=\\'none\\';go(\\'home\\')">Done</button>'; document.getElementById('result-box').innerHTML=h;}
function renderResults(){let list=JSON.parse(localStorage.getItem(LS_R)||'[]'); const rc=document.getElementById('resCount'); if(rc) rc.innerText=list.length; const ar=document.getElementById('allResults'); if(ar) ar.innerHTML=list.slice().reverse().map(r=>'<div style="padding:6px 0;border-bottom:1px solid #22305e"><b>'+r.name+'</b> '+r.body+'/'+r.sub+' '+r.score+'/'+r.total+' ('+r.percent+'%) '+r.comment+'<br><small>'+r.date+'</small></div>').join('')||'No results'; let sorted=[...list].sort((a,b)=>b.percent-a.percent).slice(0,20); const lb=document.getElementById('leaderboard'); if(lb) lb.innerHTML=sorted.map((r,i)=>'<div class="leader"><span>#'+(i+1)+' '+r.name+' ('+r.body+'-'+r.sub+')</span><b>'+r.percent+'% '+r.comment+'</b></div>').join('')||'No data'; const lc=document.getElementById('liveCount'); if(lc) lc.innerText='👥 '+new Set(list.map(x=>x.name)).size+' candidates';}
function renderLB(){let body=document.getElementById('sbody')?.value; let list=JSON.parse(localStorage.getItem(LS_R)||'[]'); let filtered=body?list.filter(x=>x.body==body):list; let sorted=[...filtered].sort((a,b)=>b.percent-a.percent).slice(0,15); const el=document.getElementById('lbStudent'); if(el) el.innerHTML=sorted.map((r,i)=>'<div class="leader"><span>#'+(i+1)+' '+r.name+'</span><span>'+r.sub+' '+r.percent+'% '+r.comment+'</span></div>').join('')||'No leaderboard - be first!';}
function clearResults(){if(confirm('Clear all?')){localStorage.removeItem(LS_R); renderResults(); renderLB();}}
checkAuth(); renderQPreview(); renderAdminGrid(); renderResults(); renderLB(); renderPrem(); updateCounts(); updateAdminUI();
</script></body></html>`;
    return new Response(html, { headers: { "Content-Type": "text/html" } });
  }
};
