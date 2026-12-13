/* BioҰБТ — бір беттік қосымша (SPA). Деректер браузердің localStorage-інде сақталады. */
(function () {
  "use strict";

  // Сұрақтар: жалпы қор + сынама папкаларындағы тесттер (js/tests/*.js)
  const FOLDERS = window.TEST_FOLDERS || [];
  const TESTS = [].concat(...FOLDERS.map(f => f.tests.map(t => Object.assign({ folder: f }, t))));
  // «Тараулық тест» бөлімінің аталған тесттері (мыс. «Ботаника тарауы бойынша тест-1»)
  const CHAPTERS = window.CHAPTER_TESTS || [];
  const CH_TESTS = [].concat(...CHAPTERS.map(c => c.tests.map(t => Object.assign({ chapter: c }, t))));
  const Q = window.QUESTIONS.concat(...TESTS.map(t => t.questions), ...CH_TESTS.map(t => t.questions));
  const MODULES = window.MODULES;
  const QBY = Object.fromEntries(Q.map(q => [q.id, q]));
  const CFG = window.CONFIG, SITE = CFG.siteName, AUTHOR = CFG.author || {};
  const MOCK_SIZE = CFG.test.mockSize, MOCK_OPTS = CFG.test.mockMinuteOptions, EXPRESS_SIZE = CFG.test.expressSize;
  const PREMIUM = !!CFG.premium.enabled, PLANS = CFG.premium.plans || [];
  const UBT_END = new Date(CFG.premium.ubtEnd + "T23:59:59").getTime();
  const hasPremium = u => !PREMIUM || u.role === "teacher" || (u.premiumUntil || 0) > Date.now();
  const planUntil = (pl, from) => pl.untilUbt ? UBT_END : Math.max(from || 0, Date.now()) + pl.days * 864e5;
  const fmtPrice = n => n.toLocaleString("ru-RU").replace(/,/g, " ") + " ₸";
  const CLOUD = !!(CFG.firebase && CFG.firebase.apiKey && CFG.firebase.enabled !== false); // Firebase қосылған ба
  const GRADS = ["linear-gradient(135deg,#7C3AED,#EC4899)", "linear-gradient(135deg,#3B82F6,#22D3EE)", "linear-gradient(135deg,#EC4899,#F59E0B)", "linear-gradient(135deg,#10B981,#3B82F6)"];
  const DB_KEY = "bioubt_db_v1", SESSION_KEY = "bioubt_session", THEME_KEY = "bioubt_theme", DEMO_KEY = "bioubt_demo";
  const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const DAYS = ["Жс", "Дс", "Сс", "Ср", "Бс", "Жм", "Сн"];
  const MONTH_NAMES = ["Қаңтар", "Ақпан", "Наурыз", "Сәуір", "Мамыр", "Маусым", "Шілде", "Тамыз", "Қыркүйек", "Қазан", "Қараша", "Желтоқсан"];
  const fmtDate = t => { const d = new Date(t); return String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + "." + d.getFullYear(); };
  const MONTHS = CFG.months;
  const CHEERS = ["Бүгін де бір қадам алға!", "50/50 — жақын арада!", "Әр қате — жаңа білім", "Сен міндетті түрде жетесің!", "Бүгінгі мақсат: 1 тест"];

  const app = document.getElementById("app");
  const modalRoot = document.getElementById("modal-root");
  const toastRoot = document.getElementById("toast-root");

  /* ================= Storage ================= */
  const store = {
    get(k, fallback) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  let db = store.get(DB_KEY, { users: {} });
  const saveDb = () => store.set(DB_KEY, db);

  function getSessionId() {
    try { return localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY); } catch (e) { return memSession; }
  }
  let memSession = null;
  function setSession(id, remember) {
    memSession = id;
    try {
      localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(SESSION_KEY);
      (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, id);
    } catch (e) { /* ignore */ }
  }
  let cloudUser = null;
  function currentUser() {
    if (CLOUD) return cloudUser;
    const id = getSessionId() || memSession; return id && db.users[id] ? db.users[id] : null;
  }
  function saveUser(u) { if (CLOUD) return window.Cloud.save(u); db.users[u.id] = u; saveDb(); }
  function fillUser(u) { return Object.assign(newUser(u.id, {}), u); }

  function newUser(id, data) {
    return Object.assign({
      id, name: "", phone: "", email: "", pass: "", target: 45, city: "", school: "", month: MONTHS[2],
      xp: 0, premiumUntil: 0, mocks: 0, history: [], solved: {}, mistakes: {}, fixed: 0, activity: {},
      modulesTried: {}, badges: [], notifications: [], created: Date.now()
    }, data);
  }

  // Демо-хэш: нақты жобада құпия сөзді серверде bcrypt/argon2 арқылы сақтау керек.
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return "h" + h.toString(36); }

  /* ================= Helpers ================= */
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const dayKey = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const fmtNum = n => n.toLocaleString("en-US");
  const firstName = u => esc((u.name || "Түлек").trim().split(/\s+/)[0]);
  const initials = name => (name || "Т").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  const isMulti = q => q.type === "multi" || (q.type !== "match" && q.correct.length > 1);
  // Сәйкестендіру элементінің дұрыс әріптері (бір элементке бірнеше әріп те болуы мүмкін: it.answers)
  const itAns = it => it.answers || [it.answer];
  const mAll = q => q.type === "match" && q.items.some(it => it.answers);
  const pickedIn = (x, i) => Array.isArray(x) ? x.includes(i) : x === i;
  // Суретке белгілеу: ұяшыққа қойылған сөз дұрыс па (бірдей атаулар болса, мәтіні бойынша салыстырамыз)
  const zn = (z, k) => esc(z.n || String(k + 1));  // ұяшық белгісі: әдетте нөмір, кейде әріп (мысалы «а», «ә»)
  // Ұяшықтың дұрыстығы. Бір топтағы (zones[].g) ұяшықтардың реті маңызды емес: топтың кез келген жауабы қабылданады (әрқайсысы бір рет)
  const lbOk = (q, sel, k) => {
    const z = q.zones[k], t = i => q.options[i];
    if (sel[k] == null) return false;
    if (!z.g) return t(sel[k]) === t(z.answer);
    const left = q.zones.filter(x => x.g === z.g).map(x => t(x.answer));
    for (let j = 0; j < k; j++) if (q.zones[j].g === z.g && sel[j] != null) { const i = left.indexOf(t(sel[j])); if (i >= 0) left.splice(i, 1); }
    return left.includes(t(sel[k]));
  };
  // Қате ұяшыққа көрсетілетін дұрыс жауап: топта — әлі ешбір ұяшыққа дұрыс қойылмаған жауаптар
  const lbRight = (q, sel, k) => {
    const z = q.zones[k]; if (!z.g) return plain(q.options[z.answer]);
    const left = q.zones.filter(x => x.g === z.g).map(x => q.options[x.answer]);
    q.zones.forEach((x, j) => { if (x.g === z.g && lbOk(q, sel, j)) { const i = left.indexOf(q.options[sel[j]]); if (i >= 0) left.splice(i, 1); } });
    return left.map(plain).join(" / ");
  };
  // Жазып жауап беретін тапсырма (type: "write"): әр жолға (items[].k — қабылданатын жауаптар) оқушы сөз жазады; емле қателерін кешіреміз (wOk)
  const hasAnswer = (q, a) => q.type === "write" ? (a || []).some(x => String(x || "").trim()) : q.type === "match" || q.type === "label" ? (a || []).some(x => Array.isArray(x) ? x.length > 0 : x != null && x >= 0) : (a || []).length > 0;
  const modTitle = id => (MODULES.find(m => m.id === id) || {}).title || id;

  /* ================= Icons (SVG) ================= */
  const ICONS = {
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M8 16H3v5"/>',
    book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.2.3 1.6 1.4 2.7 2.5 2.7z"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 16v-4M12 16V8M17 16v-7"/>',
    bulb: '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>',
    seed: '<path d="M7 20h10M12 20v-8"/><path d="M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 12c0-3 2.5-5 6-5 0 3-2.5 5-6 5z"/>',
    gem: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M12 21 8 9l4-6 4 6z"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
    compass: '<circle cx="12" cy="12" r="10"/><path d="m16.2 7.8-2.1 6.3-6.3 2.1 2.1-6.3z"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M17.9 17.9A10 10 0 0 1 12 19c-6.4 0-10-7-10-7a18 18 0 0 1 5-5.9M9.9 4.2A9 9 0 0 1 12 4c6.4 0 10 7 10 7a18 18 0 0 1-2.2 3.2M2 2l20 20"/><path d="M14.1 14.1a3 3 0 1 1-4.2-4.2"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    flag: '<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>',
    camera: '<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    dna: '<path d="M4 2c0 6 16 6 16 12M20 2c0 6-16 6-16 12M4 22c0-3 4-5 8-6.5M20 22c0-3-4-5-8-6.5"/><path d="M7 5h10M7 11h10M8 19h8"/>'
  };
  function ic(name, size = 20) {
    return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;
  }
  const LOGO = `<img class="logo-mark" src="img/brand/icon-96.png" alt="" width="36" height="36">`;

  function toast(msg, cls = "") {
    const t = document.createElement("div");
    t.className = "toast " + cls; t.textContent = msg;
    toastRoot.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }

  function openModal(html, onMount) {
    modalRoot.innerHTML = `<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
    const bg = $(".modal-bg", modalRoot);
    const close = () => { modalRoot.innerHTML = ""; };
    bg.addEventListener("click", e => { if (e.target === bg || e.target.closest("[data-close]")) close(); });
    if (onMount) onMount($(".modal", modalRoot), close);
    return close;
  }
  function confirmModal(title, text, okText, onOk) {
    openModal(`<h3>${title}</h3><p class="muted">${text}</p>
      <div class="btn-row"><button class="btn btn-ghost" data-close>Бас тарту</button><button class="btn btn-primary" id="m-ok">${okText}</button></div>`,
      (m, close) => { $("#m-ok", m).onclick = () => { close(); onOk(); }; });
  }

  /* ---- Phone mask: +7 (7XX) XXX-XX-XX ---- */
  // Елдік код (+7 / 8) алынып тасталған 10 таңбалы жергілікті нөмір
  function localDigits(v) {
    const s = String(v).trim();
    let d = s.replace(/\D/g, "");
    if (s.startsWith("+")) d = d.slice(1);
    else if (d.length === 11 && (d[0] === "7" || d[0] === "8")) d = d.slice(1);
    else if (d[0] === "8") d = d.slice(1);
    return d.slice(0, 10);
  }
  function fmtLocal(d) {
    let out = "+7 (" + d.slice(0, 3);
    if (d.length >= 3) out += ") " + d.slice(3, 6);
    if (d.length >= 6) out += "-" + d.slice(6, 8);
    if (d.length >= 8) out += "-" + d.slice(8, 10);
    return out;
  }
  const formatPhone = v => fmtLocal(localDigits(v));
  const phoneDigits = v => "7" + localDigits(v);
  const validPhone = v => { const d = localDigits(v); return d.length === 10 && d[0] === "7"; };
  const looksLikeEmail = v => /[a-zA-Z@]/.test(v);
  function bindPhoneMask(input, allowEmail) {
    let prev = localDigits(input.value);
    input.addEventListener("input", e => {
      if (allowEmail && looksLikeEmail(input.value)) { prev = ""; return; }
      const del = e.inputType && e.inputType.startsWith("delete");
      let d = localDigits(input.value);
      // Бөлгіш таңба (жақша, сызықша) өшірілсе — соңғы цифрды өшіреміз
      if (del && d === prev) d = d.slice(0, -1);
      prev = d;
      const raw = input.value.trim();
      if (d) input.value = fmtLocal(d);
      else input.value = del || !raw ? "" : raw === "+" ? "+" : fmtLocal("");
    });
  }

  function passStrength(p) {
    let s = 0;
    if (p.length >= 6) s++;
    if (p.length >= 10) s++;
    if (/[A-ZА-ЯӘҒҚҢӨҰҮҺІ]/.test(p) && /[a-zа-яәғқңөұүһі]/.test(p)) s++;
    if (/\d/.test(p)) s++;
    if (/[^\wа-яА-ЯәғқңөұүһіӘҒҚҢӨҰҮҺІ]/.test(p)) s++;
    if (!p) return { pct: 0, color: "transparent", label: "" };
    if (s <= 2) return { pct: 33, color: "var(--red)", label: "Әлсіз" };
    if (s <= 3) return { pct: 66, color: "var(--amber)", label: "Орташа" };
    return { pct: 100, color: "var(--green)", label: "Күшті" };
  }

  /* ================= Scoring ================= */
  /*
   * Балл жүйесі (бірнеше жауапты сұрақтар үшін бір ереже):
   *   Қате белгілеу жоқ:  барлық дұрыс жауап — 2 балл; біреуі жетіспесе — 1 балл; одан аз — 0.
   *   1 қате белгіленсе:  барлық дұрыс жауап немесе біреуі ғана жетіспесе — 1 балл; одан аз — 0.
   *   2 және одан көп қате — 0. 4 және одан көп нұсқа белгіленсе — қалай болса да 0.
   *   Мысалы, 3 дұрыс: 3 → 2; 2 → 1; 2+1 қате → 1; 1 → 0; 4 нұсқа (3+1 қате) → 0.
   *            2 дұрыс: 2 → 2; 1 → 1; 2+1 қате → 1; 1+1 қате → 1.
   *            1 дұрыс: 1 → 2; 1+1 қате → 1.
   *   Бір жауапты және контекстік сұрақ: дұрыс жауап — 1 балл, әйтпесе 0.
   *   Сәйкестендіру: әр дұрыс сәйкестік — 1 балл.
   */
  function scorePoints(q, sel) {
    if (q.type === "write") return q.items.reduce((a, it, k) => a + (wOk(it, (sel || [])[k]) ? 1 : 0), 0);
    if (q.type === "label") return q.zones.reduce((a, z, k) => a + (lbOk(q, sel, k) ? 1 : 0), 0);
    if (mAll(q)) return q.items.reduce((a, it, k) => a + (sel[k] || []).filter(i => itAns(it).includes(i)).length, 0);  // мұғалімнің ережесі: әр дұрыс әріпке 1 балл (қате әріп балл алмайды)
    if (q.type === "match") return q.items.reduce((a, it, k) => a + (sel[k] === it.answer ? 1 : 0), 0);
    const k = q.correct.length, c = sel.filter(i => q.correct.includes(i)).length, w = sel.length - c;
    if (!sel.length) return 0;
    if (q.type !== "multi" && k === 1) return c === 1 && w === 0 ? 1 : 0;
    if (sel.length > Math.max(Math.min(k + 1, 3), k)) return 0; // 4 және одан көп нұсқа белгіленсе — бірден 0 (2 дұрыс: 3-тен, 1 дұрыс: 2-ден көп); 4 дұрыс жауапты сұрақта — 4-тен көп
    const need = Math.max(k - 1, 1); // «бір жетіспейді» шегі
    if (w === 0) return c === k ? 2 : c >= need && k > 1 ? 1 : 0;
    if (w === 1) return c >= need ? 1 : 0;
    return 0;
  }
  const maxPoints = q => q.type === "label" || q.type === "write" ? (q.zones || q.items).length : mAll(q) ? q.items.reduce((a, it) => a + itAns(it).length, 0) : q.type === "match" ? q.items.length : (q.type === "multi" || q.correct.length > 1) ? 2 : 1;
  const ptsCls = (q, p) => p === maxPoints(q) ? 2 : p > 0 ? 1 : 0; // 2 — толық, 1 — жартылай, 0 — қате

  function grade(test) {
    const per = test.questions.map((q, i) => scorePoints(q, test.answers[i] || []));
    const score = per.reduce((a, b) => a + b, 0), max = test.questions.reduce((a, q) => a + maxPoints(q), 0);
    return {
      per, score, max,
      full: per.filter((p, i) => p === maxPoints(test.questions[i])).length,
      part: per.filter((p, i) => p > 0 && p < maxPoints(test.questions[i])).length,
      zero: per.filter(p => p === 0).length,
      pct: max ? Math.round(score / max * 100) : 0,
      scaled: max ? Math.round(score / max * 50) : 0
    };
  }

  /* ================= Stats ================= */
  function streak(u) {
    let n = 0; const d = new Date();
    if (!u.activity[dayKey(d)]) d.setDate(d.getDate() - 1);
    while (u.activity[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const progressPct = u => Q.length ? Math.round(Object.keys(u.solved).filter(id => QBY[id]).length / Q.length * 100) : 0;
  function avgScore(u) {
    const h = u.history.slice(-10);
    return h.length ? Math.round(h.reduce((a, r) => a + r.scaled, 0) / h.length) : 0;
  }
  function moduleProgress(u, id) {
    const qs = Q.filter(q => q.module === id);
    return { total: qs.length, solved: qs.filter(q => u.solved[q.id]).length, mistakes: qs.filter(q => u.mistakes[q.id]).length };
  }
  const thisMonth = h => { const d = new Date(h.date), n = new Date(); return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth(); };
  const monthPoints = u => u.history.filter(thisMonth).reduce((a, h) => a + h.score, 0);
  function bestMock(u) { // айдағы ең жақсы сынама — тесттің өз балымен («38/45»)
    const m = u.history.filter(h => h.mode === "mock" && thisMonth(h) && h.max);
    if (!m.length) return null;
    const b = m.reduce((a, h) => h.score / h.max > a.score / a.max ? h : a); return `${b.score}/${b.max}`;
  }
  const fmtBest = b => b == null ? null : typeof b === "number" ? `${b}/50` : b; // ескі жазбалар сан түрінде (50-ге келтірілген)
  function leaderboard(u) {
    // Тек нақты тіркелген қолданушылар (осы құрылғыда)
    const rows = CLOUD
      ? ((state.lb && state.lb.rows) || []).filter(r => r.id !== u.id).map(r => ({ name: shortName(r.name), pts: r.pts || 0, best: r.best, me: false }))
          .concat(u.role === "teacher" ? [] : [{ name: shortName(u.name), pts: monthPoints(u), best: bestMock(u), me: true }])
      : Object.values(db.users).map(x => ({ name: shortName(x.name), pts: monthPoints(x), best: bestMock(x), me: x.id === u.id }));
    rows.sort((a, b) => b.pts - a.pts || (a.me ? 1 : -1));
    rows.forEach((r, i) => r.rank = i + 1);
    return rows;
  }
  function shortName(n) { const w = (n || "Түлек").trim().split(/\s+/); return w[0] + (w[1] ? " " + w[1][0] + "." : ""); }
  const myRank = u => { const r = leaderboard(u).find(x => x.me); return r ? r.rank : "—"; };
  const mistakesCount = u => Object.keys(u.mistakes).filter(id => QBY[id]).length;

  function notify(u, icon, text) {
    u.notifications.unshift({ icon, text, time: Date.now(), read: false });
    u.notifications = u.notifications.slice(0, 30);
  }

  function checkBadges(u, res, test) {
    const earned = [];
    const give = id => { if (!u.badges.includes(id)) { u.badges.push(id); earned.push(id); } };
    if (u.history.length >= 1) give("first");
    if (streak(u) >= 3) give("streak3");
    if (streak(u) >= 7) give("streak7");
    if (res && res.score === res.max && res.max > 0) give("perfect");
    if (test && test.mode === "mock") give("mock");
    if (u.xp >= 500) give("pts500");
    if (u.fixed >= 5) give("fixer");
    if (MODULES.every(m => u.modulesTried[m.id])) give("explorer");
    earned.forEach(id => {
      const b = window.BADGES.find(x => x.id === id);
      notify(u, "star", `Жаңа жетістік белгісі: «${b.title}»!`);
      setTimeout(() => toast(`Жаңа белгі: ${b.title}`, "xp"), 600);
    });
  }

  /* ---- Бақылау тесті: оқушының әр сұраққа берген жауабы (бастапқы тесттің нөмірлері мен әріптерімен) ---- */
  const examTests = () => CHAPTERS.flatMap(ch => ch.tests.filter(t => t.exam).map(t => Object.assign({ chapter: ch }, t)));
  function ansText(q, sel) {
    const o = QBY[q.id] || q, L = i => { const j = o.options.indexOf(q.options[i]); return j >= 0 ? LETTERS[j] || "?" : "?"; };
    sel = sel || [];
    if (q.type === "write") return q.items.map((it, k) => String(sel[k] || "").replace(/\|/g, "/").replace(/\s+/g, " ").trim()).join(" | ");
    if (q.type === "label") return q.zones.map((z, k) => `${k + 1}-${sel[k] != null && sel[k] >= 0 ? L(sel[k]) : "·"}`).join(" ");
    if (q.type === "match") return q.items.map((it, k) => { const v = sel[k]; const a = Array.isArray(v) ? v : v != null && v >= 0 ? [v] : [];
      return `${k + 1}-${a.length ? a.map(L).sort().join("") : "·"}`; }).join(" ");
    return sel.map(L).sort().join("");
  }
  function rightText(q) {
    if (q.type === "write") return q.items.map(it => it.k[0]).join(" | ");
    if (q.type === "label") return q.zones.map((z, k) => `${k + 1}-${LETTERS[z.answer]}`).join(" ");
    if (q.type === "match") return q.items.map((it, k) => `${k + 1}-${itAns(it).map(i => LETTERS[i]).join("")}`).join(" ");
    return q.correct.map(i => LETTERS[i]).sort().join("");
  }
  function ansSheet(test) {  // бастапқы тест ретімен: әр сұраққа жауап мәтіні
    const src = examTests().find(t => t.id === test.testId); if (!src) return null;
    const at = {}; test.questions.forEach((q, i) => { at[q.id] = i; });
    return src.questions.map(q => at[q.id] == null ? "" : ansText(test.questions[at[q.id]], test.answers[at[q.id]]));
  }

  function applyResult(u, test, res) {
    const rankBefore = myRank(u);
    const xp = res.score; // жинаған балл
    u.xp += xp;
    const today = dayKey();
    u.activity[today] = (u.activity[today] || 0) + 1;
    test.questions.forEach((q, i) => {
      if (q.module) u.modulesTried[q.module] = true;
      if (res.per[i] === maxPoints(q)) {
        u.solved[q.id] = true;
        if (u.mistakes[q.id]) { delete u.mistakes[q.id]; u.fixed++; }
      } else {
        u.mistakes[q.id] = true;
      }
    });
    if (test.mode === "mock") u.mocks++;
    const wrong = test.questions.filter((q, i) => res.per[i] < maxPoints(q)).map(q => q.id);
    const h = { date: Date.now(), mode: test.mode, testId: test.testId || null, title: test.title, score: res.score, max: res.max, scaled: res.scaled, pct: res.pct, wrong };
    if (test.exam) { const a = ansSheet(test); if (a) h.ans = a; }
    u.history.push(h);
    u.history = u.history.slice(-200);
    checkBadges(u, res, test);
    const rankAfter = myRank(u);
    if (typeof rankAfter === "number" && rankAfter < rankBefore) notify(u, "trophy", `Сіздің рейтингіңіз көтерілді! Енді ${rankAfter}-орындасыз.`);
    saveUser(u);
    return xp;
  }

  /* ================= Router ================= */
  let state = { mockMin: CFG.test.mockMinutesDefault, test: null, result: null, timer: null, notifOpen: false, reg: null, authTab: "login" };

  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
  window.addEventListener("hashchange", render);

  /* ---- Жабық тесттер: файл шифрланған (openssl aes-256-cbc -pbkdf2 -iter 200000 -md sha256, ішінде gzip JSON).
     Оқушыларға көрінбейді; мұғалім аккаунты тарау бетінде құпия сөзді енгізіп ашады (браузерде ғана, сессия бойы). ---- */
  const SECRET_TESTS = [{ id: "gen-7", module: "genetics", file: "tools/secret/genetics-exam.enc", title: "Генетика бойынша бақылау тесті" },
    { id: "ana-9", module: "anatomy", file: "tools/secret/anatomy-exam2.enc", title: "Анатомия бойынша бақылау тесті – 2" }];
  const SECRET_KEY = "bioubt_secret_pass", secretOpen = {};
  let secretTried = false;
  async function secretDecrypt(file, pass) {
    const buf = new Uint8Array(await (await fetch(file + "?t=" + Date.now(), { cache: "no-store" })).arrayBuffer());
    if (String.fromCharCode(...buf.slice(0, 8)) !== "Salted__") throw new Error("format");
    const enc = new TextEncoder(), base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: buf.slice(8, 16), iterations: 200000, hash: "SHA-256" }, base, 384));
    const key = await crypto.subtle.importKey("raw", bits.slice(0, 32), "AES-CBC", false, ["decrypt"]);
    const raw = await crypto.subtle.decrypt({ name: "AES-CBC", iv: bits.slice(32, 48) }, key, buf.slice(16));  // қате құпия сөз — қате
    return JSON.parse(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
  }
  function secretAdd(s, d) {
    const ch = CHAPTERS.find(c => c.module === s.module); if (!ch || secretOpen[s.id]) return;
    const t = d.test, im = d.images || {};
    t.questions.forEach(q => { if (q.img) q.img = q.img.map(x => im[x] || x); (q.items || []).forEach(it => { if (it.img) it.img = im[it.img] || it.img; }); QBY[q.id] = q; });
    t.secret = true; ch.tests.push(t); CH_TESTS.push(Object.assign({ chapter: ch }, t)); secretOpen[s.id] = true;
  }
  async function secretUnlock(pass) {
    let ok = 0;
    for (const s of SECRET_TESTS) {
      if (secretOpen[s.id]) { ok++; continue; }
      try { secretAdd(s, await secretDecrypt(s.file, pass)); ok++; } catch (e) { /* қате құпия сөз */ }
    }
    try { if (ok) sessionStorage.setItem(SECRET_KEY, pass); else sessionStorage.removeItem(SECRET_KEY); } catch (e) { /* ignore */ }
    return ok;
  }
  function secretCards(u, mod) {
    if (!u || u.role !== "teacher") return "";
    return SECRET_TESTS.filter(s => s.module === mod && !secretOpen[s.id]).map(s => `<div class="card test-card secret-card">
      <div class="tc-top"><b>${ic("lock", 16)} ${esc(s.title)}</b><span class="tag t-multi">Тек мұғалімге</span></div>
      <small class="muted">Шифрланған тест — оқушыларға көрінбейді. Тексеру үшін құпия сөзді енгізіңіз.</small>
      <form class="secret-form" data-secret-form><input class="input" type="password" name="pass" autocomplete="off" placeholder="Құпия сөз" required>
        <button class="btn btn-cta">Ашу</button></form></div>`).join("");
  }

  function render() {
    const path = (location.hash || "#/").slice(1) || "/";
    const parts = path.split("/").filter(Boolean);
    const u = currentUser();
    if (u && u.role === "teacher" && !secretTried) {  // осы сессияда бұрын ашылған болса — қайта ашамыз
      secretTried = true; let p = null; try { p = sessionStorage.getItem(SECRET_KEY); } catch (e) { /* ignore */ }
      if (p) secretUnlock(p).then(n => { if (n && location.hash !== "#/test") render(); });
    }
    modalRoot.innerHTML = "";
    state.notifOpen = false;
    if (parts[0] !== "test") stopTimer();
    window.scrollTo(0, 0);

    if (u && CLOUD && state.unsyncFor !== u.id) { state.unsyncFor = u.id; restoreUnsynced(u); }
    if (u && !state.test && !state.resumeChecked) {  // сайт ашылғанда: аяқталмаған тест болса — жалғастырамыз
      state.resumeChecked = true;
      const saved = loadProgress(u);
      if (saved) {
        state.test = saved;
        if (parts[0] !== "test") { toast("Аяқталмаған тестің жалғасады"); return go("#/test"); }
      }
    }
    if (!parts.length) return renderLanding(u);
    switch (parts[0]) {
      case "login": state.authTab = "login"; return u ? go("#/app") : renderAuth();
      case "register": state.authTab = "register"; return u ? go("#/app") : renderAuth();
      case "test": return state.test ? renderTest() : go(u ? "#/app" : "#/");
      case "result": return state.result ? renderResult() : go(u ? "#/app" : "#/");
      case "app": return u ? renderApp(u, parts[1] || "dashboard", parts[1] === "plants" ? parts.slice(2).join("/") : parts[2]) : go("#/login");
      default: return go("#/");
    }
  }

  /* ================= Landing ================= */
  function renderLanding(u) {
    const feats = [
      { ico: "target", cls: "f1", t: "ҰБТ жаңа форматына 100% сәйкес", d: "Контекстік сұрақтар, бір және бірнеше дұрыс жауабы бар тапсырмалар — нақты ҰБТ сияқты, сол балл жүйесімен." },
      { ico: "bulb", cls: "f2", t: "Әр сұрақтың дұрыс жауабы", d: "Тест соңында әр сұрақтың дұрыс жауабын көресің. Нағыз ҰБТ-да келген сұрақтарды жаттап отырасың." },
      { ico: "chart", cls: "f3", t: "Статистика мен қатемен жұмыс", d: "Әлсіз тарауларыңды көрсетеміз, қате жауаптарыңнан жеке тест құрып, қайта тапсыруға мүмкіндік береміз." }
    ];
    const results = CFG.results || [];
    app.innerHTML = `
      <header class="topbar"><div class="container">
        <a class="logo" href="#/">${LOGO}${esc(SITE)}</a>
        <div class="topbar-actions">
          ${u ? `<a class="btn btn-primary" href="#/app">Кабинетке өту</a>` :
            `<a class="btn btn-outline" href="#/login">Кіру</a><a class="btn btn-primary" href="#/register">Тіркелу</a>`}
        </div>
      </div></header>

      <section class="hero"><div class="container hero-grid">
        <div>
          ${CFG.hero.pill ? `<span class="pill">${esc(CFG.hero.pill)}</span>` : ""}
          <h1>${CFG.hero.title}</h1>
          <p class="lead">${esc(CFG.hero.lead)}</p>
          <div class="hero-cta">
            <a class="btn btn-cta btn-lg" href="${u ? "#/app" : "#/register"}">${u ? "Кабинетке өту" : "Тіркеліп, дайындықты бастау"} ${ic("arrow", 18)}</a>
            <button class="btn btn-ghost btn-lg" data-act="scroll-to" data-id="results">Оқушылар нәтижесі</button>
          </div>
          <div class="hero-stats">
            ${(CFG.hero.stats || []).map(([n, l]) => `<div><b>${esc(n)}</b><span>${esc(l)}</span></div>`).join("")}
          </div>
        </div>
        <div class="hero-visual">
          <div class="hero-card">
            <div class="q-meta"><span class="tag t-single">Бір дұрыс жауап</span><span class="tag">Ботаника</span></div>
            <div class="q-mini">Саңырауқұлақтың қоректік қор заты:</div>
            <div class="opt-mini ok"><span class="om-letter">A</span>Гликоген<span class="om-check">${ic("check", 16)}</span></div>
            <div class="opt-mini"><span class="om-letter">B</span>Хитин</div>
            <div class="opt-mini"><span class="om-letter">C</span>Муреин</div>
            <div class="opt-mini"><span class="om-letter">D</span>Целлюлоза</div>
          </div>
          <div class="float-badge fb2"><span class="fb-dot"></span>1 балл</div>
        </div>
      </div></section>

      <section class="section"><div class="container">
        <div class="section-head"><h2>Неге дәл <span class="grad-text">${esc(SITE)}</span>?</h2><p class="muted">Тек жаттау емес — түсініп, нәтижеге жету.</p></div>
        <div class="features">${feats.map(f => `
          <div class="feature"><div class="ico ${f.cls}">${ic(f.ico, 24)}</div><h3>${f.t}</h3><p>${f.d}</p></div>`).join("")}
        </div>
      </div></section>

      ${results.length ? `
      <section class="section" id="results" style="padding-top:0"><div class="container">
        <div class="section-head"><h2>Оқушыларымның ҰБТ нәтижелері</h2><p class="muted">Нақты ҰБТ сертификаттарындағы баллдар</p></div>
        <div class="certs">${results.map(r => certHtml(r)).join("")}</div>
      </div></section>` : ""}

      <section class="section" style="padding-top:0">
        <div class="cta-band container">
          <h2>Келесі 50/50 — сенікі болсын!</h2>
          <p style="opacity:.9;margin:0 0 20px">Тіркел, тараулық тесттер мен толық ҰБТ сынамасын тапсыр, қатемен жұмыс жаса.</p>
          <a class="btn btn-cta btn-lg" href="${u ? "#/app" : "#/register"}">${u ? "Кабинетке өту" : "Тегін тіркелу"}</a>
        </div>
      </section>
      ${contactsHtml() ? `<section class="section" style="padding-top:0"><div class="container"><div class="card" style="text-align:center">
        <h3>${AUTHOR.name ? esc(AUTHOR.name) : "Байланыс"}</h3><p class="muted">Сұрағың бар ма? Жаз!</p>${contactsHtml()}</div></div></section>` : ""}
      <footer class="footer">© ${new Date().getFullYear()} ${esc(SITE)} · Биологиядан ҰБТ-ға дайындық${AUTHOR.name ? " · " + esc(AUTHOR.name) : ""}</footer>`;
  }

  /* ---- ҰБТ балл калькуляторы ---- */
  const CALC = CFG.calculator;
  const CALC_MAX = CALC.single.count * CALC.single.points + CALC.context.count * CALC.context.points + CALC.match.count * CALC.match.points + CALC.multi.count * CALC.multi.points;
  function calcRow(id, label, hint, max) {
    return `<div class="calc-row"><div><b>${label}</b><small class="muted">${hint}</small></div>
      <div class="stepper"><button type="button" data-act="calc-step" data-for="${id}" data-d="-1" aria-label="Азайту">−</button>
        <input id="${id}" type="number" inputmode="numeric" min="0" max="${max}" value="0" aria-label="${esc(label)}">
        <button type="button" data-act="calc-step" data-for="${id}" data-d="1" aria-label="Көбейту">+</button></div></div>`;
  }
  function calcHtml() {
    return `<section class="section" id="calc" style="padding-top:0"><div class="container">
      <div class="section-head"><h2>ҰБТ балл калькуляторы</h2><p class="muted">Неше сұраққа дұрыс жауап берсең, қанша балл аласың? Есептеп көр.</p></div>
      <div class="card calc">
        <div class="calc-inputs">
          ${calcRow("c-single", CALC.single.label, `${CALC.single.count} тапсырма · әрқайсысы ${CALC.single.points} балл`, CALC.single.count)}
          ${calcRow("c-context", CALC.context.label, `${CALC.context.count} тапсырма · әрқайсысы ${CALC.context.points} балл`, CALC.context.count)}
          ${calcRow("c-match", CALC.match.label, `${CALC.match.count} тапсырма · әр дұрыс сәйкестік — 1 балл (барлығы ${CALC.match.count * CALC.match.points} сәйкестік)`, CALC.match.count * CALC.match.points)}
          ${calcRow("c-full", CALC.multi.label + " — толық дұрыс", `${CALC.multi.count} тапсырма · толық дұрыс — 2 балл`, CALC.multi.count)}
          ${calcRow("c-part", CALC.multi.label + " — жартылай дұрыс", "Бір қатесі бар (бір дұрыс жауап белгіленбеген) — 1 балл", CALC.multi.count)}
        </div>
        <div class="calc-out">
          <div class="calc-score"><b id="c-total">0</b><span>/ ${CALC_MAX}</span></div>
          <div class="bar"><i id="c-bar" style="width:0%"></i></div>
          <p id="c-msg" class="calc-msg">Сандарды енгіз</p>
          <a class="btn btn-cta btn-block" href="#/register">Нәтижеңді арттыр — тіркел</a>
        </div>
      </div></div></section>`;
  }
  function updateCalc() {
    const get = (id, max) => { const el = document.getElementById(id); if (!el) return 0; let v = Math.max(0, Math.min(max, Math.floor(+el.value || 0))); el.value = v; return v; };
    const single = get("c-single", CALC.single.count), context = get("c-context", CALC.context.count), match = get("c-match", CALC.match.count * CALC.match.points);
    const full = get("c-full", CALC.multi.count), part = get("c-part", CALC.multi.count - full);
    const total = single * CALC.single.points + context * CALC.context.points + match + full * CALC.multi.points + part;
    const out = document.getElementById("c-total"); if (!out) return;
    out.textContent = total;
    document.getElementById("c-bar").style.width = (total / CALC_MAX * 100) + "%";
    document.getElementById("c-msg").textContent = !total ? "Сандарды енгіз" : total >= 45 ? "Керемет нәтиже! Грантқа жақынсың." :
      total >= 35 ? "Жақсы! Тағы аздап жұмыс — және жоғары балл сенікі." : total >= 20 ? "Орташа деңгей. Әлсіз тарауларыңмен жұмыс жаса." : "Бастама жасалды. Тараулық тесттерден баста.";
  }

  // ҰБТ сертификаты түріндегі нәтиже карточкасы
  function certHtml(r, compact) {
    const hl = (r.subjects || []).find(x => x[0] === r.highlight);
    return `<div class="cert ${compact ? "cert-compact" : ""}">
      ${hl ? `<div class="cert-badge"><b>${esc(hl[1])}</b><span>${esc(hl[0])}</span></div>` : ""}
      <div class="cert-name">${esc(r.name)}</div>
      <div class="cert-meta"><span>ҰБТ тапсырған мерзімі: <b>${esc(r.date)}</b></span><span>Тапсыру тілі: <b>${esc(r.lang || "қазақша")}</b></span></div>
      <table class="cert-table"><thead><tr><th>№</th><th>Пән атауы</th><th>Балл</th></tr></thead><tbody>
        ${(r.subjects || []).map((x, i) => `<tr class="${x[0] === r.highlight ? "hl" : ""}"><td>${i + 1}</td><td>${esc(x[0])}</td><td>${esc(x[1])}</td></tr>`).join("")}
      </tbody><tfoot><tr><td></td><td>Барлығы</td><td>${esc(r.total)}</td></tr></tfoot></table>
      <div class="cert-foot">мүмкін болған 140 балдан</div>
    </div>`;
  }

  function contactsHtml() {
    const links = [];
    if (AUTHOR.whatsapp) links.push(`<a class="btn btn-green" target="_blank" rel="noopener" href="https://wa.me/${esc(AUTHOR.whatsapp.replace(/\D/g, ""))}">${ic("chat", 18)} WhatsApp</a>`);
    if (AUTHOR.telegram) links.push(`<a class="btn btn-tg" style="width:auto" target="_blank" rel="noopener" href="https://t.me/${esc(AUTHOR.telegram.replace(/^@/, ""))}">${ic("send", 18)} Telegram</a>`);
    if (AUTHOR.instagram) links.push(`<a class="btn btn-cta" target="_blank" rel="noopener" href="https://instagram.com/${esc(AUTHOR.instagram.replace(/^@/, ""))}">${ic("camera", 18)} Instagram</a>`);
    return links.length ? `<div class="hero-cta" style="justify-content:center">${links.join("")}</div>` : "";
  }

  /* ================= Auth ================= */
  function renderAuth() {
    const isLogin = state.authTab === "login";
    app.innerHTML = `
      <div class="auth-wrap"><div class="auth-card">
        <a class="auth-logo" href="#/"><img src="img/brand/logo.png" alt="${esc(SITE)}"></a>
        <div class="tabs" role="tablist">
          <button class="tab ${isLogin ? "active" : ""}" data-act="tab-login">Кіру</button>
          <button class="tab ${!isLogin ? "active" : ""}" data-act="tab-register">Тіркелу</button>
        </div>

        <div id="auth-body"></div>
      </div></div>`;
    if (isLogin) renderLoginForm(); else renderRegister();
  }

  function renderLoginForm() {
    const body = $("#auth-body");
    body.innerHTML = `
      <form id="login-form" novalidate>
        <div class="field"><label for="l-id">Телефон нөмірі немесе Email</label>
          <input class="input" id="l-id" inputmode="tel" autocomplete="username" placeholder="+7 (7XX) XXX-XX-XX"></div>
        <div class="field"><label for="l-pass">Құпия сөз</label>
          <div class="input-wrap"><input class="input" id="l-pass" type="password" autocomplete="current-password" placeholder="••••••••">
          <button type="button" class="eye" data-act="eye" aria-label="Құпия сөзді көрсету">${ic("eye", 20)}</button></div></div>
        <div class="row-between">
          <label class="check"><input type="checkbox" id="l-rem" checked> Мені есте сақта</label>
          <button type="button" class="link-btn" data-act="forgot">Құпия сөзді ұмыттыңыз ба?</button>
        </div>
        <div class="err hidden" id="l-err"></div>
        <button class="btn btn-green btn-lg btn-block" type="submit">Жүйеге кіру</button>
        <p class="hint" style="text-align:center">Аккаунтың жоқ па? <button type="button" class="link-btn" data-act="tab-register">Тіркел</button></p>
      </form>`;
    const id = $("#l-id");
    bindPhoneMask(id, true);
    id.addEventListener("input", () => { id.inputMode = looksLikeEmail(id.value) ? "email" : "tel"; });
    $("#login-form").addEventListener("submit", e => {
      e.preventDefault();
      const v = id.value.trim(), p = $("#l-pass").value, err = $("#l-err");
      if (CLOUD) {
        if (!looksLikeEmail(v) && !validPhone(v)) { showErr(err, "Телефон нөмірін +7 (7XX) XXX-XX-XX форматында немесе email енгізіңіз."); return; }
        const btn = e.target.querySelector("button[type=submit]"); btn.disabled = true; btn.textContent = "Тексерілуде…";
        window.Cloud.login(v, p, $("#l-rem").checked, looksLikeEmail(v) ? null : phoneDigits(v))
          .then(u => { cloudUser = fillUser(u); toast(`Қош келдің, ${(u.name || "").split(" ")[0]}!`); afterLogin(cloudUser); })
          .catch(ex => { showErr(err, ex.message); btn.disabled = false; btn.textContent = "Жүйеге кіру"; });
        return;
      }
      let user = null;
      if (looksLikeEmail(v)) user = Object.values(db.users).find(x => x.email && x.email.toLowerCase() === v.toLowerCase());
      else if (validPhone(v)) user = db.users[phoneDigits(v)];
      else { showErr(err, "Телефон нөмірін +7 (7XX) XXX-XX-XX форматында енгізіңіз."); id.classList.add("invalid"); return; }
      if (!user) { showErr(err, "Мұндай аккаунт табылмады. Алдымен тіркеліңіз."); return; }
            if (user.pass !== hash(p)) { showErr(err, "Құпия сөз қате."); $("#l-pass").classList.add("invalid"); return; }
      setSession(user.id, $("#l-rem").checked);
      toast(`Қош келдің, ${user.name.split(" ")[0]}!`);
      afterLogin(user);
    });
  }
  function showErr(el, msg) { el.textContent = msg; el.classList.remove("hidden"); }

  function afterLogin(user) {
    const demo = (() => { try { return JSON.parse(sessionStorage.getItem(DEMO_KEY)); } catch (e) { return null; } })();
    if (demo && demo.length) {
      try { sessionStorage.removeItem(DEMO_KEY); } catch (e) { /* ignore */ }
      const test = { mode: "demo", title: "Демо-тест", questions: demo.map(d => QBY[d.id]).filter(Boolean), answers: demo.map(d => d.sel) };
      if (test.questions.length) {
        const xp = applyResult(user, test, grade(test));
        notify(user, "check", `Демо-тест нәтижесі сақталды: +${xp} балл`);
        saveUser(user);
      }
    }
    go("#/app");
  }

  // Аккаунт осы құрылғыда сақталғандықтан, құпия сөзді нөмір мен аты-жөні арқылы осында жаңартуға болады
  function forgotModal() {
    if (CLOUD) return openModal(`<h3>Құпия сөзді қалпына келтіру</h3>
      <p class="muted">Тіркелген телефон нөміріңді немесе email-іңді енгіз — email-ге құпия сөзді жаңарту сілтемесі жіберіледі.</p>
      <div class="field"><input class="input" id="f-id" inputmode="tel" placeholder="+7 (7XX) XXX-XX-XX немесе email"></div>
      <div class="err hidden" id="f-err"></div>
      ${AUTHOR.whatsapp ? `<p class="hint">Қиындық болса: <a target="_blank" rel="noopener" href="https://wa.me/${esc(AUTHOR.whatsapp.replace(/\D/g, ""))}">мұғалімге WhatsApp арқылы жаз</a></p>` : ""}
      <div class="btn-row"><button class="btn btn-ghost" data-close>Жабу</button><button class="btn btn-primary" id="f-send">Жіберу</button></div>`,
      (m, close) => {
        const inp = $("#f-id", m); bindPhoneMask(inp, true);
        $("#f-send", m).onclick = () => {
          const v = inp.value.trim(), err = $("#f-err", m);
          if (!looksLikeEmail(v) && !validPhone(v)) return showErr(err, "Нөмірді немесе email-ді дұрыс енгіз.");
          window.Cloud.resetPassword(v, looksLikeEmail(v) ? null : phoneDigits(v))
            .then(masked => { close(); toast(`Сілтеме жіберілді: ${masked}`); })
            .catch(ex => showErr(err, ex.message));
        };
      });
    openModal(`<h3>Құпия сөзді қалпына келтіру</h3>
      <p class="muted">Тіркелген нөміріңді және аты-жөніңді (тіркелгендегідей) енгіз.</p>
      <div class="field"><input class="input" id="f-phone" inputmode="tel" placeholder="+7 (7XX) XXX-XX-XX"></div>
      <div class="field"><input class="input" id="f-name" placeholder="Аты-жөні"></div>
      <div class="field"><input class="input" id="f-new" type="password" placeholder="Жаңа құпия сөз (кемінде 6 таңба)"></div>
      <div class="err hidden" id="f-err"></div>
      ${AUTHOR.whatsapp ? `<p class="hint">Қиындық болса: <a target="_blank" rel="noopener" href="https://wa.me/${esc(AUTHOR.whatsapp.replace(/\D/g, ""))}">мұғалімге WhatsApp арқылы жаз</a></p>` : ""}
      <div class="btn-row"><button class="btn btn-ghost" data-close>Жабу</button><button class="btn btn-primary" id="f-send">Сақтау</button></div>`,
      (m, close) => {
        bindPhoneMask($("#f-phone", m));
        $("#f-send", m).onclick = () => {
          const ph = $("#f-phone", m).value, err = $("#f-err", m);
          const norm = v => v.trim().toLowerCase().replace(/\s+/g, " ");
          const u = validPhone(ph) && db.users[phoneDigits(ph)];
          if (!u) return showErr(err, "Бұл нөмір осы құрылғыда тіркелмеген.");
          if (norm(u.name) !== norm($("#f-name", m).value)) return showErr(err, "Аты-жөні сәйкес келмейді.");
          if ($("#f-new", m).value.length < 6) return showErr(err, "Құпия сөз кемінде 6 таңба болуы керек.");
          u.pass = hash($("#f-new", m).value); saveUser(u);
          close(); toast("Құпия сөз жаңартылды. Енді кіре аласың!");
        };
      });
  }

  /* ---- Registration (3 steps) ---- */
  function renderRegister() {
    if (!state.reg) state.reg = { step: 1, name: "", phone: "", pass: "", target: 45, city: "", school: "", month: MONTHS[2], agree: false };
    const r = state.reg, body = $("#auth-body");
    const steps = `<div class="steps">${[1, 2, 3].map(i => `<i class="${i <= r.step ? "on" : ""}"></i>`).join("")}</div>`;

    if (r.step === 1) {
      body.innerHTML = steps + `
        <div class="step-title">1-қадам: Негізгі мәліметтер</div>
        <div class="field"><label for="r-name">Аты-жөні</label><input class="input" id="r-name" autocomplete="name" placeholder="Мысалы: Аружан Нұрланова" value="${esc(r.name)}"></div>
        <div class="field"><label for="r-phone">Телефон нөмірі</label>
          <input class="input" id="r-phone" inputmode="tel" autocomplete="tel" placeholder="+7 (7XX) XXX-XX-XX" value="${esc(r.phone)}">
          <div class="hint">Нөмір кіру үшін логин ретінде қолданылады</div>
        </div>
        ${CLOUD ? `<div class="field"><label for="r-email">Email</label>
          <input class="input" id="r-email" type="email" inputmode="email" autocomplete="email" placeholder="example@gmail.com" value="${esc(r.email || "")}">
          <div class="hint">Құпия сөзді ұмытсаң, қалпына келтіру сілтемесі осы email-ге келеді</div></div>` : ""}
        <div class="field"><label for="r-pass">Құпия сөз құрастыру</label>
          <div class="input-wrap"><input class="input" id="r-pass" type="password" autocomplete="new-password" placeholder="Кемінде 6 таңба" value="${esc(r.pass)}">
          <button type="button" class="eye" data-act="eye" aria-label="Құпия сөзді көрсету">${ic("eye", 20)}</button></div>
          <div class="strength"><i id="r-str"></i></div><div class="hint" id="r-str-l">Әріп, сан және белгі қоссаң — құпия сөз күшті болады</div>
        </div>
        <div class="err hidden" id="r-err"></div>
        <button class="btn btn-primary btn-lg btn-block" id="r-next">Әрі қарай →</button>`;
      const ph = $("#r-phone");
      bindPhoneMask(ph);
      ph.addEventListener("input", () => r.phone = ph.value);
      $("#r-name").addEventListener("input", e => r.name = e.target.value);
      if (CLOUD) $("#r-email").addEventListener("input", e => r.email = e.target.value.trim());
      const pass = $("#r-pass");
      const upd = () => { r.pass = pass.value; const s = passStrength(pass.value); $("#r-str").style.width = s.pct + "%"; $("#r-str").style.background = s.color; if (s.label) $("#r-str-l").textContent = "Сенімділігі: " + s.label; };
      pass.addEventListener("input", upd); upd();
      $("#r-next").onclick = () => {
        const err = $("#r-err");
        if (r.name.trim().length < 2) return showErr(err, "Аты-жөніңді енгіз.");
        if (!validPhone(r.phone)) return showErr(err, "Телефон нөмірін толық енгіз.");
        if (CLOUD && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email || "")) return showErr(err, "Email-ді дұрыс енгіз.");
        if (!CLOUD && db.users[phoneDigits(r.phone)]) return showErr(err, "Бұл нөмір бұрын тіркелген. «Кіру» бөліміне өт.");
        if (r.pass.length < 6) return showErr(err, "Құпия сөз кемінде 6 таңба болуы керек.");
        r.step = 2; renderRegister();
      };
    }

    if (r.step === 2) {
      body.innerHTML = steps + `
        <div class="step-title">2-қадам: Профиліңді баптайық</div>
        <div class="field"><label for="r-target">Нысаналы балл (биология)</label>
          <div class="range-val"><span class="grad-text" id="r-tv">${r.target}</span><span class="muted" style="font-size:20px">/50</span></div>
          <input type="range" id="r-target" min="10" max="50" step="1" value="${r.target}">
        </div>
        <div class="field"><label for="r-city">Қала</label><input class="input" id="r-city" list="cities" placeholder="Тізімнен таңда немесе жаз" value="${esc(r.city)}">
          <datalist id="cities">${CFG.cities.map(c => `<option value="${c}">`).join("")}</datalist></div>
        <div class="field"><label for="r-school">Мектеп</label><input class="input" id="r-school" placeholder="Мысалы: №25 мектеп-гимназия" value="${esc(r.school)}"></div>
        <div class="field"><label>ҰБТ тапсыратын айың</label>
          <div class="chips">${MONTHS.map(m => `<button type="button" class="chip ${m === r.month ? "active" : ""}" data-month="${m}">${m}</button>`).join("")}</div></div>
        <div class="btn-row"><button class="btn btn-ghost" id="r-back">← Артқа</button><button class="btn btn-primary" id="r-next">Әрі қарай →</button></div>`;
      $("#r-target").addEventListener("input", e => { r.target = +e.target.value; $("#r-tv").textContent = r.target; });
      $("#r-city").addEventListener("input", e => r.city = e.target.value);
      $("#r-school").addEventListener("input", e => r.school = e.target.value);
      $$("[data-month]").forEach(b => b.onclick = () => { r.month = b.dataset.month; $$("[data-month]").forEach(x => x.classList.toggle("active", x === b)); });
      $("#r-back").onclick = () => { r.step = 1; renderRegister(); };
      $("#r-next").onclick = () => { r.step = 3; renderRegister(); };
    }

    if (r.step === 3) {
      body.innerHTML = steps + `
        <div class="step-title">3-қадам: Соңғы қадам</div>
        <div class="card" style="background:var(--surface-2);border:0;margin-bottom:16px">
          <b>${esc(r.name)}</b><br><span class="muted">${esc(r.phone)}</span><br>
          <span class="muted">Мақсат: <b>${r.target}/50</b> · ${esc(r.city || "Қала көрсетілмеген")} · ${esc(r.month)}</span>
        </div>
        <label class="check" style="margin-bottom:16px"><input type="checkbox" id="r-agree" ${r.agree ? "checked" : ""}>
          <span><button type="button" class="link-btn" data-act="terms">Қолданушы келісімімен</button> келісемін</span></label>
        <div class="err hidden" id="r-err"></div>
        <div class="btn-row"><button class="btn btn-ghost" id="r-back">← Артқа</button><button class="btn btn-green" id="r-done">Тіркелуді аяқтау</button></div>`;
      $("#r-agree").onchange = e => r.agree = e.target.checked;
      $("#r-back").onclick = () => { r.step = 2; renderRegister(); };
      $("#r-done").onclick = () => {
        if (!r.agree) return showErr($("#r-err"), "Жалғастыру үшін қолданушы келісімімен келісу қажет.");
        if (CLOUD) {
          const btn = $("#r-done"); btn.disabled = true; btn.textContent = "Тіркелуде…";
          const data = newUser("", { name: r.name.trim(), phone: formatPhone(r.phone), email: r.email, target: r.target, city: r.city.trim(), school: r.school.trim(), month: r.month });
          notify(data, "star", `${SITE}-ға қош келдің! Алғашқы тестіңді тапсырып, балл жина.`);
          window.Cloud.register(data, r.pass, phoneDigits(r.phone))
            .then(u => { cloudUser = fillUser(u); state.reg = null; toast("Тіркелу сәтті аяқталды!", "xp"); afterLogin(cloudUser); })
            .catch(ex => { showErr($("#r-err"), ex.message); btn.disabled = false; btn.textContent = "Тіркелуді аяқтау"; });
          return;
        }
        const id = phoneDigits(r.phone);
        const user = newUser(id, { name: r.name.trim(), phone: formatPhone(r.phone), pass: hash(r.pass), target: r.target, city: r.city.trim(), school: r.school.trim(), month: r.month });
        notify(user, "star", `${SITE}-ға қош келдің! Алғашқы тестіңді тапсырып, балл жина.`);
        saveUser(user);
        setSession(id, true);
        state.reg = null;
        toast("Тіркелу сәтті аяқталды!", "xp");
        afterLogin(user);
      };
    }
  }

  /* ================= App shell ================= */
  const NAV = [
    { id: "dashboard",   ico: "home",      t: "Басты бет" },
    { id: "chapters",    ico: "layers",    t: "Тараулық тест" },
    { id: "mock",        ico: "clipboard", t: "ҰБТ сынамасы және Нағыз ҰБТ базасы" },
    { id: "mistakes",    ico: "refresh",   t: "Қатемен жұмыс" },
    { id: "ubt26",       ico: "flag",      t: "2026 жылғы – Қаңтар, Наурыз, Нағыз ҰБТ-да келген сұрақтар тізімі" },
    { id: "plants",      ico: "bulb",      t: "Негізгі жаттау керек ақпараттар" },
    { id: "images",      ico: "camera",    t: "Суретпен жұмыс" },
    { id: "filetest",    ico: "clipboard", t: "Файлдан тест жасау" },
    { id: "search",      ico: "search",    t: "Сұрақ іздеу" },
    { id: "leaderboard", ico: "trophy",    t: "Рейтинг" },
    { id: "settings",    ico: "settings",  t: "Баптаулар / Профиль" }
  ];

  function shell(u, active, inner) {
    const unread = u.notifications.filter(n => !n.read).length;
    const mc = mistakesCount(u);
    const cheer = CHEERS[new Date().getDate() % CHEERS.length];
    const isActive = id => active === id || (active === "chapter" && id === "chapters");
    return `
      <div class="shell">
        <aside class="sidebar" id="sidebar">
          <a class="logo" href="#/">${LOGO}${esc(SITE)}</a>
          <div class="sb-author">Дана Мейрамбекқызы <a href="https://www.instagram.com/dmeirambekkyzy" target="_blank" rel="noopener">@dmeirambekkyzy</a></div>
          ${(CLOUD && u.role === "teacher" ? [{ id: "teacher", ico: "chart", t: "Мұғалім кабинеті" }] : []).concat(NAV).map(n => `<a class="nav-item ${isActive(n.id) ? "active" : ""}" href="#/app/${n.id}">
            <span class="ni">${ic(n.ico)}</span>${n.t}${n.id === "mistakes" && mc ? `<span class="count">${mc}</span>` : ""}</a>`).join("")}
          ${hasPremium(u) ? "" : `<div class="sidebar-promo"><b>Премиум</b>Барлық толық ҰБТ сынамалары ашылады. ${fmtPrice(PLANS[0] ? PLANS[0].price : 0)}-дан бастап.<br>
            <button class="btn btn-cta btn-block" style="margin-top:10px;padding:10px" data-act="upgrade">Премиум алу</button></div>`}
          <button class="nav-item sb-logout" data-act="logout"><span class="ni">${ic("logout")}</span>Шығу</button>
        </aside>
        <div class="backdrop" id="backdrop" data-act="close-menu"></div>
        <div class="main-col">
          <header class="header">
            <button class="burger" data-act="menu" aria-label="Мәзір">${ic("menu")}</button>
            <div class="greet">
              <div class="avatar">${esc(initials(u.name))}</div>
              <div style="min-width:0"><h3>Сәлем, ${firstName(u)}!</h3><small>${cheer}</small></div>
            </div>
            <div class="header-right">
              <span class="stat-pill" title="Күн қатарынан дайындық">${ic("flame", 18)} ${streak(u)}<span class="lbl">&nbsp;күн</span></span>
              <span class="stat-pill pts-pill" title="Барлық жинаған балл">${ic("star", 18)} ${fmtNum(u.xp)}<span class="lbl">&nbsp;балл</span></span>
              ${!PREMIUM || u.role === "teacher" ? "" : hasPremium(u) ? `<span class="tariff pro">Премиум · ${fmtDate(u.premiumUntil)} дейін</span>` :
                `<span class="tariff free">Тегін режим</span><button class="btn btn-cta btn-upgrade" data-act="upgrade">${ic("star", 16)}<span class="up-txt">&nbsp;Премиум алу</span></button>`}
              <button class="bell" data-act="bell" aria-label="Хабарламалар">${ic("bell")}${unread ? `<span class="dot"></span>` : ""}</button>
            </div>
            <div id="notif-pop" class="notif-pop hidden"></div>
          </header>
          <main class="content">${state.test && active !== "test" && state.test.mode !== "demo" ? `<a class="card resume-bar" href="#/test">${ic("clock", 20)}<span>Аяқталмаған тест бар: <b>${esc(state.test.title)}</b></span><b class="resume-go">Жалғастыру →</b></a>` : ""}${inner}</main>
        </div>
      </div>`;
  }

  function verifySession() {
    if (Date.now() - (state.verifiedAt || 0) < 60000) return;
    state.verifiedAt = Date.now();
    window.Cloud.verify().then(d => {
      if (d && cloudUser && (d.premiumUntil || 0) !== (cloudUser.premiumUntil || 0)) {
        const was = hasPremium(cloudUser); cloudUser.premiumUntil = d.premiumUntil || 0;
        if (!was && hasPremium(cloudUser)) toast("Премиум ашылды! Барлық тесттер қолжетімді.", "xp");
        if (!location.hash.startsWith("#/test")) render();
      }
    }).catch(e => {
      const code = String((e && e.code) || "");
      if (!e.verdict && /permission-denied|unauthenticated/.test(code)) e = Object.assign(new Error("Сессия ескірді. Қайта кіріңіз."), { verdict: true });  // сервер танымай қалды — ескі деректермен қалып қоймасын
      if (!e.verdict) return;  // интернет үзілсе — оқушыны шығармаймыз (тест жалғаса береді), бір минуттан кейін қайта тексереміз
      saveProgress(); cloudUser = null; state.lb = null; stopTimer(); state.test = null; state.resumeChecked = false; toast(e.message); go("#/login");
    });
  }
  setInterval(() => { if (CLOUD && cloudUser) { state.verifiedAt = 0; verifySession(); } }, 60000);
  // Бет көп сағат ашық тұрса (планшетте күндер бойы), қайта ашылғанда жаңартамыз — премиум, жаңа тесттер, сайттың жаңа нұсқасы жетсін
  const BOOT_AT = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || Date.now() - BOOT_AT < 6 * 3600e3 || location.hash.startsWith("#/test")) return;
    try { saveProgress(); } catch (e) { /* ignore */ }
    (CLOUD && window.Cloud ? window.Cloud.flush() : Promise.resolve()).finally(() => location.reload());
  });

  function renderApp(u, page, arg) {
    const pages = { dashboard: pageDashboard, chapters: pageChapters, chapter: pageChapter, mock: pageMock, mistakes: pageMistakes, real: () => { setTimeout(() => go("#/app/ubt26/real"), 0); return ""; }, ubt26: pageUbt26, plants: pagePlants, leaderboard: pageLeaderboard, settings: pageSettings, filetest: pageFiletest, search: pageSearch, images: pageImages };
    if (CLOUD && u.role === "teacher") pages.teacher = pageTeacher;
    const fn = pages[page] || (CLOUD && u.role === "teacher" ? pageTeacher : pageDashboard);
    app.innerHTML = shell(u, page, fn(u, arg));
    if (page === "teacher" || (!pages[page] && u.role === "teacher")) bindTeacher();
    if (page === "plants") bindPlants();
    if (page === "real" || page === "ubt26") bindReal();
    if (page === "filetest") bindFiletest();
    if (page === "search") chatFocus();
    if (CLOUD) verifySession();
    if (CLOUD && (page === "dashboard" || page === "leaderboard") && (!state.lb || Date.now() - state.lb.at > 60000) && !state.lbLoading) {
      state.lbLoading = true;
      window.Cloud.leaderboard().then(rows => { state.lb = { rows, at: Date.now() }; })
        .catch(e => { console.warn(e); state.lb = { rows: [], at: Date.now() }; })
        .finally(() => { state.lbLoading = false; if (location.hash.startsWith("#/app") && /dashboard|leaderboard|^#\/app$/.test(location.hash)) render(); });
    }
    if (page === "settings") bindSettings(u);
  }

  /* ---- Dashboard ---- */
  function ringSvg(pct, size = 140, stroke = 14) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - pct / 100);
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7C3AED"/><stop offset="1" stop-color="#EC4899"/></linearGradient></defs>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="${stroke}"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="url(#rg)" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" style="transition:stroke-dashoffset .8s"/></svg>`;
  }

  function weekChart(u) {
    const days = [];
    for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push({ k: dayKey(d), l: DAYS[d.getDay()], today: i === 0 }); }
    const max = Math.max(3, ...days.map(d => u.activity[d.k] || 0));
    const total = days.reduce((a, d) => a + (u.activity[d.k] || 0), 0);
    return `<div class="card"><h3>Апталық белсенділік</h3><p class="muted" style="margin:0;font-size:14px">Осы аптада: <b>${total}</b> тест</p>
      <div class="chart">${days.map(d => { const v = u.activity[d.k] || 0; return `
        <div class="col ${d.today ? "today" : ""}"><em>${v || ""}</em><i style="height:${Math.max(4, v / max * 100)}%"></i><span>${d.l}</span></div>`; }).join("")}
      </div></div>`;
  }

  function lbWidget(u, full) {
    const rows = leaderboard(u), me = rows.find(r => r.me) || { rank: 0 };
    if (!rows.length) return `<p class="muted">Әзірге рейтингте ешкім жоқ.</p>`;
    const row = r => `<div class="lb-row ${r.me ? "me" : ""}"><span class="lb-rank ${r.rank <= 3 ? "top" + r.rank : ""}">${r.rank}</span>
      <span class="lb-name">${esc(r.me ? `Сен (${(u.name || "Түлек").split(" ")[0]})` : r.name)}</span>
      <span class="lb-xp">${fmtNum(r.pts)} балл</span><span class="lb-score">${r.best != null ? `ҰБТ: ${fmtBest(r.best)}` : ""}</span></div>`;
    if (full) return rows.map(row).join("");
    return rows.slice(0, 5).map(row).join("") + (me.rank > 5 ? `<div class="lb-gap">⋯</div>${row(me)}` : "");
  }

  function prizeHtml() {
    return CFG.leaderboard && CFG.leaderboard.prize ? `<div class="prize">${ic("gift", 22)}<span>${esc(CFG.leaderboard.prize)}</span></div>` : "";
  }

  function badgesHtml(u) {
    return `<div class="badges">${window.BADGES.map(b => `
      <div class="badge ${u.badges.includes(b.id) ? "" : "locked"}" title="${esc(b.desc)}"><span class="b-ico">${ic(b.icon, 22)}</span><b>${b.title}</b><small>${b.desc}</small></div>`).join("")}</div>`;
  }

  function weakestModule(u) {
    let best = null;
    MODULES.forEach(m => { const p = moduleProgress(u, m.id); if (p.mistakes && (!best || p.mistakes > best.n)) best = { m, n: p.mistakes }; });
    return best;
  }

  function pageDashboard(u) {
    const pct = progressPct(u), avg = avgScore(u), weak = weakestModule(u);
    return `
      <div class="grid dash-top">
        <div class="card ring-card">
          <div class="ring">${ringSvg(pct)}<div class="ring-txt"><div><b>${pct}%</b><span>дайындық</span></div></div></div>
          <div style="flex:1;min-width:0;width:100%">
            <h3>Биология курсы ${pct}% аяқталды</h3>
            <p class="muted" style="margin:0 0 6px;font-size:14px">${Object.keys(u.solved).length} / ${Q.length} сұраққа толық дұрыс жауап бердің</p>
            <div class="target-bar">
              <div class="row-between" style="margin:0 0 6px"><span>Мақсат: <b>${u.target} балл</b></span><span>Қазіргі орташа: <b>${avg} балл</b></span></div>
              <div class="bar"><i style="width:${avg / 50 * 100}%"></i><span class="mark" style="left:calc(${u.target / 50 * 100}% - 1px)"></span></div>
              <p class="hint">${avg >= u.target && u.history.length ? "Мақсатқа жеттің! Енді нәтижені тұрақтандыр." : `Мақсатқа дейін: <b>${Math.max(0, u.target - avg)}</b> балл`}</p>
            </div>
          </div>
        </div>
        ${weekChart(u)}
      </div>

      <h2 class="sec-title">Жылдам бастау</h2>
      <div class="grid g-3">
        <button class="qa-card qa-1" data-act="goto-mock"><span class="qa-ico">${ic("target", 26)}</span><h3>ҰБТ сынамасын бастау</h3>
          <p>${MOCK_SIZE} сұрақ · уақытты өзің таңда: ${MOCK_OPTS.join(" / ")} минут</p><span class="go">Бастау ${ic("arrow", 18)}</span></button>
        <button class="qa-card qa-2" data-act="start-mistakes"><span class="qa-ico">${ic("refresh", 26)}</span><h3>Қатемен жұмыс</h3>
          <p>Қате жауап берген сұрақтарыңнан тест</p>
          ${weak ? `<span class="warn">Сізде ${weak.m.abl} ${weak.n} қате бар, қайталау керек!</span>` : `<span class="warn">Әзірге қате жоқ</span>`}
          <span class="go">Қайталау ${ic("arrow", 18)}</span></button>
        <button class="qa-card qa-3" data-act="start-express"><span class="qa-ico">${ic("bolt", 26)}</span><h3>Күнделікті ${EXPRESS_SIZE} сұрақтық экспресс-тест</h3>
          <p>Барлық тараулардан жылдам жаттығу</p><span class="go">Бастау ${ic("arrow", 18)}</span></button>
      </div>
`;
  }

  const chNum = i => String(i + 1).padStart(2, "0");
  function chapterCard(u, m, i) {
    const p = moduleProgress(u, m.id), pct = p.total ? Math.round(p.solved / p.total * 100) : 0;
    return `<a class="card module-card" href="#/app/chapter/${m.id}" style="color:inherit">
      <div class="m-head"><span class="m-num">${chNum(i)}</span><div><h4>${m.title}</h4><small>${m.desc}</small></div></div>
      ${p.total ? `<div class="bar"><i style="width:${pct}%"></i></div>
      <div class="m-foot"><span>${pct}% · ${p.solved}/${p.total} сұрақ</span><span>${p.mistakes ? `<span class="err-txt">${p.mistakes} қате</span>` : ""}</span></div>` :
      `<div class="m-foot"><span>Сұрақтар жақында қосылады</span></div>`}</a>`;
  }

  /* ---- Chapters ---- */
  function pageChapters(u) {
    return `<h1 class="page-title">Тараулық тест</h1><p class="page-sub">Тарауды таңда — сол тарау бойынша тест тапсыр.</p>
      <div class="grid g-3">${MODULES.map((m, i) => chapterCard(u, m, i)).join("")}</div>`;
  }

  function pageChapter(u, id) {
    const i = MODULES.findIndex(x => x.id === id);
    if (i < 0) return pageChapters(u);
    const m = MODULES[i], p = moduleProgress(u, id), pct = p.total ? Math.round(p.solved / p.total * 100) : 0;
    const ch = CHAPTERS.find(c => c.module === id);
    const best = tid => { const h = u.history.filter(x => x.testId === tid); if (!h.length) return null; const b = h.reduce((a, x) => (x.score || 0) > (a.score || 0) ? x : a); return `${b.score}/${b.max}`; };
    const tests = ch ? `${ch.note ? `<div class="card ch-note">${ic("bulb", 24)}<span>${esc(ch.note)}</span></div>` : ""}
      ${ch.tests.length > 1 ? `<p class="hint" style="margin:-4px 0 10px">${u.role === "teacher" ? "Мұғалім аккаунты: барлық тесттер ашық." : "Тесттер ретімен ашылады: алдыңғы тестті тапсырсаң, келесісі ашылады."}</p>` : ""}
      <div class="grid g-3 ch-tests">${ch.tests.map((t, k) => { const b = best(t.id), paid = k > 0 && !hasPremium(u),  // бақылау тесттері де — премиум
          open = !paid && (k === 0 || t.exam || u.role === "teacher" || u.history.some(h => h.testId === ch.tests[k - 1].id)); return `
        <div class="card test-card ${open ? "" : "locked"} ${paid ? "paid" : ""}"><div class="tc-top"><b>${esc(t.title)}</b>${t.secret ? `<span class="tag t-multi">${ic("lock", 14)} Тек сізге көрінеді</span>` : ""}${t.exam && !paid ? `<span class="tc-tags"><span class="tag t-context">${ic("clock", 14)} Бақылау тесті</span>${PREMIUM ? `<span class="tag t-multi">${ic("star", 14)} Премиум</span>` : ""}</span>` : t.exam && PREMIUM ? `<span class="tag t-multi">${ic("star", 14)} Премиум</span>` : b != null && !paid ? `<span class="tag t-single">Ең жақсы: ${b}</span>` : PREMIUM && k === 0 ? `<span class="tag t-single">Тегін</span>` : PREMIUM && (paid || open) ? `<span class="tag t-multi">${ic("star", 14)} Премиум</span>` : open ? "" : `<span class="tag">${ic("lock", 14)} Құлыптаулы</span>`}</div>
          <small class="muted">${t.questions.length} тапсырма · бір жауапты, ${t.questions.some(q => q.type === "context") ? "контекстік, " : ""}көп жауапты${t.questions.some(q => q.type === "match") ? ", сәйкестендіру" : ""}${t.questions.some(q => q.type === "write") ? ", жазып жауап беру" : ""}</small>
          ${paid ? `<button class="btn btn-primary btn-block" data-act="upgrade">${ic("lock", 16)} Премиум алу</button>` :
            open ? `<button class="btn btn-cta btn-block" data-act="start-ch" data-id="${t.id}">${inProgId(u) === t.id ? "Жалғастыру" : b != null ? "Қайта тапсыру" : "Бастау"}</button>` :
            `<button class="btn btn-ghost btn-block" disabled>Алдыңғы тест тапсырылғаннан кейін ашылады</button>`}</div>`; }).join("")}${secretCards(u, id)}</div>` : "";
    return `<a href="#/app/chapters" class="back-link">← Барлық тараулар</a>
      <div class="card chapter-head">
        <span class="m-num m-num-lg">${chNum(i)}</span>
        <div style="flex:1;min-width:200px"><h1 class="page-title">${m.title}</h1><p class="muted" style="margin:0 0 10px">${m.desc}</p>
          ${p.total ? `<div class="bar"><i style="width:${pct}%"></i></div><small class="muted">${pct}% аяқталды · ${p.total} сұрақ · ${p.mistakes} қате</small>` :
            `<small class="muted">Бұл тарауға сұрақтар жақында қосылады.</small>`}</div>
        ${p.total ? `<div class="chapter-actions">
          ${ch ? "" : `<button class="btn btn-cta btn-lg" data-act="start-topic" data-id="${m.id}">Тестті бастау</button>`}
          ${p.mistakes ? `<button class="btn btn-ghost btn-lg" data-act="start-mistakes" data-id="${m.id}">Қатемен жұмыс</button>` : ""}
        </div>` : ""}
      </div>
      ${tests}
      <div class="card">${rulesHtml()}</div>`;
  }

  /* ---- Mock ---- */
  function rulesHtml() {
    return `<div class="rules"><h3>Балл жүйесі</h3><p class="muted" style="margin:0">Ресми ҰБТ жүйесі: бір дұрыс жауапты және контекстік сұрақ — 1 балл, бірнеше дұрыс жауапты — 2 балл. Бір қате нұсқа белгіленсе — 1 балл төмендейді, екі және одан көп қате немесе 4 және одан көп нұсқа белгіленсе — 0 балл.</p>
      <table><thead><tr><th>Дұрыс жауап саны</th><th>Толық балл</th><th>1 балл</th><th>0 балл</th></tr></thead><tbody>
      <tr><td>3 дұрыс жауап</td><td>3-еуі де дұрыс — 2 балл</td><td>2 дұрыс; 2 дұрыс + 1 қате</td><td>1 дұрыс; 4 және одан көп нұсқа белгіленсе</td></tr>
      <tr><td>2 дұрыс жауап</td><td>2-еуі де дұрыс — 2 балл</td><td>1 дұрыс; 2 дұрыс + 1 қате; 1 дұрыс + 1 қате</td><td>2 және одан көп қате; 4 және одан көп нұсқа</td></tr>
      <tr><td>Көп жауапты, 1 дұрыс жауап</td><td>Тек дұрыс жауап — 2 балл</td><td>Дұрыс + 1 қате</td><td>2 және одан көп қате</td></tr>
      <tr><td>Бір жауапты сұрақ</td><td>Дұрыс жауап — 1 балл</td><td>—</td><td>Қате жауап</td></tr>
      <tr><td>Сәйкестендіру</td><td>2 сәйкестік те дұрыс — 2 балл</td><td>1 сәйкестік дұрыс</td><td>Екеуі де қате</td></tr></tbody></table></div>`;
  }

  function pageMock(u, folderId) {
    const folder = FOLDERS.find(f => f.id === folderId);
    const passed = id => u.history.some(h => h.testId === id);
    const done = f => f.tests.filter(t => passed(t.id)).length;
    const teacher = u.role === "teacher";
    const isOpen = (f, k) => teacher || k === 0 || passed(f.tests[k - 1].id);
    const best = id => { const h = u.history.filter(x => x.testId === id); if (!h.length) return null; const b = h.reduce((a, x) => (x.score || 0) > (a.score || 0) ? x : a); return `${b.score}/${b.max}`; }; // тесттің өз балы
    return `<h1 class="page-title">ҰБТ сынамасы және Нағыз ҰБТ базасы</h1><p class="page-sub">Нақты ҰБТ форматындағы нұсқалар мен нағыз ҰБТ сұрақтары. Уақытты таңдап, тестті баста.</p>
      <div class="card" style="margin-bottom:16px"><div class="row-between" style="margin:0">
        <b>Уақыт:</b><div class="chips">${MOCK_OPTS.map(m => `<button class="chip ${state.mockMin === m ? "active" : ""}" data-act="mock-min" data-m="${m}">${m} минут</button>`).join("")}</div></div></div>
      ${folder ? `<a href="#/app/mock" class="back-link">← Барлық папкалар</a>
        <div class="folder">
          <div class="folder-head">${ic("layers", 22)}<h2>${esc(folder.title)}</h2>${folder.tests.length ? `<span class="muted">${done(folder)}/${folder.tests.length} тапсырылды</span>` : ""}</div>
          ${folder.desc ? `<div class="folder-desc">${ic("book", 20)}<span>${esc(folder.desc)}</span></div>` : ""}
          ${!folder.tests.length ? "" : teacher ? `<p class="hint" style="margin-top:-6px">Мұғалім аккаунты: барлық тесттер ашық.</p>` : `<p class="hint" style="margin-top:-6px">Тесттер ретімен ашылады: алдыңғы тестті тапсырсаң, келесісі ашылады.</p>`}
          ${folder.tests.length ? "" : `<div class="card empty"><p>Бұл папкаға тесттер жақында қосылады.</p></div>`}
          <div class="grid g-3">${folder.tests.map((t, k) => { const b = best(t.id), paid = k > 0 && !hasPremium(u), open = !paid && isOpen(folder, k); return `
            <div class="card test-card ${open ? "" : "locked"} ${paid ? "paid" : ""}">
              <div class="tc-top"><b>${esc(t.title)}</b>${k === 0 && PREMIUM ? `<span class="tag t-single">Тегін</span>` : b != null ? `<span class="tag t-single">Ең жақсы: ${b}</span>` : paid ? `<span class="tag t-multi">${ic("star", 14)} Премиум</span>` : open ? "" : `<span class="tag">${ic("lock", 14)} Құлыптаулы</span>`}</div>
              ${t.sub ? `<small class="tc-sub">${esc(t.sub)}</small>` : ""}
              <small class="muted">${t.questions.length} тапсырма · ${t.noTimer ? "уақыт шектеусіз" : state.mockMin + " минут"}${k === 0 && b != null ? ` · ең жақсы: ${b}` : ""}</small>
              ${paid ? `<button class="btn btn-primary btn-block" data-act="upgrade">${ic("lock", 16)} Премиум алу</button>` :
                open ? `<button class="btn btn-cta btn-block" data-act="start-test" data-id="${t.id}">${inProgId(u) === t.id ? "Жалғастыру" : b != null ? "Қайта тапсыру" : "Бастау"}</button>` :
                `<button class="btn btn-ghost btn-block" disabled>${esc(folder.tests[k - 1].title)} тапсырылғаннан кейін ашылады</button>`}
            </div>`; }).join("")}</div>
        </div>` : FOLDERS.length ? `<div class="grid g-3">${FOLDERS.map(f => `
          <a class="card folder-card" href="#/app/mock/${f.id}">
            <span class="fc-ico">${ic("layers", 26)}</span>
            <div><h3 style="margin:0 0 4px">${esc(f.title)}</h3><small class="muted">${f.tests.length ? `${f.tests.length} тест · ${done(f)} тапсырылды` : "Жақында қосылады"}</small></div>
            <div class="bar" style="width:100%"><i style="width:${f.tests.length ? done(f) / f.tests.length * 100 : 0}%"></i></div>
          </a>`).join("")}</div>` : `<div class="card empty"><p>Сынама тесттері жақында қосылады.</p></div>`}`;
  }

  // Соңғы сынамалар және балл жүйесі («Қатемен жұмыс» бетінде)
  function recentMocksHtml(u) {
    // ҰБТ сынамалары + бақылау тесттері (exam): әрқайсысының қатесінен жеке тест
    const examIds = new Set(CH_TESTS.filter(t => t.exam).map(t => t.id));
    const mocks = u.history.filter(h => h.mode === "mock" || examIds.has(h.testId)).slice(-10).reverse();
    return `<div class="grid g-2" style="margin-top:16px">
        <div class="card"><h3>Соңғы сынамалар мен бақылау тесттері</h3>
          ${mocks.length ? mocks.map(h => {
            const wrong = (h.wrong || []).filter(id => QBY[id]);
            return `<div class="lb-row hist-row"><span class="lb-name hist-date">${fmtDate(h.date)}</span><span class="muted hist-title">${esc(h.title || "")}</span>
              <span class="lb-xp">${h.score}/${h.max}</span>
              ${wrong.length ? `<button class="btn btn-ghost btn-sm" data-act="start-hist" data-d="${h.date}">Қатемен жұмыс (${wrong.length})</button>` : `<span class="tag">Қате жоқ</span>`}</div>`; }).join("") :
            `<p class="muted">Әзірге сынама тапсырылмаған. Алғашқысын баста!</p>`}
        </div>
        <div class="card">${rulesHtml()}</div>
      </div>`;
  }

  /* ---- Mistakes ---- */
  function pageMistakes(u) {
    const ids = Object.keys(u.mistakes).filter(id => QBY[id]);
    if (!ids.length) return `<h1 class="page-title">Қатемен жұмыс</h1>
      <div class="card empty"><div class="e-ico">${ic("check", 40)}</div><h3>Қате сұрақтар жоқ</h3><p>Тест тапсыр — қате жауап берген сұрақтарыңнан осында тест құрылады.</p>
      <button class="btn btn-primary" data-act="start-express">Экспресс-тест тапсыру</button></div>${recentMocksHtml(u)}`;
    const byMod = MODULES.map(m => ({ m, list: ids.filter(id => QBY[id].module === m.id) })).filter(x => x.list.length);
    return `<h1 class="page-title">Қатемен жұмыс</h1><p class="page-sub">Осы уақытқа дейін тапсырған тесттеріңде қате жауап берген <b>${ids.length}</b> сұрақтан тест құрылады. Дұрыс жауап берсең, сұрақ тізімнен шығады. Түзетілгені: <b>${u.fixed}</b></p>
      <button class="btn btn-cta btn-lg" data-act="start-mistakes" style="margin-bottom:16px">Тестті бастау · ${ids.length} сұрақ</button>
      <div class="grid g-2">${byMod.map(x => `
        <div class="card"><div class="row-between" style="margin:0 0 10px"><h3 style="margin:0">${x.m.title} <span class="muted">· ${x.list.length}</span></h3>
          <button class="btn btn-ghost btn-sm" data-act="start-mistakes" data-id="${x.m.id}">Тест</button></div>
          ${x.list.map(id => `<p class="mistake-q">${QBY[id].q}</p>`).join("")}</div>`).join("")}
      </div>${recentMocksHtml(u)}`;
  }

  /* ---- ҰБТ-да жиі кездесетін сұрақтар: күніне 20 сұрақ + жазбаша тест ---- */
  const RQ = window.REAL_UBT || [];
  const RQ_PER = 20, RQ_QUIZ = 7, RQ_DAYS = Math.ceil(RQ.length / RQ_PER);
  const rqDay = d => RQ.slice((d - 1) * RQ_PER, d * RQ_PER).map((x, j) => Object.assign({ n: (d - 1) * RQ_PER + j + 1 }, x));
  function rqOpenDays(u) {
    if (u.role === "teacher") return RQ_DAYS;
    if (!u.realStart) { u.realStart = dayKey(); saveUser(u); }
    const passed = Math.round((new Date(dayKey() + "T00:00") - new Date(u.realStart + "T00:00")) / 864e5);
    return Math.max(1, Math.min(RQ_DAYS, passed + 1));
  }
  // Жауапты салыстыру: регистр, қазақ әріптері (ә→а, қ→к …), сызықша, бос орын, бір әріп қатесі есепке алынбайды
  const RQ_FOLD = { "ә": "а", "ғ": "г", "қ": "к", "ң": "н", "ө": "о", "ұ": "у", "ү": "у", "һ": "х", "і": "и", "ы": "и", "й": "и", "ё": "е", "ъ": "", "ь": "",
    a: "а", e: "е", o: "о", p: "р", c: "с", x: "х", k: "к", m: "м", h: "н", t: "т", b: "в", y: "у" };
  const rqNorm = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, m => /[,.]/.test(m) ? "." : " ")
    .replace(/(\d)\.(?=\d)/g, "$1,").replace(/\./g, " ").replace(/./g, ch => RQ_FOLD[ch] ?? ch).replace(/\s+/g, " ").trim();
  function rqDist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    let p = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
    return p[b.length];
  }
  function rqMatch(x, ans) {
    const v = rqNorm(ans); if (!v) return false;
    return x.k.some(k => { const w = rqNorm(k); if (v === w || v.replace(/ /g, "") === w.replace(/ /g, "")) return true;
      if (/^[a-zа-я]{3,5}$/i.test(k) && k === k.toUpperCase()) return [...v].sort().join("") === [...w].sort().join("");
      return !/\d/.test(w) && w.length >= 5 && rqDist(v, w) <= (w.length >= 10 ? 2 : 1); });
  }
  const RQ_NUM = ["", "бір", "екі", "үш", "төрт"];
  function rqHint(x) {
    const k = x.k[0];
    if (/\d/.test(k)) return /\p{L}/u.test(k) ? "Жауабын санмен, өлшем бірлігімен жаз" : "Жауабын санмен жаз";
    if (k.length <= 5 && k === k.toUpperCase()) return "Жауабы әріптерден тұрады";
    const n = k.trim().split(/\s+/).length;
    return `Жауабы ${RQ_NUM[n] || n} сөзден тұрады`;
  }
  function rqStart(day, only) {
    const pool = only || shuffle(rqDay(day).filter(x => x.k)).slice(0, RQ_QUIZ);
    state.rq = { day, qs: pool, i: 0, ans: [], ok: [], checked: false, fix: !!only };
  }
  // Жауап: бірнеше тармақ болса — тізім (әр сөйлем жеке жолда, алдында нүкте)
  const rqAnswerHtml = a => { const l = String(a).split("\n").filter(Boolean); return l.length > 1 ? `<ul class="qa-list">${l.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : esc(l[0] || ""); };

  function pageReal(u, arg) {
    const title = `<h1 class="page-title">ҰБТ-да жиі кездесетін сұрақтар тізімі</h1>`;
    if (!RQ.length) return title + `<div class="card empty"><div class="e-ico">${ic("book", 40)}</div><h3>Сұрақтар жақында қосылады</h3><p>Бұл бөлімде нақты ҰБТ-да келген сұрақтар мен олардың жауаптары болады.</p></div>`;
    const open = rqOpenDays(u), done = u.realDone || {}, prem = hasPremium(u);
    const paid = d => d > 1 && !prem; // тегін нұсқада тек 1-күн ашық
    let day = +arg || 0;
    if (!day || day > RQ_DAYS) { day = 1; for (let d = 1; d <= open && !paid(d); d++) { day = d; if (!done["d" + d]) break; } }
    const banner = `<div class="card rq-banner">${ic("flame", 26)}<div><b>Әр күн сайын саған жаттауға арналған ${RQ_PER} сұрақ ашылады.</b>
      <span>Жаттап, қатемен жұмыс жасау маңызды.</span></div></div>`;
    const chips = `<div class="chips rq-days">${Array.from({ length: RQ_DAYS }, (_, j) => j + 1).map(d => {
      const r = done["d" + d], lock = d > open;
      return lock ? `<span class="chip rq-lock" title="${d - open} күннен кейін ашылады">${ic("lock", 14)} ${d}-күн</span>`
        : paid(d) ? `<a class="chip rq-paid ${d === day ? "active" : ""}" href="#/app/real/${d}">${ic("star", 14)} ${d}-күн</a>`
        : `<a class="chip ${d === day ? "active" : ""}" href="#/app/real/${d}">${r ? ic("check", 14) + " " : ""}${d}-күн${r ? ` · ${r.s}/${r.n}` : ""}</a>`; }).join("")}</div>`;
    const head = title + `<p class="page-sub">Барлығы ${RQ.length} сұрақ · ${RQ_DAYS} күн · ашылғаны: ${open}-күнге дейін</p>` + banner + chips;
    if (paid(day)) return head + `<div class="card pl-locked"><div class="pl-lock-ico">${ic("lock", 30)}</div>
        <h2>${day}-күн — премиум</h2>
        <p class="muted">Тегін нұсқада 1-күннің ${RQ_PER} сұрағы ашық. Қалған ${RQ.length - RQ_PER} сұрақ, күн сайын жаңа ${RQ_PER} сұрақ және «Жаттап аяқтадым» тесті премиум нұсқада ашылады.</p>
        <button class="btn btn-cta btn-lg" data-act="upgrade">${ic("star", 18)} Премиум алу</button></div>`;
    if (day > open) return head + `<div class="card empty"><div class="e-ico">${ic("lock", 40)}</div><h3>${day}-күн әлі ашылмаған</h3><p>Бұл сұрақтар ${day - open} күннен кейін ашылады. Әзірге ашылған күндерді жатта.</p></div>`;

    const R = state.rq && state.rq.day === day ? state.rq : null;
    if (R) return head + rqQuizHtml(u, R);
    const list = rqDay(day), r = done["d" + day];
    return head + `<div class="row-between rq-top"><h2 style="margin:0">${day}-күн · ${list.length} сұрақ</h2>${r ? `<span class="tag">Соңғы нәтиже: ${r.s}/${r.n}</span>` : ""}</div>
      <div class="grid g-2">${list.map(x => `
        <div class="card qa-item"><div class="q-meta"><span class="tag">${x.n}</span></div>
          <p class="qa-q">${esc(x.q)}</p><div class="qa-a"><b>Жауабы:</b> ${rqAnswerHtml(x.a)}</div>
          ${(x.img || []).map(s => `<img class="rq-img" src="${s}" alt="" loading="lazy">`).join("")}</div>`).join("")}
      </div>
      <div class="card rq-finish"><div><h3 style="margin:0 0 4px">Жаттап болдың ба?</h3><p class="muted" style="margin:0">Батырманы бас — осы күннің сұрақтарынан ${Math.min(RQ_QUIZ, list.filter(x => x.k).length)} сұрақ беріледі. Жауабын өзің жазасың.</p></div>
        <button class="btn btn-cta btn-lg" data-act="rq-start" data-d="${day}">${ic("check", 18)} Жаттап аяқтадым</button></div>`;
  }

  /* ---- 2026 жылғы ҚАҢТАР, НАУРЫЗ, НАҒЫЗ ҰБТ-да келген сұрақтар (js/ubt26.js): папкалар → сұрақ-жауап ---- */
  const U26 = (window.UBT26 || []).map(x => x.src ? Object.assign({}, x, { items: window[x.src] || [] }) : x), U26_PER = 20;  // src — басқа бөлімнің сұрақтары (REAL_UBT)
  const u26Paid = (u, part) => part > 1 && !hasPremium(u);  // мұғалім: әр папканың алғашқы 20 сұрағы тегін, қалғаны премиум
  function pageUbt26(u, arg) {
    const title = `<h1 class="page-title">2026 жылғы – Қаңтар, Наурыз, Нағыз ҰБТ-да келген сұрақтар тізімі</h1>`;
    const [fid, part] = String(arg || "").split("-"), f = U26.find(x => x.id === fid);
    if (!f || !f.items.length) return title + `<p class="page-sub">2026 жылғы ҰБТ-да келген сұрақтар мен олардың жауаптары. Папканы таңда.</p>
      <div class="grid g-3">${U26.map(x => `
        <a class="card folder-card" ${x.items.length ? `href="#/app/ubt26/${x.id}"` : ""}>
          <span class="fc-ico">${ic(x.items.length ? "book" : "clock", 26)}</span>
          <div><h3 style="margin:0 0 4px">${esc(x.title)}</h3><small class="muted">${x.items.length ? `${x.items.length} сұрақ-жауап${hasPremium(u) ? "" : ` · алғашқы ${U26_PER} сұрақ тегін`}` : "Жақында қосылады"}</small></div>
        </a>`).join("")}</div>`;
    const parts = Math.ceil(f.items.length / U26_PER), k = Math.min(parts, Math.max(1, +part || 1));
    const chips = parts > 1 ? `<div class="chips rq-days u26-parts">${Array.from({ length: parts }, (_, j) => j + 1).map(j =>
      `<a class="chip ${u26Paid(u, j) ? "rq-paid" : ""} ${j === k ? "active" : ""}" href="#/app/ubt26/${f.id}-${j}">${u26Paid(u, j) ? ic("star", 14) + " " : ""}${(j - 1) * U26_PER + 1}–${Math.min(j * U26_PER, f.items.length)}</a>`).join("")}</div>` : "";
    const list = f.items.slice((k - 1) * U26_PER, k * U26_PER);
    const sub = `<p class="page-sub"><a href="#/app/ubt26">← Папкалар</a> · <b>${esc(f.title)}</b> · ${f.items.length} сұрақ</p>${chips}`;
    if (u26Paid(u, k)) return title + sub + `<div class="card pl-locked"><div class="pl-lock-ico">${ic("lock", 30)}</div>
        <h2>${(k - 1) * U26_PER + 1}–${Math.min(k * U26_PER, f.items.length)} сұрақтар — премиум</h2>
        <p class="muted">Тегін нұсқада алғашқы ${U26_PER} сұрақ ашық. Қалған ${f.items.length - U26_PER} сұрақ премиум нұсқада ашылады.</p>
        <button class="btn btn-cta btn-lg" data-act="upgrade">${ic("star", 18)} Премиум алу</button></div>`;
    const key = f.id + "-" + k, R = state.rq && state.rq.u26 && state.rq.day === key ? state.rq : null;
    if (R) return title + sub + rqQuizHtml(u, R);
    const r = (u.realDone || {})["u26-" + key], nq = Math.min(RQ_QUIZ, list.filter(x => x.k).length);
    return title + sub + (r ? `<div class="rq-top"><span class="tag">Соңғы нәтиже: ${r.s}/${r.n}</span></div>` : "") + `
      <div class="grid g-2">${list.map((x, j) => `
        <div class="card qa-item"><div class="q-meta"><span class="tag">${(k - 1) * U26_PER + j + 1}</span></div>
          <p class="qa-q">${esc(x.q)}</p><div class="qa-a"><b>Жауабы:</b> ${rqAnswerHtml(x.a)}</div>
          ${(x.img || []).map(s => `<img class="rq-img" src="${s}" alt="" loading="lazy">`).join("")}</div>`).join("")}
      </div>${nq ? `<div class="card rq-finish"><div><h3 style="margin:0 0 4px">Жаттап болдың ба?</h3><p class="muted" style="margin:0">Батырманы бас — осы ${list.length} сұрақтан ${nq} сұрақ беріледі. Жауабын өзің жазасың.</p></div>
        <button class="btn btn-cta btn-lg" data-act="u26-start" data-d="${key}">${ic("check", 18)} Жаттап аяқтадым</button></div>` : ""}
      ${k < parts ? `<div style="margin-top:16px"><a class="btn btn-ghost" href="#/app/ubt26/${f.id}-${k + 1}">Келесі ${U26_PER} сұрақ ${ic("arrow", 18)}</a></div>` : ""}`;
  }

  function rqQuizHtml(u, R) {
    const total = R.qs.length;
    if (R.i >= total) {
      const s = R.ok.filter(Boolean).length, wrong = R.qs.filter((_, j) => !R.ok[j]);
      return `<div class="card rq-result"><div class="e-ico">${ic(s === total ? "trophy" : "target", 40)}</div>
        <h2>${R.fix ? "Қатемен жұмыс" : R.label || R.day + "-күн тесті"}: ${s}/${total}</h2>
        <p class="muted">${s === total ? "Керемет! Барлығы дұрыс." : "Қате жауаптарыңды қайта жаттап, қатемен жұмыс жаса."}</p>
        ${wrong.length ? `<div class="rq-wrong">${wrong.map(x => `<div class="qa-item rq-w"><p class="qa-q">${esc(x.kq || x.q)}</p>
          <p class="rq-your">Сенің жауабың: <s>${esc(R.ans[R.qs.indexOf(x)] || "—")}</s></p><div class="qa-a"><b>Дұрыс жауабы:</b> ${esc(x.k[0])}</div></div>`).join("")}</div>` : ""}
        <div class="rq-btns">${wrong.length ? `<button class="btn btn-cta" data-act="rq-fix">Қатемен жұмыс (${wrong.length})</button>` : ""}
          <button class="btn btn-primary" data-act="${R.u26 ? "u26-start" : "rq-start"}" data-d="${R.day}">Қайта тапсыру</button>
          <button class="btn btn-ghost" data-act="rq-back">Сұрақтарға оралу</button></div></div>`;
    }
    const x = R.qs[R.i], ok = R.ok[R.i];
    return `<div class="card rq-quiz">
      <div class="row-between"><span class="tag">Сұрақ ${R.i + 1} / ${total}</span><span class="muted">Дұрыс: ${R.ok.filter(Boolean).length}</span></div>
      <div class="pl-prog-bar rq-bar"><i style="width:${R.i / total * 100}%"></i></div>
      <p class="rq-q">${esc(x.kq || x.q)}</p>
      <p class="rq-hint">${ic("bulb", 15)} ${rqHint(x)}</p>
      <input id="rq-inp" class="input rq-inp ${R.checked ? (ok ? "ok" : "bad") : ""}" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Жауабын жаз…" value="${esc(R.ans[R.i] || "")}" ${R.checked ? "disabled" : ""}>
      ${R.checked ? `<div class="rq-fb ${ok ? "ok" : "bad"}">${ok ? ic("check", 18) + " Дұрыс!" : ic("refresh", 18) + " Қате."} Жауабы: <b>${esc(x.k[0])}</b></div>
        <button class="btn btn-cta" data-act="rq-next">${R.i + 1 < total ? "Келесі сұрақ" : "Нәтижені көру"} ${ic("arrow", 18)}</button>`
        : `<button class="btn btn-primary" data-act="rq-check">Тексеру</button>`}
      <button class="btn btn-ghost btn-sm rq-cancel" data-act="rq-back">Тестті тоқтату</button></div>`;
  }
  function bindReal() {
    const inp = $("#rq-inp"); if (!inp || inp.disabled) return;
    inp.focus();
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); actions["rq-check"](); } });
  }

  /* ---- Негізгі жаттау керек ақпараттар (ботаника, дәрумендер, жұқпалы аурулар, қорықтар, Қызыл кітап) ---- */
  const NOTE_FILES = [{ id: "plants", title: "Ботаникадағы өсімдіктер тізімі", icon: "seed", unit: "белгі",
    desc: "2027 жылға жаңартылған кесте. ҰБТ-да өсімдіктердің мысалдары жиі сұралады — осы тізімді жаттап ал!",
    matchQ: "Белгілерді өсімдіктермен сәйкестендіріңіз", search: "Өсімдікті немесе белгіні іздеу… (мысалы: қызғалдақ)",
    groups: (window.PLANTS || []).map(g => g.id === "origin" ? Object.assign({ noMulti: true }, g) : g) }].concat(window.NOTES || []);
  NOTE_FILES.forEach(n => { n.groups.forEach(g => { g.entity = n.entity && !g.general; g.noMultiF = n.noMultiF || []; });
    n.rows = [].concat(...n.groups.map(g => g.rows.map(([f, p], i) => ({ id: g.id + "-" + i, g, f, p })))); });
  const noteFile = id => NOTE_FILES.find(n => n.id === id);
  // Тегтер: «;» болса — бөліктерге (әр бөлік бір тег), әйтпесе үтір бойынша
  const plantTags = p => {
    if (p.includes(";")) return p.split(/\s*;\s*/).filter(Boolean);
    if (/[()—]/.test(p)) return null;
    const parts = p.split(/\s*,\s*/).filter(Boolean); return parts.every(x => x.length <= 42) ? parts : null;
  };
  const plantsHtml = p => { const t = plantTags(p); return t ? t.map(x => `<span class="pl-tag">${esc(x)}</span>`).join("") : `<span class="pl-text">${esc(p)}</span>`; };
  // «Өзіңді тексер» көп жауапты сұрақтары үшін жеке атаулар (жақшасы, ұзын түсіндірмесі жоқ жолдардан)
  const plantNames = r => {
    if (r.g.noMulti || (r.g.entity && r.g.noMultiF.includes(r.f))) return null;
    if (/[()—]|\d/.test(r.p)) return null;
    const names = [].concat(...r.p.split(/\s*[;,]\s*/).map(x => x.replace(/^[^:]+:\s*/, "").split(/\s+(?:және|мен|немесе)\s+/))).map(x => x.trim()).filter(Boolean);
    return names.length && names.every(x => x.length <= 28 && !/\s.*\s.*\s/.test(x)) ? names : null;
  };
  const PQ_SIZE = { single: 14, multi: 10, match: 6 };
  const PQ_STOP = new Set(["өсімдіктер", "өсімдік", "тұқымдастар", "тұқымдас", "дақылдары", "дақылдар", "дақылдардың", "көптеген", "жеміс", "көкөніс", "және", "немесе", "кейбір", "сатыдағы", "ағаштар", "ағаштары", "түрлері", "жапырақтары", "жапырағы", "дәрумені", "дәрумендер", "облысы", "синдромы", "синдром", "трисомиясы", "хромосоманың", "бактериялар", "саңырауқұлақтар"]);
  const pqWords = r => new Set(r.p.toLowerCase().replace(/[^a-zа-яәғқңөұүһіё\s-]/gi, " ").split(/\s+/).filter(w => w.length >= 4 && !PQ_STOP.has(w)).map(w => w.slice(0, 6)));
  const pqClash = (a, b) => { const A = pqWords(a); for (const w of pqWords(b)) if (A.has(w)) return true; return a.p === b.p; };
  // көп жауапты сұрақта дұрыс жауапқа ұқсас (түбірі ортақ) нұсқа болмасын
  const pqStems = t => t.toLowerCase().split(/[\s,;()]+/).filter(w => w.length >= 3).map(w => w.slice(0, 4));
  // бір жауапты сұрақтың қате нұсқалары: сол тақырыптан, түрі (сан бар/жоқ) және ұзындығы ұқсас
  const pqLike = (x, r) => (r.g.entity ? (x.f === r.f) * 6 + (x.g.entity && x.g !== r.g) : (x.g === r.g) * 4) + (/\d/.test(x.p) === /\d/.test(r.p)) * 2 + ((x.p.length <= 30) === (r.p.length <= 30));
  const pqAsk = r => r.g.entity ? `${r.g.title} — ${r.f.charAt(0).toLowerCase() + r.f.slice(1)}` : r.g.ask ? r.g.ask.replace("{f}", r.f) : r.f;
  function buildPlantQuiz(file) {
    const N = noteFile(file) || NOTE_FILES[0], ROWS = N.rows;
    const rows = shuffle(ROWS), used = new Set(), qs = [];
    const short = r => r.p.length <= 75 && r.f.length <= 140;
    const take = r => { used.add(r.id); return r; };
    // көп жауапты: кемінде 3 атауы бар жол → 3 дұрыс + 3 басқа жолдардан
    for (const r of rows) {
      if (qs.filter(q => q.type === "multi").length >= PQ_SIZE.multi) break;
      const names = plantNames(r); if (!names || names.length < 3 || used.has(r.id)) continue;
      const correct = shuffle(names).slice(0, 3);
      const own = pqStems(r.p);
      const near = x => x !== r && (r.g.entity ? x.f === r.f : x.g === r.g);
      const pool = shuffle([].concat(...ROWS.filter(near).map(x => plantNames(x) || []))).concat(shuffle([].concat(...ROWS.filter(x => x !== r && !near(x)).map(x => plantNames(x) || []))))
        .filter((x, k, a) => a.indexOf(x) === k && !names.includes(x) && !pqStems(x).some(w => own.some(o => o.startsWith(w) || w.startsWith(o))));
      if (pool.length < 3) continue;
      const opts = shuffle(correct.concat(pool.slice(0, 3)));
      qs.push({ type: "multi", row: take(r), q: pqAsk(r), options: opts, correct: correct.map(c => opts.indexOf(c)) });
    }
    // сәйкестендіру: бір тақырыптағы екі жол
    for (const g of shuffle(N.groups)) {
      if (qs.filter(q => q.type === "match").length >= PQ_SIZE.match) break;
      const cand = shuffle(ROWS.filter(x => x.g === g && !used.has(x.id) && short(x) && x.f.length <= 90));
      if (cand.length < 4) continue;
      const pick = [];
      // matchApart: мағынасы жақын қасиеттер (мыс. кариотипі мен себебі) бір сәйкестендіруде бірге келмейді
      const apart = (x, y) => (N.matchApart || []).some(set => set.includes(x.f) && set.includes(y.f));
      for (const x of cand) { if (pick.length < 4 && pick.every(y => !pqClash(x, y) && !apart(x, y))) pick.push(x); }
      if (pick.length < 4) continue;
      const [a, b] = pick; const opts = shuffle(pick);
      take(a); take(b);
      qs.push({ type: "match", row: { g }, q: g.ask || g.entity ? `Сәйкестендіріңіз: ${g.title}` : N.matchQ, options: opts.map(o => o.p), items: [a, b].map(x => ({ text: x.f, answer: opts.indexOf(x) })), correct: [opts.indexOf(a), opts.indexOf(b)] });
    }
    // бір жауапты: белгі → 4 нұсқа (мүмкіндігінше сол тақырыптан)
    for (const r of rows) {
      if (qs.filter(q => q.type === "single").length >= PQ_SIZE.single) break;
      if (used.has(r.id) || !short(r)) continue;
      const dis = shuffle(ROWS.filter(x => x !== r && short(x) && !pqClash(x, r))).sort((x, y) => pqLike(y, r) - pqLike(x, r)).slice(0, 3);
      if (dis.length < 3 || dis.some((x, k) => dis.slice(k + 1).some(y => pqClash(x, y)))) continue;
      const opts = shuffle([r].concat(dis));
      qs.push({ type: "single", row: take(r), q: pqAsk(r), options: opts.map(o => o.p), correct: [opts.indexOf(r)] });
    }
    const order = { single: 0, match: 1, multi: 2 };
    state.pq = { file: N.id, qs: qs.sort((a, b) => order[a.type] - order[b.type]), i: 0, sel: [], checked: false, pts: 0, ok: 0 };
  }
  const NOTES_TITLE = "Негізгі жаттау керек ақпараттар";
  function notesLocked(sample) {
    return `<div class="card pl-locked">
          <div class="pl-lock-ico">${ic("lock", 30)}</div>
          <h2>Бұл бөлім — премиум</h2>
          <p class="muted">Тегін нұсқада «${NOTE_FILES[0].title}» ашық. ${NOTE_FILES.slice(1).map(n => n.title).join(", ")} — кестелер, жаттау режимі және «Өзіңді тексер» тесті премиум нұсқада ашылады.</p>
          <div class="pl-list pl-blur" aria-hidden="true">${sample.map(r => `<div class="pl-row"><div class="pl-f">${esc(r.f)}</div><div class="pl-p">${plantsHtml(r.p)}</div></div>`).join("")}</div>
          <button class="btn btn-cta btn-lg" data-act="upgrade">${ic("star", 18)} Премиум алу</button>
        </div>`;
  }
  function pagePlants(u, arg) {
    let parts = String(arg || "").split("/").filter(Boolean);
    if (!parts.length) {
      const total = NOTE_FILES.reduce((a, n) => a + n.rows.length, 0);
      const head = `<div class="pl-hero"><div class="pl-hero-ico">${ic("book", 34)}</div>
        <div><h1>${NOTES_TITLE}</h1><p>${NOTE_FILES.length} файл · ${total} ақпарат. Әр файлда кесте, жаттау режимі және «Өзіңді тексер» тесті бар — ҰБТ-ға дейін міндетті түрде жаттап ал!</p></div></div>`;
      return head + `<div class="nt-grid">${NOTE_FILES.map((n, k) => `
        <div class="card nt-card"><a class="nt-main" href="#/app/plants/${n.id}"><div class="nt-ico">${ic(n.icon, 26)}</div>
          <div><h3>${esc(n.title)}</h3><p class="muted">${esc(n.desc)}</p><span class="tag">${n.groups.length} тақырып · ${n.rows.length} ${n.unit || "ақпарат"}</span>${k === 0 && !hasPremium(u) ? ` <span class="tag t-single">Тегін</span>` : k > 0 && !hasPremium(u) ? ` <span class="tag t-multi">${ic("star", 14)} Премиум</span>` : ""}</div></a>
          <div class="nt-acts"><a class="btn btn-ghost btn-sm" href="#/app/plants/${n.id}">${ic("book", 16)} Кесте</a>
            <a class="btn btn-ghost btn-sm" href="#/app/plants/${n.id}/learn">${ic("eye", 16)} Жаттау</a>
            <a class="btn btn-primary btn-sm" href="#/app/plants/${n.id}/quiz">${ic("target", 16)} Өзіңді тексер</a></div></div>`).join("")}</div>`;
    }
    // ескі сілтемелер (#/app/plants/learn) — ботаника файлына
    if (!noteFile(parts[0])) parts = ["plants"].concat(parts);
    const N = noteFile(parts[0]), base = "#/app/plants/" + N.id, sub = parts[1];
    const mode = sub === "learn" || sub === "quiz" ? sub : "table";
    const grp = mode === "table" && N.groups.find(g => g.id === sub);
    const head = `<a class="nt-back" href="#/app/plants">${ic("arrow", 16)} ${NOTES_TITLE}</a>
      <div class="pl-hero"><div class="pl-hero-ico">${ic(N.icon, 34)}</div>
        <div><h1>${esc(N.title)}</h1><p>${N.groups.length} тақырып · ${N.rows.length} ${N.unit || "ақпарат"}. ${esc(N.desc)}</p></div></div>
      <div class="pl-modes">
        <a class="pl-mode ${mode === "table" ? "active" : ""}" href="${base}">${ic("book", 18)} Кесте</a>
        <a class="pl-mode ${mode === "learn" ? "active" : ""}" href="${base}/learn">${ic("eye", 18)} Жаттау</a>
        <a class="pl-mode ${mode === "quiz" ? "active" : ""}" href="${base}/quiz">${ic("target", 18)} Өзіңді тексер</a>
      </div>`;
    if (N !== NOTE_FILES[0] && !hasPremium(u)) return head.replace(/<div class="pl-modes">[\s\S]*$/, "") + notesLocked(N.rows.slice(0, 4));
    if (mode === "quiz") {
      if (!state.pq || !state.pq.qs || state.pq.file !== N.id) buildPlantQuiz(N.id);
      const P = state.pq, total = P.qs.length, max = P.qs.reduce((a, q) => a + maxPoints(q), 0);
      if (P.i >= total) return head + `<div class="card pl-quiz pl-done"><div class="pl-lock-ico">${ic("trophy", 30)}</div>
          <h2>Тест аяқталды!</h2><p class="pl-score">${P.pts} / ${max} балл</p><p class="muted">${total} сұрақтың ${P.ok}-не толық дұрыс жауап бердің.</p>
          <button class="btn btn-cta btn-lg" data-act="pq-restart">${ic("refresh", 18)} Жаңа сұрақтармен қайта бастау</button></div>`;
      const q = P.qs[P.i], done = P.checked, sel = P.sel;
      const typeTag = { single: "Бір дұрыс жауап", multi: "Бірнеше дұрыс жауап", match: "Сәйкестендіру" }[q.type];
      const pts = done ? scorePoints(q, sel) : null;
      let body;
      if (q.type === "match") {
        body = `<div class="pl-opts">${q.options.map((o, i) => `<div class="pl-opt static"><b>${LETTERS[i]}.</b> ${esc(o)}</div>`).join("")}</div>
          <div class="pl-match">${q.items.map((it, k) => `<div class="pl-mi"><div class="pl-mi-t"><b>${k + 1}.</b> ${esc(it.text)}</div><div class="pl-mi-b">${q.options.map((o, i) => {
            const c = done ? (i === it.answer ? "ok" : sel[k] === i ? "bad" : "") : sel[k] === i ? "on" : "";
            return `<button class="pl-ml ${c}" data-act="pq-match" data-k="${k}" data-i="${i}" ${done ? "disabled" : ""}>${LETTERS[i]}</button>`; }).join("")}</div></div>`).join("")}</div>`;
      } else {
        body = `<div class="pl-opts">${q.options.map((o, i) => {
          const ok = q.correct.includes(i), on = sel.includes(i);
          const c = done ? (ok && on ? "ok" : on ? "bad" : ok ? "miss" : "") : on ? "on" : "";
          return `<button class="pl-opt ${c}" data-act="pq-pick" data-i="${i}" ${done ? "disabled" : ""}><b>${LETTERS[i]}.</b> ${esc(o)}</button>`; }).join("")}</div>`;
      }
      const canCheck = q.type === "match" ? sel.filter(x => x != null).length === q.items.length : sel.length > 0;
      return head + `<div class="card pl-quiz">
          <div class="pl-prog"><div class="pl-prog-bar"><i style="width:${P.i / total * 100}%"></i></div><b>Сұрақ ${P.i + 1} / ${total}</b><span class="muted">Балл: ${P.pts}</span></div>
          <div class="row-between" style="margin:10px 0 0"><span class="tag t-${q.type === "multi" ? "multi" : q.type === "match" ? "context" : "single"}">${typeTag}</span><span class="tag">${esc((q.row && q.row.g.title) || "")}</span></div>
          <p class="pl-q">${esc(q.q)}</p>${q.type === "multi" ? `<p class="hint" style="margin-top:-8px">Дұрыс жауаптың бәрін белгіле (3 жауап)</p>` : ""}
          ${body}
          <div class="pl-next">${done ? `<b>${pts === maxPoints(q) ? "Дұрыс! 🎉" : pts > 0 ? `Жартылай дұрыс: ${pts} балл` : "Қате. Дұрыс жауабы жасыл түспен белгіленді."}</b>
            <button class="btn btn-cta" data-act="pq-next">${P.i + 1 < total ? "Келесі сұрақ" : "Нәтижені көру"} ${ic("arrow", 18)}</button>`
            : `<span class="muted">${q.type === "single" ? "Бір нұсқаны таңда" : q.type === "match" ? "Әр белгіге бір әріп таңда" : "Нұсқаларды белгілеп, «Тексеру» бас"}</span>
            <button class="btn btn-primary" data-act="pq-check" ${canCheck ? "" : "disabled"}>Тексеру</button>`}</div>
        </div>`;
    }
    const groups = grp ? [grp] : N.groups;
    return head + `<div class="pl-tools">
        <div class="pl-search">${ic("search", 18)}<input id="pl-search" type="search" placeholder="${esc(N.search || "Іздеу… (сөз немесе атау)")}" autocomplete="off"></div>
        ${mode === "learn" ? `<button class="btn btn-ghost btn-sm" data-act="pl-reveal">${ic("eye", 16)} Барлығын ашу</button>` : ""}
      </div>
      ${mode === "table" ? "" : `<p class="hint" style="margin-top:0">Жаттау режимі: жауаптар жасырылған. Белгіні оқып, жауабын есіңе түсір, сосын карточканы басып тексер.</p>`}
      <p class="muted pl-empty" hidden>Ештеңе табылмады.</p>
      ${groups.map(g => `<section class="pl-group" data-g="${g.id}">
        <h2 class="pl-gh">${ic(g.icon, 20)}${esc(g.title)}<span class="muted">${g.rows.length}</span></h2>
        <div class="pl-list">${g.rows.map(([f, p, loc]) => `<div class="pl-row ${mode === "learn" ? "hide" : ""}" data-s="${esc((f + " " + p + " " + (loc || "")).toLowerCase())}" ${mode === "learn" ? `data-act="pl-flip"` : ""}>
          <div class="pl-f">${esc(f)}</div>${loc ? `<div class="pl-loc">${ic("compass", 14)} ${esc(loc)}</div>` : ""}<div class="pl-p">${plantsHtml(p)}</div>${mode === "learn" ? `<div class="pl-cover">${ic("eye", 16)} Жауабын көру</div>` : ""}</div>`).join("")}</div>
      </section>`).join("")}`;
  }
  function bindPlants() {
    const inp = $("#pl-search"); if (!inp) return;
    inp.addEventListener("input", () => {
      const v = inp.value.trim().toLowerCase(); let any = false;
      document.querySelectorAll(".pl-group").forEach(sec => {
        let n = 0; sec.querySelectorAll(".pl-row").forEach(r => { const hit = !v || r.dataset.s.includes(v); r.hidden = !hit; if (hit) n++; });
        sec.hidden = !n; if (n) any = true;
      });
      const e = document.querySelector(".pl-empty"); if (e) e.hidden = any;
    });
  }

  /* ---- Leaderboard ---- */
  function pageLeaderboard(u) {
    const month = MONTH_NAMES[new Date().getMonth()];
    return `<h1 class="page-title">Рейтинг</h1><p class="page-sub">${esc(month)} айы · оқушылар осы айда тесттерден жинаған балл бойынша орналасады. Сенің орның: <b>${myRank(u)}</b></p>
      ${prizeHtml()}
      <div class="card">${lbWidget(u, true)}</div>
      <p class="hint">Әр тестте алған баллың (әр сұраққа 0, 1 немесе 2 балл) айлық есепке қосылады. «ҰБТ» — осы айдағы толық сынамадағы ең жоғары нәтиже.</p>`;
  }

  /* Мұғалім: тізім бойынша оқушыларды табу → құрылғысын босату / топқа қосу (ХБ4, ХБ2 …) */
  const BULK_KZ = { "ә": "а", "і": "и", "ң": "н", "ғ": "г", "ү": "у", "ұ": "у", "қ": "к", "ө": "о", "һ": "х", "ё": "е", "й": "и" };  // қазақ әрпі жоқ пернетақтамен жазса да табылсын
  const bulkNorm = t => String(t || "").toLowerCase().replace(/[әіңғүұқөһёй]/g, c => BULK_KZ[c]).replace(/[^0-9a-zа-я]+/g, " ").trim();
  const tGroups = u => (u && u.groupLists && typeof u.groupLists === "object") ? u.groupLists : {};  // мұғалімнің топтары: {ХБ4: "аты-жөні\n…"} — мұғалімнің өз құжатында
  function bulkMatch(list, text) {
    const r = { found: [], many: [], none: [] }, seen = new Set();
    String(text || "").split(/\n+/).map(l => l.trim()).filter(Boolean).forEach(line => {
      const dig = line.replace(/\D/g, ""), words = bulkNorm(line).split(" ").filter(Boolean), nw = x => bulkNorm(x.name).split(" ").filter(Boolean);
      let m = [], sure = true;
      if (dig.length >= 10) m = list.filter(x => String(x.phone || "").replace(/\D/g, "").slice(-10) === dig.slice(-10));
      if (!m.length && words.length >= 2) m = list.filter(x => { const w = nw(x); return w.length >= 2 && (words.every(a => w.includes(a)) || w.every(a => words.includes(a))); });  // дәл, реті басқа, әкесінің аты жоқ — екі аккаунт болса, екеуі де
      if (!m.length && words.length === 1) { m = list.filter(x => nw(x).includes(words[0])); sure = m.length === 1; }
      if (!m.length && words.length >= 2) { m = list.filter(x => { const w = nw(x); return w.length >= 2 && words.slice(0, 2).every(a => w.some(b => b.startsWith(a) || a.startsWith(b))); }); sure = m.length === 1; }
      if (!m.length) r.none.push(line);
      else if (!sure || (words.length < 2 && m.length > 1)) r.many.push({ line, names: m.map(x => `${x.name}${x.phone ? " (" + x.phone + ")" : ""}`) });
      else { const accts = m.filter(x => !seen.has(x.id)); accts.forEach(x => seen.add(x.id)); if (accts.length) r.found.push({ line, accts }); }
    });
    r.ids = r.found.flatMap(f => f.accts.map(x => x.id));
    r.dev = r.found.flatMap(f => f.accts.filter(x => x.deviceId).map(x => x.id));
    return r;
  }
  function bulkReport(r) {
    const li = a => a.map(x => `<li>${x}</li>`).join("");
    return `<div class="t-bulk-res">
      ${r.msg ? `<p><b style="color:var(--green)">${esc(r.msg)}</b></p>` : ""}
      ${r.found.length ? `<p><b style="color:var(--green)">Табылды — ${r.found.length} оқушы (${r.ids.length} аккаунт):</b></p><ul>${li(r.found.map(f => f.accts.map(x =>
        `${esc(x.name)} <small class="muted">${esc(x.phone || "")}${x.deviceId ? "" : " · құрылғысы бос"}</small>`).join("<br>") + (f.accts.length > 1 ? ` <span class="tag t-multi">${f.accts.length} аккаунт</span>` : "")))}</ul>` : ""}
      ${r.many.length ? `<p><b style="color:var(--red)">Бірнеше оқушы табылды — нақтылаңыз (толық аты-жөні не телефоны):</b></p><ul>${li(r.many.map(x => `«${esc(x.line)}» → ${x.names.map(esc).join("; ")}`))}</ul>` : ""}
      ${r.none.length ? `<p><b style="color:var(--red)">Табылмады — ${r.none.length}:</b></p><ul>${li(r.none.map(esc))}</ul>` : ""}
      ${r.err ? `<p style="color:var(--red)">${esc(r.err)}</p>` : ""}</div>`;
  }
  /* ---- Мұғалім кабинеті ---- */
  function pageTeacher(u) {
    const list = state.students;
    if (!list) return `<h1 class="page-title">Мұғалім кабинеті</h1><div class="card empty"><p>Оқушылар тізімі жүктелуде…</p></div>`;
    const q = (state.tq || "").toLowerCase();
    const weekAgo = Date.now() - 7 * 864e5;
    const GL = tGroups(u), gm = {}; Object.keys(GL).forEach(n => { gm[n] = bulkMatch(list, GL[n]); });
    if (state.tGrp && !gm[state.tGrp]) state.tGrp = "";
    const grp = state.tGrp ? gm[state.tGrp] : null, inGrp = id => Object.keys(gm).filter(n => gm[n].ids.includes(id));
    const rows = list.map(x => Object.assign(x, { _m: monthPoints(fillUser(x)), _best: bestMock(fillUser(x)) }))
      .filter(x => !q || [x.name, x.phone, x.email, x.city, x.school].join(" ").toLowerCase().includes(q))
      .filter(x => !state.tPrem || (x.premiumUntil || 0) > Date.now())
      .filter(x => !grp || grp.ids.includes(x.id))
      .sort((a, b) => b._m - a._m);
    const active = list.filter(x => (x.lastSeen || 0) > weekAgo).length, prem = list.filter(x => (x.premiumUntil || 0) > Date.now()).length;
    const leader = rows.find(x => x._m > 0);
    const reps = state.reports || [];
    return `<h1 class="page-title">Мұғалім кабинеті</h1><p class="page-sub">Барлық оқушылар, олардың баллдары мен құрылғылары.</p>
      <div class="card rp-box">
        <div class="row-between" style="margin:0 0 10px"><h3 style="margin:0">${ic("flag", 18)} Тесттегі қателер туралы хабарламалар ${reps.length ? `<span class="tag t-multi">${reps.length}</span>` : ""}</h3></div>
        ${reps.length ? reps.map(r => `<details class="rp-item"><summary><b>${r.num}-сұрақ</b> <span class="tag">${esc(r.kind || "")}</span>
            <span class="rp-test">${esc(r.test)}</span><small class="muted">${esc(r.name || "")}${r.phone ? " · " + esc(r.phone) : ""} · ${fmtDate(r.at)}</small></summary>
          <div class="rp-body">${r.text ? `<p class="rp-text">«${esc(r.text)}»</p>` : ""}
            <p><b>Сұрақ:</b> ${esc(r.q)}</p>${r.opts ? `<pre class="rp-opts">${esc(r.opts)}</pre>` : ""}<p><b>Сайттағы дұрыс жауап:</b> ${esc(r.answer || "")}</p>
            <button class="btn btn-green btn-sm" data-act="t-rp-done" data-id="${esc(r.id)}">${ic("check", 16)} Шешілді (өшіру)</button></div></details>`).join("")
          : `<p class="muted" style="margin:0">Әзірге хабарлама жоқ. Оқушы тесттегі сұрақтың астындағы «Мұғалімге жіберу» батырмасын басса, хабарлама осында түседі.</p>`}
      </div>
      <div class="grid g-4" style="margin-bottom:16px">
        <div class="card stat-card"><span class="muted">Барлық оқушы</span><b>${list.length}</b></div>
        <div class="card stat-card"><span class="muted">Соңғы 7 күнде белсенді</span><b>${active}</b></div>
        <button class="card stat-card ${state.tPrem ? "active" : ""}" data-act="t-prem-only" style="text-align:left;cursor:pointer"><span class="muted">Премиумы бар</span><b>${prem}</b><small class="muted">${state.tPrem ? "Тек солар көрсетілуде · барлығын көру" : "Басып, тек соларды көру"}</small></button>
        <div class="card stat-card"><span class="muted">Айдың көшбасшысы</span><b>${leader ? esc(leader.name) : "—"}</b>${leader ? `<small class="muted">${leader._m} балл</small>` : ""}</div>
      </div>
      <div class="grid g-4 t-grp-cards" style="margin-bottom:16px">${Object.keys(GL).sort().map(n => { const g = gm[n], k = g.found.length + g.many.length + g.none.length; return `
        <button class="card stat-card ${state.tGrp === n ? "active" : ""}" data-act="t-grp" data-g="${esc(n)}" style="text-align:left;cursor:pointer"><span class="muted">${esc(n)}</span><b>${g.found.length}</b>
          <small class="muted">${state.tGrp === n ? "Тек осы топ көрсетілуде · барлығын көру" : `${k} оқушыдан табылғаны${g.none.length + g.many.length ? ` · ${g.none.length + g.many.length} табылмады` : ""}`}</small></button>`; }).join("")}
        <button class="card stat-card t-grp-add" data-act="t-grp-new" style="text-align:left;cursor:pointer"><span class="muted">Жаңа топ</span><b>+</b><small class="muted">Топ қосу (мысалы ХБ4)</small></button>
      </div>
      ${state.tGrpEdit ? `<div class="card t-bulk"><h3 style="margin:0 0 6px">${state.tGrpEdit.old ? "Топты өзгерту" : "Жаңа топ"}</h3>
        <p class="muted" style="margin:0 0 10px">Топ атауын және оқушылардың аты-жөнін жазыңыз (әр жолға бір оқушы). Тізім тек сіздің аккаунтыңызда сақталады; кейін тіркелген оқушылар да өздігінен топқа кіреді.</p>
        <input class="input" id="t-grp-name" placeholder="Топ атауы, мысалы ХБ4" value="${esc(state.tGrpEdit.name || "")}" style="max-width:260px;margin-bottom:10px">
        <textarea class="input" id="t-grp-text" rows="8" placeholder="Аты-жөні, әр жолға бір оқушы">${esc(state.tGrpEdit.text || "")}</textarea>
        <div class="btn-row" style="margin-top:10px"><button class="btn btn-ghost" data-act="t-grp-cancel">Бас тарту</button><button class="btn btn-primary" data-act="t-grp-save">Сақтау</button></div></div>` : ""}
      ${grp ? `<div class="card t-bulk t-grp-panel">
        <div class="row-between" style="margin:0 0 8px"><h3 style="margin:0">${esc(state.tGrp)} — ${grp.found.length} оқушы${grp.ids.length !== grp.found.length ? ` (${grp.ids.length} аккаунт)` : ""}</h3>
          <button class="btn btn-ghost btn-sm" data-act="t-grp" data-g="${esc(state.tGrp)}">Барлық оқушыларға қайту</button></div>
        <div class="btn-row t-bulk-btns">
          ${(() => { const d = list.filter(x => grp.ids.includes(x.id) && x.deviceId).length; return d ? `<button class="btn btn-primary" data-act="t-grp-dev">Барлығының құрылғысын босату (${d})</button>` : `<span class="muted">Бұл топтағы барлық құрылғы бос.</span>`; })()}
          <button class="btn btn-ghost" data-act="t-grp-edit">Тізімді өзгерту</button><button class="btn btn-outline" data-act="t-grp-del">Топты өшіру</button></div>
        ${grp.many.length || grp.none.length ? bulkReport({ found: [], many: grp.many, none: grp.none, ids: [] }) : `<p class="muted" style="margin:10px 0 0">Тізімдегі оқушылардың бәрі табылды.</p>`}
      </div>` : ""}
      <div class="card t-bulk">
        <h3 style="margin:0 0 6px">${ic("refresh", 18)} Тізім бойынша бірнеше оқушының құрылғысын босату</h3>
        <p class="muted" style="margin:0 0 10px">Әр жолға бір оқушының аты-жөнін (немесе телефон нөмірін) жазыңыз, сосын «Тексеру» басыңыз. Бір оқушының екі аккаунты болса, екеуі де алынады.</p>
        <textarea class="input" id="t-bulk-text" rows="5" placeholder="Мысалы:&#10;Айгерім Серікова&#10;Нұрлан Абаев&#10;+7 701 123 45 67">${esc(state.tBulkText || "")}</textarea>
        <div class="btn-row t-bulk-btns" style="margin-top:10px"><button class="btn btn-ghost" data-act="t-bulk-check">Тексеру</button>
          ${state.tBulk && state.tBulk.dev.length ? `<button class="btn btn-primary" data-act="t-bulk-go">Құрылғысын босату (${state.tBulk.dev.length})</button>` : ""}</div>
        ${state.tBulk ? bulkReport(state.tBulk) : ""}
      </div>
      <div class="card">
        <div class="row-between" style="margin:0 0 12px"><input class="input" id="t-search" placeholder="Аты, нөмірі, мектебі бойынша іздеу" value="${esc(state.tq || "")}" style="max-width:360px">
          <button class="btn btn-ghost btn-sm" data-act="t-reload">${ic("refresh", 16)} Жаңарту</button></div>
        <div class="t-table-wrap"><table class="t-table"><thead><tr>
          <th>#</th><th>Оқушы</th><th>Байланыс</th><th>Осы ай</th><th>ҰБТ (ай)</th><th>Тест</th><th>Соңғы кіру</th><th>Премиум</th><th>Құрылғы</th><th></th></tr></thead><tbody>
          ${rows.map((x, i) => `<tr class="${x.blocked ? "blocked" : ""}">
            <td>${i + 1}</td>
            <td><b>${esc(x.name)}</b>${inGrp(x.id).map(n => ` <span class="tag t-single">${esc(n)}</span>`).join("")}<br><small class="muted">${esc([x.city, x.school].filter(Boolean).join(" · ") || "—")}</small></td>
            <td>${esc(x.phone || "")}<br><small class="muted">${esc(x.email || "")}</small></td>
            <td><b>${x._m}</b> балл</td>
            <td>${x._best != null ? fmtBest(x._best) : "—"}</td>
            <td>${(x.history || []).length}${(() => { const kb = Math.round(JSON.stringify(x).length / 1024); return kb > 600 ? `<br><small style="color:var(--red)" title="Firestore шегі — 1024 КБ">деректер ${kb} КБ</small>` : ""; })()}</td>
            <td>${x.lastSeen ? fmtDate(x.lastSeen) : "—"}${x.savedAt ? `<br><small class="muted">сақталды: ${fmtDate(x.savedAt)}</small>` : ""}</td>
            <td>${(x.premiumUntil || 0) > Date.now() ? `<span class="tag t-single">${fmtDate(x.premiumUntil)} дейін</span>` : `<span class="muted">Жоқ</span>`}
              <div class="t-prem">${PLANS.map(p => `<button class="btn btn-ghost btn-sm" data-act="t-premium" data-id="${x.id}" data-plan="${p.id}">+ ${esc(p.title)}</button>`).join("")}
              ${(x.premiumUntil || 0) > Date.now() ? `<button class="btn btn-outline btn-sm" data-act="t-premium" data-id="${x.id}" data-plan="off">Өшіру</button>` : ""}</div></td>
            <td>${x.deviceId ? `${esc(x.device || "Бекітілген")}<br><small class="muted">${x.deviceAt ? fmtDate(x.deviceAt) : ""}</small>` : `<span class="muted">Бос</span>`}</td>
            <td class="t-actions">
              ${x.deviceId ? `<button class="btn btn-ghost btn-sm" data-act="t-device" data-id="${x.id}">Құрылғыны босату</button>` : ""}
              ${x.email ? `<button class="btn btn-ghost btn-sm" data-act="t-pass" data-email="${esc(x.email)}" data-name="${esc(x.name || "")}">Құпия сөзді жаңарту</button>` : ""}
              <button class="btn btn-sm ${x.blocked ? "btn-green" : "btn-outline"}" data-act="t-block" data-id="${x.id}" data-b="${x.blocked ? 0 : 1}">${x.blocked ? "Ашу" : "Бұғаттау"}</button>
            </td></tr>`).join("") || `<tr><td colspan="10" class="muted" style="text-align:center;padding:20px">Оқушы табылмады</td></tr>`}
        </tbody></table></div>
      </div>
      <p class="hint">«Құрылғыны босату» — оқушы жаңа телефоннан кіре алады (кірген сәтте жаңа құрылғы бекітіледі). «Құпия сөзді жаңарту» — оқушының email-іне жаңа құпия сөз қоятын сілтеме кетеді (спам қалтасын да қарау керек). «Бұғаттау» — оқушы сайтқа кіре алмайды. «+ 1 ай» — премиумды 30 күнге ұзартады, «+ ҰБТ-ға дейін» — ${fmtDate(UBT_END)} дейін ашады.</p>`;
  }
  /* ---- Мұғалім: бақылау тесттерінің нәтижесі (кесте + Excel) ---- */
  function parseAns(q, str) {  // ansText-тің керісінше: «AD», «1-A 2-BD», «1-· 2-C» → таңдау индекстері (бастапқы нұсқа реті)
    const L = c => LETTERS.indexOf(c); str = str || "";
    if (q.type === "write") return str.split(" | ");
    if (q.type !== "match" && q.type !== "label") return [...str].map(L).filter(i => i >= 0);
    const sel = [];
    str.split(" ").forEach(tok => { const m = tok.match(/^(\d+)-(.*)$/); if (!m) return; const k = +m[1] - 1, ls = [...m[2]].map(L).filter(i => i >= 0);
      sel[k] = q.type === "match" && q.items[k] && q.items[k].answers ? ls : ls.length ? ls[0] : null; });
    return sel;
  }
  function examRows(list, t) {
    const pos = {}; t.questions.forEach((q, j) => { pos[q.id] = j; });
    const max = t.questions.reduce((a, q) => a + maxPoints(q), 0);
    // Әр тапсыру — бөлек жол (бір аккаунттан бірнеше рет тапсырылса да, бәрі көрінеді)
    return list.flatMap(x => { const hs = (x.history || []).filter(h => h.testId === t.id);
      return hs.map((h, k) => {
        const base = { x, h, k: k + 1, n: hs.length };
        if (Array.isArray(h.ans) && h.ans.length === t.questions.length) {  // жауаптары сақталған — қазіргі (түзетілген) кілтпен қайта есептейміз
          const per = t.questions.map((q, j) => scorePoints(q, parseAns(q, h.ans[j]))), score = per.reduce((a, b) => a + b, 0);
          const wrong = t.questions.map((q, j) => j).filter(j => per[j] < maxPoints(t.questions[j]));
          return Object.assign(base, { wrong, score, max, pct: max ? Math.round(score / max * 100) : 0, was: score !== h.score ? h.score : null });
        }
        const wrong = (h.wrong || []).map(id => pos[id]).filter(j => j != null).sort((a, b) => a - b);
        return Object.assign(base, { wrong, score: h.score, max: h.max, pct: h.pct, was: null }); }); })
      .sort((a, b) => b.score - a.score);
  }
  function examPending(list, t) {  // бастап, «Аяқтау» баспаған оқушылар (аккаунтқа сақталған аяқталмаған тест)
    return list.map(x => { let p = null; try { p = x.testProg ? JSON.parse(x.testProg) : null; } catch (e) { /* ignore */ }
      if (!p || p.testId !== t.id) return null;
      const done = (p.answers || []).filter(a => Array.isArray(a) && a.some(v => Array.isArray(v) ? v.length : v != null && v >= 0)).length;
      return { x, done, at: p.savedAt || p.startedAt }; }).filter(Boolean).sort((a, b) => b.done - a.done);
  }
  const fmtHm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  function examResultsHtml(list) {
    const ex = examTests(); if (!ex.length) return "";
    // Әдепкі — оқушылар ең соңғы тапсырған бақылау тесті
    const last = id => Math.max(0, ...list.map(x => Math.max(0, ...(x.history || []).filter(h => h.testId === id).map(h => h.date || 0))));
    const t = ex.find(e => e.id === state.exId) || ex.slice().sort((a, b) => last(b.id) - last(a.id))[0], rows = examRows(list, t), pend = examPending(list, t);
    const people = new Set(rows.map(r => r.x.id)).size;
    return `<div class="card rp-box">
      <div class="row-between" style="margin:0 0 10px;gap:10px;flex-wrap:wrap"><h3 style="margin:0">${ic("clipboard", 18)} Бақылау тестінің нәтижелері <span class="tag t-multi">${rows.length} тапсыру · ${people} аккаунт</span></h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${ex.length > 1 ? ex.map(e => `<button class="btn btn-sm ${e.id === t.id ? "btn-primary" : "btn-ghost"}" data-act="t-ex" data-id="${e.id}">${esc(e.title)} · ${e.questions.length} сұрақ</button>`).join("") : ""}
          ${rows.length ? `<button class="btn btn-green btn-sm" data-act="t-ex-xls" data-id="${t.id}">${ic("download", 16)} Excel-ге жүктеу</button>` : ""}</div></div>
      <p class="muted" style="margin:0 0 10px">${esc(t.title)} · ${t.questions.length} сұрақ. Excel файлында әр оқушының әр сұрақ бойынша жауабы бар (+ дұрыс, − қате немесе жартылай).</p>
      ${rows.length ? `<div class="t-table-wrap"><table class="t-table"><thead><tr><th>#</th><th>Оқушы</th><th>Күні</th><th>Балл</th><th>Қате/жартылай сұрақтар (нөмірі)</th></tr></thead><tbody>
        ${rows.map((r, i) => `<tr><td>${i + 1}</td><td><b>${esc(r.x.name || "")}</b><br><small class="muted">${esc(r.x.phone || "")}</small></td>
          <td>${fmtDate(r.h.date)} ${fmtHm(r.h.date)}${r.n > 1 ? `<br><small class="err-txt">осы аккаунттан ${r.n} рет тапсырылған (${r.k}-сі)</small>` : ""}</td>
          <td><b>${r.score}/${r.max}</b><br><small class="muted">${r.pct}%${r.was != null ? ` · бұрын ${r.was} (жауап кілті түзетілді)` : ""}</small></td>
          <td style="max-width:420px"><small>${r.wrong.length ? r.wrong.map(j => j + 1).join(", ") : "—"}</small></td></tr>`).join("")}
      </tbody></table></div>` : `<p class="muted" style="margin:0">Әзірге ешкім тапсырмаған.</p>`}
      ${pend.length ? `<h4 style="margin:16px 0 8px">Бастаған, бірақ «Аяқтау» баспаған <span class="tag">${pend.length}</span></h4>
        <p class="muted" style="margin:0 0 8px">Бұл оқушылардың тесті аяқталмаған: сайтқа қайта кіріп, «Аяқтау» батырмасын басса, нәтижесі жоғарыдағы кестеге түседі.</p>
        <div class="t-table-wrap"><table class="t-table"><thead><tr><th>#</th><th>Оқушы</th><th>Жауап берген сұрақ</th><th>Соңғы сақталған</th></tr></thead><tbody>
        ${pend.map((r, i) => `<tr><td>${i + 1}</td><td><b>${esc(r.x.name || "")}</b><br><small class="muted">${esc(r.x.phone || "")}</small></td>
          <td>${r.done} / ${t.questions.length}</td><td>${r.at ? fmtDate(r.at) + " " + fmtHm(r.at) : "—"}</td></tr>`).join("")}
        </tbody></table></div>` : ""}
    </div>`;
  }
  function examXls(id) {
    const t = examTests().find(e => e.id === id); if (!t) return;
    const rows = examRows(state.students || [], t), N = t.questions.length;
    const cell = v => `<td>${esc(String(v == null ? "" : v))}</td>`;
    const head = ["#", "Оқушы", "Телефон", "Күні", "Балл", "Максимум", "%", "Қате/жартылай сұрақтар"].concat(t.questions.map((q, j) => j + 1));
    const right = ["", "ДҰРЫС ЖАУАП", "", "", "", "", "", ""].concat(t.questions.map(rightText));
    const body = rows.map((r, i) => { const bad = new Set(r.wrong);
      return [i + 1, r.x.name || "", r.x.phone || "", fmtDate(r.h.date) + " " + fmtHm(r.h.date), r.score, r.max, r.pct, r.wrong.map(j => j + 1).join(", ")]
        .concat(t.questions.map((q, j) => (bad.has(j) ? "− " : "+ ") + (r.h.ans && r.h.ans[j] != null ? r.h.ans[j] : "")).map(v => v.trim())); });
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table border="1">
      ${[head, right].concat(body).map((r, k) => `<tr${k < 2 ? ' style="font-weight:bold"' : ""}>${r.map(cell).join("")}</tr>`).join("")}</table></body></html>`;
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + html], { type: "application/vnd.ms-excel" }));
    a.download = `bakylau-testi-natizheler-${t.id}.xls`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function loadStudents() {
    window.Cloud.reports().then(l => { state.reports = l; render(); }).catch(() => { state.reports = []; });
    return window.Cloud.students().then(l => { state.students = l; }).catch(e => { toast(window.Cloud.errorText(e)); state.students = []; });
  }
  function bindTeacher() {
    if (!state.students && !state.stLoading) { state.stLoading = true; loadStudents().finally(() => { state.stLoading = false; render(); }); }
    const inp = $("#t-search");
    if (inp) inp.addEventListener("input", () => { state.tq = inp.value; const pos = inp.selectionStart; render(); const n = $("#t-search"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } });
  }

  /* ---- Settings ---- */
  function pageSettings(u) {
    const theme = store.get(THEME_KEY, "auto");
    return `<h1 class="page-title">Баптаулар / Профиль</h1><p class="page-sub">Деректеріңді өзгерт, құпия сөзді ауыстыр.</p>
      ${CLOUD ? `<div class="card" style="margin-bottom:16px"><div class="row-between" style="margin:0;gap:12px;flex-wrap:wrap">
        <div><b>Аккаунт:</b> ${esc(u.phone || u.email || "")} · ${hasPremium(u) ? `Премиум ${PREMIUM && u.role !== "teacher" ? fmtDate(u.premiumUntil) + " дейін" : ""}` : "Тегін режим"}
          <br><small class="muted" id="sync-check-st">Нәтижелер серверге сақталып жатыр ма — тексеріп көр.</small></div>
        <button class="btn btn-ghost btn-sm" type="button" data-act="sync-check">${ic("refresh", 16)} Серверді тексеру</button></div></div>` : ""}
      <div class="grid g-2">
        <form class="card" id="profile-form">
          <h3>Профиль</h3>
          <div class="field"><label>Аты-жөні</label><input class="input" name="name" value="${esc(u.name)}"></div>
          <div class="field"><label>Телефон</label><input class="input" value="${esc(u.phone || u.email || "—")}" disabled></div>
          <div class="field"><label>Нысаналы балл: <b id="s-tv">${u.target}</b>/50</label><input type="range" name="target" min="10" max="50" value="${u.target}"></div>
          <div class="field"><label>Қала</label><input class="input" name="city" list="cities2" value="${esc(u.city)}"><datalist id="cities2">${CFG.cities.map(c => `<option value="${c}">`).join("")}</datalist></div>
          <div class="field"><label>Мектеп</label><input class="input" name="school" value="${esc(u.school)}"></div>
          <div class="field"><label>ҰБТ айы</label><select class="input" name="month">${MONTHS.map(m => `<option ${m === u.month ? "selected" : ""}>${m}</option>`).join("")}</select></div>
          <button class="btn btn-primary btn-block">Сақтау</button>
        </form>
        <div class="grid" style="align-content:start">
          <form class="card" id="pass-form">
            <h3>Құпия сөзді ауыстыру</h3>
            ${u.pass || CLOUD ? `<div class="field"><input class="input" type="password" name="old" placeholder="Қазіргі құпия сөз" autocomplete="current-password"></div>` : ""}
            <div class="field"><input class="input" type="password" name="new" placeholder="Жаңа құпия сөз" autocomplete="new-password"></div>
            <button class="btn btn-ghost btn-block">Жаңарту</button>
          </form>
          <div class="card"><h3>Тақырып</h3><div class="chips">
            ${[["auto", "Авто"], ["light", "Жарық"], ["dark", "Қараңғы"]].map(([v, l]) => `<button class="chip ${theme === v ? "active" : ""}" data-act="theme" data-v="${v}">${l}</button>`).join("")}</div></div>
          <div class="card"><h3>Жетістіктерім</h3>${badgesHtml(u)}</div>
          <div class="card"><div class="btn-row" style="margin:0">
            <button class="btn btn-outline" data-act="reset">Прогресті тазалау</button>
            <button class="btn btn-outline" style="color:var(--red)" data-act="logout">${ic("logout", 18)} Шығу</button></div></div>
        </div>
      </div>`;
  }

  function bindSettings(u) {
    const pf = $("#profile-form");
    pf.elements.target.addEventListener("input", e => $("#s-tv").textContent = e.target.value);
    pf.addEventListener("submit", e => {
      e.preventDefault();
      const f = pf.elements, name = f.name.value.trim();
      if (name.length < 2) return toast("Аты-жөніңді енгіз");
      Object.assign(u, { name, target: +f.target.value, city: f.city.value.trim(), school: f.school.value.trim(), month: f.month.value });
      saveUser(u); toast("Профиль сақталды"); render();
    });
    const ps = $("#pass-form");
    ps.addEventListener("submit", e => {
      e.preventDefault();
      const f = ps.elements;
      if (CLOUD) {
        if (f.new.value.length < 6) return toast("Жаңа құпия сөз кемінде 6 таңба");
        return window.Cloud.changePassword(f.old.value, f.new.value).then(() => { ps.reset(); toast("Құпия сөз жаңартылды"); }).catch(ex => toast(ex.message));
      }
      if (u.pass && hash(f.old.value) !== u.pass) return toast("Қазіргі құпия сөз қате");
      if (f.new.value.length < 6) return toast("Жаңа құпия сөз кемінде 6 таңба");
      u.pass = hash(f.new.value); saveUser(u); ps.reset(); toast("Құпия сөз жаңартылды");
    });
  }

  function applyTheme() {
    const t = store.get(THEME_KEY, "auto");
    if (t === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
  }

  /* ================= Tests ================= */
  function pick(list, n) { return shuffle(list).slice(0, Math.min(n, list.length)); }

  function buildMock(u) {
    // ҰБТ құрылымына жақын: алдымен бір жауаптылар, содан кейін контекстік, соңында бірнеше жауаптылар
    // Ресми құрылым: 25 бір жауапты + 5 контекстік + 10 бірнеше жауапты (жетпесе — басқа сұрақтармен толтырылады)
    const by = t => shuffle(Q.filter(q => (isMulti(q) ? "multi" : q.type === "context" ? "context" : "single") === t));
    const parts = { single: by("single"), context: by("context"), multi: by("multi") };
    let qs = [].concat(parts.single.splice(0, CALC.single.count), parts.context.splice(0, CALC.context.count), parts.multi.splice(0, CALC.multi.count));
    qs = qs.concat(shuffle([].concat(parts.single, parts.context, parts.multi)).slice(0, Math.max(0, MOCK_SIZE - qs.length))).slice(0, MOCK_SIZE);
    const order = { single: 0, context: 1, multi: 2 };
    qs.sort((a, b) => order[a.type] - order[b.type]);
    return { mode: "mock", title: "ҰБТ сынамасы", questions: qs, timeLimit: state.mockMin * 60, instant: false };
  }

  /* ---- Файлдан тест жасау (премиум): оқушы файл салады → сайттағы барлық тесттерден сол тақырыпқа сай сұрақтар жиналады ---- */
  // Мәтін оқушының құрылғысында оқылады, ешқайда жіберілмейді. PDF және Word кітапханалары тек қажет кезде жүктеледі (js/vendor).
  const FT_SIZES = [10, 20, 40, 50];
  const FT_STOP = new Set(("және немесе болады болып табылады арқылы қандай кезінде бойынша сондай мысалы бірақ сияқты ретінде дейін кейін арасында " +
    "барлық көптеген маңызды негізгі түрлі әртүрлі жатады келеді береді мүмкін қатысады байланысты белгілі жүзеге асырады олардың оның " +
    "осындай солай қатар тағы басқа бірге түрде кезде жағдайда нәтижесінде себебі өйткені алайда дегеніміз деген деп аталады аталатын " +
    "құрайды тұрады жүреді пайда болатын болған болса бола алады емес жоқ бар өте ең көп аз әр бір екі үш төрт бес шамамен пайыз " +
    "сұрақ жауап дұрыс таңдаңыз белгіле белгілеңіз сәйкестендір сәйкестендіріңіз көрсетілген суретте суреттегі " +
    "керек қажет болмауы болмайды теріс өтеді түзеді түзіледі бөлінеді бөледі адамның адамда жүйесі сыртқы ішкі жүреді жүзеге " +
    "кіреді шығады алады береді айналады қамтамасыз ететін етеді жасайды көрсетеді анықтайды анықталады қалыптасады орналасқан " +
    "орналасады жоғары төмен үлкен кіші ұзын қысқа жаңа бірінші екінші үшінші кейбір барлығы біреуі осылай сонымен " +
    "сіңіреді сіңіріледі сіңіріліп сіңіріп сіңіре сіңіру бөлігі бөлімі бөлімде бөлігінде бөліктері " +
    "қалай қалайсың қашан қайда қайсы қайсысы неше нешеу неліктен ненің кімнің сәлем сәлеметсіз рақмет").split(" ").map(w => rqNorm(w)));
  // Түбір: алғашқы 5 әріп; к/г, п/б алмасуы (жүрек — жүрегі) бір түбір болып саналады.
  // -ша/-ше жұрнағы мағынаны өзгертеді (қарын ≠ қарынша, жүрек ≠ жүрекше) — бөлек түбір.
  const ftRoot = w => (w.slice(0, 5) + (w[5] === "ш" && /[аеы]/.test(w[6] || "") ? "ш" : "")).replace(/г/g, "к").replace(/б/g, "п");
  const ftStems = s => rqNorm(String(s || "").replace(/<[^>]+>/g, " ")).split(" ")
    .filter(w => w.length >= 5 && !/^\d+$/.test(w) && !FT_STOP.has(w)).map(ftRoot);
  const FT_MIN_COV = 0.25;
  let FT_INDEX = null;
  function ftIndex() {  // бір рет: әр сұрақтың сөз түбірлері және олардың сирек/жиілігі (IDF)
    if (FT_INDEX) return FT_INDEX;
    const seen = new Set(), docs = [], df = {};
    for (const q of Q) {
      const key = rqNorm(plain(q.q) + "|" + (q.options || []).map(plain).join("|") + "|" + (q.items || []).map(it => plain(it.text)).join("|"));
      if (seen.has(key)) continue; seen.add(key);
      const st = new Set(ftStems([q.q, q.contextTitle, q.context].concat(q.options || [], (q.items || []).map(it => it.text)).join(" ")));
      if (!st.size) continue;
      docs.push({ q, st, qst: new Set(ftStems([q.q, q.contextTitle].join(" "))) }); st.forEach(s => { df[s] = (df[s] || 0) + 1; });
    }
    const idf = {}; for (const s in df) idf[s] = Math.log(docs.length / df[s]);
    return (FT_INDEX = { docs, idf, df, max: docs.length * 0.04 });
  }
  function ftSearch(text, size) {
    const { docs, idf, df, max } = ftIndex(), tf = {};
    for (const s of ftStems(text)) if (idf[s] != null && df[s] <= max) tf[s] = (tf[s] || 0) + 1;
    // файлдағы ең маңызды түбірлер: жиі кездесетін әрі сұрақтарда сирек түбірлер
    const keys = Object.keys(tf).map(s => ({ s, w: idf[s] * (1 + Math.log(tf[s])) })).sort((a, b) => b.w - a.w).slice(0, 80);
    const W = Object.fromEntries(keys.map(k => [k.s, k.w])), TOP = new Set(keys.slice(0, 12).map(k => k.s));
    // Сұрақ тестке тек оның негізгі сөздерінің едәуір бөлігі файлда кездессе ғана кіреді (cov — сұрақтың файлмен қамтылуы),
    // әрі сұрақтың өз мәтінінде (нұсқаларда ғана емес) файлдың басты ұғымдарының бірі болуы керек. Ретті: қамтылуы + файлдың басты ұғымдары.
    const scored = docs.map(d => {
      let tot = 0, got = 0, hits = 0, qh = 0, qa = 0, top = 0, kw = 0;
      d.st.forEach(s => { if (df[s] > max) return; tot += idf[s]; if (tf[s]) { got += idf[s]; hits++; if (d.qst.has(s)) { qa++; if (TOP.has(s)) qh++; } if (TOP.has(s)) top++; kw += W[s] || 0; } });
      const img = !!((d.q.img && d.q.img.length) || (d.q.contextImg && d.q.contextImg.length));
      return { q: d.q, cov: tot ? got / tot : 0, hits, qh, qa, top, kw, img };
    }).filter(x => (x.hits >= 2 && x.qh >= 1 && x.cov >= FT_MIN_COV)
      // суретті сұрақтың мәтіні қысқа (нұсқалары жиі 1, 2, 3…): мәтінінде файлдағы сөз және басты ұғым болса жеткілікті
      || (x.img && x.qh >= 1 && x.cov >= FT_MIN_COV * 0.8));
    const kmax = Math.max(1, ...scored.map(x => x.kw));
    scored.forEach(x => { x.sc = x.cov * 0.6 + x.kw / kmax * 0.4; });
    const seen = new Set();  // бір сұрақ бірнеше тестте қайталанса — бір рет (суретті сұрақ — мәтіні бойынша)
    const pickd = scored.sort((a, b) => b.sc - a.sc).filter(x => { const k = rqNorm(plain(x.q.q)) + "|" + (x.img ? "сурет" : (x.q.options || []).map(o => rqNorm(plain(o))).sort().join("|"));
      return !seen.has(k) && seen.add(k); }).slice(0, size).map(x => x.q);
    const ord = q => q.type === "match" ? 2 : q.type === "context" ? 1 : isMulti(q) ? 3 : 0;
    pickd.sort((a, b) => ord(a) - ord(b) || String(a.context || "").localeCompare(String(b.context || "")));
    // кілт сөздерді оқушыға файлдағы түрінде көрсетеміз
    const orig = {}; String(text).toLowerCase().split(/[^\p{L}\p{N}-]+/u).forEach(w => { const s = ftRoot(rqNorm(w)); if (W[s] && !orig[s]) orig[s] = w; });
    return { questions: pickd, keys: keys.slice(0, 15).map(k => orig[k.s] || k.s) };
  }
  const ftLoaded = {};
  const ftScript = src => ftLoaded[src] || (ftLoaded[src] = new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { delete ftLoaded[src]; no(new Error("Кітапхана жүктелмеді. Интернетті тексеріңіз.")); }; document.head.appendChild(s); }));
  async function ftReadFile(f) {
    const ext = (f.name.split(".").pop() || "").toLowerCase();
    if (ext === "txt" || f.type.startsWith("text/")) return f.text();
    if (ext === "docx") {
      await ftScript("js/vendor/mammoth.browser.min.js");
      return (await window.mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value;
    }
    if (ext === "pdf") {
      await ftScript("js/vendor/pdf.min.js");
      const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = "js/vendor/pdf.worker.min.js";
      const pdf = await lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
      let out = "";
      for (let i = 1; i <= Math.min(pdf.numPages, 200); i++) out += (await (await pdf.getPage(i)).getTextContent()).items.map(it => it.str).join(" ") + "\n";
      return out;
    }
    throw new Error(`«${f.name}» — бұл файл түрі оқылмайды. PDF, Word (.docx) немесе .txt файл салыңыз.`);
  }
  function pageFiletest(u) {
    const head = `<h1 class="page-title">Файлдан тест жасау</h1><p class="page-sub">Конспектіңді, оқулықтың тақырыбын немесе кез келген мәтінді сал — сайттағы ${Q.length} сұрақтың ішінен сол тақырыпқа сай сұрақтарды жинап, саған жеке тест жасаймыз.</p>`;
    if (!hasPremium(u) && u.trialFt) return head + `<div class="card pl-locked"><div class="pl-lock-ico">${ic("lock", 30)}</div>
        <h2>Сізде бұл мүмкіндік жоқ</h2>
        <p class="muted">Тегін нұсқада файлдан тест бір рет жасалады — сен оны пайдаланып қойдың. PDF, Word немесе мәтін файлынан шексіз тест жасау премиум нұсқада ашылады.</p>
        <button class="btn btn-cta btn-lg" data-act="upgrade">${ic("star", 18)} Премиум алу</button></div>`;
    const f = state.ft || (state.ft = { size: 20 }), r = f.res;
    return head + `${!hasPremium(u) ? `<div class="card trial-note">${ic("gift", 22)}<span>Тегін нұсқада файлдан тестті <b>бір рет</b> жасап көруге болады. Әрі қарай — премиум.</span></div>` : ""}
      <div class="card ft-card">
        <label class="ft-drop" id="ft-drop">${ic("clipboard", 30)}<b>Файлды осында сал немесе таңда</b><small class="muted">PDF, Word (.docx), .txt · бірнеше файл салуға болады</small>
          <input type="file" id="ft-file" accept=".pdf,.docx,.txt,application/pdf,text/plain" multiple hidden></label>
        ${f.names && f.names.length ? `<div class="ft-files">${f.names.map(n => `<span class="chip">${esc(n)}</span>`).join("")}</div>` : ""}
        <details class="ft-paste" ${f.pasteOpen ? "open" : ""}><summary>немесе мәтінді көшіріп қой</summary>
          <textarea class="input" id="ft-text" rows="5" placeholder="Мысалы: Митохондрия — жасушаның энергетикалық станциясы…">${esc(f.pasted || "")}</textarea></details>
        <div class="ft-row"><span class="muted">Тесттегі сұрақ саны:</span><div class="chips">${FT_SIZES.map(n => `<button class="chip ${f.size === n ? "active" : ""}" data-act="ft-size" data-n="${n}">${n}</button>`).join("")}</div></div>
        <button class="btn btn-cta btn-lg btn-block" data-act="ft-make" ${f.busy ? "disabled" : ""}>${f.busy ? "Файл оқылып жатыр…" : ic("search", 18) + " Тест жасау"}</button>
        ${f.err ? `<p class="ft-err">${esc(f.err)}</p>` : ""}
      </div>
      ${r ? `<div class="card ft-res">
        <h3>${r.questions.length ? `${r.questions.length} сұрақ табылды` : "Сәйкес сұрақ табылмады"}</h3>
        ${r.keys.length ? `<p class="muted" style="margin:0 0 8px">Файлдағы негізгі ұғымдар:</p><div class="chips" style="margin-bottom:14px">${r.keys.map(k => `<span class="chip">${esc(k)}</span>`).join("")}</div>` : ""}
        ${r.questions.length ? `${r.questions.length < f.size ? `<p class="hint">Бұл тақырып бойынша ${f.size} сұрақ табылмады — табылғанының бәрі тестке кірді.</p>` : ""}
          <button class="btn btn-primary btn-lg btn-block" data-act="ft-start">Тестті бастау →</button>`
          : `<p class="muted" style="margin:0">Файлда биология тақырыптары аз немесе мәтін оқылмады (суреттен сканерленген PDF мәтінсіз болады). Басқа файл салып көр немесе мәтінді көшіріп қой.</p>`}
      </div>` : ""}`;
  }
  function bindFiletest() {
    const inp = $("#ft-file"), drop = $("#ft-drop"), ta = $("#ft-text"), f = state.ft; if (!inp || !f) return;
    const take = files => { f.files = [...files]; f.names = f.files.map(x => x.name); f.res = null; f.err = ""; render(); };
    inp.onchange = () => take(inp.files);
    drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = e => { e.preventDefault(); take(e.dataTransfer.files); };
    if (ta) { ta.oninput = () => { f.pasted = ta.value; }; ta.parentElement.ontoggle = e => { f.pasteOpen = e.target.open; }; }
  }
  async function ftMake() {
    const f = state.ft; if (!f || f.busy) return;
    if (!(f.files && f.files.length) && !(f.pasted || "").trim()) { f.err = "Алдымен файл сал немесе мәтінді көшіріп қой."; return render(); }
    f.busy = true; f.err = ""; f.res = null; render();
    try {
      let text = f.pasted || "";
      for (const x of f.files || []) text += "\n" + await ftReadFile(x);
      f.res = ftSearch(text.slice(0, 3e6), f.size);
    } catch (e) { f.err = e.message || "Файл оқылмады."; }
    f.busy = false; render();
  }

  /* ---- «Сұрақ іздеу» чаты: оқушы сұрақты жазады → қай тестте, нешінші сұрақ, жауабы қандай ---- */
  // Премиум мүмкіндік, мәзірдегі жеке бөлім.
  let SQ_LOC = null;
  function sqLocations() {  // сұрақ id → [{орны, нөмірі}]
    if (SQ_LOC) return SQ_LOC;
    SQ_LOC = {};
    const add = (qs, where) => qs.forEach((q, i) => (SQ_LOC[q.id] = SQ_LOC[q.id] || []).push({ where, num: i + 1 }));
    FOLDERS.forEach(f => f.tests.forEach(t => add(t.questions, `${f.title} · ${t.title}`)));
    CHAPTERS.forEach(c => c.tests.forEach(t => add(t.questions, `Тараулық тест · ${modTitle(c.module)} · ${t.title}`)));
    return SQ_LOC;
  }
  function sqSearch(text) {
    const { docs, idf } = ftIndex();
    const qs = [...new Set(rqNorm(text).split(" ").filter(w => w.length >= 4 && !FT_STOP.has(w)).map(ftRoot))].filter(s => idf[s] != null);
    const total = qs.reduce((a, s) => a + idf[s], 0), whole = rqNorm(plain(text));
    if (!qs.length) return [];
    return docs.map(d => {
      let sc = 0; qs.forEach(s => { if (d.qst.has(s)) sc += idf[s]; else if (d.st.has(s)) sc += idf[s] * 0.6; });
      const qt = rqNorm(plain(d.q.q));
      return { q: d.q, sc: sc / total + (whole.length > 12 && (qt.includes(whole) || whole.includes(qt)) ? 1 : 0) };
    }).filter(x => x.sc >= 0.45).sort((a, b) => b.sc - a.sc).slice(0, 3);
  }
  // Бір сұрақ бірнеше тестте қайталанса, бәрінің орнын жинаймыз
  let SQ_KEYS = null;
  const sqKey = q => rqNorm(plain(q.q) + "|" + (q.options || []).map(plain).join("|"));
  function sqSame(q) {
    if (!SQ_KEYS) { SQ_KEYS = {}; Q.forEach(x => (SQ_KEYS[sqKey(x)] = SQ_KEYS[sqKey(x)] || []).push(x)); }
    return SQ_KEYS[sqKey(q)] || [q];
  }
  function sqAnswer(q) {
    if (q.type === "write") return q.items.map((it, k) => `${k + 1}. ${esc(plain(it.text))} — <b>${esc(it.k[0])}</b>`).join("<br>");
    if (q.type === "label") return q.zones.map((z, k) => `${zn(z, k)} — <b>${esc(plain(q.options[z.answer]))}</b>`).join("<br>");
    if (q.type === "match") return q.items.map((it, k) => `${k + 1}. ${esc(plain(it.text))} — <b>${itAns(it).map(i => `${LETTERS[i]}. ${esc(plain(q.options[i]))}`).join(", ")}</b>`).join("<br>");
    return q.correct.map(i => `<b>${LETTERS[i]}. ${esc(plain(q.options[i]))}</b>`).join("<br>");
  }
  function sqReply(found) {
    if (!found.length) return `Мұндай сұрақ табылмады 🙁 Сұрақтың мәтінін толығырақ жазып көр (кемінде 3–4 сөз).`;
    return (found.length > 1 ? `Ұқсас ${found.length} сұрақ таптым:` : `Таптым!`) + found.map(({ q }) => {
      const locs = [].concat(...sqSame(q).map(x => sqLocations()[x.id] || []));
      return `<div class="sq-card">
        ${q.contextTitle ? `<small class="muted">Контекст: ${esc(q.contextTitle)}</small>` : ""}
        <div class="sq-q">${esc(plain(q.q)).slice(0, 400)}</div>
        <div class="sq-where">${locs.map(l => `📍 ${esc(l.where)} — <b>${l.num}-сұрақ</b>`).join("<br>") || "📍 Сұрақтар базасында"}</div>
        <div class="sq-ans">Дұрыс жауабы:<br>${sqAnswer(q)}</div></div>`;
    }).join("");
  }
  function pageSearch(u) {
    const head = `<h1 class="page-title">Сұрақ іздеу</h1><p class="page-sub">Іздеген сұрағыңды жаз — сайттағы ${Q.length} сұрақтың ішінен тауып, қай тестте, нешінші сұрақ екенін және дұрыс жауабын көрсетеміз.</p>`;
    const c = state.chat || (state.chat = { msgs: [], draft: "" });
    const locked = `<div class="card pl-locked"><div class="pl-lock-ico">${ic("lock", 30)}</div>
        <h2>Сізде бұл мүмкіндік жоқ</h2><p class="muted">Тегін нұсқада сұрақты бір рет іздеуге болады — сен оны пайдаланып қойдың. Кез келген сұрақтың қай тестте тұрғанын және дұрыс жауабын шексіз іздеу премиум нұсқада ашылады.</p>
        <button class="btn btn-cta btn-lg" data-act="upgrade">${ic("star", 18)} Премиум алу</button></div>`;
    if (!hasPremium(u) && u.trialSq) return head + (c.msgs.length ? `<div class="card chat-box chat-done"><div class="chat-body">${c.msgs.map(m => `<div class="msg ${m.me ? "me" : "bot"}">${m.me ? esc(m.text) : m.html}</div>`).join("")}</div></div>` : "") + locked;
    return head + `${!hasPremium(u) ? `<div class="card trial-note">${ic("gift", 22)}<span>Тегін нұсқада сұрақты <b>бір рет</b> іздеп көруге болады. Әрі қарай — премиум.</span></div>` : ""}
      <div class="card chat-box">
      <div class="chat-body" id="chat-body">
        <div class="msg bot">Сәлем! Іздеген сұрағыңды жаз — қай тестте, нешінші сұрақ екенін және жауабын айтамын.</div>
        ${c.msgs.map(m => `<div class="msg ${m.me ? "me" : "bot"}">${m.me ? esc(m.text) : m.html}</div>`).join("")}
      </div>
      <form class="chat-form" data-chat-form><input class="input" id="chat-input" maxlength="500" autocomplete="off" placeholder="Сұрақты жаз…" value="${esc(c.draft)}">
        <button class="btn btn-primary" type="submit" aria-label="Жіберу">${ic("send", 18)}</button></form>
    </div>`;
  }
  function chatSend() {
    const c = state.chat, inp = $("#chat-input"), text = (inp ? inp.value : "").trim(), u = currentUser();
    if (!text || !u || (!hasPremium(u) && u.trialSq)) return;
    const found = sqSearch(text);
    c.msgs.push({ me: true, text }, { html: sqReply(found) }); c.msgs = c.msgs.slice(-30); c.draft = "";
    if (found.length && !hasPremium(u)) { u.trialSq = Date.now(); saveUser(u); }  // тегін бір рет (табылған іздеу ғана есептеледі)
    render(); chatFocus();
  }
  function chatFocus() { const b = $("#chat-body"), i = $("#chat-input"); if (b) b.scrollTop = b.scrollHeight; if (i && matchMedia("(pointer:fine)").matches) i.focus(); }

  function startTest(t) {
    if (!t.questions.length) return toast("Сұрақтар жақында қосылады");
    t.answers = t.questions.map(() => []);
    t.checked = t.questions.map(() => false);
    t.cur = 0; t.startedAt = Date.now();
    state.test = t; state.result = null;
    go("#/test");
  }

  const qKind = q => q.type === "write" ? "write" : q.type === "label" ? "label" : mAll(q) ? "match-multi" : q.type === "match" ? "match" : q.type === "context" ? "context:" + (q.contextTitle || q.context || "") : isMulti(q) ? "multi" : "single";
  function shuffleRuns(qs) {  // қатар тұрған бір түрлі сұрақтар тобын (бір жауапты, көп жауапты…) өз ішінде араластырады
    const out = [];
    const k = q => { const t = qKind(q); return /^(match|match-multi|write|label)$/.test(t) ? "m" : t; };  // сәйкестендіру/жазу/сурет бөлімі — бір топ
    for (let i = 0; i < qs.length;) { let j = i; while (j < qs.length && k(qs[j]) === k(qs[i])) j++; out.push(...shuffle(qs.slice(i, j))); i = j; }
    return out;
  }
  function labelPut(k, i) {  // k-ұяшыққа i-сөзді қою (i жоқ болса — ұяшықты босату)
    const t = state.test; if (!t || t.checked[t.cur]) return;
    const q = t.questions[t.cur], sel = (t.answers[t.cur] || []).slice(); while (sel.length < q.zones.length) sel.push(null);
    if (i == null) sel[k] = null;
    else { const j = sel.indexOf(i); if (j >= 0) sel[j] = null; sel[k] = i; }  // бір сөз бір ұяшықта ғана
    state.labelPick = null; t.answers[t.cur] = sel; renderTestKeepScroll();
  }
  function shuffleOpts(q, given) {  // нұсқалардың ретін араластырып (немесе берілген ретпен), дұрыс жауап индекстерін сәйкесінше ауыстырады
    const perm = given || shuffle(q.options.map((_, i) => i)), inv = [];
    perm.forEach((old, i) => { inv[old] = i; });
    const c = Object.assign({}, q, { options: perm.map(i => q.options[i]), correct: q.correct.map(i => inv[i]) });
    if (q.cols) c.cols = q.cols.map(col => Object.assign({}, col, { opts: col.opts.map(i => inv[i]).sort((a, b) => a - b) }));  // кесте бағандары
    if (q.type === "label") c.zones = q.zones.map(z => Object.assign({}, z, { answer: inv[z.answer] }));
    else if (q.type === "match") c.items = q.items.map(it => Object.assign({}, it, it.answers ? { answers: it.answers.map(i => inv[i]).sort((a, b) => a - b) } : { answer: inv[it.answer] }));
    else c.correct.sort((a, b) => a - b);
    return c;
  }
  /* ---- Суретпен жұмыс ---- */
  const IMG_TASKS = (window.IMAGE_TASKS || []).map(t => Object.assign({ type: "label", q: t.q || "Суреттегі бөліктердің атауын орнына қой", correct: [] }, t));
  // Папкалар (мысалы «Жүйке жүйесі», «Көз»): папканы ашқанда ішіндегі суреттер бірінен соң бірі келеді
  const IMG_FOLDERS = (window.IMAGE_FOLDERS || []).filter(f => IMG_TASKS.some(t => t.folder === f.id));
  const folderTasks = f => IMG_TASKS.filter(t => t.folder === f.id);
  const folderFree = f => IMG_FOLDERS.filter(x => x.module === f.module)[0] === f;  // әр тараудың бірінші папкасы тегін
  function pageImages(u) {
    const best = tid => { const h = u.history.filter(x => x.testId === tid); if (!h.length) return null; const b = h.reduce((a, x) => (x.score || 0) > (a.score || 0) ? x : a); return `${b.score}/${b.max}`; };
    const head = `<h1 class="page-title">Суретпен жұмыс</h1><p class="page-sub">Тақырыпты таңда — ішіндегі суреттер бірінен соң бірі ашылады. Астындағы сөздерді суреттегі ұяшықтарға орналастыр — әр дұрыс атауға 1 балл.</p>`;
    if (!IMG_TASKS.length) return head + `<div class="card empty"><div class="e-ico">${ic("camera", 40)}</div><h3>Суреттер жақында қосылады</h3>
      <p>Мұнда ботаника, зоология, анатомия және басқа тараулардың суреттері болады: жүрек, нефрон, гүл, жасуша және т.б.</p></div>`;
    const mods = MODULES.filter(m => IMG_FOLDERS.some(f => f.module === m.id));
    return head + mods.map(m => `<h2 class="img-mod">${esc(m.title)}</h2><div class="grid g-3 img-tasks">${IMG_FOLDERS.filter(f => f.module === m.id).map(f => {
      const ts = folderTasks(f), b = best(f.id), paid = !folderFree(f) && !hasPremium(u), n = ts.reduce((a, t) => a + t.zones.length, 0);
      return `<div class="card img-card ${paid ? "paid" : ""}"><div class="img-stack">${ts.slice(0, 3).map(t => `<img src="${esc(t.img[0])}" alt="" loading="lazy">`).join("")}</div>
        <div class="tc-top"><b>${esc(f.title)}</b>${b != null && !paid ? `<span class="tag t-single">Ең жақсы: ${b}</span>` : !PREMIUM ? "" : folderFree(f) ? `<span class="tag t-single">Тегін</span>` : `<span class="tag t-multi">${ic("star", 14)} Премиум</span>`}</div>
        <small class="muted">${ts.length} сурет · ${n} атау</small>
        ${paid ? `<button class="btn btn-primary btn-block" data-act="upgrade">${ic("lock", 16)} Премиум алу</button>`
          : `<button class="btn btn-cta btn-block" data-act="start-imgf" data-id="${esc(f.id)}">${inProgId(u) === f.id ? "Жалғастыру" : b != null ? "Қайта орындау" : "Бастау"}</button>`}</div>`; }).join("")}</div>`).join("");
  }
  function startMode(mode, id) {
    const u = currentUser();
    if (!u) return go("#/login");
    // Осы тест аяқталмаған болса — басынан бастамаймыз (жауаптар өшпейді), тоқтаған жерінен жалғастырамыз
    const inProg = state.test || loadProgress(u);
    if (id && inProg && inProg.testId === id && ["ch", "test", "img", "imgf"].includes(mode)) { state.test = inProg; toast("Аяқталмаған тестің жалғасады"); return go("#/test"); }
    if (mode === "test") {
      const t = TESTS.find(x => x.id === id); if (!t) return;
      const k = t.folder.tests.findIndex(x => x.id === id);
      if (k > 0 && u.role !== "teacher" && !u.history.some(h => h.testId === t.folder.tests[k - 1].id)) return toast(`Алдымен ${t.folder.tests[k - 1].title} тапсыр`);
      if (k > 0 && !hasPremium(u)) return upgradeModal(`${t.folder.title} · ${t.title} — премиум тест. Әр папкадағы Тест-1 тегін.`);
      return startTest({ mode: "mock", testId: t.id, title: `${t.folder.title} · ${t.title}`, questions: t.questions, timeLimit: t.noTimer ? 0 : state.mockMin * 60, instant: false });  // noTimer — жинақ (уақытсыз)
    }
    if (mode === "imgf") {  // «Суретпен жұмыс» папкасы: ішіндегі суреттер бір тест болып, бірінен соң бірі
      const f = IMG_FOLDERS.find(x => x.id === id); if (!f) return;
      if (!folderFree(f) && !hasPremium(u)) return upgradeModal(`${f.title} — премиум бөлім. Әр тараудың бірінші тақырыбы тегін.`);
      return startTest({ mode: "topic", testId: f.id, title: `Суретпен жұмыс: ${f.title}`, questions: folderTasks(f).map(x => shuffleOpts(x)), instant: true, module: f.module });
    }
    if (mode === "img") {  // «Суретпен жұмыс»: бір суретті тапсырма, атаулардың реті араласады
      const x = IMG_TASKS.find(t => t.id === id); if (!x) return;
      if (IMG_TASKS.filter(t => t.module === x.module).indexOf(x) > 0 && !hasPremium(u)) return upgradeModal(`${x.title} — премиум тапсырма. Әр тараудағы бірінші сурет тегін.`);  // әр тараудың 1-суреті тегін
      return startTest({ mode: "topic", testId: x.id, title: x.title, questions: [shuffleOpts(x)], instant: true, module: x.module });
    }
    if (mode === "ch") {
      const t = CH_TESTS.find(x => x.id === id); if (!t) return;
      const k = t.chapter.tests.findIndex(x => x.id === t.id);
      if (t.exam && k > 0 && !hasPremium(u)) return upgradeModal(`${t.title} — премиум тест.`);
      // Бақылау тесті: премиум оқушыларға алдыңғы тестсіз ашық, әр бастағанда сұрақтардың реті (бір түрлі сұрақтар өз ішінде) және нұсқалардың реті әртүрлі
      if (t.exam) return startTest({ mode: "topic", testId: t.id, title: t.title, questions: shuffleRuns(t.questions).map(q => shuffleOpts(q)), instant: false, module: t.chapter.module, exam: true, timeLimit: t.timeLimit || 0 });
      if (k > 0 && !hasPremium(u)) return upgradeModal(`${t.title} — премиум тест. Әр тараудағы бірінші тест тегін.`);
      if (k > 0 && u.role !== "teacher" && !u.history.some(h => h.testId === t.chapter.tests[k - 1].id)) return toast("Алдымен алдыңғы тестті тапсыр");
      return startTest({ mode: "topic", testId: t.id, title: t.title, questions: t.questions, instant: false, module: t.chapter.module });
    }
    if (mode === "mock") {
      if (!hasPremium(u)) return upgradeModal();
      return startTest(buildMock(u));
    }
    if (mode === "express") return startTest({ mode: "express", title: `Экспресс-тест (${EXPRESS_SIZE} сұрақ)`, questions: pick(Q, EXPRESS_SIZE), instant: true });
    if (mode === "hist") {
      const h = u.history.find(x => String(x.date) === String(id));
      const list = h ? (h.wrong || []).map(k => QBY[k]).filter(Boolean) : [];
      if (!list.length) return toast("Бұл сынамада қате жоқ");
      return startTest({ mode: "mistakes", title: h.mode === "mock" ? "Сынама қателерімен жұмыс" : `${h.title} — қатемен жұмыс`, questions: shuffle(list), instant: true });
    }
    if (mode === "topic") {
      const m = MODULES.find(x => x.id === id);
      const qs = shuffle(Q.filter(q => q.module === id));
      if (!qs.length) return toast("Бұл тарауға сұрақтар жақында қосылады");
      return startTest({ mode: "topic", title: `Тараулық тест: ${m.title}`, questions: qs, instant: false, module: id });
    }
    if (mode === "mistakes") {
      const list = Object.keys(u.mistakes).map(k => QBY[k]).filter(q => q && (!id || q.module === id));
      if (!list.length) { toast("Қате сұрақтар жоқ — керемет!"); return go("#/app/mistakes"); }
      return startTest({ mode: "mistakes", title: "Қатемен жұмыс", questions: shuffle(list), instant: true });
    }
  }

  function stopTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }
  /* ---- Аяқталмаған тест сақталады: шығып кетсе, бетті жаңартса, жабып қайта ашса — тоқтаған жерінен жалғасады.
     Тест тек «Аяқтау» басылғанда (немесе уақыт біткенде) аяқталады. Сақтау осы құрылғыда (браузерде), интернетсіз де. */
  const progKey = u => "bioubt_progress_" + u.id;
  // Аккаунтқа (Firebase) да ықшам түрде сақтаймыз: сұрақ id-лері, нұсқалардың араласқан реті, жауаптар — басқа браузерден/қосымшадан кірсе де жалғасады
  function packProgress(t) {
    const perm = t.questions.map(q => {
      const o = QBY[q.id]; if (!o || JSON.stringify(o.options) === JSON.stringify(q.options)) return null;
      const used = new Set(); return q.options.map(x => { const i = o.options.findIndex((y, j) => y === x && !used.has(j)); used.add(i); return i; });
    });
    return JSON.stringify({ testId: t.testId || null, title: t.title, mode: t.mode, module: t.module || "", exam: !!t.exam, instant: !!t.instant, timeLimit: t.timeLimit || 0,
      startedAt: t.startedAt, savedAt: t.savedAt, cur: t.cur, ids: t.questions.map(q => q.id), perm, answers: t.answers, checked: t.checked });
  }
  function unpackProgress(str) {
    try {
      const p = JSON.parse(str); if (!p || !Array.isArray(p.ids) || !p.ids.length || p.ids.some(id => !QBY[id])) return null;
      const questions = p.ids.map((id, i) => p.perm && p.perm[i] ? shuffleOpts(QBY[id], p.perm[i]) : QBY[id]);
      return { testId: p.testId, title: p.title, mode: p.mode, module: p.module, exam: p.exam, instant: p.instant, timeLimit: p.timeLimit, startedAt: p.startedAt, savedAt: p.savedAt,
        cur: Math.min(p.cur || 0, questions.length - 1), questions, answers: p.answers || questions.map(() => []), checked: p.checked || questions.map(() => false) };
    } catch (e) { return null; }
  }
  function saveProgress() {
    const t = state.test, u = currentUser();
    if (!t || !u || t.mode === "demo") return;
    t.savedAt = Date.now(); store.set(progKey(u), t);
    // Қатемен жұмыс: толық дұрыс жауап берілген сұрақ тізімнен бірден алынады («Тексеру» баспай, «Келесі» басса да)
    let fixed = false;
    if (t.mode === "mistakes") t.questions.forEach((q, i) => {
      if (u.mistakes[q.id] && hasAnswer(q, t.answers[i]) && scorePoints(q, t.answers[i]) === maxPoints(q)) { delete u.mistakes[q.id]; u.solved[q.id] = true; u.fixed++; fixed = true; }
    });
    const packed = packProgress(t);
    if (packed !== u.testProg) { u.testProg = packed; saveUser(u); } else if (fixed) saveUser(u);
  }
  const inProgId = u => (state.test || loadProgress(u) || {}).testId;  // аяқталмаған тесттің id-і (карточкада «Жалғастыру»)
  function clearProgress() { const u = currentUser(); if (u) { store.del(progKey(u)); if (u.testProg) { u.testProg = ""; saveUser(u); } } }
  // Тест бастағаннан кейін аяқталған болса (басқа құрылғыда/бетте «Аяқтау» басылған) — ол сақталған прогресс ескірген
  const doneKey = u => "bioubt_done_" + u.id;
  const finishedSince = (u, p) => p && ((u.history || []).some(h => h.testId && h.testId === p.testId && (h.date || 0) >= (p.startedAt || 0)) ||
    (store.get(doneKey(u), []) || []).some(d => d && d.testId === p.testId && d.startedAt === p.startedAt));
  function loadProgress(u) {  // осы браузердегі сақталғаны мен аккаунттағысының жаңасы
    const loc = store.get(progKey(u), null);
    let local = loc && Array.isArray(loc.questions) && loc.questions.length ? loc : null;
    let cloud = u.testProg ? unpackProgress(u.testProg) : null;
    if (local && finishedSince(u, local)) { store.del(progKey(u)); local = null; }
    if (cloud && finishedSince(u, cloud)) { u.testProg = ""; saveUser(u); cloud = null; }
    if (local && cloud) return (cloud.savedAt || 0) > (local.savedAt || 0) ? cloud : local;
    return local || cloud;
  }
  function timeLeft(t) { return t.timeLimit ? Math.max(0, t.timeLimit - Math.floor((Date.now() - t.startedAt) / 1000)) : null; }
  const fmtTime = s => (s >= 3600 ? Math.floor(s / 3600) + ":" + String(Math.floor(s % 3600 / 60)).padStart(2, "0") : String(Math.floor(s / 60)).padStart(2, "0")) + ":" + String(s % 60).padStart(2, "0");

  const imgsHtml = list => (list || []).map(src => `<img class="q-img" src="${esc(src)}" alt="Сурет" loading="lazy">`).join("");
  function contextHtml(q) {
    if (!q.context && !q.contextImg) return "";
    return `<details class="context-box" ${q._ctxOpen === false ? "" : "open"}><summary>${q.contextTitle ? q.contextTitle : "Контекст"}</summary>
      <div class="ctx-body">${q.context || ""}${imgsHtml(q.contextImg)}</div></details>`;
  }
  // Сәйкестендіру: нұсқалар тізімі + әр элементке әріп таңдау
  function matchHtml(q, sel, checked, interactive) {
    sel = sel || [];
    return `<div class="match-opts">${q.options.map((o, i) => `<div class="mo"><span class="letter">${LETTERS[i]}</span><span>${o}</span></div>`).join("")}</div>
      <div class="match-items">${q.items.map((it, k) => {
        const chosen = sel[k], ans = itAns(it), full = ans.length === (Array.isArray(chosen) ? chosen : chosen == null ? [] : [chosen]).length && ans.every(i => pickedIn(chosen, i));
        return `<div class="mi ${checked ? (full ? "ok" : "bad") : ""}"><div class="mi-text"><b>${k + 1}.</b> ${it.text}</div>
          <div class="mi-letters">${q.options.map((o, i) => {
            const cls = checked ? (ans.includes(i) ? (mAll(q) && !pickedIn(chosen, i) ? "miss" : "ok") : pickedIn(chosen, i) ? "bad" : "") : (pickedIn(chosen, i) ? "sel" : "");
            return interactive ? `<button class="ml ${cls}" data-act="pick-match" data-k="${k}" data-i="${i}" ${checked ? "disabled" : ""}>${LETTERS[i]}</button>` : `<span class="ml ${cls}">${LETTERS[i]}</span>`;
          }).join("")}</div></div>`; }).join("")}</div>`;
  }
  /* Кесте түріндегі сәйкестендіру (layout: "table", мұғалімнің файлындағыдай): сол жақта элементтер (мәтін/сурет), оң жақта ұяшықтар;
     жауаптар тізімінен біреуін басып, ұяшықты басады (немесе ұяшықты басып, тізімнен таңдайды). cols — бағандар (әрқайсысының өз нұсқалары, multi — бірнеше жауап). */
  const tbCols = q => q.cols || [{ t: "Жауап", opts: q.options.map((_, i) => i), multi: mAll(q) }];
  const tbIn = (q, k, c) => { const v = state.test && state.test.answers[state.test.cur], x = (v || [])[k], col = tbCols(q)[c];
    return (Array.isArray(x) ? x : x != null && x >= 0 ? [x] : []).filter(i => col.opts.includes(i)); };
  function tbPut(k, c, i) {
    const t = state.test; if (!t || t.checked[t.cur]) return;
    const q = t.questions[t.cur], col = tbCols(q)[c], sel = (t.answers[t.cur] || []).slice(); while (sel.length < q.items.length) sel.push(null);
    if (!mAll(q)) sel[k] = sel[k] === i ? null : i;
    else { let x = (sel[k] || []).slice(); if (x.includes(i)) x = x.filter(j => j !== i); else { if (!col.multi) x = x.filter(j => !col.opts.includes(j)); x.push(i); } sel[k] = x.sort((a, b) => a - b); }
    t.answers[t.cur] = sel; state.tbPick = null; renderTestKeepScroll();
  }
  function tbPicker(k, c) {  // ұяшықты басқанда — сол бағанның нұсқалары
    const t = state.test, q = t.questions[t.cur], col = tbCols(q)[c], it = q.items[k];
    const body = () => col.opts.map(i => `<button class="tb-po ${tbIn(q, k, c).includes(i) ? "on" : ""}" data-i="${i}"><span class="letter">${LETTERS[i]}</span><span>${q.options[i]}</span></button>`).join("");
    openModal(`<h3 style="margin-bottom:4px">${k + 1}. ${plain(it.text) ? esc(plain(it.text)) : `${k + 1}-сурет`}</h3><p class="muted" style="margin-top:0">${esc(col.t)}${col.multi ? " · бірнеше жауап таңдауға болады" : ""}</p>
      <div class="tb-plist">${body()}</div><div class="btn-row"><button class="btn btn-primary" data-close>Дайын</button></div>`, (m, close) => {
      m.addEventListener("click", e => { const b = e.target.closest(".tb-po"); if (!b) return; tbPut(k, c, +b.dataset.i);
        if (!col.multi) return close(); $(".tb-plist", m).innerHTML = body(); });
    });
  }
  function tableHtml(q, sel, checked, interactive) {
    sel = sel || []; const cols = tbCols(q), pick = state.tbPick && state.tbPick.q === q.id ? state.tbPick.i : null;
    const short = i => plain(q.options[i]).length <= (cols.length > 1 ? 70 : 34);  // ұзын сипаттамада — тек әріп
    const chip = (i, cls) => `<span class="tb-chip ${cls || ""}"><b>${LETTERS[i]}</b>${short(i) ? `<span class="tb-ct">${q.options[i]}</span>` : ""}</span>`;
    const rows = q.items.map((it, k) => { const x = sel[k], has = Array.isArray(x) ? x : x != null && x >= 0 ? [x] : [];
      return `<tr><td class="tb-item"><b>${k + 1}.</b> ${it.text || ""}${it.img ? `<img class="tb-img" src="${esc(it.img)}" alt="">` : ""}</td>${cols.map((col, c) => {
        if ((it.none || []).includes(c)) return `<td class="tb-cell tb-none">—</td>`;
        const mine = has.filter(i => col.opts.includes(i)), right = itAns(it).filter(i => col.opts.includes(i));
        if (checked) return `<td class="tb-cell">${mine.map(i => chip(i, right.includes(i) ? "ok" : "bad")).join("")}${right.filter(i => !mine.includes(i)).map(i => chip(i, "miss")).join("")}</td>`;
        const inner = mine.length ? mine.map(i => chip(i, "")).join("") : `<span class="tb-ph">${pick != null && col.opts.includes(pick) ? "осында қою" : "+ таңда"}</span>`;
        return `<td class="tb-cell">${interactive ? `<button class="tb-slot ${pick != null && col.opts.includes(pick) ? "ready" : ""}" data-act="tb-slot" data-k="${k}" data-c="${c}">${inner}</button>` : inner}</td>`; }).join("")}</tr>`; }).join("");
    const table = `<div class="tb-scroll"><table class="tb"><thead><tr><th>${esc(q.head || "")}</th>${cols.map(c => `<th>${esc(c.t)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
    const bank = cols.map(col => `<div class="tb-group">${cols.length > 1 ? `<b class="tb-gt">${esc(col.t)}</b>` : ""}${col.opts.map(i =>
      interactive && !checked ? `<button class="tb-opt ${pick === i ? "sel" : ""}" data-act="tb-pick" data-i="${i}"><span class="letter">${LETTERS[i]}</span><span>${q.options[i]}</span></button>`
        : `<div class="tb-opt"><span class="letter">${LETTERS[i]}</span><span>${q.options[i]}</span></div>`).join("")}</div>`).join("");
    return `<div class="tb-wrap ${cols.length > 1 ? "wide" : ""}" style="--tb-cols:${cols.length}">${table}<div class="tb-bank">${interactive && !checked ? `<p class="muted tb-hint" style="grid-column:1/-1">Жауапты басып, кестедегі ұяшықты бас (немесе ұяшықты басып, тізімнен таңда). Қайта бассаң — алынады.</p>` : ""}${bank}</div></div>`;
  }
  // Жазып жауап беру: регистр, қазақ әріптері, бос орын/сызықша, қосарланған әріп, 1–2 әріп қатесі және жалғау («колхицинмен») кешіріледі
  const wNorm = s => rqNorm(s || "").replace(/ /g, "").replace(/(.)\1+/g, "$1");
  function wOk(it, v) {
    const a = wNorm(v); if (!a) return false;
    return it.k.some(k => { const w = wNorm(k); if (a === w) return true;
      const tol = w.length >= 9 ? 2 : w.length >= 5 ? 1 : 0;
      return rqDist(a, w) <= tol || (a.length > w.length && a.length - w.length <= 4 && rqDist(a.slice(0, w.length), w) <= tol); });
  }
  function writeHtml(q, sel, checked, interactive) {
    sel = sel || [];
    return `<div class="w-items">${q.items.map((it, k) => { const v = String(sel[k] || ""), ok = checked ? (wOk(it, v) ? "ok" : "bad") : "";
      return `<div class="w-row ${ok}"><div class="w-text"><b>${k + 1}.</b> ${it.text}</div>
        ${interactive && !checked ? `<input class="input w-inp" data-k="${k}" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="120" placeholder="Жауабын жаз…" value="${esc(v)}">`
          : `<div class="w-ans">${v.trim() ? esc(v) : `<span class="muted">жазылмаған</span>`}${ok === "bad" ? ` <span class="w-fix">→ ${esc(it.k[0])}</span>` : ""}</div>`}</div>`; }).join("")}</div>`;
  }
  const correctText = q => q.type === "write" ? q.items.map((it, k) => `${k + 1}–${it.k[0]}`).join(", ") : q.type === "label" ? q.zones.map((z, k) => `${zn(z, k)} – ${plain(q.options[z.answer])}`).join(", ")
    : q.type === "match" ? q.items.map((it, k) => `${k + 1}–${itAns(it).map(i => LETTERS[i]).join("")}`).join(", ") : q.correct.map(i => LETTERS[i]).join(", ");
  // Суретке белгілеу: суреттегі нөмірленген ұяшықтарға астындағы сөздерді қою (сөзді басып, сосын ұяшықты бас; компьютерде сүйреп апаруға да болады)
  function labelHtml(q, sel, checked, interactive) {
    sel = sel || []; const pick = state.labelPick;
    const used = new Set(sel.filter(x => x != null));
    return `<div class="lb-wrap"><img class="lb-img" src="${esc(q.img[0])}" alt="">
      ${q.zones.map((z, k) => { const v = sel[k], ok = checked ? (lbOk(q, sel, k) ? "ok" : "bad") : "";
        const txt = v != null ? `<b class="lb-n">${zn(z, k)}</b><span class="lb-t">${esc(plain(q.options[v]))}</span>` : `<b>${zn(z, k)}</b>`;
        const st = `left:${z.x}%;top:${z.y}%;width:${z.w}%;${z.v ? "height" : "min-height"}:${z.h}%`;
        return interactive && !checked ? `<button class="lb-zone ${z.v ? "vert" : ""} ${v != null ? "filled" : ""}" style="${st}" data-act="label-zone" data-k="${k}" data-drop="${k}">${txt}</button>`
          : `<div class="lb-zone ${z.v ? "vert" : ""} ${ok} ${v != null ? "filled" : ""}" style="${st}">${txt}${ok === "bad" ? `<span class="lb-fix${z.y + z.h > 86 ? " up" : ""}">${esc(lbRight(q, sel, k))}</span>` : ""}</div>`; }).join("")}</div>
      ${!checked ? `<div class="lb-list">${q.zones.map((z, k) => `<span class="${sel[k] != null ? "on" : ""}"><b>${zn(z, k)}.</b> ${sel[k] != null ? esc(plain(q.options[sel[k]])) : "—"}</span>`).join("")}</div>` : ""}
      ${checked ? `<div class="lb-key">${q.zones.map((z, k) => lbOk(q, sel, k) ? `<span class="ok"><b>${zn(z, k)}.</b> ${esc(plain(q.options[z.answer]))}</span>`
          : `<span class="bad"><b>${zn(z, k)}.</b> <s>${sel[k] != null ? esc(plain(q.options[sel[k]])) : "—"}</s> → <em>${esc(lbRight(q, sel, k))}</em></span>`).join("")}</div>`
        : interactive ? `<p class="muted lb-hint">Сөзді басып, суреттегі ұяшықты бас (немесе сөзді ұяшыққа сүйреп апар). Ұяшықты қайта бассаң — сөз алынады.</p>
      <div class="lb-words">${q.options.map((o, i) => `<button class="lb-word ${pick === i ? "sel" : ""} ${used.has(i) ? "used" : ""}" draggable="true" data-act="label-word" data-i="${i}">${esc(plain(o))}</button>`).join("")}</div>` : ""}`;
  }

  // «Мұғалімге жіберу»: оқушы сұрақтан қате тапса, хабарлама мұғалім кабинетіне түседі
  const plain = h => { const d = document.createElement("div"); d.innerHTML = h || ""; return d.textContent.replace(/\s+/g, " ").trim(); };
  const reportBtn = (u, t, i, src) => CLOUD && u && u.role !== "teacher" && t.mode !== "demo"
    ? `<button class="report-btn" data-act="report" data-src="${src}" data-i="${i}">${ic("flag", 15)} Сұрақта қате бар ма? Мұғалімге жіберу</button>` : "";
  const REPORT_KINDS = ["Дұрыс жауабы қате", "Сұрақ не нұсқа қате жазылған", "Сурет жоқ немесе қате", "Басқа"];
  function reportModal(t, i) {
    const q = t.questions[i], u = currentUser();
    let kind = REPORT_KINDS[0];
    openModal(`<h3>Мұғалімге жіберу</h3>
      <p class="muted" style="margin-top:0">${esc(t.title)} · ${i + 1}-сұрақ</p>
      <div class="rp-q">${esc(plain(q.q || q.contextTitle || "").slice(0, 300))}</div>
      <div class="rp-kinds">${REPORT_KINDS.map((k, j) => `<button class="chip ${j ? "" : "active"}" data-k="${esc(k)}">${esc(k)}</button>`).join("")}</div>
      <div class="field"><textarea class="input" id="rp-text" rows="3" maxlength="1000" placeholder="Қандай қате екенін қысқаша жазыңыз (міндетті емес)"></textarea></div>
      <div class="btn-row"><button class="btn btn-ghost" data-close>Бас тарту</button><button class="btn btn-primary" id="rp-send">${ic("send", 16)} Жіберу</button></div>`, (m, close) => {
      $$("[data-k]", m).forEach(b => b.onclick = () => { kind = b.dataset.k; $$("[data-k]", m).forEach(x => x.classList.toggle("active", x === b)); });
      $("#rp-send", m).onclick = e => {
        e.target.disabled = true;
        const opts = q.type === "match" || q.type === "write" ? q.items.map((it, k) => `${k + 1}. ${plain(it.text)}`).concat(q.options.map((o, j) => `${LETTERS[j]}. ${plain(o)}`))
          : (q.options || []).map((o, j) => `${LETTERS[j]}. ${plain(o)}`);
        window.Cloud.report({ name: u.name || "", phone: u.phone || "", qid: String(q.id || t.title + "-" + (i + 1)), test: t.title, num: i + 1,
          q: plain(q.q).slice(0, 3000), opts: opts.join("\n").slice(0, 3000), answer: correctText(q), kind, text: $("#rp-text", m).value.trim().slice(0, 1000) })
          .then(() => { close(); toast("Рақмет! Хабарлама мұғалімге жіберілді"); })
          .catch(ex => { close(); toast(window.Cloud.errorText(ex)); });
      };
    });
  }

  function renderTest() {
    const t = state.test, q = t.questions[t.cur], sel = t.answers[t.cur], multi = isMulti(q), checked = t.checked[t.cur];
    const answered = t.answers.filter((a, i) => hasAnswer(t.questions[i], a)).length;
    const typeTag = q.type === "write" ? `<span class="tag t-context">Жазып жауап беру</span>` : q.type === "label" ? `<span class="tag t-context">Суретке белгілеу</span>` : mAll(q) ? `<span class="tag t-context">Сәйкестендіру · бірнеше әріп</span>` : q.type === "match" ? `<span class="tag t-context">Сәйкестендіру</span>` : q.type === "context" ? `<span class="tag t-context">Контекстік тапсырма</span>` :
      multi ? `<span class="tag t-multi">Бір немесе бірнеше дұрыс жауап</span>` : `<span class="tag t-single">Бір дұрыс жауап</span>`;
    const optClass = i => {
      if (!checked) return sel.includes(i) ? "sel" : "";
      const ok = q.correct.includes(i), s = sel.includes(i);
      return ok && s ? "ok" : s ? "bad" : ok ? "miss" : "";
    };
    const pts = checked ? scorePoints(q, sel) : null;
    const isLast = t.cur === t.questions.length - 1;
    const tl = timeLeft(t);
    const u = currentUser();

    const inner = `<div class="test-wrap">
      <div class="test-top">
        <h2>${esc(t.title)}</h2>
        ${t.mode === "mistakes" && currentUser() ? `<span class="tag t-multi" title="«Қатемен жұмыс» тізімінде қалған сұрақтар">Тізімде қалды: ${mistakesCount(currentUser())}</span>` : ""}
        ${tl != null ? `<span class="timer ${tl < 300 ? "low" : ""}" id="timer">⏱ ${fmtTime(tl)}</span>` : ""}
        <button class="btn btn-outline" style="padding:8px 14px" data-act="finish">Аяқтау</button>
      </div>
      <div class="progress-line"><i style="width:${(t.instant ? t.checked.filter(Boolean).length : answered) / t.questions.length * 100}%"></i></div>
      <div class="q-card">
        <div class="q-meta"><span class="tag">${t.cur + 1} / ${t.questions.length}</span>${typeTag}${q.module ? `<span class="tag">${modTitle(q.module)}</span>` : ""}
          ${checked ? `<span class="pts p${ptsCls(q, pts)}">${pts} балл</span>` : ""}</div>
        ${contextHtml(q)}
        <div class="q-text">${q.q}</div>
        ${q.type === "label" ? "" : imgsHtml(q.img)}
        ${q.type === "write" ? writeHtml(q, sel, checked, true) : q.type === "label" ? labelHtml(q, sel, checked, true) : q.type === "match" ? (q.layout === "table" ? tableHtml : matchHtml)(q, sel, checked, true) : `<div class="opts">${q.options.map((o, i) => `
          <button class="opt ${multi ? "multi" : "single"} ${optClass(i)}" data-act="pick" data-i="${i}" ${checked ? "disabled" : ""} aria-pressed="${sel.includes(i)}">
            <span class="letter">${LETTERS[i]}</span><span>${o}</span></button>`).join("")}
        </div>`}
        ${checked ? `<div class="explain">${q.explain ? `<b>Түсініктеме:</b> ${q.explain}<br>` : ""}<small class="muted">Дұрыс жауап: ${correctText(q)}</small></div>` : ""}
        <div class="q-nav">
          <button class="btn btn-ghost" data-act="prev" ${t.cur === 0 ? "disabled" : ""}>← Алдыңғы</button>
          ${t.instant && !checked ? `<button class="btn btn-primary" data-act="check" ${hasAnswer(q, sel) ? "" : "disabled"}>Тексеру</button>` :
            isLast ? `<button class="btn btn-cta" data-act="finish">Тестті аяқтау</button>` : `<button class="btn btn-primary" data-act="next">Келесі →</button>`}
        </div>
        ${reportBtn(u, t, t.cur, "test")}
      </div>
      <div class="q-grid">${t.questions.map((qq, i) => {
        let c = hasAnswer(qq, t.answers[i]) ? "done" : "";
        if (t.checked[i]) { const p = scorePoints(qq, t.answers[i]); c = ["r-bad", "r-part", "r-ok"][ptsCls(qq, p)]; }
        return `<button class="${c} ${i === t.cur ? "cur" : ""}" data-act="goto" data-i="${i}">${i + 1}</button>`; }).join("")}
      </div>
    </div>`;

    if (u && t.mode !== "demo") app.innerHTML = shell(u, "test", inner);
    else app.innerHTML = `<header class="topbar"><div class="container"><a class="logo" href="#/">${LOGO}${esc(SITE)}</a>
      <a class="btn btn-ghost" href="#/register">Тіркелу</a></div></header><div class="content" style="margin:0 auto">${inner}</div>`;

    saveProgress();
    stopTimer();
    if (t.timeLimit) state.timer = setInterval(() => {
      const left = timeLeft(t), el = $("#timer");
      if (el) { el.textContent = "⏱ " + fmtTime(left); el.classList.toggle("low", left < 300); }
      if (left <= 0) { stopTimer(); toast("Уақыт бітті! Тест аяқталды."); finishTest(); }
    }, 1000);
  }

  /* ---- Аяқталған тест нәтижесі серверге жеткенше осы браузерде де сақталады (бет жабылса / интернет үзілсе жоғалмайды) ---- */
  const unsyncKey = u => "bioubt_unsynced_" + u.id;
  function syncResults(u, onDone) {
    if (!CLOUD || !u) return;
    window.Cloud.flush().then(ok => { if (ok) store.del(unsyncKey(u)); if (onDone) onDone(ok); });
  }
  function restoreUnsynced(u) {  // кіргенде: серверге жетпей қалған нәтижелерді аккаунтқа қосамыз
    const list = store.get(unsyncKey(u), []); if (!Array.isArray(list) || !list.length) return;
    let added = 0;
    list.forEach(h => { if (h && h.date && !u.history.some(x => x.date === h.date)) {
      u.history.push(h); u.xp += h.score || 0; (h.wrong || []).forEach(id => { u.mistakes[id] = true; }); added++; } });
    if (added) { u.history.sort((a, b) => a.date - b.date); u.history = u.history.slice(-200); }
    const cp = u.testProg ? unpackProgress(u.testProg) : null; if (cp && finishedSince(u, cp)) u.testProg = "";
    saveUser(u); syncResults(u);
  }

  function finishTest() {
    const t = state.test; if (!t) return;
    stopTimer();
    t.checked = t.questions.map(() => true);
    const res = grade(t);
    const u = currentUser();
    let xp = 0;
    if (u && t.mode !== "demo") xp = applyResult(u, t, res);
    else if (t.mode === "demo") {
      try { sessionStorage.setItem(DEMO_KEY, JSON.stringify(t.questions.map((q, i) => ({ id: q.id, sel: t.answers[i] })))); } catch (e) { /* ignore */ }
      if (u) { xp = applyResult(u, t, res); try { sessionStorage.removeItem(DEMO_KEY); } catch (e) { /* ignore */ } }
    }
    state.result = { test: t, res, xp, sync: CLOUD && u && t.mode !== "demo" ? "wait" : "" };
    if (state.result.sync) { const q = store.get(unsyncKey(u), []); store.set(unsyncKey(u), (Array.isArray(q) ? q : []).concat(u.history.slice(-1)).slice(-20)); }
    if (u && t.mode !== "demo") { const dl = store.get(doneKey(u), []); store.set(doneKey(u), (Array.isArray(dl) ? dl : []).concat([{ testId: t.testId || null, startedAt: t.startedAt }]).slice(-60)); }
    state.test = null; clearProgress();
    if (state.result.sync) { const r = state.result; syncResults(u, ok => { r.sync = ok ? "ok" : "fail"; const el = $("#sync-st"); if (el && state.result === r) el.outerHTML = syncHtml(r.sync); }); }
    if (xp) setTimeout(() => toast(`+${xp} балл`, "xp"), 300);
    go("#/result");
  }

  const syncHtml = st => st === "ok" ? `<div id="sync-st" class="sync-st ok">${ic("check", 18)} Нәтиже сақталды және мұғалімге жетті</div>`
    : st === "fail" ? `<div id="sync-st" class="sync-st bad">Нәтиже серверге әлі жетпеді. Интернетті тексер — сайтқа қайта кіргенде өзі жіберіледі.</div>`
    : `<div id="sync-st" class="sync-st wait">Нәтиже серверге жіберілуде… Бетті жаппай, біраз күте тұр.</div>`;
  function renderResult() {
    const { test: t, res, xp } = state.result, u = currentUser();
    const msg = res.pct >= 90 ? "Керемет! Сен 50/50-ге дайынсың!" : res.pct >= 70 ? "Жақсы нәтиже! Аз ғана қалды" : res.pct >= 40 ? "Жаман емес! Қателерді талдап, қайталайық" : "Бастама жасалды! Түсініктемелерді оқып шық";
    const inner = `<div class="test-wrap">
      <div class="result-hero">
        <div style="font-size:15px;opacity:.9">${esc(t.title)}</div>
        <div class="big">${res.score}<span style="font-size:24px;opacity:.8">/${res.max}</span></div>
        <p>${res.score} / ${res.max} балл · ${res.pct}%</p>
        <p style="font-weight:700">${msg}</p>
      </div>
      ${state.result.sync ? syncHtml(state.result.sync) : ""}
      <div class="result-stats">
        <div class="card"><b style="color:var(--green)">${res.full}</b><span>толық дұрыс</span></div>
        <div class="card"><b style="color:var(--amber)">${res.part}</b><span>жартылай дұрыс</span></div>
        <div class="card"><b style="color:var(--red)">${res.zero}</b><span>қате (0 балл)</span></div>
        <div class="card"><b>${t.timeLimit ? fmtTime(Math.min(t.timeLimit, Math.floor((Date.now() - t.startedAt) / 1000))) : t.questions.length}</b><span>${t.timeLimit ? "жұмсалған уақыт" : "сұрақ"}</span></div>
      </div>
      ${!u ? `<div class="card" style="text-align:center;margin-bottom:18px;border:2px solid var(--pink)">
        <h3>Нәтижеңді сақтап, рейтингке қатыс!</h3><p class="muted">Тіркелсең, қате сұрақтарың «Қатемен жұмыс» бөліміне түседі және жеке статистикаң жүргізіледі.</p>
        <a class="btn btn-cta btn-lg" href="#/register">Тіркелу — 30 секунд</a></div>` : `
        <div class="btn-row" style="margin-bottom:18px"><a class="btn btn-primary" href="#/app">Басты бетке</a>
          ${res.zero + res.part ? `<button class="btn btn-cta" data-act="start-hist" data-d="${(currentUser().history.slice(-1)[0] || {}).date}">Қатемен жұмыс</button>` : ""}</div>`}
      <h2 style="font-size:20px">Толық талдау</h2>
      ${t.questions.map((q, i) => {
        const sel = t.answers[i], p = res.per[i];
        const cls = j => { const ok = q.correct.includes(j), s = sel.includes(j); return ok && s ? "ok" : s ? "bad" : ok ? "miss" : ""; };
        return `<div class="q-card review-item">
          <div class="q-meta"><span class="tag">${i + 1}</span>${q.module ? `<span class="tag">${modTitle(q.module)}</span>` : ""}<span class="pts p${ptsCls(q, p)}">${p} балл</span>${hasAnswer(q, sel) ? "" : `<span class="tag">Жауап берілмеген</span>`}</div>
          ${q.context && (i === 0 || t.questions[i - 1].context !== q.context) ? contextHtml(Object.assign({}, q, { _ctxOpen: false })) : ""}
          <div class="q-text">${q.q}</div>
          ${q.type === "label" ? "" : imgsHtml(q.img)}
          ${q.type === "write" ? writeHtml(q, sel, true, false) : q.type === "label" ? labelHtml(q, sel, true, false) : q.type === "match" ? (q.layout === "table" ? tableHtml : matchHtml)(q, sel, true, false) : `<div class="opts">${q.options.map((o, j) => `<div class="opt ${isMulti(q) ? "multi" : "single"} ${cls(j)}"><span class="letter">${LETTERS[j]}</span><span>${o}</span></div>`).join("")}</div>`}
          ${q.explain ? `<div class="explain"><b>Түсініктеме:</b> ${q.explain}</div>` : ""}${reportBtn(u, t, i, "res")}</div>`; }).join("")}
      <div class="card" style="margin-top:8px">${rulesHtml()}</div>
    </div>`;
    if (u) app.innerHTML = shell(u, "result", inner);
    else app.innerHTML = `<header class="topbar"><div class="container"><a class="logo" href="#/">${LOGO}${esc(SITE)}</a>
      <a class="btn btn-primary" href="#/register">Тіркелу</a></div></header><div class="content" style="margin:0 auto">${inner}</div>`;
  }

  /* ================= Modals ================= */
  function upgradeModal(reason) {
    const u = currentUser(), P = CFG.premium;
    let sel = (PLANS.find(p => p.best) || PLANS[0] || {}).id;
    const draw = m => {
      const pl = PLANS.find(p => p.id === sel);
      const msg = `Сәлеметсіз бе! Мен ${SITE} сайтында «${pl.title}» премиум тарифін (${fmtPrice(pl.price)}) Kaspi арқылы төледім. Чекті жіберемін.\nАты-жөнім: ${u ? u.name : ""}\nТелефон: ${u ? (u.phone || "") : ""}`;
      m.innerHTML = `<h3>Премиум рұқсат</h3>
        ${reason ? `<p class="muted" style="margin-top:0">${esc(reason)}</p>` : ""}
        <ul class="pm-list"><li>Барлық папкадағы толық ҰБТ сынамалары</li><li>Әр сынаманың дұрыс жауаптары және қатемен жұмыс</li><li>Тараулық тесттердің барлығы (әр тараудағы бірінші тест тегін)</li><li>Файлдан тест жасау: конспектіңді сал — сол тақырып бойынша тест жиналады</li><li>Сұрақ іздеу чаты: сұрақты жазсаң, қай тестте тұрғанын және жауабын табады</li><li>Суретпен жұмыс: барлық суреттер (әр тараудағы бірінші сурет тегін)</li><li>2026 жылғы Қаңтар, Наурыз, Нағыз ҰБТ-да келген сұрақтар: барлық сұрақ-жауаптар (әр папкадағы алғашқы 20 сұрақ тегін)</li><li>Негізгі жаттау керек ақпараттар: ботаника, дәрумендер, жұқпалы аурулар, қорықтар, Қызыл кітап</li><li>Тест-1 әр папкада тегін қалады</li></ul>
        <div class="plans">${PLANS.map(p => `<button class="plan ${p.id === sel ? "active" : ""}" data-plan="${p.id}">
          ${p.best ? `<span class="plan-best">Тиімді</span>` : ""}<b>${esc(p.title)}</b><span class="plan-price">${fmtPrice(p.price)}</span>
          <small class="muted">${p.untilUbt ? `${fmtDate(UBT_END)} дейін` : `${p.days} күн`}</small></button>`).join("")}</div>
        <div class="pay-steps">
          <div class="pay-step"><span>1</span><div>Kaspi арқылы <b>${fmtPrice(pl.price)}</b> аударыңыз:<br>
            <span class="kaspi-num">${esc(P.kaspiPhone.replace(/^(\d)(\d{3})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3 $4 $5"))}</span>
            <button class="btn btn-ghost btn-sm" data-copy="${esc(P.kaspiPhone)}">Көшіру</button><br><small class="muted">Алушы: ${esc(P.kaspiName)}</small></div></div>
          <div class="pay-step"><span>2</span><div>Төлем чегін WhatsApp-қа жіберіңіз.</div></div>
          <div class="pay-step"><span>3</span><div>Мұғалім тексерген соң премиум сіздің аккаунтыңызда ашылады (әдетте бірнеше сағат ішінде).</div></div>
        </div>
        <a class="btn btn-green btn-block" target="_blank" rel="noopener" href="https://wa.me/${esc(P.whatsapp)}?text=${encodeURIComponent(msg)}">${ic("chat", 18)} Чекті WhatsApp-қа жіберу</a>
        <button class="btn btn-ghost btn-block" style="margin-top:8px" data-close>Жабу</button>`;
      $$("[data-plan]", m).forEach(b => b.onclick = () => { sel = b.dataset.plan; draw(m); });
      $$("[data-copy]", m).forEach(b => b.onclick = () => {
        const done = () => toast("Нөмір көшірілді");
        if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.copy).then(done, () => toast(b.dataset.copy)); else toast(b.dataset.copy);
      });
    };
    openModal("", m => draw(m));
  }

  function toggleNotifs() {
    const u = currentUser(), pop = $("#notif-pop"); if (!u || !pop) return;
    state.notifOpen = !state.notifOpen;
    if (!state.notifOpen) return pop.classList.add("hidden");
    pop.innerHTML = u.notifications.length ? u.notifications.slice(0, 8).map(n => `
      <div class="notif"><span class="n-ico">${ICONS[n.icon] ? ic(n.icon, 18) : ic("bell", 18)}</span><div>${esc(n.text)}<time>${new Date(n.time).toLocaleString("kk-KZ", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time></div></div>`).join("") :
      `<div class="notif muted">Хабарлама жоқ</div>`;
    pop.classList.remove("hidden");
    u.notifications.forEach(n => n.read = true); saveUser(u);
    const dot = $(".bell .dot"); if (dot) dot.remove();
  }

  /* ================= Events ================= */
  const actions = {
    "tab-login": () => go("#/login"),
    "tab-register": () => go("#/register"),
    forgot: forgotModal,
    terms: () => openModal(`<h3>Қолданушы келісімі</h3><p class="muted">${esc(CFG.terms)}</p><button class="btn btn-primary btn-block" data-close>Түсінікті</button>`),
    eye: el => { const inp = el.parentElement.querySelector("input"); inp.type = inp.type === "password" ? "text" : "password"; el.innerHTML = ic(inp.type === "password" ? "eye" : "eyeoff", 20); },
    menu: () => { $("#sidebar").classList.add("open"); $("#backdrop").classList.add("show"); },
    "close-menu": () => { $("#sidebar").classList.remove("open"); $("#backdrop").classList.remove("show"); },
    bell: toggleNotifs,
    upgrade: () => upgradeModal(),
    print: () => window.print(),
    theme: el => { store.set(THEME_KEY, el.dataset.v); applyTheme(); render(); },
    logout: () => confirmModal("Шығу", "Аккаунттан шыққыңыз келе ме?", "Шығу", () => {
      saveProgress(); stopTimer(); state.test = null; state.resumeChecked = false;  // аяқталмаған тест сақталады — қайта кіргенде жалғасады
      if (CLOUD) return window.Cloud.logout().finally(() => { cloudUser = null; state.lb = null; go("#/"); });
      store.del(SESSION_KEY); memSession = null; go("#/");
    }),
    reset: () => confirmModal("Прогресті тазалау", "Балл, статистика, қате сұрақтар тізімі және жетістіктер өшіріледі. Жалғастырасыз ба?", "Тазалау", () => {
      const u = currentUser();
      Object.assign(u, { xp: 0, mocks: 0, history: [], solved: {}, mistakes: {}, fixed: 0, activity: {}, modulesTried: {}, badges: [] });
      saveUser(u); toast("Прогресс тазаланды"); render();
    }),
    "t-reload": () => { state.students = null; render(); },
    "t-bulk-check": () => { const t = $("#t-bulk-text"); state.tBulkText = t ? t.value : ""; state.tBulk = bulkMatch(state.students || [], state.tBulkText); render(); },
    "t-grp": el => { const g = el.dataset.g || ""; state.tGrp = state.tGrp === g ? "" : g; state.tGrpEdit = null; render(); },
    "t-grp-new": () => { state.tGrpEdit = { name: "", text: "" }; render(); },
    "t-grp-edit": () => { const GL = tGroups(currentUser()); state.tGrpEdit = { old: state.tGrp, name: state.tGrp, text: GL[state.tGrp] || "" }; render(); },
    "t-grp-cancel": () => { state.tGrpEdit = null; render(); },
    "t-grp-save": () => { const u = currentUser(), e = state.tGrpEdit || {}, name = (($("#t-grp-name") || {}).value || "").trim().slice(0, 40), text = (($("#t-grp-text") || {}).value || "").trim();
      if (!name) { toast("Топ атауын жазыңыз, мысалы ХБ4"); return; }
      if (!text) { toast("Оқушылардың аты-жөнін жазыңыз"); return; }
      const GL = Object.assign({}, tGroups(u)); if (e.old && e.old !== name) delete GL[e.old];
      if (!e.old && GL[name]) { toast(`«${name}» тобы бұрыннан бар`); return; }
      GL[name] = text.slice(0, 20000);
      window.Cloud.setGroupLists(GL).then(() => { u.groupLists = GL; state.tGrpEdit = null; state.tGrp = name; toast(`«${name}» тобы сақталды`); render(); }).catch(err => toast(window.Cloud.errorText(err))); },
    "t-grp-del": () => { const u = currentUser(), n = state.tGrp; if (!n) return;
      confirmModal("Топты өшіру", `«${esc(n)}» тобы өшіріледі (оқушылардың аккаунттарына ештеңе болмайды). Жалғастырасыз ба?`, "Өшіру", () => {
        const GL = Object.assign({}, tGroups(u)); delete GL[n];
        window.Cloud.setGroupLists(GL).then(() => { u.groupLists = GL; state.tGrp = ""; toast("Топ өшірілді"); render(); }).catch(err => toast(window.Cloud.errorText(err))); }); },
    "t-grp-dev": () => { const n = state.tGrp, GL = tGroups(currentUser()); if (!n || !GL[n]) return;
      const r = bulkMatch(state.students || [], GL[n]); state.tBulk = null;
      const ids = (state.students || []).filter(x => r.ids.includes(x.id) && x.deviceId).map(x => x.id); if (!ids.length) return;
      confirmModal("Құрылғыларды босату", `«${esc(n)}» тобындағы ${ids.length} аккаунттың құрылғысы босатылады. Олар келесі жолы кірген құрылғыға қайта бекітіледі. Жалғастырасыз ба?`, "Босату", async () => {
        let done = 0; const fail = [];
        for (const id of ids) { try { await window.Cloud.resetDevice(id); done++; } catch (e) { fail.push(((state.students || []).find(x => x.id === id) || {}).name || id); } }
        toast(`${done} аккаунттың құрылғысы босатылды${fail.length ? " · босатылмады: " + fail.join(", ") : ""}`); state.students = null; render(); }); },
    "t-bulk-go": () => { const r = state.tBulk; if (!r || !r.dev.length) return;
      confirmModal("Құрылғыларды босату", `${r.dev.length} аккаунттың құрылғысы босатылады. Олар келесі жолы кірген құрылғыға қайта бекітіледі. Жалғастырасыз ба?`, "Босату", async () => {
        let done = 0; const fail = [];
        for (const id of r.dev) { try { await window.Cloud.resetDevice(id); done++; } catch (e) { fail.push(((state.students || []).find(x => x.id === id) || {}).name || id); } }
        toast(`${done} аккаунттың құрылғысы босатылды`);
        state.tBulk = Object.assign({}, r, { dev: [], msg: `${done} аккаунттың құрылғысы босатылды`, err: fail.length ? "Босатылмады: " + fail.join(", ") : "" });
        state.students = null; render(); }); },
    "t-ex-xls": el => examXls(el.dataset.id),
    "t-ex": el => { state.exId = el.dataset.id; render(); },
    "ft-size": el => { state.ft.size = +el.dataset.n; state.ft.res = null; render(); },
    "ft-make": () => ftMake(),
    "ft-start": () => { const r = state.ft && state.ft.res, u = currentUser(); if (!r || !r.questions.length || !u) return;
      if (!hasPremium(u)) { if (u.trialFt) return render(); u.trialFt = Date.now(); saveUser(u); }  // тегін бір рет
      startTest({ mode: "file", title: "Файлдан жасалған тест", questions: r.questions.slice(), instant: false }); },
    report: el => { const t = el.dataset.src === "res" ? state.result && state.result.test : state.test; if (t) reportModal(t, +el.dataset.i); },
    "t-rp-done": el => window.Cloud.deleteReport(el.dataset.id).then(() => { state.reports = (state.reports || []).filter(r => r.id !== el.dataset.id); toast("Хабарлама өшірілді"); render(); }).catch(e => toast(window.Cloud.errorText(e))),
    "sync-check": () => { const el = $("#sync-check-st"); if (el) el.textContent = "Тексерілуде…";
      window.Cloud.check().then(r => { if (cloudUser && r.premiumUntil !== undefined) cloudUser.premiumUntil = r.premiumUntil || 0; toast("Барлығы дұрыс: деректер серверге сақталады", "xp"); render(); })
        .catch(e => { const t = "Сақталмады: " + ((e && (e.code || e.message)) || "белгісіз қате") + ". Осы экранның суретін мұғалімге жібер."; const x = $("#sync-check-st"); if (x) { x.textContent = t; x.style.color = "var(--red)"; } toast(t); }); },
    "t-prem-only": () => { state.tPrem = !state.tPrem; render(); },
    "t-premium": el => {
      const x = (state.students || []).find(s => s.id === el.dataset.id); if (!x) return;
      const pl = PLANS.find(p => p.id === el.dataset.plan);
      const until = pl ? planUntil(pl, x.premiumUntil) : 0;
      const text = pl ? `${esc(x.name)} үшін премиум ${fmtDate(until)} дейін ашылады (${esc(pl.title)}, ${fmtPrice(pl.price)}). Төлемді тексердіңіз бе?` : `${esc(x.name)} премиумы өшіріледі.`;
      confirmModal(pl ? "Премиум қосу" : "Премиумды өшіру", text, pl ? "Қосу" : "Өшіру", () =>
        window.Cloud.setPremium(x.id, until).then(() => { toast(pl ? "Премиум қосылды" : "Премиум өшірілді"); state.students = null; render(); }).catch(e => toast(window.Cloud.errorText(e))));
    },
    "t-device": el => confirmModal("Құрылғыны босату", "Оқушы келесі жолы кірген құрылғыға аккаунт қайта бекітіледі. Жалғастырасыз ба?", "Босату", () =>
      window.Cloud.resetDevice(el.dataset.id).then(() => { toast("Құрылғы босатылды"); state.students = null; render(); }).catch(e => toast(window.Cloud.errorText(e)))),
    "t-pass": el => confirmModal("Құпия сөзді жаңарту", `${el.dataset.name || "Оқушы"} email-іне (${el.dataset.email}) жаңа құпия сөз қоятын сілтеме жіберіледі. Оқушы сілтемені ашып, жаңа құпия сөзді өзі жазады. Жалғастырасыз ба?`, "Жіберу", () =>
      window.Cloud.sendReset(el.dataset.email).then(() => toast("Сілтеме жіберілді: " + el.dataset.email)).catch(e => toast(window.Cloud.errorText(e)))),
    "t-block": el => {
      const b = el.dataset.b === "1";
      const run = () => window.Cloud.setBlocked(el.dataset.id, b).then(() => { toast(b ? "Оқушы бұғатталды" : "Бұғат алынды"); state.students = null; render(); }).catch(e => toast(window.Cloud.errorText(e)));
      b ? confirmModal("Бұғаттау", "Оқушы сайтқа кіре алмайды. Жалғастырасыз ба?", "Бұғаттау", run) : run();
    },
    "start-mock": () => go("#/app/mock"),
    "start-test": el => startMode("test", el.dataset.id),
    "goto-mock": () => go("#/app/mock"),
    "mock-min": el => { state.mockMin = +el.dataset.m; render(); },
    "pl-flip": el => el.classList.toggle("hide"),
    "pl-reveal": () => document.querySelectorAll(".pl-row.hide").forEach(r => r.classList.remove("hide")),
    "pq-pick": el => { const P = state.pq; if (!P || P.checked) return; const q = P.qs[P.i], i = +el.dataset.i;
      if (q.type === "single") P.sel = [i]; else P.sel = P.sel.includes(i) ? P.sel.filter(x => x !== i) : P.sel.concat(i); render(); },
    "pq-match": el => { const P = state.pq; if (!P || P.checked) return; P.sel[+el.dataset.k] = +el.dataset.i; render(); },
    "pq-check": () => { const P = state.pq; if (!P || P.checked) return; const q = P.qs[P.i], pts = scorePoints(q, P.sel); P.pts += pts; if (pts === maxPoints(q)) P.ok++; P.checked = true; render(); },
    "pq-next": () => { const P = state.pq; if (!P) return; P.i++; P.sel = []; P.checked = false; render(); window.scrollTo(0, 0); },
    "pq-restart": () => { buildPlantQuiz(state.pq && state.pq.file); render(); },
    "rq-start": el => { rqStart(+el.dataset.d); go("#/app/real/" + el.dataset.d); window.scrollTo(0, 0); },
    "rq-fix": () => { const R = state.rq; if (!R) return; state.rq = Object.assign({}, R, { qs: R.qs.filter((_, j) => !R.ok[j]), i: 0, ans: [], ok: [], checked: false, fix: true }); render(); window.scrollTo(0, 0); },
    "u26-start": el => { const [fid, k] = el.dataset.d.split("-"), f = U26.find(x => x.id === fid); if (!f) return;
      const qs = shuffle(f.items.slice((k - 1) * U26_PER, k * U26_PER).filter(x => x.k)).slice(0, RQ_QUIZ);
      state.rq = { day: el.dataset.d, u26: true, label: `${f.title} · ${(k - 1) * U26_PER + 1}–${Math.min(k * U26_PER, f.items.length)} тесті`, qs, i: 0, ans: [], ok: [], checked: false, fix: false };
      go("#/app/ubt26/" + el.dataset.d); window.scrollTo(0, 0); },
    "rq-back": () => { state.rq = null; render(); window.scrollTo(0, 0); },
    "rq-check": () => { const R = state.rq, inp = $("#rq-inp"); if (!R || R.checked || !inp) return;
      const v = inp.value.trim(); if (!v) { toast("Жауабын жаз"); inp.focus(); return; }
      R.ans[R.i] = v; R.ok[R.i] = rqMatch(R.qs[R.i], v); R.checked = true; render(); },
    "rq-next": () => { const R = state.rq; if (!R) return; R.i++; R.checked = false;
      if (R.i >= R.qs.length && !R.fix) { const u = currentUser(); u.realDone = Object.assign({}, u.realDone, { [(R.u26 ? "u26-" : "d") + R.day]: { s: R.ok.filter(Boolean).length, n: R.qs.length, at: Date.now() } }); saveUser(u); }
      render(); window.scrollTo(0, 0); },
    "scroll-to": el => { const t = document.getElementById(el.dataset.id); if (t) t.scrollIntoView({ behavior: "smooth" }); },
    "calc-step": el => { const inp = document.getElementById(el.dataset.for); inp.value = +inp.value + +el.dataset.d; updateCalc(); },
    "start-express": () => startMode("express"),
    "start-topic": el => startMode("topic", el.dataset.id),
    "start-ch": el => startMode("ch", el.dataset.id),
    "start-img": el => startMode("img", el.dataset.id),
    "start-imgf": el => startMode("imgf", el.dataset.id),
    "start-mistakes": el => startMode("mistakes", el.dataset.id),
    "start-hist": el => startMode("hist", el.dataset.d),
    pick: el => {
      const t = state.test, q = t.questions[t.cur], i = +el.dataset.i;
      if (t.checked[t.cur]) return;
      let sel = t.answers[t.cur];
      if (isMulti(q)) sel = sel.includes(i) ? sel.filter(x => x !== i) : sel.concat(i).sort();
      else sel = sel[0] === i ? [] : [i];
      t.answers[t.cur] = sel;
      renderTestKeepScroll();
    },
    "label-word": el => { const i = +el.dataset.i; state.labelPick = state.labelPick === i ? null : i; renderTestKeepScroll(); },
    "label-zone": el => labelPut(+el.dataset.k, state.labelPick),
    "tb-pick": el => { const q = state.test.questions[state.test.cur], i = +el.dataset.i;
      state.tbPick = state.tbPick && state.tbPick.q === q.id && state.tbPick.i === i ? null : { q: q.id, i }; renderTestKeepScroll(); },
    "tb-slot": el => { const q = state.test.questions[state.test.cur], k = +el.dataset.k, c = +el.dataset.c, p = state.tbPick;
      if (p && p.q === q.id && tbCols(q)[c].opts.includes(p.i)) tbPut(k, c, p.i); else tbPicker(k, c); },
    "pick-match": el => {
      const t = state.test, q = t.questions[t.cur], k = +el.dataset.k, i = +el.dataset.i;
      if (t.checked[t.cur]) return;
      const sel = (t.answers[t.cur] || []).slice(); while (sel.length < q.items.length) sel.push(null);
      if (mAll(q)) { const x = (sel[k] || []).slice(), j = x.indexOf(i); if (j >= 0) x.splice(j, 1); else x.push(i); sel[k] = x.sort((a, b) => a - b); }  // бірнеше әріп
      else sel[k] = sel[k] === i ? null : i;
      t.answers[t.cur] = sel;
      renderTestKeepScroll();
    },
    check: () => {
      const t = state.test; t.checked[t.cur] = true;
      const p = scorePoints(t.questions[t.cur], t.answers[t.cur]);
      toast(ptsCls(t.questions[t.cur], p) === 2 ? `Дұрыс! +${p} балл` : p ? `Жартылай дұрыс: ${p} балл` : "Қате жауап");
      // Дұрыс шешілген сұрақ «Қатемен жұмыс» тізімінен бірден алынады (тестті аяқтауды күтпей)
      const u = currentUser(), q = t.questions[t.cur];
      if (u && t.mode !== "demo" && ptsCls(q, p) === 2) { u.solved[q.id] = true; if (u.mistakes[q.id]) { delete u.mistakes[q.id]; u.fixed++; saveUser(u); } }
      renderTestKeepScroll();
    },
    next: () => { const t = state.test; if (t.cur < t.questions.length - 1) { t.cur++; renderTest(); window.scrollTo(0, 0); } },
    prev: () => { const t = state.test; if (t.cur > 0) { t.cur--; renderTest(); window.scrollTo(0, 0); } },
    goto: el => { state.test.cur = +el.dataset.i; renderTest(); window.scrollTo(0, 0); },
    finish: () => {
      const t = state.test; if (!t) return;
      const left = t.instant ? t.checked.filter(c => !c).length : t.answers.filter((a, i) => !hasAnswer(t.questions[i], a)).length;
      if (left) confirmModal("Тестті аяқтау", `${left} сұрақ${t.instant ? " тексерілмеген" : "қа жауап берілмеген"}. Аяқтасаң, олар 0 балл болып есептеледі.`, "Аяқтау", finishTest);
      else finishTest();
    }
  };
  function renderTestKeepScroll() { const y = window.scrollY; renderTest(); window.scrollTo(0, y); }

  document.addEventListener("click", e => {
    const el = e.target.closest("[data-act]");
    if (el && actions[el.dataset.act]) { e.preventDefault(); actions[el.dataset.act](el); return; }
    if (state.notifOpen && !e.target.closest("#notif-pop")) toggleNotifs();
    if (e.target.closest(".sidebar .nav-item")) actions["close-menu"]();
  });

  // Беттен шыққанда (вкладка, қосымша, бетті жабу) тест прогресі сақталып қалады — қайта келгенде жалғасады
  // Серверге сақталмаса — көрсетеміз (себебін білу үшін), жиі қайталамай
  let saveErrAt = 0;
  window.addEventListener("cloud-save-error", e => { if (Date.now() - saveErrAt < 60000) return; saveErrAt = Date.now();
    toast(/unavailable|network|offline/i.test(e.detail) ? "Интернет жоқ — деректер интернет қосылғанда сақталады" : "Деректер серверге сақталмады (" + e.detail + "). Скриншот жасап, мұғалімге жіберіңіз."); });
  // Беттен шыққанда (WhatsApp жабылса, басқа қосымшаға өтсе) — бұлтқа бірден жазу, 600 мс күтпей
  const flushNow = () => { saveProgress(); if (CLOUD && window.Cloud.flush) window.Cloud.flush(); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushNow(); });
  window.addEventListener("pagehide", flushNow);
  // Суретке белгілеу: сөзді ұяшыққа сүйреп апару (компьютерде)
  document.addEventListener("dragstart", e => { const w = e.target.closest && e.target.closest(".lb-word"); if (w) { e.dataTransfer.setData("text/plain", w.dataset.i); state.labelPick = +w.dataset.i; } });
  document.addEventListener("dragover", e => { if (e.target.closest && e.target.closest("[data-drop]")) e.preventDefault(); });
  document.addEventListener("drop", e => { const z = e.target.closest && e.target.closest("[data-drop]"); if (!z) return; e.preventDefault();
    const i = e.dataTransfer.getData("text/plain"); if (i !== "") labelPut(+z.dataset.drop, +i); });
  document.addEventListener("submit", e => { if (e.target.matches("[data-chat-form]")) { e.preventDefault(); chatSend(); }
    if (e.target.matches("[data-secret-form]")) {
      e.preventDefault(); const f = e.target, b = f.querySelector("button"), pass = f.pass.value;
      b.disabled = true; b.textContent = "Ашылуда…";
      secretUnlock(pass).then(n => { if (n) { toast("Тест ашылды — тек сізге көрінеді"); render(); } else { toast("Құпия сөз қате"); b.disabled = false; b.textContent = "Ашу"; } });
    } });
  document.addEventListener("input", e => { if (e.target.id === "chat-input" && state.chat) state.chat.draft = e.target.value;
    if (e.target.classList.contains("w-inp") && state.test) {  // жазып жауап беру: қайта салмай, жауапты сақтаймыз
      const t = state.test, q = t.questions[t.cur], a = (t.answers[t.cur] || []).slice(); while (a.length < q.items.length) a.push("");
      a[+e.target.dataset.k] = e.target.value; t.answers[t.cur] = a;
      const b = $('[data-act="check"]'); if (b) b.disabled = !hasAnswer(q, a);
    } });
  document.addEventListener("change", e => { if (e.target.classList.contains("w-inp") && state.test) saveProgress(); });

  document.addEventListener("keydown", e => {
    if (!state.test || location.hash !== "#/test" || /input|textarea/i.test(e.target.tagName) || modalRoot.innerHTML) return;
    const t = state.test, q = t.questions[t.cur];
    const idx = "abcdefgh".indexOf(e.key.toLowerCase());
    const n = "123456".indexOf(e.key);
    const i = idx >= 0 ? idx : n;
    if (q.type === "match" || q.type === "label") { if (e.key === "ArrowRight") actions.next(); else if (e.key === "ArrowLeft") actions.prev(); return; }
    if (i >= 0 && i < q.options.length) actions.pick({ dataset: { i } });
    else if (e.key === "ArrowRight") actions.next();
    else if (e.key === "ArrowLeft") actions.prev();
    else if (e.key === "Enter" && t.instant && !t.checked[t.cur] && hasAnswer(q, t.answers[t.cur])) actions.check();
  });

  // Бір күн ішінде бірінші кіргенде — streak хабарламасы
  function dailyGreeting() {
    const u = currentUser(); if (!u) return;
    const k = "bioubt_greet_" + u.id + "_" + dayKey();
    if (store.get(k, false)) return;
    store.set(k, true);
    const s = streak(u);
    if (s >= 2) { notify(u, "flame", `${s} күн қатарынан! Тізбекті үзбе — бүгін де бір тест тапсыр.`); saveUser(u); }
  }

  applyTheme();
  if (!CLOUD) { dailyGreeting(); render(); }
  else {
    app.innerHTML = `<div class="boot"><img class="logo-mark" src="img/brand/icon-96.png" alt=""><p>Жүктелуде…</p></div>`;
    import("./cloud.js?v=202612131201")
      .then(() => window.Cloud.restore())
      .then(({ user, error }) => {
        cloudUser = user ? fillUser(user) : null;
        if (error) toast(error);
        dailyGreeting(); render();
      })
      .catch(e => { console.error(e); app.innerHTML = `<div class="boot"><p>Серверге қосылу мүмкін болмады. Интернетті тексеріп, бетті жаңартыңыз.</p></div>`; });
  }
})();
