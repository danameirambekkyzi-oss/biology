"""НАҒЫЗ ҰБТ-2026, docx 272-сұрақтан бастап → js/ubt26real.js (window.UBT26_REAL) + img/ubt26/real/.
Қолдану: python3 -I tools/ubt26/build_real.py <репо> <суреттер папкасы (r<жол>_<n>.png)> <iminfo.json>
1–271 сұрақтар — js/realubt.js (REAL_UBT); папкада екеуі қатар шығады (ubt26.js: src).
"""
import json, os, re, sys
from PIL import Image
repo, imdir, info = sys.argv[1], sys.argv[2], sys.argv[3]
ns = {}; exec(open(os.path.join(repo, 'tools/ubt26/real_qa.py'), encoding='utf-8').read(), ns)
IM = json.load(open(info, encoding='utf-8')); NOIMG = ns.get('NOIMG', set()); DROP = ns.get('DROP', set())
os.makedirs(os.path.join(repo, 'img/ubt26/real'), exist_ok=True)
items, seen = [], {}
for qi, (row, q, a) in enumerate(ns['QA']):
    x = {'q': q, 'a': a}
    # жазбаша тест үшін: жауап бір қысқа жол болса — сол қабылданады
    if a and '\n' not in a and len(a) <= 32 and not re.search(r'[:;,—=×→]', a):
        m = re.fullmatch(r'(.+?) \((.+)\)', a)
        x['k'] = [a] + (list(m.groups()) if m else [s for s in a.split(' немесе ') if s != a])
    seen[row] = seen.get(row, 0) + 1
    names = [n for n, *_ in IM.get(str(row), []) if n not in NOIMG] if seen[row] == 1 else []
    if qi in DROP: continue
    if names:
        x['img'] = []
        n = len(items) + 1
        for j, name in enumerate(names, 1):
            im = Image.open(os.path.join(imdir, name + '.png')).convert('RGB')
            if im.width > 800: im = im.resize((800, round(im.height * 800 / im.width)), Image.LANCZOS)
            rel = f'img/ubt26/real/q{n}' + (f'-{j}' if len(names) > 1 else '') + '.jpg'
            im.save(os.path.join(repo, rel), quality=72, optimize=True); x['img'].append(rel)
    items.append(x)
with open(os.path.join(repo, 'js/ubt26real.js'), 'w', encoding='utf-8') as f:
    f.write('/* НАҒЫЗ ҰБТ-2026: мұғалім файлының 272-сұрағынан бастап. Жасаған: tools/ubt26/build_real.py */\n')
    f.write('window.UBT26_REAL = ' + json.dumps(items, ensure_ascii=False, indent=0) + ';\n')
print(len(items), 'сұрақ,', sum(len(x.get('img', [])) for x in items), 'сурет,', sum('k' in x for x in items), 'k')
