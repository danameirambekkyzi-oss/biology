import json,sys,html,os,collections
H=os.path.dirname(os.path.abspath(__file__)); V=os.environ.get('VAR','v4')  # VAR=v5 python3 build.py
sys.path.insert(0,H+'/'+V); from sel import *
S=os.environ.get('SCR','/tmp/claude-0/s/306515449840/scratchpad'); R='/home/user/biology'; I=os.environ.get('TPL','/tmp/claude-0/-home-user-biology/b4f3f835-7d8f-5336-b763-319642afbdb2/images')
T=json.load(open(S+'/nall.json')); Q={q['id']:q for t in T for q in t['questions']}
REG=json.load(open(H+'/used.json'))['used']; U=[i for k,v in REG.items() if k!=V for i in v]
ids=[i for i,_ in SINGLE+MULTI+MATCH]; assert len(set(ids))==len(ids), ids; NS,NM,NX=len(SINGLE),len(MULTI),len(MATCH); NT=NS+NM+NX
assert not set(ids)&set(U)
for i,_ in SINGLE: assert (Q[i].get('type') or 'single')=='single',i
for i,_ in MULTI: assert Q[i].get('type')=='multi',i
for i,_ in MATCH: assert Q[i].get('type')=='match' and i.split('-q')[0] not in ['nagyz-%d'%k for k in range(1,7)],i
e=html.escape; L='ABCDEF'
fonts=''.join(f'<link rel="stylesheet" href="file://{S}/fnt/package/{w}.css">' for w in (400,500,600,700,800))
def cap(s): return s[:1].upper()+s[1:]
def head(kind,topic,n,N): return f'<div class="meta"><span>{kind} · {topic}</span><b>{n} / {N}</b></div>'
def img(q):
    im=q.get('img'); im=im[0] if isinstance(im,list) else im
    return f'file://{R}/{im}' if im else None
pages=[f'<section class="full" style="background-image:url(file://{I}/55.jpg)"></section>']
def sec(label,title,sub,extra=''):
    pages.append(f'<section class="bg"><div class="sec"><div class="lab">{label}</div><h1>{title}</h1><p>{sub}</p>{extra}</div></section>')
sec('2026 ЖЫЛҒЫ НАҒЫЗ ҰБТ БАЗАСЫ · 1–25 ТЕСТ · '+V[1:]+'-БӨЛІМ','Ботаника, зоология, анатомия, генетика',f'Тағы {NT} күрделі сұрақ: {NS} бір жауапты · {NM} көп жауапты · {NX} сәйкестендіру',
 '<div class="chips"><span>Бір жауапты — 1 балл</span><span>Көп жауапты — 2 балл</span><span>Сәйкестендіру — 2 балл</span></div>')
key=collections.OrderedDict()
def opts(q,cls):
    return ''.join(f'<div class="o"><b>{L[k]})</b><span>{e(cap(o))}</span></div>' for k,o in enumerate(q['options']))
sec(f'1-БӨЛІМ · {NS} СҰРАҚ','Бір дұрыс жауапты сұрақтар','Бір дұрыс жауапты таңда')
for n,(i,tp) in enumerate(SINGLE,1):
    q=Q[i]; im=img(q); key[('1',n)]=L[q['correct'][0]]
    body=(f'<div class="wimg"><div class="pic"><img src="{im}"></div><div class="col one">{opts(q,"")}</div></div>' if im else f'<div class="grid g2">{opts(q,"")}</div>')
    pages.append(f'<section class="bg">{head("Бір дұрыс жауапты",tp,n,NS)}<h2>{e(cap(q["q"]))}</h2>{body}</section>')
sec(f'2-БӨЛІМ · {NM} СҰРАҚ','Көп жауапты сұрақтар','Бір немесе бірнеше дұрыс жауапты таңда')
for n,(i,tp) in enumerate(MULTI,1):
    q=Q[i]; im=img(q); key[('2',n)]=', '.join(L[k] for k in sorted(q['correct']))
    body=(f'<div class="wimg"><div class="pic"><img src="{im}"></div><div class="col one m">{opts(q,"")}</div></div>' if im else f'<div class="grid g2 m">{opts(q,"")}</div>')
    pages.append(f'<section class="bg">{head("Бір немесе бірнеше дұрыс жауапты",tp,n,NM)}<h2>{e(cap(q["q"]))}</h2>{body}</section>')
sec(f'3-БӨЛІМ · {NX} СҰРАҚ','Сәйкестендіру','Әр элементке бір жауап таңда')
for n,(i,tp) in enumerate(MATCH,1):
    q=Q[i]; key[('3',n)]='; '.join(f'{k+1}–{L[it["answer"]]}' for k,it in enumerate(q['items']))
    ims=q.get('img') or []; ims=ims if isinstance(ims,list) else [ims]
    def lt(k,it):  # «N-сурет» элементтерінде суретті өзін көрсет
        if len(ims)==len(q['items']) and it['text'].endswith('сурет'): return f'<div class="it pi"><b>{k+1})</b><img src="file://{R}/{ims[k]}"></div>'
        return f'<div class="it"><b>{k+1})</b><span>{e(cap(it["text"]))}</span></div>'
    left=''.join(lt(k,it) for k,it in enumerate(q['items']))
    t={'nagyz-16-q21':'Үдерістерді жүретін орнымен сәйкестендіріңіз','nagyz-17-q21':'Тыныс алу кезеңдерін жүретін орнымен және АТФ мөлшерімен сәйкестендіріңіз'}.get(i,q['q'])
    pages.append(f'<section class="bg">{head("Сәйкестендіру",tp,n,NX)}<h2>{e(cap(t))}</h2><div class="match"><div class="lft">{left}</div><div class="col one">{opts(q,"")}</div></div></section>')
if os.environ.get('ANS'):
    sec('ЖАУАПТАР','Дұрыс жауаптар кілті',f'3 бөлім · {NT} сұрақ')
    for part,name in (('1','1-бөлім · Бір дұрыс жауапты'),('2','2-бөлім · Көп жауапты'),('3','3-бөлім · Сәйкестендіру')):
        cells=''.join(f'<div class="k"><i>{n}</i><b>{v}</b></div>' for (a,n),v in key.items() if a==part)
        pages.append(f'<section class="bg"><div class="meta"><span>Жауаптар</span><b></b></div><h2>{name}</h2><div class="keys">{cells}</div></section>')
pages.append(f'<section class="full" style="background-image:url(file://{I}/57.jpg)"></section>')
css=open(os.path.dirname(__file__)+'/style.css').read().replace('BG56',f'file://{I}/56.jpg')
open(S+'/'+V+'/'+os.environ.get('OUT','deck')+'.html','w').write(f'<!doctype html><html><head><meta charset="utf-8">{fonts}<style>{css}</style></head><body>{"".join(pages)}</body></html>')
json.dump([[a,b,v,Q[i]['q']] for ((a,b),v),i in zip(key.items(),ids)],open(S+'/'+V+'/key.json','w'),ensure_ascii=False)
print(len(pages),'бет')
