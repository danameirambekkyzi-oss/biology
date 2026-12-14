/*
 * Firebase арқылы жұмыс істейтін бұлттық режим (js/config.js → firebase толтырылғанда қосылады).
 *   - Firebase Authentication: email + құпия сөз (оқушы телефонмен де кіре алады)
 *   - Cloud Firestore: users/{uid} — профиль мен прогресс, phones/{нөмір} — нөмір → email,
 *                      leaderboard/{uid} — айлық рейтинг, reports/{uid_сұрақ} — оқушы тесттен тапқан қате туралы хабарлама
 *   - «Бір аккаунт — екі құрылғы»: аккаунт алғаш кірген екі құрылғыға бекітіледі, оны тек мұғалім босатады.
 * Қауіпсіздік ережелері: firestore.rules
 */
const V = "10.12.2";
const base = `https://www.gstatic.com/firebasejs/${V}`;
const { initializeApp } = await import(`${base}/firebase-app.js`);
const A = await import(`${base}/firebase-auth.js`);
const F = await import(`${base}/firebase-firestore.js`);

const cfg = window.CONFIG.firebase;
const app = initializeApp({ apiKey: cfg.apiKey, authDomain: cfg.authDomain, projectId: cfg.projectId, appId: cfg.appId });
const auth = A.getAuth(app);
const fs = F.getFirestore(app);
if (cfg.emulator) {
  A.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  F.connectFirestoreEmulator(fs, "127.0.0.1", 8080);
}

const DEVICE_KEY = "bioubt_device";
function deviceId() {
  let id = null;
  try { id = localStorage.getItem(DEVICE_KEY); } catch (e) { /* ignore */ }
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
    try { localStorage.setItem(DEVICE_KEY, id); } catch (e) { /* ignore */ }
  }
  return id;
}
// Құрылғының «таңбасы»: браузер деректері өшсе де (WhatsApp/Instagram ішіндегі браузер), сол телефонда өзгермейді
function deviceFp() {
  try {
    const ua = navigator.userAgent, sw = screen.width, sh = screen.height;
    const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "macOS" : "other";
    let tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* ignore */ }
    return [os, Math.min(sw, sh) + "x" + Math.max(sw, sh), window.devicePixelRatio || 1, tz, navigator.hardwareConcurrency || 0, navigator.maxTouchPoints || 0].join("|");
  } catch (e) { return ""; }
}
const SLOTS = [["deviceId", "deviceFp", "device", "deviceAt"], ["deviceId2", "deviceFp2", "device2", "deviceAt2"]];
function adoptDevice(id) { try { localStorage.setItem(DEVICE_KEY, id); } catch (e) { /* ignore */ } }
function deviceLabel() {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Құрылғы";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /YaBrowser/.test(ua) ? "Яндекс" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "";
  return (os + (br ? " · " + br : "")).trim();
}

const ERR = {
  "auth/invalid-credential": "Нөмір/email немесе құпия сөз қате.",
  "auth/wrong-password": "Құпия сөз қате.",
  "auth/user-not-found": "Мұндай аккаунт табылмады.",
  "auth/email-already-in-use": "Бұл email бұрын тіркелген.",
  "auth/invalid-email": "Email дұрыс емес.",
  "auth/weak-password": "Құпия сөз кемінде 6 таңба болуы керек.",
  "auth/too-many-requests": "Тым көп әрекет. Біраз уақыттан кейін қайталаңыз.",
  "auth/network-request-failed": "Интернет байланысын тексеріңіз.",
  "permission-denied": "Рұқсат жоқ."
};
const msg = e => ERR[e && e.code] || (e && e.userMessage) || "Қате шықты. Қайталап көріңіз.";
const fail = text => Object.assign(new Error(text), { userMessage: text });

const userRef = uid => F.doc(fs, "users", uid);
const strip = u => { const o = Object.assign({}, u); delete o.pass; return o; };
// Оқушы өзі өзгерте алмайтын өрістер (оларды тек мұғалім өзгертеді) — сақтағанда жіберілмейді
const progressOnly = u => {
  const o = strip(u); ["id", "role", "blocked", "deviceId", "deviceFp", "device", "deviceAt", "deviceId2", "deviceFp2", "device2", "deviceAt2", "premiumUntil", "premium", "group", "groupLists"].forEach(k => delete o[k]);
  // Firestore бос кілтті қабылдамайды — сақтамас бұрын тазалау
  ["solved", "mistakes", "modulesTried", "activity"].forEach(k => { if (o[k]) { o[k] = Object.assign({}, o[k]); delete o[k][""]; } });
  return o;
};

// Кіргеннен кейін: бұғатталғанын және құрылғыны тексеру
async function openSession(fbUser) {
  const snap = await F.getDoc(userRef(fbUser.uid));
  if (!snap.exists()) { await A.signOut(auth); throw fail("Аккаунт деректері табылмады. Мұғаліммен байланысыңыз."); }
  const u = snap.data();
  if (u.blocked) { await A.signOut(auth); throw fail("Бұл аккаунт бұғатталған. Мұғаліммен байланысыңыз."); }
  if (u.role !== "teacher") {
    // Бір аккаунтқа 2 құрылғы: deviceId (1-орын) және deviceId2 (2-орын)
    const mine = deviceId(), fp = deviceFp(), at = SLOTS.find(sl => u[sl[0]] && u[sl[0]] === mine);
    if (at) {
      if (!u[at[1]]) F.updateDoc(userRef(fbUser.uid), { [at[1]]: fp }).catch(() => {});
    } else {
      const same = SLOTS.find(sl => u[sl[0]] && u[sl[1]] && u[sl[1]] === fp), free = SLOTS.find(sl => !u[sl[0]]);
      if (same) adoptDevice(u[same[0]]);  // сол телефон, тек браузер деректері өшкен (WhatsApp) — қайта бұғаттамаймыз
      else if (free) {
        await F.updateDoc(userRef(fbUser.uid), { [free[0]]: mine, [free[1]]: fp, [free[2]]: deviceLabel(), [free[3]]: Date.now() });
        u[free[0]] = mine; u[free[2]] = deviceLabel();
      } else {
        await A.signOut(auth);
        throw fail("Бұл аккаунт басқа екі құрылғыда ашылған. Бір аккаунтқа тек екі құрылғыдан кіруге болады. Құрылғыны ауыстыру үшін мұғаліммен байланысыңыз.");
      }
    }
  }
  F.updateDoc(userRef(fbUser.uid), { lastSeen: Date.now() }).catch(e => { try { window.dispatchEvent(new CustomEvent("cloud-save-error", { detail: (e && (e.code || e.message)) || "" })); } catch (x) { /* ignore */ } });
  return Object.assign(u, { id: fbUser.uid });
}

let saveTimer = null, saveDue = 0, pending = null, inflight = Promise.resolve();
// Жазулар кезекпен жүреді; flush() — қазір күтіп тұрған жазу (және алдыңғы жазу) серверге жеткенде ғана аяқталады
function flush() { inflight = inflight.catch(() => {}).then(doFlush); return inflight; }
async function doFlush() {
  if (!pending) return;
  const u = pending; pending = null;
  // mergeFields: әр өріс толық ауыстырылады (merge: true картадан өшірілген кілтті серверде қалдырып қоятын —
  // мысалы «Қатемен жұмыстан» алынған сұрақ бетті жаңартқанда қайта шығатын). Тізімде жоқ өрістерге (рөл, бұғат, премиум) тимейді.
  const data = Object.assign(progressOnly(u), { savedAt: Date.now() });
  try { await F.setDoc(userRef(u.id), data, { mergeFields: Object.keys(data) }); }
  catch (e) { if (!pending) pending = u; try { window.dispatchEvent(new CustomEvent("cloud-save-error", { detail: (e && (e.code || e.message)) || "" })); } catch (x) { /* ignore */ } throw e; }  // жетпесе — келесі жолы қайта жібереміз
  try {
    const mk = monthKey();
    const pts = (u.history || []).filter(h => monthKey(h.date) === mk).reduce((a, h) => a + h.score, 0);
    const mocks = (u.history || []).filter(h => h.mode === "mock" && monthKey(h.date) === mk);
    await F.setDoc(F.doc(fs, "leaderboard", u.id), {
      name: u.name || "", month: mk, pts, best: mocks.length ? (b => `${b.score}/${b.max}`)(mocks.reduce((a, h) => h.score / (h.max || 1) > a.score / (a.max || 1) ? h : a)) : null, role: u.role || "student"
    });
  } catch (e) { console.warn("leaderboard", e); }
}
function monthKey(t) { const d = t ? new Date(t) : new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
window.addEventListener("pagehide", () => { if (pending) flush(); });

window.Cloud = {
  deviceLabel,
  errorText: msg,

  // Қосымша жүктелгенде: бұрын кірген сессияны қалпына келтіру
  restore() {
    return new Promise(resolve => {
      const off = A.onAuthStateChanged(auth, async fbUser => {
        off();
        if (!fbUser) return resolve({ user: null });
        try { resolve({ user: await openSession(fbUser) }); } catch (e) { resolve({ user: null, error: msg(e) }); }
      });
    });
  },

  async login(identifier, password, remember, phoneDigits) {
    try {
      await A.setPersistence(auth, remember ? A.browserLocalPersistence : A.browserSessionPersistence);
      let email = identifier.trim();
      if (phoneDigits) {
        const p = await F.getDoc(F.doc(fs, "phones", phoneDigits));
        if (!p.exists()) throw fail("Бұл нөмір тіркелмеген. Алдымен тіркеліңіз.");
        email = p.data().email;
      }
      const cred = await A.signInWithEmailAndPassword(auth, email, password);
      return await openSession(cred.user);
    } catch (e) { throw fail(msg(e)); }
  },

  async register(data, password, phoneDigits) {
    try {
      const existing = await F.getDoc(F.doc(fs, "phones", phoneDigits));
      if (existing.exists()) throw fail("Бұл нөмір бұрын тіркелген. «Кіру» бөліміне өтіңіз.");
      await A.setPersistence(auth, A.browserLocalPersistence);
      const cred = await A.createUserWithEmailAndPassword(auth, data.email, password);
      const uid = cred.user.uid;
      const u = Object.assign({}, data, { id: uid, role: "student", blocked: false, deviceId: deviceId(), deviceFp: deviceFp(), device: deviceLabel(), deviceAt: Date.now(), lastSeen: Date.now() });
      const first = strip(u); delete first.id;
      await F.setDoc(userRef(uid), first);
      await F.setDoc(F.doc(fs, "phones", phoneDigits), { email: data.email, uid });
      pending = u; await flush();
      return u;
    } catch (e) { throw fail(msg(e)); }
  },

  // delay: тест барысындағы прогресс 30 с сайын бір-ақ рет жазылады (Firebase-тің күндік жазу лимитін үнемдеу); басқасы — 600 мс
  save(u, delay = 600) { pending = u; const due = Date.now() + delay; if (saveTimer && saveDue <= due) return;
    clearTimeout(saveTimer); saveDue = due; saveTimer = setTimeout(() => { saveTimer = null; flush().catch(e => console.warn("save", e)); }, delay); },

  // true — сервер қабылдады, false — жетпеді
  flush() { clearTimeout(saveTimer); saveTimer = null; return flush().then(() => true, e => { console.warn("save", e); return false; }); },

  async logout() { if (pending) await flush().catch(() => {}); await A.signOut(auth); },

  async resetPassword(identifier, phoneDigits) {
    try {
      let email = identifier.trim();
      if (phoneDigits) {
        const p = await F.getDoc(F.doc(fs, "phones", phoneDigits));
        if (!p.exists()) throw fail("Бұл нөмір тіркелмеген.");
        email = p.data().email;
      }
      await A.sendPasswordResetEmail(auth, email);
      return email.replace(/^(.{2}).*(@.*)$/, "$1***$2");
    } catch (e) { throw fail(msg(e)); }
  },

  async changePassword(oldPass, newPass) {
    try {
      const user = auth.currentUser;
      await A.reauthenticateWithCredential(user, A.EmailAuthProvider.credential(user.email, oldPass));
      await A.updatePassword(user, newPass);
    } catch (e) { throw fail(msg(e)); }
  },

  async leaderboard() {
    const snap = await F.getDocs(F.query(F.collection(fs, "leaderboard"), F.where("month", "==", monthKey())));
    return snap.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(r => r.role !== "teacher");
  },

  // Ашық сессияны тексеру: бұғатталса немесе құрылғы ауысса — шығарып жібереді
  // Профильдегі «Серверді тексеру»: серверге жазып, қайта оқып көреміз (қате болса — кодымен)
  async check() {
    const fbUser = auth.currentUser; if (!fbUser) throw fail("Сессия аяқталды. Қайта кіріңіз.");
    if (pending) await flush();
    await F.updateDoc(userRef(fbUser.uid), { lastSeen: Date.now() });
    const snap = await F.getDoc(userRef(fbUser.uid)); const u = snap.data() || {};
    return { premiumUntil: u.premiumUntil || 0, size: JSON.stringify(u).length };
  },
  async verify() {
    const fbUser = auth.currentUser;
    if (!fbUser) throw Object.assign(fail("Сессия аяқталды. Қайта кіріңіз."), { verdict: true });
    const snap = await F.getDoc(userRef(fbUser.uid));
    const u = snap.exists() ? snap.data() : null;
    if (u && !SLOTS.some(sl => u[sl[0]] === deviceId())) { const same = SLOTS.find(sl => u[sl[0]] && u[sl[1]] && u[sl[1]] === deviceFp()); if (same) adoptDevice(u[same[0]]); }
    const bad = !u ? "Аккаунт табылмады." : u.blocked ? "Бұл аккаунт бұғатталған. Мұғаліммен байланысыңыз." :
      (u.role !== "teacher" && SLOTS.every(sl => u[sl[0]]) && !SLOTS.some(sl => u[sl[0]] === deviceId())) ? "Бұл аккаунт басқа құрылғыда ашылды. Құрылғыны ауыстыру үшін мұғаліммен байланысыңыз." : "";
    if (bad) { pending = null; await A.signOut(auth); throw Object.assign(fail(bad), { verdict: true }); }  // verdict — нақты себеп (интернет қатесі емес)
    return u;
  },

  // ---- Тесттегі қате туралы хабарлама (оқушы бір сұраққа бір рет жібереді) ----
  async report(r) {
    const uid = auth.currentUser && auth.currentUser.uid;
    if (!uid) throw fail("Алдымен аккаунтқа кіріңіз.");
    const ref = F.doc(fs, "reports", (uid + "_" + r.qid).replace(/[\/]/g, "-").slice(0, 300));
    try {
      if ((await F.getDoc(ref)).exists()) throw fail("Бұл сұрақ бойынша хабарламаңыз бұрын жіберілген. Мұғалім жақында қарайды.");
    } catch (e) { if (e.userMessage) throw e; /* оқу рұқсаты жоқ — жазып көреміз */ }
    try { await F.setDoc(ref, Object.assign({}, r, { uid, at: Date.now() })); }
    catch (e) { throw e.code === "permission-denied" ? fail("Хабарлама жіберілмеді. Кейінірек қайталап көріңіз.") : fail(msg(e)); }
  },

  // ---- Мұғалім ----
  async reports() {
    const snap = await F.getDocs(F.collection(fs, "reports"));
    return snap.docs.map(d => Object.assign({}, d.data(), { id: d.id })).sort((a, b) => b.at - a.at);
  },
  async deleteReport(id) { await F.deleteDoc(F.doc(fs, "reports", id)); },
  async students() {
    const snap = await F.getDocs(F.collection(fs, "users"));
    return snap.docs.map(d => Object.assign({}, d.data(), { id: d.id })).filter(u => u.role !== "teacher");
  },
  // Мұғалім кабинетінен: оқушының email-іне құпия сөзді жаңарту сілтемесін жіберу
  async sendReset(email) { try { await A.sendPasswordResetEmail(auth, email); } catch (e) { throw fail(msg(e)); } },
  // Сервер жауап бермесе (мыс. Firebase-тің күндік жазу лимиті таусылса, SDK үнсіз қайталай береді) — 15 с кейін қате көрсетеміз
  async resetDevice(uid) { await Promise.race([F.updateDoc(userRef(uid), { deviceId: "", deviceFp: "", device: "", deviceAt: null, deviceId2: "", deviceFp2: "", device2: "", deviceAt2: null }),
    new Promise((_, no) => setTimeout(() => no(fail("Сервер жауап бермей тұр (15 секунд). Firebase-тің күндік жазу лимиті таусылған болуы мүмкін — Firebase Console → Firestore → Usage бөлімін қараңыз.")), 15000))]); },
  async setBlocked(uid, blocked) { await F.updateDoc(userRef(uid), { blocked }); },
  async setPremium(uid, until) { await F.updateDoc(userRef(uid), { premiumUntil: until || 0, premiumSetAt: Date.now() }); }
};
