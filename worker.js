export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path.startsWith("/api/")) {
      const DB = env.DB;
      const json = (o, s=200) => new Response(JSON.stringify(o), {status:s, headers:{"Content-Type":"application/json", "Access-Control-Allow-Origin":"*"}});
      if (request.method === "OPTIONS") return new Response(null, {headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type"}});
      if (!DB) return json({ok:false, error:"D1 DB binding missing - check wrangler.toml"}, 500);
      await DB.prepare(`CREATE TABLE IF NOT EXISTS pins (code TEXT PRIMARY KEY, subject TEXT, used INTEGER DEFAULT 0, bound_device TEXT, created_at INTEGER, expires_at INTEGER)`).run();
      // Fix old PINs created before expiry existed: expiry = created + 1 year
      await DB.prepare(`UPDATE pins SET expires_at = created_at + 31536000000 WHERE expires_at IS NULL`).run();
      if (path === "/api/generate-pin" && request.method === "POST") {
        const b = await request.json().catch(()=>({}));
        if (b.admin !== env.ADMIN_PIN) return json({ok:false, error:"wrong admin"}, 403);
        const code = "QZ-" + Math.random().toString(36).slice(2,7).toUpperCase();
        const now = Date.now();
        const expiresAt = now + 365*24*60*60*1000; // 1 YEAR EXPIRY
        await DB.prepare(`INSERT INTO pins (code, subject, created_at, expires_at) VALUES (?,?,?,?)`).bind(code, b.subject || "ALL", now, expiresAt).run();
        return json({ok:true, pin:code, expires_at: expiresAt});
      }
      if (path === "/api/list-pins") {
        const {results} = await DB.prepare(`SELECT * FROM pins ORDER BY created_at DESC LIMIT 100`).all();
        return json({ok:true, pins:results});
      }
      if (path === "/api/bind-pin" && request.method === "POST") {
        const b = await request.json().catch(()=>({}));
        const row = await DB.prepare(`SELECT * FROM pins WHERE code=?`).bind(b.pin).first();
        if (!row) return json({ok:false, error:"Invalid PIN"});
        const exp = row.expires_at || (row.created_at + 31536000000);
        if (Date.now() > exp) return json({ok:false, error:"PIN expired - please buy a new PIN"});
        if (row.used && row.bound_device !== b.deviceId) return json({ok:false, error:"PIN already used on another device"});
        if (!row.used) await DB.prepare(`UPDATE pins SET used=1, bound_device=? WHERE code=?`).bind(b.deviceId, b.pin).run();
        return json({ok:true, subject:row.subject});
      }
      if (path === "/api/validate-pin" && request.method === "POST") {
        const b = await request.json().catch(()=>({}));
        const row = await DB.prepare(`SELECT * FROM pins WHERE code=?`).bind(b.pin).first();
        if (!row) return json({ok:false, error:"Invalid PIN"});
        const exp2 = row.expires_at || (row.created_at + 31536000000);
        if (Date.now() > exp2) return json({ok:false, error:"PIN expired - please buy a new PIN"});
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
.hero-wrap{width:100%;max-width:560px}
.hero{position:relative;overflow:hidden;border-radius:24px;padding:28px 22px 22px;background:radial-gradient(600px 300px at 20% 0%, rgba(108,92,255,.55), transparent 60%),radial-gradient(500px 260px at 90% 20%, rgba(34,245,163,.45), transparent 60%),linear-gradient(160deg,#12122b 0%,#0a0f1e 55%,#071a16 100%);border:1px solid #2a3560;box-shadow:0 20px 60px rgba(0,0,0,.5)}
.hero-badge{display:inline-block;padding:6px 12px;border-radius:999px;background:rgba(34,245,163,.15);border:1px solid rgba(34,245,163,.4);color:#22f5a3;font-size:12px;font-weight:800;letter-spacing:1px}
.hero-logo{margin:14px 0 4px;line-height:.85}
.hero-logo span{display:block}
.hero-quizora{font-size:64px;font-weight:950;letter-spacing:-2px;background:linear-gradient(90deg,#fff 0%,#c4b5fd 35%,#a78bfa 55%,#22f5a3 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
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
<span class="hero-badge">✦ PREMIUM CBT • JAMB • WAEC • NECO • CAMBRIDGE • HARDEST MODE</span>
<div class="hero-logo"><span class="hero-quizora">QUIZORA</span><span class="hero-cbt">CBT <em>APP</em></span></div>
<p class="hero-sub">Practice like the real exam — but harder. Multi-step calculations, trap options, and full worked solutions. Built to make you pass in one sitting.</p>
<div class="hero-stats"><div class="stat"><b>17</b><span>Subjects</span></div><div class="stat"><b>4</b><span>Exam Bodies</span></div><div class="stat"><b>50k+</b><span>Questions</span></div></div>
<div class="hero-cta"><button class="btn btn-p" onclick="go('student')">🚀 Enter as Student →</button><button class="btn btn-g" onclick="go('student');document.getElementById('sdur').value='0'">📖 Start Free Study — Unlimited</button><button class="btn btn-d" onclick="go('admin-auth')">🔐 Enter as Admin</button></div>
<div class="hero-subjects"><span>📐 Mathematics</span><span>📖 English</span><span>⚡ Physics</span><span>🧪 Chemistry</span><span>🧬 Biology</span><span>📈 Economics</span><span>🌍 Geography</span><span>💻 Computer</span><span>+ 9 more</span></div>
</div>
<div class="feature-grid">
<div class="feature"><b>🔥 Hardest Mode</b><p>NECO / Cambridge are now extremely tough — quadratics, logs, 2-step physics, trap distractors.</p></div>
<div class="feature"><b>📖 Study Mode</b><p>Pick Unlimited. See correct + full step-by-step solution at once.</p></div>
<div class="feature"><b>🎯 Free Q1-20</b><p>Try Q1-20 free. Unlock Q1 to Infinity with Premium.</p></div>
<div class="feature"><b>🏆 Leaderboard</b><p>Compete with other candidates. See your rank after every test.</p></div>
</div>
<div class="how"><b>How it works</b><ol><li>Enter as Student → Pick Body + Subject</li><li>Choose Exam Mode (timed) or Study Mode (Unlimited)</li><li>Answer, Submit, Review correct + full working</li></ol><p style="font-size:11px;color:#64748b;margin:8px 0 0">No account details are shown here. Payment is only inside the Student Premium section.</p></div>
</div></div></div>
<div id="admin-auth" class="mtab"><div class="center"><div class="card" style="max-width:420px;width:92%"><h2 id="auth-title">Admin Login</h2><div id="setup-box" style="display:none"><input id="new-pass" type="password" placeholder="Create password min 6"><input id="new-pass2" type="password" placeholder="Confirm"><button class="btn btn-g" style="width:100%;margin-top:8px" onclick="createAdminPass()">Create & Save</button></div><div id="login-box"><input id="admin-pass" type="password" placeholder="Your password"><button class="btn btn-p" style="width:100%;margin-top:8px" onclick="adminLogin()">Login</button><button class="btn btn-d" style="width:100%;margin-top:6px" onclick="resetAdmin()">Reset</button></div><p id="auth-msg" style="color:#ff6b8a"></p></div></div></div>
<div id="admin" class="mtab"><div class="card"><button class="btn btn-p" onclick="openATab('aq')">Questions</button> <button class="btn btn-d" onclick="openATab('as')">Subjects</button> <button class="btn btn-d" onclick="openATab('ar')">Results/Leaderboard</button> <button class="btn btn-d" onclick="openATab('ap')">Premium IDs</button> <button class="btn btn-d" onclick="openATab('asec')">Security</button> <span id="adminInfo" class="pill"></span><br><br><button class="btn btn-g" onclick="adminPreviewStudent()">👁 Preview as Student</button> <button class="btn btn-d" onclick="adminLogout()">Logout</button></div>
<div id="aq" class="card atab active"><h3>Questions - <span id="adminBody">JAMB</span> / <span id="adminSub">Mathematics</span> - <span id="qCount">Loading...</span></h3><p id="loadStatus" style="font-size:12px;color:#ffde59">Loading...</p><p id="lastQInfo" style="font-size:12px;color:#22f5a3"></p><div class="layout"><div class="maincol"><p style="font-size:12px;color:#22f5a3">ADMIN ONLY: Correct option is ticked here. NECO / Cambridge = 🔥 HARDEST MODE.</p><select id="abody" onchange="adminBodyChange()"><option>JAMB</option><option>WAEC</option><option>NECO</option><option>Cambridge</option></select><select id="asub" onchange="adminSubChange()"></select><button class="btn btn-d side-toggle" onclick="toggleSide('adminSide')">☰ Show Question Cells</button><div style="display:flex;gap:6px"><input id="aqnum" type="number" placeholder="Question No - e.g. 847"><button class="btn btn-p" onclick="jumpToQ()">Go</button></div><textarea id="aqtext" rows="3" placeholder="Question"></textarea><input id="aa" placeholder="Option A"><input id="ab" placeholder="Option B"><input id="ac" placeholder="Option C"><input id="ad" placeholder="Option D"><select id="acorr"><option value="0">Correct: A</option><option value="1">Correct: B</option><option value="2">Correct: C</option><option value="3">Correct: D</option></select><select id="adiff"><option>Hardest</option><option>Hard</option></select><textarea id="aexplain" rows="2" placeholder="Explain / Solution - shown to student ONLY after submit or in Study Mode"></textarea><button class="btn btn-p" style="width:100%;margin-top:8px" onclick="addQ()">Save Question</button><p id="aqmsg"></p><div class="card" style="margin:12px 0"><h4>Preview - Admin Only - Correct Ticked ✓</h4><div id="qPreview"></div><button class="btn btn-d" onclick="editQ()">Edit This</button> <button class="btn btn-d" onclick="delQ()">Delete</button></div><hr><h4>Load Real Questions</h4><button class="btn btn-g" style="width:100%" onclick="loadAllForBody(document.getElementById('abody').value)">Check Counts for This Body</button><p id="loadAllMsg"></p><button class="btn btn-d" style="width:100%;margin-top:6px" onclick="loadFromGitHub(document.getElementById('abody').value, document.getElementById('asub').value)">Reload This Subject</button><hr><button class="btn btn-g" onclick="gen1000ForCurrent()">Generate 1000 HARDEST for NECO / Cambridge</button><p id="genMsg"></p></div><div id="adminSide" class="sidecol"><h4>📋 Questions</h4><p style="font-size:12px">Tap a cell → shows that question on the left. Side stays where it is.</p><div class="pagebar"><button class="btn btn-d" onclick="adminPageNav('prev')">◀</button><span id="adminPageInfo" class="pill">Page 1</span><button class="btn btn-d" onclick="adminPageNav('next')">▶</button></div><div style="display:flex;gap:4px"><button class="btn btn-d" onclick="adminPageNav('first')">⏮ First</button><button class="btn btn-g" style="flex:1" onclick="adminPageNav('last')">Last ⏭</button></div><div id="adminGrid" class="acellgrid"></div><p id="adminPageInfo2" style="font-size:11px"></p><button class="btn btn-d side-toggle" style="width:100%" onclick="toggleSide('adminSide')">Close ✕</button></div></div></div>
<div id="as" class="card atab"><h3>Subjects - <span id="subBodyLabel">JAMB</span></h3><div id="subList"></div></div>
<div id="ar" class="card atab"><h3>Results (<span id="resCount">0</span>)</h3><div id="allResults"></div><h3>Leaderboard Top 20</h3><div id="leaderboard"></div><button class="btn btn-d" onclick="clearResults()">Clear Results</button></div>
<div id="ap" class="card atab"><h3>Premium IDs (Local)</h3><input id="premName" placeholder="Student Name"><button class="btn btn-g" onclick="genPrem()">Generate Local ID</button><div id="premList"></div><hr><h4>NEW D1 PINs - Use This</h4><p style="font-size:12px">Enter ADMIN_PIN to generate D1 PIN. 1 PIN = 1 Student = 1 Device = 1 Year.</p><input id="adminPinInput" placeholder="ADMIN_PIN"><select id="pinSubject"><option>ALL</option><option>Mathematics</option><option>English Language</option><option>Physics</option></select><button class="btn btn-p" onclick="genD1Pin()">Generate D1 PIN</button><p id="d1PinResult" style="color:#22f5a3;font-weight:800"></p><button class="btn btn-d" onclick="loadD1Pins()">Refresh D1 PIN List</button><div id="d1PinList"></div></div>
<div id="asec" class="card atab"><h3>Security</h3><p>Device ID: <b id="devIdShow"></b></p><p>Premium locked to 1 device. D1 PINs locked to 1 device on first use. D1 PINs expire after 1 year.</p></div></div>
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
function rnd(seed){ let x=(seed*9301+49297)%233280; return x/233280; }
function shuffleOpts(opts, ansIdx, seed){
  let arr = opts.map((t,idx)=>({t, isAns: idx===ansIdx}));
  let s = seed*7+13;
  for(let k=arr.length-1;k>0;k--){ s=(s*9301+49297)%233280; let j=Math.floor((s/233280)*(k+1)); let tmp=arr[k]; arr[k]=arr[j]; arr[j]=tmp; }
  let newAns = arr.findIndex(x=>x.isAns);
  return { opts: arr.map(x=>x.t), ans: newAns };
}
function mk(q, opts, exp){ const sh=shuffleOpts(opts,0, Math.floor(Math.random()*10000)); return {q:q, opts:sh.opts, ans:sh.ans, num:0, diff:"Hardest", explain:exp, generated:true}; }
// ===== HARDEST BANKS =====
const BANK = {
"English Language":[
{q:"Choose the option nearest in meaning to the word in CAPITALS: The principal's decision was ARBITRARY.", o:["Based on personal whim, not on reason","Very strict and harsh","Made after long consultation","Backed by the constitution"], a:0, e:"Arbitrary = based on random choice / personal whim, not on any system or reason. Trap: strict is not the same."},
{q:"Choose the antonym of OBDURATE:", o:["Amenable / Yielding","Stubborn","Harsh","Cruel"], a:0, e:"Obdurate = stubbornly refusing to change. Antonym = amenable, willing to yield."},
{q:"Choose the correct sentence:", o:["Neither the teacher nor the students were aware of the change.","Neither the teacher nor the students was aware of the change.","Neither the teacher nor the students is aware of the change.","Neither the teacher nor the students has been aware."], a:0, e:"With 'neither...nor', verb agrees with the nearer subject (students -> were). Most students pick 'was' - trap."},
{q:"If she ___ harder, she would have passed. Choose the correct form:", o:["had studied","studies","has studied","will study"], a:0, e:"Third conditional: If + past perfect, would have + past participle. If she HAD studied, she WOULD HAVE passed."},
{q:"The word 'UNPRECEDENTED' means:", o:["Never done or known before","Very old and outdated","Done with great care","Forbidden by law"], a:0, e:"Unprecedented = never happened before. Un- + precedent."},
{q:"Choose the option that best completes: He is so ___ that he cannot be trusted with secrets.", o:["indiscreet","discreet","honest","taciturn"], a:0, e:"Indiscreet = cannot keep secrets. Discreet is opposite - trap because words look alike."},
{q:"Identify the figure of speech: 'The wind whispered through the trees.'", o:["Personification","Simile","Hyperbole","Irony"], a:0, e:"Wind given human quality (whispered) = personification. Not simile - no like/as."},
{q:"Which word has a different stress pattern? (1st syllable stressed in others)", o:["Above","Teacher","Table","Doctor"], a:0, e:"Above is stressed on 2nd syllable (a-BOVE). Others stressed on 1st."}
],
"Physics":[
{q:"A 5 kg mass is lifted 4 m, then allowed to fall. What is its speed just before hitting ground? (g=10, ignore air)", o:["≈ 8.9 m/s","20 m/s","40 m/s","4 m/s"], a:0, e:"Step 1: PE = mgh = 5x10x4 = 200 J. Step 2: PE -> KE: ½mv² = 200 -> v² = 80 -> v = √80 ≈ 8.9 m/s. Trap: many use v = 2gh = 80."},
{q:"A force of 20 N acts for 5 s on a 4 kg body at rest. What is its final velocity?", o:["25 m/s","4 m/s","100 m/s","20 m/s"], a:0, e:"Impulse Ft = mv. 20x5 = 4 x v -> 100 = 4v -> v = 25 m/s. Trap: 100 is momentum, not velocity."},
{q:"A lens has f = 10 cm. Object at 15 cm. Image distance is:", o:["30 cm","6 cm","5 cm","25 cm"], a:0, e:"1/f = 1/u + 1/v -> 1/10 = 1/15 + 1/v -> 1/v = 1/10 - 1/15 = 1/30 -> v = 30 cm."},
{q:"A 60W bulb works for 5 hours. Energy in kWh is:", o:["0.3 kWh","300 kWh","12 kWh","3 kWh"], a:0, e:"Energy = Power x Time = 60W x 5h = 300 Wh = 0.3 kWh. Trap: forget to convert W to kW."},
{q:"If efficiency is 80% and input power is 500W, output power is:", o:["400 W","625 W","100 W","80 W"], a:0, e:"Efficiency = Output/Input x 100 -> Output = 80/100 x 500 = 400 W."},
{q:"Two resistors 6Ω and 3Ω in parallel, then in series with 2Ω. Total resistance is:", o:["4 Ω","11 Ω","2 Ω","9 Ω"], a:0, e:"Parallel: 1/R = 1/6+1/3 = 1/2 -> R=2Ω. Series: 2+2 = 4Ω. Trap: adding all = 11Ω."}
],
"Chemistry":[
{q:"What is the molarity of a solution with 8g NaOH (Mr=40) in 250 cm³?", o:["0.8 mol/dm³","0.2 mol/dm³","2.0 mol/dm³","32 mol/dm³"], a:0, e:"Moles = 8/40 = 0.2 mol. Volume = 0.25 dm³. Molarity = 0.2/0.25 = 0.8 mol/dm³. Trap: 0.2 is moles, not molarity."},
{q:"Which oxide is amphoteric?", o:["Al2O3","CO2","Na2O","SO2"], a:0, e:"Al2O3 reacts with both acids and alkalis = amphoteric. CO2/SO2 are acidic, Na2O is basic."},
{q:"In the electrolysis of brine, the gas at the anode is:", o:["Chlorine","Hydrogen","Oxygen","Nitrogen"], a:0, e:"Brine = NaCl solution. At anode, Cl- discharged -> Cl2 gas. H2 is at cathode."},
{q:"If 2 moles of H2 react with 1 mole of O2, mass of water formed is: (H=1, O=16)", o:["36 g","18 g","54 g","20 g"], a:0, e:"2H2 + O2 -> 2H2O. 2 moles H2O = 2 x 18 = 36 g."},
{q:"Which has the highest pH?", o:["0.1M NaOH","0.1M HCl","Pure water","0.1M CH3COOH"], a:0, e:"NaOH is strong alkali -> highest pH ~13. HCl is strong acid ~1."},
{q:"The oxidation number of S in H2SO4 is:", o:["+6","+4","+2","-2"], a:0, e:"2(+1) + S + 4(-2) = 0 -> S = +6."}
],
"Biology":[
{q:"A plant cell in concentrated salt solution will:", o:["Plasmolyse - protoplasm shrinks from wall","Swell and burst","Remain unchanged","Divide rapidly"], a:0, e:"Water leaves by osmosis -> plasmolysis. Animal cell would crenate, plant cell plasmolyses because of wall."},
{q:"Which is evidence that a reaction is enzyme-controlled? It:", o:["Is denatured by high temperature","Works at all temperatures equally","Is not affected by pH","Stops only when substrate is finished"], a:0, e:"Enzymes are proteins, denatured by heat and affected by pH. Trap: all reactions speed up with heat, but enzyme stops after denaturation."},
{q:"In a food chain, if hawks decrease, what happens to snakes and frogs in the short term?", o:["Snakes increase, frogs decrease","Both decrease","Snakes decrease, frogs increase","Both increase"], a:0, e:"Fewer hawks -> more snakes (less predation) -> snakes eat more frogs -> frogs decrease. Two-step reasoning."},
{q:"The organelle that modifies and packages proteins is the:", o:["Golgi body","Mitochondrion","Ribosome","Lysosome"], a:0, e:"Ribosome makes protein, Golgi modifies/packages. Trap: many pick ribosome."},
{q:"A man with blood group O marries a woman AB. Which blood groups are IMPOSSIBLE in their children?", o:["O and AB","A and B","A only","B only"], a:0, e:"O = ii, AB = IAIB. Children: IAi (A) or IBi (B) only. O (ii) and AB (IAIB) impossible."},
{q:"Which process releases the MOST energy per glucose?", o:["Aerobic respiration","Anaerobic respiration","Photosynthesis","Fermentation"], a:0, e:"Aerobic ~38 ATP, anaerobic ~2 ATP. Photosynthesis stores, not releases."}
],
"Economics":[
{q:"If price rises from ₦10 to ₦12 and quantity demanded falls from 100 to 80, elasticity is:", o:["1.0 (unitary)","0.5","2.0","0.2"], a:0, e:"%ΔQ = 20%, %ΔP = 20% -> Ed = 20/20 = 1.0 unitary. Trap: using 80/100 without %."},
{q:"Which will shift demand curve to the RIGHT?", o:["Increase in consumer income (normal good)","Increase in price of the good","Fall in price of substitute","Increase in tax"], a:0, e:"Higher income -> more demand for normal good -> right shift. Price change is movement, not shift."},
{q:"In a recession, government should:", o:["Increase spending / cut tax","Increase tax / cut spending","Do nothing","Increase interest rate sharply"], a:0, e:"Expansionary fiscal policy: ↑G, ↓T to boost demand. Opposite is for inflation."},
{q:"GNP differs from GDP because GNP includes:", o:["Net income from abroad","Only goods produced inside","Government spending only","Imports only"], a:0, e:"GNP = GDP + net factor income from abroad."}
],
"Government":[
{q:"Which is NOT a feature of federalism?", o:["Concentration of power in one centre","Written constitution","Supremacy of constitution","Division of powers"], a:0, e:"Federalism = division, not concentration. Concentration = unitary."},
{q:"A bill becomes law after:", o:["Presidential assent","First reading","Committee stage","Public debate"], a:0, e:"After 3rd reading + assent. Many think 1st reading = law."},
{q:"Which system gives the opposition a formal role as shadow government?", o:["Parliamentary / Cabinet system","Presidential system","Military rule","One-party system"], a:0, e:"Parliamentary system has shadow cabinet. Presidential has no shadow government."},
{q:"Rule of law is BEST shown when:", o:["A minister is tried in court like any citizen","President rules by decree","Police arrest without warrant routinely","Judges take orders from president"], a:0, e:"Equality before law - even leaders face court."}
],
"CRS":[
{q:"'Man shall not live by bread alone' was said during:", o:["The temptation of Jesus","The Last Supper","The Sermon on the Mount","The Transfiguration"], a:0, e:"Matthew 4 - temptation in wilderness. Trap: sermon also has famous sayings."},
{q:"Which parable teaches persistence in prayer?", o:["The Unjust Judge / Importunate Widow","The Good Samaritan","The Prodigal Son","The Sower"], a:0, e:"Luke 18 - widow kept coming until judge acted = persistence."},
{q:"Paul's conversion happened on the road to:", o:["Damascus","Jerusalem","Antioch","Rome"], a:0, e:"Acts 9 - road to Damascus, blinding light."}
],
"Literature in English":[
{q:"'O death, where is thy sting?' is an example of:", o:["Rhetorical question / Apostrophe","Simile","Metaphor","Irony"], a:0, e:"Addressing abstract death directly = apostrophe, and question needs no answer = rhetorical."},
{q:"In drama, dramatic irony means:", o:["Audience knows what character does not","Character knows what audience does not","Play is funny","Play ends happily"], a:0, e:"Audience knows, character does not - creates tension."},
{q:"Which is NOT a feature of a sonnet?", o:["Has 3 stanzas of free verse","14 lines","Strict rhyme scheme","Iambic pentameter (Shakespearean)"], a:0, e:"Sonnet = 14 lines, not free verse."}
],
"Geography":[
{q:"If local time at Lagos (3°E) is 12:00, what is time at Nairobi (37°E)?", o:["14:16","10:00","13:00","15:00"], a:0, e:"Difference = 34° x 4 min = 136 min = 2h 16m east = later. 12:00 + 2:16 = 14:16."},
{q:"Which rock is formed from cooling magma?", o:["Igneous","Sedimentary","Metamorphic","Limestone"], a:0, e:"Igneous = from magma. Sedimentary = deposited, Metamorphic = changed by heat/pressure."},
{q:"An ox-bow lake is formed by:", o:["Meander cut-off","Volcanic eruption","Glacial erosion","Sea wave action"], a:0, e:"Meander neck cut off -> ox-bow."}
],
"Commerce":[
{q:"A trader buys at ₦500 and wants 40% profit on cost. Selling price is:", o:["₦700","₦540","₦900","₦600"], a:0, e:"Profit = 40% x 500 = 200. SP = 500+200 = 700. Trap: 40% on SP would be different."},
{q:"Which document is a request for payment?", o:["Invoice","Receipt","Cheque","Voucher"], a:0, e:"Invoice requests payment, Receipt proves payment already made."}
],
"Accounting":[
{q:"If opening capital ₦50,000, profit ₦12,000, drawings ₦5,000, closing capital is:", o:["₦57,000","₦67,000","₦45,000","₦62,000"], a:0, e:"Closing = Opening + Profit - Drawings = 50k+12k-5k = 57k."},
{q:"Depreciation 10% on ₦20,000 for 2 years (straight line) = accumulated:", o:["₦4,000","₦2,000","₦3,800","₦20,000"], a:0, e:"Per year = 2,000. 2 years = 4,000. Trap: reducing balance would be 3,800."}
],
"Agricultural Science":[
{q:"Which practice BEST prevents soil erosion on a slope?", o:["Terracing / Contour ploughing","Bush burning","Overgrazing","Mono-cropping"], a:0, e:"Terracing breaks slope, slows water. Others increase erosion."},
{q:"The most limiting nutrient in most Nigerian soils is:", o:["Nitrogen","Calcium","Iron","Sulphur"], a:0, e:"Nitrogen is most commonly deficient, leached easily."}
],
"Computer Studies":[
{q:"What is 1011₂ + 1101₂ in binary?", o:["11000₂","10010₂","10100₂","11110₂"], a:0, e:"11 + 13 = 24 decimal = 11000₂. Do binary addition: 1011+1101 = 11000."},
{q:"Which is a logic gate that outputs 1 only if BOTH inputs are 1?", o:["AND","OR","NOT","XOR"], a:0, e:"AND = 1 only if both 1. OR = 1 if any 1."}
],
"Marketing":[
{q:"Market segmentation by age and income is:", o:["Demographic segmentation","Geographic segmentation","Psychographic","Behavioural"], a:0, e:"Age/income = demographics."},
{q:"If a firm lowers price to gain market share, it uses:", o:["Penetration pricing","Skimming","Premium pricing","Cost-plus"], a:0, e:"Penetration = low price to enter/gain share. Skimming = high price first."}
],
"Civic Education":[
{q:"Which is the BEST example of rule of law?", o:["A governor is prosecuted for corruption like any citizen","President appoints all judges","Police arrest critics without trial","Government ignores court order"], a:0, e:"Rule of law = no one above law."},
{q:"Voting in an election is:", o:["Both a right and a civic duty","Only for the rich","Forbidden for youth","Only a duty, not a right"], a:0, e:"Voting is both right and responsibility."}
],
"Further Mathematics":[
{q:"If f(x) = x² - 5x + 6, f(4) = ?", o:["2","6","-2","10"], a:0, e:"f(4) = 16 - 20 + 6 = 2."},
{q:"The 10th term of AP 3, 7, 11... is:", o:["39","35","43","31"], a:0, e:"a=3, d=4, Tn = a+(n-1)d = 3+9x4 = 39."}
]
};
function genHardMath(i){
  const type = i % 8;
  let a = 2 + Math.floor(rnd(i*3+1)*7);
  let b = 3 + Math.floor(rnd(i*5+2)*9);
  let c = 2 + Math.floor(rnd(i*7+3)*6);
  let q="", exp="", opts=[];
  if(type===0){
    let r1=a, r2=b; let sum=r1+r2, prod=r1*r2;
    q="Solve: x² - "+sum+"x + "+prod+" = 0. What are the roots?";
    exp="Factor: (x - "+r1+")(x - "+r2+") = 0 -> x = "+r1+" or "+r2+". Check: sum = "+sum+", product = "+prod+".";
    opts=["x = "+r1+" or "+r2, "x = "+(r1+1)+" or "+r2, "x = "+r1+" or "+(r2+1), "x = -"+r1+" or -"+r2];
  } else if(type===1){
    let p=2+Math.floor(rnd(i+5)*3); let v=Math.pow(2,p);
    q="Evaluate: log₂ "+v+" + log₂ 4 - log₂ 2. (log base 2)";
    let ans=p+2-1;
    exp="log₂ "+v+" = "+p+" (since 2^"+p+" = "+v+"). So "+p+" + 2 - 1 = "+ans+". Trap: adding logs is not multiplying.";
    opts=[String(ans), String(ans+1), String(ans+2), String(p)];
  } else if(type===2){
    let n=2+Math.floor(rnd(i+2)*4);
    q="Simplify: √( "+(n*n*3)+" ) - √( "+(n*n)+" ) + √(12). Leave in surd form.";
    let ansVal = (n-1);
    let coeff=n+2;
    exp="√("+(n*n*3)+") = "+n+"√3, √(12) = 2√3, √("+(n*n)+") = "+n+". So "+n+"√3 + 2√3 - "+n+" = "+coeff+"√3 - "+n+".";
    opts=[coeff+"√3 - "+n, coeff+"√3 + "+n, (coeff-1)+"√3 - "+n, coeff+"√3"];
  } else if(type===3){
    let x0=2+Math.floor(rnd(i+4)*5); let y0=1+Math.floor(rnd(i+9)*5);
    let A1=2, B1=3, C1=2*x0+3*y0; let A2=3, B2=-1, C2=3*x0 - y0;
    q="Solve simultaneously: "+A1+"x + "+B1+"y = "+C1+" and "+A2+"x - y = "+C2+". What is x + y?";
    let ans=x0+y0;
    exp="From 2nd: y = "+A2+"x - "+C2+". Substitute: "+A1+"x + "+B1+"("+A2+"x - "+C2+") = "+C1+" -> x = "+x0+", y = "+y0+". So x+y = "+ans+".";
    opts=[String(ans), String(ans+1), String(ans-2), String(x0)];
  } else if(type===4){
    q="Evaluate: sin 60° × cos 30° + cos 60° × sin 30°. (Exact value)";
    exp="sin60 = √3/2, cos30 = √3/2, cos60 = 1/2, sin30 = 1/2. So (√3/2)(√3/2) + (1/2)(1/2) = 3/4 + 1/4 = 1. This is sin(60+30)=sin90=1.";
    opts=["1", "√3/2", "1/2", "0"];
  } else if(type===5){
    let need = 7 + Math.floor(rnd(i+3)*3);
    q="Two fair dice are thrown. What is the probability that the sum is "+need+"?";
    let ways = need<=7 ? need-1 : 13-need;
    exp="Total outcomes = 36. Ways to get "+need+": "+ways+" pairs. P = "+ways+"/36 = "+(ways/36).toFixed(3)+". Trap: 1/6 is only for sum 7.";
    opts=[ways+"/36", "1/6", "1/12", "1/36"];
  } else if(type===6){
    let a0=3+Math.floor(rnd(i+1)*5); let d=3+Math.floor(rnd(i+2)*4); let n=8+Math.floor(rnd(i+3)*5);
    let ans=a0+(n-1)*d;
    q="Find the "+n+"th term of the AP: "+a0+", "+(a0+d)+", "+(a0+2*d)+", ...";
    exp="a="+a0+", d="+d+", Tn = a+(n-1)d = "+a0+" + "+(n-1)+" x "+d+" = "+ans+". Trap: using n x d = "+(n*d)+".";
    opts=[String(ans), String(ans+d), String(ans-d), String(n*d)];
  } else {
    let cp=400+Math.floor(rnd(i+7)*600); let pct=15+Math.floor(rnd(i+11)*20);
    let profit=Math.round(cp*pct/100); let sp=cp+profit;
    q="A trader buys an item for ₦"+cp+" and sells at "+pct+"% profit ON COST. He then gives 10% discount on selling price. What is his final selling price?";
    let final=Math.round(sp*0.9);
    exp="SP before discount = ₦"+cp+" + "+pct+"% = ₦"+sp+". After 10% discount: ₦"+sp+" x 0.9 = ₦"+final+". Trap: discount on cost = ₦"+Math.round(cp*0.9)+".";
    opts=["₦"+final, "₦"+sp, "₦"+Math.round(cp*0.9), "₦"+(sp+100)];
  }
  const sh=shuffleOpts(opts,0,i+999);
  return {q:q, opts:sh.opts, ans:sh.ans, num:i+1, diff:"Hardest", explain:exp, generated:true};
}
function genHardPhysics(i){
  const type=i%5; let m=3+Math.floor(rnd(i*2+5)*12); let h=4+Math.floor(rnd(i*3+7)*16); let t=2+Math.floor(rnd(i+4)*6); let u=12+Math.floor(rnd(i+6)*18); let f=8+Math.floor(rnd(i+8)*8);
  let q="", exp="", opts=[];
  if(type===0){ let pe=m*10*h; let v=Math.sqrt(2*10*h); let vR=Math.round(v*10)/10;
    q="A mass of "+m+" kg is dropped from height "+h+" m. What is its velocity just before hitting ground? (g=10, ignore air)";
    exp="PE = mgh = "+m+"x10x"+h+" = "+pe+" J. PE -> KE: ½mv² = "+pe+" -> v² = 2gh = "+(2*10*h)+" -> v = √"+(2*10*h)+" ≈ "+vR+" m/s. Trap: v = gh = "+(10*h)+".";
    opts=["≈ "+vR+" m/s", (10*h)+" m/s", (2*10*h)+" m/s", "≈ "+(vR+2)+" m/s"];
  } else if(type===1){ let F=20+Math.floor(rnd(i+2)*30); let t2=4+Math.floor(rnd(i+3)*6); let mass=2+Math.floor(rnd(i+4)*6); let v=F*t2/mass;
    q="A force of "+F+" N acts for "+t2+" s on a "+mass+" kg body at rest. What is its final velocity?";
    exp="Impulse Ft = mv -> "+F+" x "+t2+" = "+mass+" x v -> v = "+(F*t2)+"/"+mass+" = "+v+" m/s. Trap: "+(F*t2)+" is momentum, not velocity.";
    opts=[v+" m/s", (F*t2)+" m/s", (F/mass)+" m/s", (v+5)+" m/s"];
  } else if(type===2){ let img=1/(1/f - 1/u); img=Math.round(img*10)/10;
    q="An object is "+u+" cm from a lens of focal length "+f+" cm. Find image distance (1/f = 1/u + 1/v).";
    exp="1/v = 1/f - 1/u = 1/"+f+" - 1/"+u+" = "+(1/f-1/u).toFixed(3)+" -> v ≈ "+img+" cm.";
    opts=[img+" cm", (u+f)+" cm", (u-f)+" cm", (f)+" cm"];
  } else if(type===3){ let P=100+Math.floor(rnd(i+5)*200); let hrs=3+Math.floor(rnd(i+6)*5); let kwh=P*hrs/1000;
    q="A "+P+"W appliance works for "+hrs+" hours. How much energy in kWh? If 1 kWh costs ₦50, what is cost?";
    let cost=kwh*50;
    exp="Energy = "+P+" x "+hrs+" = "+(P*hrs)+" Wh = "+kwh+" kWh. Cost = "+kwh+" x 50 = ₦"+cost+". Trap: forgetting W->kW gives ₦"+(P*hrs*50)+".";
    opts=["₦"+cost+" ("+kwh+" kWh)", "₦"+(P*hrs*50), "₦"+(P*hrs), "₦"+(cost+100)];
  } else { let r1=4+Math.floor(rnd(i+1)*8); let r2=4+Math.floor(rnd(i+2)*8); let par=1/(1/r1+1/r2); let tot=Math.round((par+2)*10)/10;
    q="Resistors "+r1+"Ω and "+r2+"Ω in parallel, then in series with 2Ω. Total resistance?";
    exp="Parallel: 1/R = 1/"+r1+" + 1/"+r2+" = "+(1/r1+1/r2).toFixed(3)+" -> R ≈ "+(Math.round(par*10)/10)+"Ω. Series: +2 = "+tot+"Ω. Trap: adding all = "+(r1+r2+2)+"Ω.";
    opts=[tot+" Ω", (r1+r2+2)+" Ω", "2 Ω", (Math.round(par*10)/10)+" Ω"];
  }
  const sh=shuffleOpts(opts,0,i+777);
  return {q:q, opts:sh.opts, ans:sh.ans, num:i+1, diff:"Hardest", explain:exp, generated:true};
}
function genRealQuestion(body, subject, i){
  if(subject==="Mathematics") return genHardMath(i);
  if(subject==="Physics") return genHardPhysics(i);
  const bank = BANK[subject];
  if(!bank || !bank.length){
    const base = BANK["Economics"][i % BANK["Economics"].length];
    const sh = shuffleOpts(base.o, base.a, i);
    return {q:"["+body+"-"+subject+" - HARDEST] "+base.q, opts:sh.opts, ans:sh.ans, num:i+1, diff:"Hardest", explain:base.e, generated:true};
  }
  const base = bank[i % bank.length];
  const cycle = Math.floor(i / bank.length);
  let qText = base.q;
  if(cycle>0) qText = base.q + " (Set "+(cycle+1)+")";
  const sh = shuffleOpts(base.o, base.a, i+500);
  return {q:"["+body+"-"+subject+" - HARDEST] "+qText, opts:sh.opts, ans:sh.ans, num:i+1, diff:"Hardest", explain:base.e, generated:true};
}
function gen1000Questions(body, subject){
  const arr=[];
  for(let i=0;i<1000;i++){ let q=genRealQuestion(body, subject, i); q.num=i+1; arr.push(q); }
  return arr;
}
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
    setStatus("✅ Generated 1000 HARDEST questions for "+body+"/"+subject); renderAdminGrid(); renderQPreview(); updateCounts();
    if(!silent) alert("Generated 1000 HARDEST Qs for "+body+"/"+subject);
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
  if(body==='NECO' || body==='Cambridge'){ SUBJECTS.forEach(s=>{ COUNTS[body][s]=1000; }); document.getElementById('loadAllMsg').innerText='NECO / Cambridge: 1000 HARDEST per subject.'; updateCounts(); return; }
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
  document.getElementById('genMsg').innerText='Generated 1000 HARDEST Qs for '+b+'/'+s;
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
async function genD1Pin(){const admin=document.getElementById('adminPinInput').value.trim(); const subject=document.getElementById('pinSubject').value; const r=await fetch('/api/generate-pin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({admin,subject})}); const j=await r.json(); if(j.ok){ const expD = j.expires_at ? new Date(j.expires_at).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : ''; document.getElementById('d1PinResult').innerText='NEW PIN: '+j.pin+' - Expires: '+expD+' - Give this ONE PIN to ONE student only!'; loadD1Pins();} else document.getElementById('d1PinResult').innerText='Error: '+j.error;}
async function loadD1Pins(){const r=await fetch('/api/list-pins'); const j=await r.json(); const el=document.getElementById('d1PinList'); if(!el) return; if(!j.ok){el.innerHTML='Error: '+j.error; return;} el.innerHTML=j.pins.map(p=>{ const exp = p.expires_at || (p.created_at + 31536000000); const d = new Date(exp).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}); const isExp = Date.now() > exp; return '<div class="pill" style="display:block;padding:8px;margin:4px 0"><b>'+p.code+'</b> | '+p.subject+' | '+(p.used?'USED - Dev: '+p.bound_device:'NOT USED')+' | Expires: '+d+(isExp?' ⚠️ EXPIRED':'')+'</div>'; }).join('')||'No PINs yet';}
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
