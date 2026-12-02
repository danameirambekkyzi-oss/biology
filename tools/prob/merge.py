"""«Пробныйда келген нұсқалар»: қайталанатын сұрақтарды алып тастап, қалғанын жаңа нұсқаларға біріктіру (мұғалімнің өтініші, 2026-11-29).
Қолданылуы:  python3 -I tools/prob/build.py . tools/sources/prob/p{1..N}.docx   (бастапқы 15 нұсқа → js/tests/prob.js)
             python3 -I tools/prob/merge.py .                                  (сол файлды біріктірілген нұсқаларға ауыстырады)
Әр толық нұсқа: 25 бір жауапты + 5 контекстік (бір контекст блогы) + 5 сәйкестендіру + 5 көп жауапты.
Жетпей қалғандары — соңғы «Қалған сұрақтар» жинағына. Сұрақ id-лері өзгермейді (оқушылардың «Қатемен жұмысы» сақталады)."""
import json, re, sys, difflib
repo = sys.argv[1]
path = f"{repo}/js/tests/prob.js"
txt = open(path, encoding="utf-8").read()
F = json.loads(txt[txt.index(".push(") + 6: txt.rindex(");")])
assert not F.get("merged"), "Файл бұрыннан біріктірілген — алдымен build.py-ді қайта іске қос"
norm = lambda s: re.sub(r"[^0-9a-zа-яәіңғүұқөһё]+", " ", re.sub(r"<[^>]+>", "", s or "").lower()).strip()
sim = lambda a, b: difflib.SequenceMatcher(None, a, b).ratio()
optset = lambda q: " | ".join(sorted(norm(o) for o in q["options"]))
items = lambda q: " | ".join(norm(i["text"]) for i in q.get("items", []))
def answer(q):
    if q.get("items"): return [(norm(i["text"]), norm(q["options"][i["answer"]])) for i in q["items"]]
    return sorted(norm(q["options"][c]) for c in q["correct"])
def ans_same(a, b):
    x, y = answer(a), answer(b)
    if len(x) != len(y): return False
    return all(sim(str(p), str(q)) >= 0.8 for p, q in zip(x, y))
def same(a, b):
    if a["type"] != b["type"] or (a.get("img") is None) != (b.get("img") is None): return False
    if sim(optset(a), optset(b)) < 0.8: return False
    if a.get("items") and sim(items(a), items(b)) < 0.8: return False
    return sim(norm(a["q"]), norm(b["q"])) >= 0.85 or (a["type"] == "match" and sim(items(a), items(b)) >= 0.9)
# Мұғалім шешкен қайшылықтар (бір сұрақ әр нұсқада әртүрлі белгіленген): сақталатын нұсқа id-і
KEEP = {}
uniq, dups, conflicts = [], 0, []
blocks, seen_ctx = [], []   # контекст блоктары (5 сұрақ бірге)
EXTRA = [t for t in F["tests"] if t.get("extra")]   # «жаңа сұрақтар» жинақтары — бар нұсқаларды толтыруға
for t in [t for t in F["tests"] if not t.get("extra")]:
    ctx = [q for q in t["questions"] if q["type"] == "context"]
    title = norm(ctx[0].get("contextTitle", "")) if ctx else ""
    if ctx and not any(sim(title, s) > 0.9 for s in seen_ctx):
        seen_ctx.append(title); blocks.append(ctx)
    for q in t["questions"]:
        if q["type"] == "context": continue
        d = next((u for u in uniq if same(u, q)), None)
        if d is None: uniq.append(q); continue
        if not ans_same(d, q):
            if sim(optset(d), optset(q)) < 0.95: uniq.append(q); continue   # нұсқалары өзгеше — бөлек сұрақ
            conflicts.append((d["id"], q["id"], re.sub(r"<[^>]+>", "", q["q"])[:70],   # бірдей сұрақ, әртүрлі жауап — біріншісі қалады
                              [d["options"][c] for c in d["correct"]] if not d.get("items") else answer(d), [q["options"][c] for c in q["correct"]] if not q.get("items") else answer(q)))
        dups += 1
by = {k: [q for q in uniq if q["type"] == k] for k in ("single", "match", "multi")}
n = min(len(blocks), len(by["single"]) // 25, len(by["match"]) // 5, len(by["multi"]) // 5)
tests = []
for k in range(n):
    qs = by["single"][k * 25:(k + 1) * 25] + blocks[k] + by["match"][k * 5:(k + 1) * 5] + by["multi"][k * 5:(k + 1) * 5]
    tests.append({"id": f"probm-{k + 1}", "title": f"{k + 1}-нұсқа", "questions": qs})
# Контекстсіз нұсқалар (мұғалім: қалғандарынан 25 single + 5 multi + 5 match)
S, M, X = by["single"][n * 25:], by["match"][n * 5:], by["multi"][n * 5:]
m = min(len(S) // 25, len(M) // 5, len(X) // 5)
for k in range(m):
    qs = S[k * 25:(k + 1) * 25] + M[k * 5:(k + 1) * 5] + X[k * 5:(k + 1) * 5]
    tests.append({"id": f"probm-{n + k + 1}", "title": f"{n + k + 1}-нұсқа", "sub": "Контекстік сұрақтарсыз (35 тапсырма)", "questions": qs})
rest = S[m * 25:] + [q for b in blocks[n:] for q in b] + M[m * 5:] + X[m * 5:]
# Қалғанын толық емес нұсқаларға бөлу (мұғалім: 3 нұсқа, неше сұрақ жетпейтіні жазылады)
REST_PARTS = 3
if rest:
    kinds = (("single", 25, "бір жауапты"), ("match", 5, "сәйкестендіру"), ("multi", 5, "көп жауапты"))
    pools = {k: [q for q in rest if q["type"] == k] for k, _, _ in kinds}
    assert all(q["type"] in pools for q in rest), "қалғанында контекст бар — бөлуді қайта қара"
    base = len(tests)
    for j in range(REST_PARTS):
        qs, miss = [], []
        for k, need, name in kinds:
            pool = pools[k]; a = len(pool) * j // REST_PARTS; b = len(pool) * (j + 1) // REST_PARTS
            qs += pool[a:b]
            if b - a < need: miss.append(f"{need - (b - a)} {name}")
        tests.append({"id": f"probm-{base + j + 1}", "title": f"{base + j + 1}-нұсқа",
                      "sub": ("Толық емес. Жетпейді: " + ", ".join(miss) + "; контекстік сұрақ жоқ") if miss else "Контекстік сұрақтарсыз",
                      "questions": qs, "_partial": True})
# ---- «Жаңа сұрақтар» жинақтары: алдымен толық емес нұсқаларды толтырады, артығы — жаңа нұсқалар ----
KINDS = (("single", 25, "бір жауапты"), ("match", 5, "сәйкестендіру"), ("multi", 5, "көп жауапты"))
edup = 0
def note(qs):
    c = {k: sum(q["type"] == k for q in qs) for k, _, _ in KINDS}
    miss = [f"{need - c[k]} {name}" for k, need, name in KINDS if c[k] < need]
    if not any(q["type"] == "context" for q in qs): miss.append("5 контекстік")
    return ("Толық емес. Жетпейді: " + ", ".join(miss)) if miss else None
def order(qs):  # ҰБТ реті: single → context → match → multi
    rank = {"single": 0, "context": 1, "match": 2, "multi": 3}
    return sorted(qs, key=lambda q: rank[q["type"]])
# Әр «жаңа сұрақтар» файлы ретімен: 1-файл тек бастапқы толық емес нұсқаларды (бұрынғы 8–10) толтырады;
# келесі файлдар (мұғалім, 2026-12-02) — жетпей тұрған КЕЗ КЕЛГЕН нұсқаны ретімен толтырады. Артығы — жаңа нұсқа(лар).
for fi, t_ in enumerate(EXTRA):
    E = {k: [] for k, _, _ in KINDS}; Eblocks = []
    blk = [q for q in t_["questions"] if q["type"] == "context"]
    if blk and not any(sim(norm(blk[0].get("contextTitle", "")), s_) > 0.9 for s_ in seen_ctx): Eblocks.append(blk)
    for q in t_["questions"]:
        if q["type"] == "context": continue
        d = next((u for u in uniq if same(u, q) and ans_same(u, q)), None)
        if d is not None: edup += 1; print("  қайталанған:", q["id"], "=", d["id"]); continue
        uniq.append(q); E[q["type"]].append(q)
    for t in tests:
        if fi == 0 and not t.get("_partial"): continue
        qs = t["questions"]
        for k, need, _ in KINDS:
            have = sum(q["type"] == k for q in qs)
            while have < need and E[k]: qs.append(E[k].pop(0)); have += 1
        if not any(q["type"] == "context" for q in qs) and Eblocks: qs += Eblocks.pop(0)
        t["questions"] = order(qs)
    while E["single"] or E["match"] or E["multi"] or Eblocks:  # артығы — жаңа нұсқа(лар)
        qs = []
        for k, need, _ in KINDS: qs += E[k][:need]; del E[k][:need]
        if Eblocks: qs += Eblocks.pop(0)
        if not qs: break
        k = len(tests) + 1; tests.append({"id": f"probm-{k}", "title": f"{k}-нұсқа", "questions": order(qs)})
    # мұғалім: әр нұсқа нормадан аспайды (25/5/5/5); артығы келесі нұсқаға, жетпейтіні «Жетпейді: …» деп жазылады
for t in tests:  # әр нұсқаның карточкасында не жетпейтіні
    t.pop("_partial", None); nt = note(t["questions"])
    if nt: t["sub"] = nt
    else: t.pop("sub", None)
if EXTRA: print("жаңа сұрақтардан қайталанған:", edup)
F.update({"tests": tests, "merged": True})
with open(path, "w", encoding="utf-8") as fh:
    fh.write("/* «Пробныйда келген нұсқалар» — мұғалімнің .docx файлдары, қайталанатын сұрақтарсыз біріктірілген (tools/prob/build.py → merge.py) */\n")
    fh.write("(window.TEST_FOLDERS = window.TEST_FOLDERS || []).push(" + json.dumps(F, ensure_ascii=False, indent=1) + ");\n")
print("бастапқы:", sum(1 for t in json.loads(txt[txt.index('.push(') + 6: txt.rindex(');')])["tests"] for q in t["questions"]),
      "| қайталанған:", dups, "| контекст блогы:", len(blocks), "| бірегей:", {k: len(v) for k, v in by.items()})
for t in tests: print(t["title"], len(t["questions"]))
print("ҚАЙШЫЛЫҚТАР (бір сұрақ, әртүрлі жауап):"); [print("  ", c) for c in conflicts]
