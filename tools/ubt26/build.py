"""2026 жылғы ҰБТ сұрақтары → js/ubt26.js.
Қолдану: python3 -I tools/ubt26/build.py <репо> <суреттер папкасы (docx-тен шығарылған r<жол>_<n>.png)>
ҚАҢТАР: мұғалімнің «СЛИВ_ҚАҢТАР_2026.docx» файлы (кесте: сұрақ | түсіндірме), алғашқы 100 сұрақ ықшамдалған — jan_qa.py.
"""
import json, os, sys
from PIL import Image
repo, imdir = sys.argv[1], sys.argv[2]
ns = {}; exec(open(os.path.join(repo, 'tools/ubt26/jan_qa.py'), encoding='utf-8').read(), ns)
items = []
for i, (q, a, imgs) in enumerate(ns['QA'], 1):
    x = {'q': q, 'a': a}
    if imgs:
        x['img'] = []
        for k, name in enumerate(imgs, 1):
            im = Image.open(os.path.join(imdir, name + '.png')).convert('RGB')
            if im.width > 1000: im = im.resize((1000, round(im.height * 1000 / im.width)), Image.LANCZOS)
            rel = f'img/ubt26/jan/q{i}' + (f'-{k}' if len(imgs) > 1 else '') + '.jpg'
            im.save(os.path.join(repo, rel), quality=85, optimize=True); x['img'].append(rel)
    items.append(x)
folders = [
    {'id': 'jan', 'title': 'ҚАҢТАР ҰБТ-2026', 'items': items},
    {'id': 'mar', 'title': 'НАУРЫЗ ҰБТ-2026', 'items': []},
    {'id': 'real', 'title': 'НАҒЫЗ ҰБТ-2026', 'items': []},
]
with open(os.path.join(repo, 'js/ubt26.js'), 'w', encoding='utf-8') as f:
    f.write('/* 2026 жылғы ҚАҢТАР, НАУРЫЗ, НАҒЫЗ ҰБТ-да келген сұрақтар: q — сұрақ, a — жауап (әр жол — жеке тармақ), img — сурет. Жасаған: tools/ubt26/build.py */\n')
    f.write('window.UBT26 = ' + json.dumps(folders, ensure_ascii=False, indent=0) + ';\n')
print(len(items), 'сұрақ')
