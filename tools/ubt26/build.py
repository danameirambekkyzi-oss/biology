"""2026 жылғы ҰБТ сұрақтары → js/ubt26.js.
Қолдану: python3 -I tools/ubt26/build.py <репо> <суреттер папкасы (docx-тен шығарылған r<жол>_<n>.png)>
ҚАҢТАР: мұғалімнің «СЛИВ_ҚАҢТАР_2026.docx» файлы (кесте: сұрақ | түсіндірме), алғашқы 500 сұрақ ықшамдалған — jan_qa.py.
"""
import json, os, sys
from PIL import Image
repo, imdir = sys.argv[1], sys.argv[2]
ns = {}; exec(open(os.path.join(repo, 'tools/ubt26/jan_qa.py'), encoding='utf-8').read(), ns)
# Сурет түзетулері (файл атына -v2 қосылады — браузер кэшіндегі ескісі шықпасын)
def _fill(box):
    def f(im):
        from PIL import ImageDraw
        ImageDraw.Draw(im).rectangle(box, fill=im.getpixel((10, im.height - 10))); return im
    return f
IMGFIX = {'r44_1': _fill((372, 0, 757, 82))}  # 44: грамтеріс — жоғарғы оң жақтағы кесіліп қалған E. coli суретін алып тастау
items = []
for i, t in enumerate(ns['QA'], 1):
    q, a, imgs = t[:3]
    x = {'q': q, 'a': a}
    kk = ns.get('K', {}).get(i) or ((t[3], t[4] if len(t) > 4 else None) if len(t) > 3 else None)
    if kk:
        k, kq = kk; x['k'] = k
        if kq: x['kq'] = kq
    if imgs:
        x['img'] = []
        for k, name in enumerate(imgs, 1):
            im = Image.open(os.path.join(imdir, name + '.png')).convert('RGB')
            if name in IMGFIX: im = IMGFIX[name](im)
            if im.width > 1000: im = im.resize((1000, round(im.height * 1000 / im.width)), Image.LANCZOS)
            rel = f'img/ubt26/jan/q{i}' + (f'-{k}' if len(imgs) > 1 else '') + ('-v2' if name in IMGFIX else '') + '.jpg'
            im.save(os.path.join(repo, rel), quality=85, optimize=True); x['img'].append(rel)
    items.append(x)
folders = [
    {'id': 'jan', 'title': 'ҚАҢТАР ҰБТ-2026', 'items': items, 'per': 50},
    {'id': 'mar', 'title': 'НАУРЫЗ ҰБТ-2026', 'items': []},
    {'id': 'real', 'title': 'НАҒЫЗ ҰБТ-2026', 'items': [], 'src': ['REAL_UBT', 'UBT26_REAL'], 'per': 50},  # мұғалім: realubt.js (1–271) + 272-ден бастап ubt26real.js (build_real.py); 50-ден бөлінеді
]
with open(os.path.join(repo, 'js/ubt26.js'), 'w', encoding='utf-8') as f:
    f.write('/* 2026 жылғы ҚАҢТАР, НАУРЫЗ, НАҒЫЗ ҰБТ-да келген сұрақтар: q — сұрақ, a — жауап (әр жол — жеке тармақ), img — сурет. Жасаған: tools/ubt26/build.py */\n')
    f.write('window.UBT26 = ' + json.dumps(folders, ensure_ascii=False, indent=0) + ';\n')
print(len(items), 'сұрақ')
