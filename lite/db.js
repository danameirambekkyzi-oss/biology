/*
 * Жеңіл тест платформасының сервері — BioҰБТ сайтымен бір Firebase жобасы (js/config.js → firebase).
 *   lite_weeks/{id}   — апталар { title, order, at }
 *   lite_tests/{id}   — тесттер { week, title, min, open, qs: [{ q, o: [..], m }], k, n, at }
 *   lite_priv/roster  — оқушылар тізімі телефондарымен { list: [{ id, name, cls, ph }] } (тек кабинет)
 *   lite_pub/roster   — сол тізім телефонсыз { list: [{ id, name, cls }] } (оқушы өз атын таңдайды)
 *   lite_results/{id} — оқушы нәтижелері { test, title, week, name, cls, ph, ans, got, total, sec, at }
 * Кабинет — BioҰБТ аккаунттарынан бөлек: email + құпия сөз. Рөлдер ../firestore.rules ішінде:
 *   liteEditor (тест жүктейді) және бақылаушы (тек нәтиже көреді).
 * Бөлек Firebase app ("lite") — BioҰБТ-тағы кіру мұнда араласпайды.
 */
const V = "10.12.2";
const base = `https://www.gstatic.com/firebasejs/${V}`;
const [{ initializeApp }, A, F] = await Promise.all([
  import(`${base}/firebase-app.js`), import(`${base}/firebase-auth.js`), import(`${base}/firebase-firestore.js`)
]);
const c = window.CONFIG.firebase;
const app = initializeApp({ apiKey: c.apiKey, authDomain: c.authDomain, projectId: c.projectId, appId: c.appId }, "lite");
const auth = A.getAuth(app);
const fs = F.getFirestore(app);

const col = n => F.collection(fs, n);
const ref = (n, id) => F.doc(fs, n, id);
const all = s => s.docs.map(d => Object.assign({ id: d.id }, d.data()));
const ERR = {
  "auth/invalid-credential": "Email немесе құпия сөз қате.",
  "auth/wrong-password": "Құпия сөз қате.",
  "auth/user-not-found": "Мұндай аккаунт табылмады.",
  "auth/email-already-in-use": "Бұл email бұрын тіркелген — «Кіру» батырмасын басыңыз.",
  "auth/invalid-email": "Email дұрыс емес.",
  "auth/weak-password": "Құпия сөз кемінде 6 таңба болуы керек.",
  "auth/missing-password": "Құпия сөзді жазыңыз.",
  "auth/too-many-requests": "Тым көп әрекет. Біраз уақыттан кейін қайталаңыз.",
  "auth/network-request-failed": "Интернет байланысын тексеріңіз.",
  "permission-denied": "Серверге рұқсат жоқ (Firestore ережелері жаңартылмаған болуы мүмкін).",
  "unavailable": "Интернет байланысын тексеріңіз."
};
const wrap = p => p.catch(e => { throw new Error(ERR[e && e.code] || (e && e.message) || "Қате"); });
async function save(n, obj) {
  const data = Object.assign({}, obj); const id = data.id; delete data.id;
  if (id) { await F.setDoc(ref(n, id), data); return id; }
  return (await F.addDoc(col(n), data)).id;
}

// Кабинетке рұқсат бар ма — серверден тексереміз (ережедегі email тізімі)
async function state(u) {
  if (!u) return null;
  let admin = false, editor = false;
  if (u.emailVerified) {
    await u.getIdToken(true).catch(() => {});
    const can = p => F.getDoc(ref("lite_role", p)).then(() => true, () => false);
    [editor, admin] = await Promise.all([can("editor"), can("viewer")]);
  }
  return { uid: u.uid, email: u.email, verified: u.emailVerified, admin: admin || editor, editor };
}

window.LiteDB = {
  weeks: () => wrap(F.getDocs(col("lite_weeks")).then(all)),
  tests: teacher => wrap(F.getDocs(teacher ? col("lite_tests") : F.query(col("lite_tests"), F.where("open", "==", true))).then(all)),
  test: id => wrap(F.getDoc(ref("lite_tests", id)).then(d => d.exists() ? Object.assign({ id: d.id }, d.data()) : null,
    e => { if (e && e.code === "permission-denied") return null; throw e; })),   // жабық тест
  saveWeek: w => wrap(save("lite_weeks", w)),
  delWeek: id => wrap(F.deleteDoc(ref("lite_weeks", id))),
  saveTest: t => wrap(save("lite_tests", t)),
  delTest: id => wrap(F.deleteDoc(ref("lite_tests", id))),
  submit: r => wrap(F.addDoc(col("lite_results"), r).then(d => d.id)),
  results: () => wrap(F.getDocs(F.query(col("lite_results"), F.orderBy("at", "desc"), F.limit(3000))).then(all)),
  delResult: id => wrap(F.deleteDoc(ref("lite_results", id))),
  roster: () => wrap(F.getDoc(ref("lite_priv", "roster")).then(d => d.exists() ? d.data().list || [] : [])),
  pubRoster: () => F.getDoc(ref("lite_pub", "roster")).then(d => d.exists() ? d.data().list || [] : [], () => []),
  saveRoster: list => wrap(Promise.all([
    F.setDoc(ref("lite_priv", "roster"), { list, at: Date.now() }),
    F.setDoc(ref("lite_pub", "roster"), { list: list.map(s => ({ id: s.id, name: s.name, cls: s.cls })), at: Date.now() })
  ])),
  onUser: cb => A.onAuthStateChanged(auth, u => state(u).then(cb)),
  login: (email, pass) => wrap(A.setPersistence(auth, A.browserLocalPersistence).then(() => A.signInWithEmailAndPassword(auth, email.trim(), pass))),
  register: (email, pass) => wrap(A.setPersistence(auth, A.browserLocalPersistence)
    .then(() => A.createUserWithEmailAndPassword(auth, email.trim(), pass))
    .then(cr => A.sendEmailVerification(cr.user))),
  resendVerify: () => wrap(A.sendEmailVerification(auth.currentUser)),
  // email сілтемесін басқаннан кейін қайта тексеру
  recheck: () => wrap(auth.currentUser.reload().then(() => state(auth.currentUser))),
  reset: email => wrap(A.sendPasswordResetEmail(auth, email.trim())),
  logout: () => A.signOut(auth)
};
window.dispatchEvent(new Event("litedb"));
