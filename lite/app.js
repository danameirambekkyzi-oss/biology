/*
 * Апталық тесттер — жеңіл платформа.
 *   Оқушы: басты бет → апта → тест → аты-жөні, сынып → тапсырады → нәтиже мұғалімге кетеді.
 *   Кабинет (#admin): апта қосу, тест жүктеу (мәтін немесе Word), оқушылардың балдары, Excel.
 *   Кабинетке тек firestore.rules тізіміндегі email-дер кіреді (BioҰБТ аккаунттарынан бөлек):
 *   редактор — тест жүктейді; бақылаушы — тек балдарды көреді, оқушыларға WhatsApp арқылы жазады.
 * Сервер — db.js (window.LiteDB).
 */
(function () {
  "use strict";
  var app = document.getElementById("app");
  var L = "ABCDEFGHIJ";
  var P = "lite_";
  var DB = null, USER = null, authKnown = false;

  /* ---------------- көмекшілер ---------------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function $(s) { return app.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(app.querySelectorAll(s)); }
  function save(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {} }
  function load(k) { try { return JSON.parse(localStorage.getItem(P + k)); } catch (e) { return null; } }
  function drop(k) { try { localStorage.removeItem(P + k); } catch (e) {} }
  function toast(t) { var d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2500); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  // Телефон: 8 707 123 45 67 / +7 707… → 77071234567 (WhatsApp үшін)
  function normPhone(v) { var d = String(v || "").replace(/\D/g, ""); if (d.length === 11 && d[0] === "8") d = "7" + d.slice(1); if (d.length === 10) d = "7" + d; return d; }
  function waLink(ph, text) { return "https://wa.me/" + ph + "?text=" + encodeURIComponent(text); }
  function normCls(v) { return String(v || "").replace(/\s+/g, " ").trim().toUpperCase().replace(/^(\d+)\s*-?\s*/, "$1 ").trim(); }   // «11б» → «11 Б»
  function pad(n) { return ("0" + n).slice(-2); }
  function fmtDate(ms) { var d = new Date(ms); return pad(d.getDate()) + "." + pad(d.getMonth() + 1) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function fmtSec(s) { return Math.floor(s / 60) + " мин " + (s % 60) + " с"; }
  function byOrder(a, b) { return (a.order || 0) - (b.order || 0) || (a.at || 0) - (b.at || 0); }
  function fail(e) { app.innerHTML = '<div class="card"><h2>Қате</h2><p class="err">' + esc(e && e.message || e) + '</p><button class="btn" onclick="location.reload()">Қайталау</button></div>'; }
  function loading() { app.innerHTML = '<p class="muted center" style="margin-top:40px">Жүктелуде…</p>'; }

  // Жауап кілті — бетте ашық көрінбеуі үшін аздап «оралған»
  function encKey(c) { return btoa(c.map(function (a) { return a.map(function (i) { return L[i]; }).join(""); }).join(",").split("").reverse().join("")); }
  function decKey(k) { return atob(k).split("").reverse().join("").split(",").map(function (s) { return s.split("").map(function (ch) { return L.indexOf(ch); }); }); }
  function ansStr(ans, n) { var out = []; for (var i = 0; i < n; i++) out.push((ans[i] || []).slice().sort().map(function (x) { return L[x]; }).join("")); return out.join(","); }
  function ansArr(s) { return String(s || "").split(",").map(function (x) { return x.split("").filter(Boolean).map(function (ch) { return L.indexOf(ch); }); }); }
  function same(a, b) { a = (a || []).slice().sort(); b = (b || []).slice().sort(); return a.length === b.length && a.every(function (x, i) { return x === b[i]; }); }
  function grade(t, ans) { var key = decKey(t.k), got = 0; key.forEach(function (c, i) { if (same(ans[i], c)) got++; }); return { got: got, total: key.length }; }

  /* ---------------- мәтіннен сұрақтар ----------------
     1. Сұрақ          A) нұсқа          *B) дұрыс нұсқа  (немесе «B) нұсқа ✅», «+B) …»)     */
  function parse(text) {
    var qs = [], errors = [], cur = null;
    String(text).replace(/\r/g, "").split("\n").forEach(function (raw, n) {
      var line = raw.replace(/ /g, " ").trim(), m;
      if (!line) return;
      m = line.match(/^([*+✅]\s*)?([A-HА-ЕӘ])\s*[).]\s*(.*)$/i);
      if (m && cur) {
        var txt = m[3], ok = !!m[1];
        if (/\s*(✅|✔|\(\+\)|\*)$/.test(txt)) { ok = true; txt = txt.replace(/\s*(✅|✔|\(\+\)|\*)$/, ""); }
        if (ok) cur.c.push(cur.o.length);
        cur.o.push(txt.trim()); return;
      }
      m = line.match(/^(\d+)\s*[.)]\s*(.*)$/);
      if (m || !cur) { cur = { q: m ? m[2] : line, o: [], c: [], line: n + 1 }; qs.push(cur); return; }
      if (cur.o.length) cur.o[cur.o.length - 1] += " " + line; else cur.q += "\n" + line;
    });
    qs.forEach(function (q, i) {
      if (q.o.length < 2) errors.push((i + 1) + "-сұрақта нұсқа жоқ немесе біреу ғана (" + q.line + "-жол).");
      else if (!q.c.length) errors.push((i + 1) + "-сұрақта дұрыс жауап белгіленбеген — алдына * қойыңыз (" + q.line + "-жол).");
    });
    if (!qs.length) errors.push("Бірде-бір сұрақ табылмады.");
    return { qs: qs, errors: errors };
  }
  // Word (.docx): қалың қаріппен жазылған нұсқа — дұрыс жауап
  function loadScript(src) { return new Promise(function (ok, no) { var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = function () { no(new Error("Файл оқылмады")); }; document.head.appendChild(s); }); }
  function docxToText(file) {
    return (window.mammoth ? Promise.resolve() : loadScript("../js/vendor/mammoth.browser.min.js"))
      .then(function () { return file.arrayBuffer(); })
      .then(function (buf) { return window.mammoth.convertToHtml({ arrayBuffer: buf }); })
      .then(function (r) {
        var box = document.createElement("div"); box.innerHTML = r.value;
        var out = [], qn = 0;
        box.querySelectorAll("p, li").forEach(function (el) {
          if (el.tagName === "P" && el.closest("li")) return;
          var txt = el.textContent.replace(/ /g, " ").trim(); if (!txt) return;
          var isOpt = /^([*+✅]\s*)?[A-HА-ЕӘ]\s*[).]/i.test(txt);
          var bold = el.querySelector("strong, b") && el.querySelector("strong, b").textContent.trim().length > 1;
          if (isOpt && bold && !/^[*+✅]/.test(txt)) txt = "*" + txt;
          // Word-тың автоматты нөмірленген тізімі — нөмірі жоғалады, қайта қоямыз
          if (!isOpt && el.tagName === "LI" && el.parentElement.tagName === "OL" && !/^\d+\s*[.)]/.test(txt)) txt = (++qn) + ". " + txt;
          else if (/^\d+\s*[.)]/.test(txt)) qn = +txt.match(/^\d+/)[0];
          out.push(txt);
        });
        return out.join("\n");
      });
  }

  /* ---------------- маршрут ---------------- */
  var timer = null;
  function route() {
    clearInterval(timer); timer = null; window.scrollTo(0, 0);
    var h = decodeURIComponent(location.hash.slice(1));
    if (!DB) return loading();
    if (h.indexOf("admin") === 0) {
      if (!authKnown) return loading();
      if (!USER) return loginPage();
      if (!USER.admin) return notAdmin();
      var p = h.split("/");
      if ((p[1] === "new" || p[1] === "edit") && !USER.editor) { location.hash = "#admin"; return; }
      if (p[1] === "new") return editTest(null, p[2]);
      if (p[1] === "edit") return editTest(p[2]);
      if (p[1] === "res") return testResults(p[2]);
      if (p[1] === "week") return weekJournal(p[2]);
      if (p[1] === "students") return studentsPage();
      return adminHome();
    }
    if (h.indexOf("t/") === 0) return openTest(h.slice(2));
    home();
  }
  window.addEventListener("hashchange", route);
  function boot() {
    DB = window.LiteDB;
    DB.onUser(function (u) { USER = u; var first = !authKnown; authKnown = true; if (first || /^#admin/.test(location.hash)) route(); });
    sendPending();
    route();
  }
  if (window.LiteDB) boot(); else window.addEventListener("litedb", boot);
  setTimeout(function () { if (!DB) fail("Серверге қосылу мүмкін болмады. Интернетті тексеріп, бетті жаңартыңыз."); }, 20000);

  /* ---------------- оқушы: басты бет ---------------- */
  function home() {
    loading();
    Promise.all([DB.weeks(), DB.tests(false)]).then(function (r) {
      var weeks = r[0].sort(byOrder).reverse(), tests = r[1];
      var shown = weeks.filter(function (w) { return tests.some(function (t) { return t.week === w.id; }); });
      app.innerHTML = '<h1>📚 Апталық тесттер</h1><p class="muted">Аптаны ашып, тестті таңдаңыз.</p>' +
        (shown.length ? shown.map(function (w, i) {
          var list = tests.filter(function (t) { return t.week === w.id; }).sort(byOrder);
          var done = list.filter(function (t) { return load("done_" + t.id); }).length;
          return '<details class="card week"' + (i === 0 ? " open" : "") + '><summary><span>' + esc(w.title) +
            ' <span class="tag' + (done === list.length ? ' ok' : '') + '">' + done + '/' + list.length + '</span></span><span class="arrow">›</span></summary>' +
            list.map(function (t) {
              var d = load("done_" + t.id);
              return '<div class="item" data-id="' + t.id + '"><div><b>' + esc(t.title) + '</b><span class="muted">' + t.n + ' сұрақ' + (t.min ? ' · ' + t.min + ' мин' : '') + '</span>' +
                (d ? ' <span class="tag ' + (d.got / d.total >= .5 ? 'ok' : 'bad') + '">✓ ' + d.got + '/' + d.total + '</span>' : '') + '</div><span class="arrow">›</span></div>';
            }).join("") + '</details>';
        }).join("") : '<div class="card muted">Әзірге тест жоқ. Мұғалім жүктегенде осында шығады.</div>') +
        '<p class="center" style="margin-top:30px"><a class="muted" href="#admin">Кабинет</a></p>';
      $$(".item").forEach(function (el) { el.onclick = function () { location.hash = "#t/" + el.dataset.id; }; });
    }, fail);
  }

  /* ---------------- оқушы: тест ---------------- */
  function openTest(id) {
    loading();
    DB.test(id).then(function (t) {
      if (!t || (!t.open && !(USER && USER.admin))) { app.innerHTML = '<div class="card"><h2>Тест табылмады</h2><p class="muted">Мұғалім оны жапқан болуы мүмкін.</p><a class="btn" href="#">Басты бет</a></div>'; return; }
      var done = load("done_" + t.id);
      if (done) return resultPage(t, done);
      var run = load("run_" + t.id);
      if (run) return testPage(t, run);
      startPage(t);
    }, fail);
  }

  function startPage(t) {
    loading();
    DB.pubRoster().then(function (roster) { startForm(t, roster || []); });
  }
  function startForm(t, roster) {
    var me = load("me") || {};
    var classes = roster.map(function (x) { return x.cls; }).filter(function (c, i, a) { return a.indexOf(c) === i; }).sort(function (a, b) { return a.localeCompare(b, "kk", { numeric: true }); });
    var mine = me.sid && roster.filter(function (x) { return x.id === me.sid; })[0];
    var free = '<div id="free"' + (roster.length ? ' hidden' : '') + '>' +
      '<label for="nm">Аты-жөніңіз</label><input id="nm" autocomplete="name" placeholder="Мысалы: Сәрсенова Айгерім" value="' + esc(mine ? "" : me.name || "") + '">' +
      '<label for="cl">Сыныбыңыз</label><input id="cl" placeholder="Мысалы: 11 А" value="' + esc(mine ? "" : me.cls || "") + '">' +
      '<label for="ph">Телефон (WhatsApp) <span class="muted">— міндетті емес</span></label><input id="ph" type="tel" inputmode="tel" autocomplete="tel" placeholder="8 7XX XXX XX XX" value="' + esc(me.ph || "") + '"></div>';
    var pick = roster.length ? '<label for="rc">Сыныбыңыз</label><select id="rc"><option value="">— таңдаңыз —</option>' +
      classes.map(function (c) { return '<option' + (mine && mine.cls === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join("") + '</select>' +
      '<label for="rn">Аты-жөніңіз</label><select id="rn"></select>' : '';
    app.innerHTML = '<a href="#" class="muted">‹ Басты бет</a><h1>' + esc(t.title) + '</h1>' +
      '<div class="card"><p>📋 ' + t.qs.length + ' сұрақ' + (t.min ? ' · ⏱ ' + t.min + ' минут' : ' · уақыт шектелмеген') + '</p>' +
      '<p class="muted">Тестті бір рет тапсырасыз. Нәтижеңіз мұғалімге автоматты түрде жіберіледі.</p>' +
      pick + free + '<button class="btn" id="go" style="margin-top:16px">Тестті бастау</button></div>';
    function fillNames() {
      var c = $("#rc").value;
      var list = roster.filter(function (x) { return x.cls === c; }).sort(function (a, b) { return a.name.localeCompare(b.name, "kk"); });
      $("#rn").innerHTML = '<option value="">' + (c ? '— атыңызды таңдаңыз —' : '— алдымен сыныпты таңдаңыз —') + '</option>' +
        list.map(function (x) { return '<option value="' + x.id + '"' + (mine && mine.id === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join("") +
        '<option value="_">Тізімде жоқпын</option>';
      $("#free").hidden = $("#rn").value !== "_";
    }
    if (roster.length) { fillNames(); $("#rc").onchange = fillNames; $("#rn").onchange = function () { $("#free").hidden = this.value !== "_"; }; }
    $("#go").onclick = function () {
      var name, cls, ph = "", sid = "";
      var sel = roster.length ? $("#rn").value : "_";
      if (sel && sel !== "_") {
        var st = roster.filter(function (x) { return x.id === sel; })[0];
        name = st.name; cls = st.cls; sid = st.id;
      } else if (roster.length && !sel) {
        toast($("#rc").value ? "Атыңызды таңдаңыз" : "Сыныбыңызды таңдаңыз"); return;
      } else {
        name = $("#nm").value.replace(/\s+/g, " ").trim(); cls = normCls($("#cl").value);
        if (name.length < 3 || name.indexOf(" ") < 0) { toast("Аты-жөніңізді толық жазыңыз (тегі мен аты)"); $("#nm").focus(); return; }
        if (!cls) { toast("Сыныбыңызды жазыңыз"); $("#cl").focus(); return; }
        ph = normPhone($("#ph").value);
        if ($("#ph").value.trim() && !/^7\d{10}$/.test(ph)) { toast("Телефон нөмірін тексеріңіз (11 сан)"); $("#ph").focus(); return; }
      }
      save("me", { name: name, cls: cls, ph: ph, sid: sid });
      var order = t.qs.map(function (_, i) { return i; });
      var run = { name: name, cls: cls, ph: ph, sid: sid, order: t.shuffle ? shuffle(order) : order, ans: {}, cur: 0, start: Date.now() };
      save("run_" + t.id, run);
      testPage(t, run);
    };
  }

  function testPage(t, run) {
    var deadline = t.min ? run.start + t.min * 60000 : 0, N = t.qs.length;
    function keep() { save("run_" + t.id, run); }
    function count() { return Object.keys(run.ans).filter(function (k) { return run.ans[k].length; }).length; }
    function go(n) { run.cur = n; keep(); render(); window.scrollTo(0, 0); }
    function render() {
      var qi = run.order[run.cur], q = t.qs[qi], sel = run.ans[qi] || [], answered = count();
      app.innerHTML =
        '<div class="bar"><div class="top"><span>' + (run.cur + 1) + ' / ' + N + '</span>' + (deadline ? '<span class="timer" id="tm"></span>' : '<span class="muted">' + answered + ' жауап</span>') + '</div>' +
        '<div class="prog"><i style="width:' + (answered / N * 100) + '%"></i></div></div>' +
        '<div class="card"><div class="q">' + esc(q.q) + '</div>' + (q.m ? '<p class="hint">☑️ Бірнеше дұрыс жауап бар — бәрін белгілеңіз</p>' : '') +
        q.o.map(function (o, i) { return '<button class="opt' + (q.m ? ' multi' : '') + (sel.indexOf(i) >= 0 ? ' on' : '') + '" data-i="' + i + '"><span class="l">' + L[i] + '</span><span>' + esc(o) + '</span></button>'; }).join("") + '</div>' +
        '<div class="dots">' + run.order.map(function (x, n) { return '<button data-n="' + n + '" class="' + ((run.ans[x] || []).length ? 'done' : '') + (n === run.cur ? ' cur' : '') + '">' + (n + 1) + '</button>'; }).join("") + '</div>' +
        '<button class="btn ghost" id="fin">Тестті аяқтау</button>' +
        '<div class="nav"><div class="row"><button class="btn sec" id="prev"' + (run.cur ? '' : ' disabled') + '>‹ Алдыңғы</button>' +
        (run.cur < N - 1 ? '<button class="btn" id="next">Келесі ›</button>' : '<button class="btn" id="fin2">Аяқтау ✓</button>') + '</div></div>';
      $$(".opt").forEach(function (b) {
        b.onclick = function () {
          var i = +b.dataset.i, s = (run.ans[qi] || []).slice();
          if (q.m) { var k = s.indexOf(i); if (k >= 0) s.splice(k, 1); else s.push(i); } else s = [i];
          run.ans[qi] = s; keep(); render();
        };
      });
      $$(".dots button").forEach(function (b) { b.onclick = function () { go(+b.dataset.n); }; });
      $("#prev").onclick = function () { go(run.cur - 1); };
      if ($("#next")) $("#next").onclick = function () { go(run.cur + 1); };
      $("#fin").onclick = ask; if ($("#fin2")) $("#fin2").onclick = ask;
      tick();
    }
    function ask() {
      var left = N - count();
      if (confirm(left ? "Жауап берілмеген " + left + " сұрақ бар. Сонда да аяқтайсыз ба?" : "Тестті аяқтайсыз ба?")) finish();
    }
    function tick() {
      if (!deadline) return;
      var ms = deadline - Date.now(), el = document.getElementById("tm");
      if (ms <= 0) { clearInterval(timer); timer = null; toast("Уақыт бітті"); finish(); return; }
      if (el) { var s = Math.ceil(ms / 1000); el.textContent = "⏱ " + Math.floor(s / 60) + ":" + pad(s % 60); el.className = "timer" + (s < 60 ? " low" : ""); }
    }
    function finish() {
      clearInterval(timer); timer = null;
      var g = grade(t, run.ans);
      var res = { test: t.id, title: t.title, week: t.week, name: run.name, cls: run.cls, ph: run.ph || "", sid: run.sid || "", ans: ansStr(run.ans, N), got: g.got, total: g.total,
        sec: Math.min(Math.round((Date.now() - run.start) / 1000), t.min ? t.min * 60 : 1e9), at: Date.now() };
      var local = Object.assign({ order: run.order, sent: false }, res);
      save("done_" + t.id, local); drop("run_" + t.id);
      resultPage(t, local);
      send(res, t.id);
    }
    if (deadline && Date.now() >= deadline) return finish();
    if (deadline) timer = setInterval(tick, 1000);
    render();
  }

  // Нәтижені серверге жіберу; интернет болмаса — кейін қайта жібереді
  function send(res, tid) {
    var pend = load("pending") || [];
    if (!pend.some(function (p) { return p.test === res.test && p.at === res.at; })) { pend.push(res); save("pending", pend); }
    return DB.submit(res).then(function () {
      save("pending", (load("pending") || []).filter(function (p) { return !(p.test === res.test && p.at === res.at); }));
      var d = load("done_" + tid); if (d && d.at === res.at) { d.sent = true; save("done_" + tid, d); }
      var el = document.getElementById("sent"); if (el) { el.className = "tag ok"; el.textContent = "✓ Мұғалімге жіберілді"; }
    }, function () {
      var el = document.getElementById("sent"); if (el) { el.className = "tag bad"; el.textContent = "Жіберілмеді — интернет қосылғанда сайтты қайта ашыңыз"; }
    });
  }
  function sendPending() { (load("pending") || []).forEach(function (r) { send(r, r.test); }); }

  function resultPage(t, res) {
    var key = decKey(t.k), ans = ansArr(res.ans), pct = Math.round(res.got / res.total * 100);
    var mark = pct >= 85 ? "Керемет! 🎉" : pct >= 65 ? "Жақсы! 👍" : pct >= 50 ? "Жаман емес 🙂" : "Тағы дайындалу керек 💪";
    var order = res.order || t.qs.map(function (_, i) { return i; });
    app.innerHTML = '<a href="#" class="muted">‹ Басты бет</a>' +
      '<div class="card center"><p class="muted">' + esc(t.title) + ' · ' + esc(res.name) + ', ' + esc(res.cls) + '</p>' +
      '<div class="score">' + res.got + ' / ' + res.total + '</div><p><b>' + pct + '%</b> · ' + mark + '</p>' +
      '<p class="muted">Уақыт: ' + fmtSec(res.sec) + '</p>' +
      '<p><span id="sent" class="tag' + (res.sent ? ' ok' : '') + '">' + (res.sent ? '✓ Мұғалімге жіберілді' : 'Мұғалімге жіберілуде…') + '</span></p>' +
      '<a class="btn" href="#" style="margin-top:10px">Басқа тесттер</a></div>' +
      '<h2 style="margin-top:20px">Қателермен жұмыс</h2>' +
      order.map(function (qi, n) {
        var q = t.qs[qi], a = ans[qi] || [], c = key[qi] || [], ok = same(a, c);
        return '<div class="card"><p><span class="tag ' + (ok ? 'ok' : 'bad') + '">' + (n + 1) + ' · ' + (ok ? 'Дұрыс' : a.length ? 'Қате' : 'Жауап жоқ') + '</span></p><div class="q">' + esc(q.q) + '</div>' +
          q.o.map(function (o, i) {
            var good = c.indexOf(i) >= 0, mine = a.indexOf(i) >= 0;
            return '<div class="opt' + (q.m ? ' multi' : '') + (good ? ' good' : mine ? ' wrong' : '') + '" style="cursor:default"><span class="l">' + L[i] + '</span><span>' + esc(o) + (good ? ' ✓' : mine ? ' ✗' : '') + '</span></div>';
          }).join("") + '</div>';
      }).join("");
  }

  /* ---------------- кабинет: кіру ---------------- */
  function loginPage() {
    app.innerHTML = '<a href="#" class="muted">‹ Басты бет</a><h1>🔐 Кабинетке кіру</h1>' +
      '<div class="card"><p class="muted">Тест жүктеу және оқушылардың нәтижесін көру үшін.</p>' +
      '<label for="em">Email</label><input id="em" type="email" autocomplete="username" placeholder="name@gmail.com" value="' + esc(load("email") || "") + '">' +
      '<label for="pw">Құпия сөз</label><input id="pw" type="password" autocomplete="current-password" placeholder="кемінде 6 таңба">' +
      '<p class="err" id="er"></p><button class="btn" id="in">Кіру</button>' +
      '<div class="row" style="margin-top:10px"><button class="btn ghost" id="reg">Бірінші рет — тіркелу</button><button class="btn ghost" id="fg">Құпия сөзді ұмыттым</button></div></div>';
    function busy(b, on, txt) { b.disabled = on; if (txt) b.textContent = txt; }
    function vals() { var e = $("#em").value.trim(); save("email", e); return { e: e, p: $("#pw").value }; }
    $("#in").onclick = function () {
      var v = vals(), b = this; $("#er").textContent = ""; busy(b, true, "Кіруде…");
      DB.login(v.e, v.p).catch(function (e) { $("#er").textContent = e.message; busy(b, false, "Кіру"); });
    };
    $("#pw").onkeydown = function (e) { if (e.key === "Enter") $("#in").click(); };
    $("#reg").onclick = function () {
      var v = vals(), b = this; $("#er").textContent = "";
      if (v.p.length < 6) { $("#er").textContent = "Құпия сөз кемінде 6 таңба болуы керек."; return; }
      busy(b, true, "Тіркелуде…");
      DB.register(v.e, v.p).catch(function (e) { $("#er").textContent = e.message; busy(b, false, "Бірінші рет — тіркелу"); });
    };
    $("#fg").onclick = function () {
      var v = vals(); if (!v.e) { $("#er").textContent = "Алдымен email-ді жазыңыз."; return; }
      DB.reset(v.e).then(function () { toast("Құпия сөзді өзгерту сілтемесі поштаңызға жіберілді"); }, function (e) { $("#er").textContent = e.message; });
    };
  }
  function notAdmin() {
    var out = '<button class="btn ghost" id="out" style="margin-top:10px">Шығу</button>';
    if (!USER.verified) {
      app.innerHTML = '<div class="card"><h2>📧 Email-ді растаңыз</h2><p><b>' + esc(USER.email) + '</b> поштасына хат жіберілді. Хаттағы сілтемені басыңыз (хат «Спам» бумасына түсуі мүмкін), сосын төмендегі батырманы басыңыз.</p>' +
        '<button class="btn" id="chk">Растадым ✓</button><button class="btn sec" id="rs" style="margin-top:10px">Хатты қайта жіберу</button>' + out + '</div>';
      $("#chk").onclick = function () { DB.recheck().then(function (u) { USER = u; if (u && !u.verified) toast("Әлі расталмаған — хаттағы сілтемені басыңыз"); route(); }, function (e) { toast(e.message); }); };
      $("#rs").onclick = function () { DB.resendVerify().then(function () { toast("Хат қайта жіберілді"); }, function (e) { toast(e.message); }); };
    } else {
      app.innerHTML = '<div class="card"><h2>Кабинетке рұқсат жоқ</h2><p class="muted">' + esc(USER.email) + ' — кабинетке рұқсат етілген email емес. Әкімші бұл email-ді тізімге қосуы керек.</p>' + out + '<a class="btn ghost" href="#" style="margin-top:10px">Басты бет</a></div>';
    }
    $("#out").onclick = function () { DB.logout(); };
  }

  /* ---------------- кабинет: басты бет ---------------- */
  var CACHE = null;   // { weeks, tests, results }
  function data(fresh) {
    if (CACHE && !fresh) return Promise.resolve(CACHE);
    return Promise.all([DB.weeks(), DB.tests(true), DB.results(), DB.roster()]).then(function (r) {
      CACHE = { weeks: r[0].sort(byOrder), tests: r[1].sort(byOrder), results: r[2], roster: r[3] }; return CACHE;
    });
  }
  function adminHome() {
    loading();
    data(true).then(function (D) {
      var cnt = {}; D.results.forEach(function (r) { cnt[r.test] = (cnt[r.test] || 0) + 1; });
      var weeks = D.weeks.slice().reverse();
      app.innerHTML = '<div class="top"><a href="#" class="muted">‹ Оқушы беті</a><a href="#" class="muted" id="out">Шығу</a></div><h1>👩‍🏫 Кабинет</h1><p class="muted">' + esc(USER.email) + '</p>' +
        '<div class="card"><h2>🔔 Соңғы нәтижелер</h2>' + (D.results.length ? D.results.slice(0, 8).map(function (r) {
          r = Object.assign({}, r, regrade(D.tests.filter(function (t) { return t.id === r.test; })[0], r));
          return '<div class="feed"><span><b>' + esc(r.name) + '</b> <span class="muted">' + esc(r.cls) + ' · ' + esc(r.title) + '</span></span><span><b>' + r.got + '/' + r.total + '</b> <span class="muted">' + fmtDate(r.at) + '</span></span></div>';
        }).join("") : '<p class="muted">Әзірге ешкім тапсырмады.</p>') + '</div>' +
        '<a class="btn sec" href="#admin/students" style="margin-bottom:10px">👥 Оқушылар тізімі (' + D.roster.length + ')</a>' +
        (USER.editor ? '<button class="btn" id="addw">＋ Жаңа апта</button>' : '<p class="muted">👀 Бақылаушы: нәтижелерді көресіз, тесттерді редактор жүктейді.</p>') +
        weeks.map(function (w, i) {
          var list = D.tests.filter(function (t) { return t.week === w.id; });
          return '<details class="card week"' + (i === 0 ? ' open' : '') + '><summary><span>' + esc(w.title) + '</span><span class="arrow">›</span></summary>' +
            list.map(function (t) {
              return '<div class="item" style="cursor:default"><div><b>' + esc(t.title) + (t.open ? '' : ' <span class="tag bad">жабық</span>') + '</b>' +
                '<span class="muted">' + t.n + ' сұрақ' + (t.min ? ' · ' + t.min + ' мин' : '') + ' · тапсырған: <b>' + (cnt[t.id] || 0) + '</b></span><br>' +
                '<a class="btn sec mini" href="#admin/res/' + t.id + '">Нәтижелер</a>' +
                (USER.editor ? '<a class="btn ghost mini" href="#admin/edit/' + t.id + '">Өзгерту</a><button class="btn ghost mini" data-tog="' + t.id + '">' + (t.open ? 'Жабу' : 'Ашу') + '</button>' : '') +
                '<button class="btn ghost mini" data-link="' + t.id + '">Сілтеме</button></div></div>';
            }).join("") +
            (USER.editor ? '<a class="btn mini" href="#admin/new/' + w.id + '">＋ Тест қосу</a>' : '') + (list.length ? '<a class="btn sec mini" href="#admin/week/' + w.id + '">📊 Апта журналы</a>' : '') +
            (USER.editor ? '<button class="btn ghost mini" data-ren="' + w.id + '">Атауын өзгерту</button>' + (list.length ? '' : '<button class="btn ghost mini" data-delw="' + w.id + '">Өшіру</button>') : '') +
            '</details>';
        }).join("") + (weeks.length ? '' : '<p class="muted center">' + (USER.editor ? 'Алдымен апта қосыңыз.' : 'Әзірге апта жоқ.') + '</p>');
      $("#out").onclick = function (e) { e.preventDefault(); DB.logout().then(function () { location.hash = ""; }); };
      if ($("#addw")) $("#addw").onclick = function () {
        var title = prompt("Апта атауы:", (D.weeks.length + 1) + "-апта"); if (!title || !title.trim()) return;
        var order = D.weeks.reduce(function (m, w) { return Math.max(m, w.order || 0); }, 0) + 1;
        DB.saveWeek({ title: title.trim(), order: order, at: Date.now() }).then(adminHome, function (e) { toast(e.message); });
      };
      $$("[data-ren]").forEach(function (b) { b.onclick = function () {
        var w = D.weeks.filter(function (x) { return x.id === b.dataset.ren; })[0], title = prompt("Апта атауы:", w.title);
        if (title && title.trim()) DB.saveWeek(Object.assign({}, w, { title: title.trim() })).then(adminHome, function (e) { toast(e.message); });
      }; });
      $$("[data-delw]").forEach(function (b) { b.onclick = function () { if (confirm("Бос аптаны өшіресіз бе?")) DB.delWeek(b.dataset.delw).then(adminHome, function (e) { toast(e.message); }); }; });
      $$("[data-tog]").forEach(function (b) { b.onclick = function () {
        var t = D.tests.filter(function (x) { return x.id === b.dataset.tog; })[0];
        DB.saveTest(Object.assign({}, t, { open: !t.open })).then(adminHome, function (e) { toast(e.message); });
      }; });
      $$("[data-link]").forEach(function (b) { b.onclick = function () {
        var url = location.href.split("#")[0] + "#t/" + b.dataset.link;
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast("Сілтеме көшірілді"); }, function () { prompt("Сілтеме:", url); }); else prompt("Сілтеме:", url);
      }; });
    }, fail);
  }

  /* ---------------- мұғалім: тест жүктеу / өзгерту ---------------- */
  var SAMPLE = "1. Фотосинтез жүретін органоид:\nA) Ядро\nB) Вакуоль\n*C) Хлоропласт\nD) Митохондрия\n\n2. Өсімдік жасушасына тән (бірнеше жауап):\n*A) Жасуша қабырғасы\n*B) Хлоропласт\nC) Центриоль";
  function toText(t) {
    var key = decKey(t.k);
    return t.qs.map(function (q, i) { return (i + 1) + ". " + q.q + "\n" + q.o.map(function (o, j) { return (key[i].indexOf(j) >= 0 ? "*" : "") + L[j] + ") " + o; }).join("\n"); }).join("\n\n");
  }
  function editTest(id, weekId) {
    loading();
    data(false).then(function (D) {
      var t = id ? D.tests.filter(function (x) { return x.id === id; })[0] : null;
      if (id && !t) { location.hash = "#admin"; return; }
      var wk = t ? t.week : weekId, w = D.weeks.filter(function (x) { return x.id === wk; })[0];
      app.innerHTML = '<a href="#admin" class="muted">‹ Кабинет</a><h1>' + (t ? 'Тестті өзгерту' : 'Жаңа тест') + '</h1>' +
        '<div class="card"><label for="wk">Апта</label><select id="wk">' + D.weeks.slice().reverse().map(function (x) { return '<option value="' + x.id + '"' + (x.id === wk ? ' selected' : '') + '>' + esc(x.title) + '</option>'; }).join("") + '</select>' +
        '<label for="tt">Тест атауы</label><input id="tt" placeholder="Мысалы: Жасуша құрылысы" value="' + esc(t ? t.title : "") + '">' +
        '<div class="row"><div><label for="mn">Уақыт (минут)</label><input id="mn" type="number" min="0" inputmode="numeric" placeholder="шексіз" value="' + (t && t.min ? t.min : "") + '"></div>' +
        '<div><label for="sh">Сұрақ реті</label><select id="sh"><option value="0">Өзгермейді</option><option value="1"' + (t && t.shuffle ? ' selected' : '') + '>Араластырылады</option></select></div></div></div>' +
        '<div class="card"><h2>Сұрақтар</h2><p class="muted">Word файлын жүктеңіз (дұрыс жауап — <b>қалың қаріппен</b>) немесе мәтінді осында қойыңыз: әр сұрақ нөмірмен, нұсқалар <b>A) B) C)</b>, дұрыс жауаптың алдына <b>*</b>. Бірнеше дұрыс жауап болса — бәріне *.</p>' +
        '<label class="btn sec" style="margin:8px 0">📄 Word (.docx) файлынан жүктеу<input type="file" id="fl" accept=".docx" hidden></label>' +
        '<details><summary>Үлгі</summary><pre>' + esc(SAMPLE) + '</pre></details>' +
        '<textarea id="src" style="margin-top:10px" placeholder="1. Сұрақ\nA) …\n*B) дұрыс жауап\nC) …">' + esc(t ? toText(t) : (load("draft_" + (weekId || "")) || "")) + '</textarea>' +
        '<div id="chk" style="margin-top:8px"></div></div>' +
        '<div id="pv"></div>' +
        '<button class="btn" id="sv">' + (t ? 'Сақтау' : 'Тестті жариялау') + '</button>' +
        (t ? '<button class="btn ghost" id="del" style="margin-top:10px">Тестті өшіру</button>' : '') +
        (t && D.results.some(function (r) { return r.test === t.id; }) ? '<p class="muted center">⚠️ Бұл тестті оқушылар тапсырған. Сұрақтарды өзгертсеңіз, ескі нәтижелер жаңа кілтпен қайта есептеледі.</p>' : '');
      if (!w && !t && D.weeks.length) wk = $("#wk").value;
      var src = $("#src"), parsed = null;
      function check() {
        if (!t) save("draft_" + (weekId || ""), src.value);
        if (!src.value.trim()) { $("#chk").innerHTML = ""; $("#pv").innerHTML = ""; parsed = null; return; }
        parsed = parse(src.value);
        $("#chk").innerHTML = parsed.errors.length ? '<div class="err">⚠️ ' + parsed.errors.map(esc).join("\n⚠️ ") + '</div>'
          : '<span class="tag ok">✓ ' + parsed.qs.length + ' сұрақ, қате жоқ</span>';
        $("#pv").innerHTML = '<details class="card"><summary>Оқушы қалай көреді (тексеру)</summary>' + parsed.qs.map(function (q, i) {
          return '<div style="margin-top:14px"><div class="q">' + (i + 1) + '. ' + esc(q.q) + '</div>' + q.o.map(function (o, j) {
            return '<div class="opt' + (q.c.length > 1 ? ' multi' : '') + (q.c.indexOf(j) >= 0 ? ' good' : '') + '" style="cursor:default;padding:8px 12px"><span class="l">' + L[j] + '</span><span>' + esc(o) + '</span></div>';
          }).join("") + '</div>';
        }).join("") + '</details>';
      }
      src.oninput = check; check();
      $("#fl").onchange = function () {
        var f = this.files[0]; if (!f) return;
        toast("Файл оқылуда…");
        docxToText(f).then(function (txt) {
          src.value = txt; check();
          if (!$("#tt").value.trim()) $("#tt").value = f.name.replace(/\.docx$/i, "");
          toast(parsed && !parsed.errors.length ? "Файл оқылды ✓" : "Файл оқылды — ескертулерді тексеріңіз");
        }, function (e) { toast(e.message); });
      };
      $("#sv").onclick = function () {
        var title = $("#tt").value.trim(), week = $("#wk").value;
        if (!week) { toast("Алдымен апта қосыңыз"); return; }
        if (!title) { toast("Тест атауын жазыңыз"); $("#tt").focus(); return; }
        if (!parsed || parsed.errors.length) { toast("Сұрақтардағы ескертулерді түзетіңіз"); return; }
        var doc = { week: week, title: title, min: Math.max(0, parseInt($("#mn").value, 10) || 0), shuffle: $("#sh").value === "1",
          open: t ? t.open : true, n: parsed.qs.length, k: encKey(parsed.qs.map(function (q) { return q.c; })),
          qs: parsed.qs.map(function (q) { return { q: q.q, o: q.o, m: q.c.length > 1 }; }),
          order: t ? t.order || 0 : Date.now(), at: t ? t.at : Date.now() };
        if (t) doc.id = t.id;
        var b = this; b.disabled = true; b.textContent = "Сақталуда…";
        DB.saveTest(doc).then(function (newId) {
          if (!t) drop("draft_" + (weekId || ""));
          CACHE = null; toast(t ? "Сақталды ✓" : "Тест жарияланды ✓");
          location.hash = "#admin";
          if (!t) setTimeout(function () { var url = location.href.split("#")[0] + "#t/" + newId; if (navigator.clipboard) navigator.clipboard.writeText(url).catch(function () {}); }, 100);
        }, function (e) { toast(e.message); b.disabled = false; b.textContent = "Сақтау"; });
      };
      if ($("#del")) $("#del").onclick = function () {
        if (!confirm("«" + t.title + "» тестін өшіресіз бе? Оқушылардың нәтижелері қалады.")) return;
        DB.delTest(t.id).then(function () { CACHE = null; location.hash = "#admin"; }, function (e) { toast(e.message); });
      };
    }, fail);
  }

  /* ---------------- мұғалім: нәтижелер ---------------- */
  function regrade(t, r) { return t && t.k ? grade(t, ansArr(r.ans)) : { got: r.got, total: r.total }; }  // мұғалім кілтпен қайта есептейді
  function csv(rows, name) {
    var s = "﻿" + rows.map(function (r) { return r.map(function (c) { c = String(c == null ? "" : c); return /[;"\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(";"); }).join("\r\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([s], { type: "text/csv;charset=utf-8" })); a.download = name + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
  }
  function personKey(r) { return (r.name || "").toLowerCase().replace(/\s+/g, " ").trim() + "|" + (r.cls || "").toUpperCase().replace(/\s+/g, ""); }
  // Нәтиже қай оқушыға тиесілі (тізімнен таңдаса — sid, әйтпесе аты-жөні + сынып)
  function rosterIndex(roster) { var R = { byId: {}, byKey: {} }; roster.forEach(function (x) { R.byId[x.id] = x; R.byKey[personKey(x)] = x; }); return R; }
  function who(r, R) { return (r.sid && R.byId[r.sid]) || R.byKey[personKey(r)] || null; }
  function testUrl(id) { return location.href.split("#")[0] + "#t/" + id; }
  function sortPeople(a, b) { return (a.cls || "").localeCompare(b.cls || "", "kk", { numeric: true }) || (a.name || "").localeCompare(b.name || "", "kk"); }

  /* ---------------- кабинет: оқушылар тізімі ---------------- */
  // Әр жол: «Тегі Аты; 11 А; 8 707 123 45 67» (Excel-ден көшірсе — Tab арқылы да болады)
  function parseRoster(text, old) {
    var R = rosterIndex(old || []), list = [], errors = [], seen = {};
    String(text).replace(/\r/g, "").split("\n").forEach(function (raw, n) {
      var line = raw.replace(/ /g, " ").trim(); if (!line) return;
      var p = line.split(/\s*[;\t]\s*/), name, cls, ph;
      if (p.length >= 2) { name = p[0]; cls = p[1]; ph = p[2] || ""; }
      else {
        var m = line.match(/^(.+?)\s+(\d{1,2}\s*[^\s\d,]?)\s*,?\s*(\+?[\d\s()-]{10,})?$/);
        if (!m) { errors.push((n + 1) + "-жол: «Аты-жөні; Сынып; Телефон» түрінде жазыңыз."); return; }
        name = m[1]; cls = m[2]; ph = m[3] || "";
      }
      name = name.replace(/\s+/g, " ").replace(/,$/, "").trim(); cls = normCls(cls);
      var d = normPhone(ph);
      if (name.length < 3) { errors.push((n + 1) + "-жол: аты-жөні жоқ."); return; }
      if (!cls) { errors.push((n + 1) + "-жол: сыныбы жоқ."); return; }
      if (ph.trim() && !/^7\d{10}$/.test(d)) { errors.push((n + 1) + "-жол: телефон дұрыс емес (" + ph.trim() + ")."); d = ""; }
      var x = { name: name, cls: cls, ph: d }, k = personKey(x);
      if (seen[k]) { errors.push((n + 1) + "-жол: " + name + " (" + cls + ") екі рет жазылған."); return; }
      seen[k] = 1;
      var prev = R.byKey[k];
      x.id = prev ? prev.id : Math.random().toString(36).slice(2, 10);
      list.push(x);
    });
    return { list: list, errors: errors };
  }
  function rosterText(list) { return list.slice().sort(sortPeople).map(function (x) { return x.name + "; " + x.cls + "; " + (x.ph ? "+" + x.ph : ""); }).join("\n"); }
  function studentsPage() {
    loading();
    data(true).then(function (D) {
      var groups = {}; D.roster.forEach(function (x) { (groups[x.cls] = groups[x.cls] || []).push(x); });
      app.innerHTML = '<a href="#admin" class="muted">‹ Кабинет</a><h1>👥 Оқушылар тізімі</h1>' +
        '<div class="card"><p class="muted">Әр жолға бір оқушы: <b>Аты-жөні; Сынып; Телефон</b>. Excel-ден үш бағанды көшіріп қоюға да болады. ' +
        'Оқушы тест бастарда өз атын осы тізімнен таңдайды — сонда кім тапсырмағаны дәл көрінеді.</p>' +
        '<pre>Сәрсенова Айгерім; 11 А; 8 707 123 45 67\nӘлиев Нұрсұлтан; 11 Б; 87011234567</pre>' +
        '<textarea id="ros" style="margin-top:10px;min-height:240px" placeholder="Аты-жөні; Сынып; Телефон">' + esc(rosterText(D.roster)) + '</textarea>' +
        '<div id="rchk" style="margin-top:8px"></div><button class="btn" id="rsv" style="margin-top:10px">Сақтау</button></div>' +
        Object.keys(groups).sort(function (a, b) { return a.localeCompare(b, "kk", { numeric: true }); }).map(function (c) {
          return '<div class="card"><h2>' + esc(c) + ' <span class="tag">' + groups[c].length + '</span></h2>' + groups[c].sort(sortPeople).map(function (x) {
            return '<div class="feed"><span>' + esc(x.name) + '</span>' + (x.ph ? '<a class="btn sec mini" target="_blank" rel="noopener" href="' + waLink(x.ph, "Сәлеметсіз бе, " + x.name + "!") + '">💬 +' + esc(x.ph) + '</a>' : '<span class="muted">нөмір жоқ</span>') + '</div>';
          }).join("") + '</div>';
        }).join("");
      var parsed = null;
      function check() {
        parsed = parseRoster($("#ros").value, D.roster);
        var noPh = parsed.list.filter(function (x) { return !x.ph; }).length;
        $("#rchk").innerHTML = (parsed.errors.length ? '<div class="err">⚠️ ' + parsed.errors.map(esc).join("\n⚠️ ") + '</div>' : '') +
          '<span class="tag ' + (parsed.errors.length ? 'bad' : 'ok') + '">' + parsed.list.length + ' оқушы' + (noPh ? ' · ' + noPh + ' нөмірсіз' : '') + '</span>';
      }
      $("#ros").oninput = check; check();
      $("#rsv").onclick = function () {
        if (parsed.errors.length && !confirm("Ескертулері бар жолдар сақталмайды. Сонда да сақтайсыз ба?")) return;
        var b = this; b.disabled = true; b.textContent = "Сақталуда…";
        DB.saveRoster(parsed.list).then(function () { CACHE = null; toast("Сақталды ✓"); studentsPage(); }, function (e) { toast(e.message); b.disabled = false; b.textContent = "Сақтау"; });
      };
    }, fail);
  }

  function testResults(id) {
    loading();
    data(true).then(function (D) {
      var t = D.tests.filter(function (x) { return x.id === id; })[0];
      var R = rosterIndex(D.roster);
      var rs = D.results.filter(function (r) { return r.test === id; }).map(function (r) {
        var st = who(r, R); return Object.assign({}, r, regrade(t, r), { ph: r.ph || (st && st.ph) || "", sid: st ? st.id : "" });
      });
      var classes = rs.map(function (r) { return r.cls; }).concat(D.roster.map(function (x) { return x.cls; })).filter(function (c, i, a) { return c && a.indexOf(c) === i; }).sort();
      var title = t ? t.title : (rs[0] && rs[0].title) || "Тест";
      var filter = "";
      function draw() {
        var list = rs.filter(function (r) { return !filter || r.cls === filter; }).sort(sortPeople);
        var seen = {}; list.forEach(function (r) { var k = personKey(r); seen[k] = (seen[k] || 0) + 1; });
        var avg = list.length ? Math.round(list.reduce(function (s, r) { return s + r.got / r.total; }, 0) / list.length * 100) : 0;
        var perQ = t ? decKey(t.k).map(function (c, i) { var ok = list.filter(function (r) { return same(ansArr(r.ans)[i], c); }).length; return list.length ? Math.round(ok / list.length * 100) : 0; }) : [];
        $("#body").innerHTML = '<p>Тапсырған: <b>' + list.length + '</b> · Орташа: <b>' + avg + '%</b></p>' +
          (list.length ? '<div class="scroll"><table class="tbl"><tr><th>#</th><th>Аты-жөні</th><th>Сынып</th><th>Балл</th><th>%</th><th>Уақыт</th><th>Күні</th><th></th></tr>' +
          list.map(function (r, i) {
            var pct = Math.round(r.got / r.total * 100);
            return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.name) + (seen[personKey(r)] > 1 ? ' <span class="tag bad" title="Бірнеше рет тапсырған">×' + seen[personKey(r)] + '</span>' : '') + (r.ph ? '<br><a class="btn sec mini" target="_blank" rel="noopener" title="+' + esc(r.ph) + '" href="' + waLink(r.ph, "Сәлеметсіз бе, " + r.name + "! «" + title + "» тестінің нәтижесі: " + r.got + "/" + r.total + " (" + pct + "%).") + '">💬 WhatsApp</a>' : '') + '</td><td>' + esc(r.cls) + '</td>' +
              '<td><b>' + r.got + '/' + r.total + '</b></td><td><span class="tag ' + (pct >= 50 ? 'ok' : 'bad') + '">' + pct + '%</span></td><td>' + fmtSec(r.sec || 0) + '</td><td>' + fmtDate(r.at) + '</td>' +
              '<td>' + (USER.editor ? '<button class="btn ghost mini" data-del="' + r.id + '" title="Өшіру">✕</button>' : '') + '</td></tr>';
          }).join("") + '</table></div>' : '<p class="muted">Әзірге ешкім тапсырмады.</p>') +
          (perQ.length && list.length ? '<h2 style="margin-top:20px">Сұрақтар бойынша (дұрыс жауап берген %)</h2><div class="dots">' + perQ.map(function (p, i) {
            return '<button class="' + (p >= 70 ? 'g' : p < 40 ? 'b' : 'done') + '" title="' + (i + 1) + '-сұрақ: ' + p + '%" style="width:auto;padding:0 8px">' + (i + 1) + ': ' + p + '%</button>';
          }).join("") + '</div><p class="muted">Қызыл — көп оқушы қате жауап берген сұрақтар.</p>' : '');
        // Тапсырмағандар — тізімдегі, бірақ нәтижесі жоқ оқушылар
        var doneIds = {}; rs.forEach(function (r) { if (r.sid) doneIds[r.sid] = 1; });
        var miss = D.roster.filter(function (x) { return !doneIds[x.id] && (!filter || x.cls === filter); }).sort(sortPeople);
        function remMsg(x) { return "Сәлеметсіз бе, " + x.name + "! «" + title + "» тестін әлі тапсырмадыңыз. Мына сілтеме арқылы тапсырыңыз:\n" + testUrl(id); }
        function sentAt(x) { return load("rem_" + id + "_" + x.id); }
        var queue = miss.filter(function (x) { return x.ph && !sentAt(x); });
        $("#miss").innerHTML = !D.roster.length ? '<h2>⏰ Тапсырмағандар</h2><p class="muted">Тапсырмағандарды көру үшін <a href="#admin/students">оқушылар тізімін</a> толтырыңыз.</p>' :
          '<h2>⏰ Тапсырмағандар: ' + miss.length + '</h2>' + (miss.length ? (queue.length ? '<button class="btn" id="nextRem">💬 Кезекпен еске салу (' + queue.length + ' оқушы қалды)</button><p class="muted">Әр басқан сайын келесі оқушыға WhatsApp-та дайын хабарлама ашылады — «Жіберу» басып, осы бетке қайта оралыңыз.</p>' : '') +
          miss.map(function (x) {
            var at = sentAt(x);
            return '<div class="feed"><span><b>' + esc(x.name) + '</b> <span class="muted">' + esc(x.cls) + '</span>' + (at ? ' <span class="tag ok">✓ ' + fmtDate(at) + '</span>' : '') + '</span>' +
              (x.ph ? '<a class="btn sec mini" data-rem="' + x.id + '" target="_blank" rel="noopener" href="' + waLink(x.ph, remMsg(x)) + '">💬</a>' : '<span class="muted">нөмір жоқ</span>') + '</div>';
          }).join("") : '<p class="muted">Бәрі тапсырды 🎉</p>');
        function mark(x) { save("rem_" + id + "_" + x.id, Date.now()); }
        $$("[data-rem]").forEach(function (a) { a.onclick = function () { mark(R.byId[a.dataset.rem]); setTimeout(draw, 300); }; });
        if ($("#nextRem")) $("#nextRem").onclick = function () { var x = queue[0]; window.open(waLink(x.ph, remMsg(x)), "_blank"); mark(x); setTimeout(draw, 300); };
        $$("[data-del]").forEach(function (b) { b.onclick = function () {
          if (!confirm("Бұл нәтижені өшіресіз бе?")) return;
          DB.delResult(b.dataset.del).then(function () { rs = rs.filter(function (r) { return r.id !== b.dataset.del; }); CACHE = null; draw(); }, function (e) { toast(e.message); });
        }; });
      }
      app.innerHTML = '<a href="#admin" class="muted">‹ Кабинет</a><h1>' + esc(title) + '</h1>' +
        '<div class="card">' + (classes.length > 1 ? '<select id="cf"><option value="">Барлық сынып</option>' + classes.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join("") + '</select>' : '') +
        '<div id="body"></div><div class="row" style="margin-top:12px"><button class="btn sec" id="xl">⬇️ Excel</button><button class="btn ghost" id="rf">↻ Жаңарту</button></div></div>' +
        '<div class="card" id="miss"></div>';
      if ($("#cf")) $("#cf").onchange = function () { filter = this.value; draw(); };
      $("#rf").onclick = function () { testResults(id); };
      $("#xl").onclick = function () {
        var list = rs.filter(function (r) { return !filter || r.cls === filter; }).sort(sortPeople);
        csv([["Аты-жөні", "Сынып", "Телефон", "Балл", "Барлығы", "%", "Уақыт (мин)", "Күні", "Жауаптары"]].concat(list.map(function (r) {
          return [r.name, r.cls, r.ph ? "+" + r.ph : "", r.got, r.total, Math.round(r.got / r.total * 100), Math.round((r.sec || 0) / 6) / 10, fmtDate(r.at), r.ans];
        })), title + (filter ? " " + filter : ""));
      };
      draw();
    }, fail);
  }

  // Апта журналы: жолдар — оқушылар, бағандар — аптаның тесттері
  function weekJournal(wid) {
    loading();
    data(true).then(function (D) {
      var w = D.weeks.filter(function (x) { return x.id === wid; })[0];
      var tests = D.tests.filter(function (t) { return t.week === wid; });
      var byId = {}; tests.forEach(function (t) { byId[t.id] = t; });
      var R = rosterIndex(D.roster), people = {};
      D.roster.forEach(function (x) { people["s:" + x.id] = { name: x.name, cls: x.cls, ph: x.ph, s: {} }; });
      D.results.filter(function (r) { return byId[r.test]; }).slice().reverse().forEach(function (r) {   // ескісінен жаңасына: бірінші тапсырғаны қалады
        var st = who(r, R), k = st ? "s:" + st.id : personKey(r); people[k] = people[k] || { name: r.name, cls: r.cls, s: {} };
        if (r.ph && !people[k].ph) people[k].ph = r.ph;
        if (!people[k].s[r.test]) people[k].s[r.test] = regrade(byId[r.test], r);
      });
      var rows = Object.keys(people).map(function (k) { return people[k]; }).sort(sortPeople);
      app.innerHTML = '<a href="#admin" class="muted">‹ Кабинет</a><h1>📊 ' + esc(w ? w.title : "Апта") + '</h1>' +
        '<div class="card"><p class="muted">Әр оқушының бірінші тапсырған нәтижесі. Бос ұяшық — тапсырмаған.</p>' +
        (rows.length ? '<div class="scroll"><table class="tbl"><tr><th>Аты-жөні</th><th>Сынып</th>' + tests.map(function (t) { return '<th>' + esc(t.title) + '</th>'; }).join("") + '<th>Жиыны</th></tr>' +
          rows.map(function (p) {
            var got = 0, tot = 0;
            return '<tr><td>' + (p.ph ? '<a target="_blank" rel="noopener" href="' + waLink(p.ph, "Сәлеметсіз бе, " + p.name + "!") + '">' + esc(p.name) + ' 💬</a>' : esc(p.name)) + '</td><td>' + esc(p.cls) + '</td>' + tests.map(function (t) {
              var s = p.s[t.id]; if (!s) return '<td class="muted">—</td>';
              got += s.got; tot += s.total; return '<td><b>' + s.got + '</b>/' + s.total + '</td>';
            }).join("") + '<td><b>' + got + '</b>' + (tot ? ' (' + Math.round(got / tot * 100) + '%)' : '') + '</td></tr>';
          }).join("") + '</table></div>' : '<p class="muted">Әзірге ешкім тапсырмады.</p>') +
        '<button class="btn sec" id="xl" style="margin-top:12px">⬇️ Excel</button></div>';
      $("#xl").onclick = function () {
        csv([["Аты-жөні", "Сынып", "Телефон"].concat(tests.map(function (t) { return t.title; }), ["Жиыны", "%"])].concat(rows.map(function (p) {
          var got = 0, tot = 0, cells = tests.map(function (t) { var s = p.s[t.id]; if (!s) return ""; got += s.got; tot += s.total; return s.got; });
          return [p.name, p.cls, p.ph ? "+" + p.ph : ""].concat(cells, [got, tot ? Math.round(got / tot * 100) : ""]);
        })), w ? w.title : "Апта");
      };
    }, fail);
  }
})();
