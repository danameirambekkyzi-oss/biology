# Жабық тесттер

Мұндағы файлдар — мұғалім кейін ашатын бақылау тесттері. Мазмұны шифрланған (AES-256), сайтта жоқ: сұрақтары
«Тараулық тест», «Файлдан тест жасау», «Сұрақ іздеу» бөлімдерінде де, сайт кодында да шықпайды. Құпия сөз тек мұғалімде.

## anatomy-exam.enc — «Тараулық тест → Анатомия» бөлімінің 7-тесті (бақылау тесті)

Ашу (мұғалім құпия сөзді бергенде):

```sh
mkdir -p /tmp/exam && openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in tools/secret/anatomy-exam.enc -pass pass:'ҚҰПИЯ_СӨЗ' | tar -xz -C /tmp/exam
mkdir -p img/chapters/ana-7 && cp /tmp/exam/img/* img/chapters/ana-7/
python3 -I tools/chapters/build_ubt_chapter.py . anatomy <ana t1..t6 json> /tmp/exam/test.json   # 1–6 тесттердің JSON-ы parse_ubt.py арқылы
./tools/bump.sh
```

`test.json`-да `"exam": true` — сайт оны премиумсыз, алдыңғы тестсіз ашады және әр оқушыда сұрақ ретін араластырады.

## anatomy-zachet.enc — «Анатомия — жалпы сынақ (зачет) сұрақтары» (бақылау тесті, 112 сұрақ)

Ашу жолы жоғарыдағыдай (`anatomy-exam.enc` орнына осы файл), суреттер `img/chapters/ana-zachet/` папкасына көшіріледі.
110–111 — бірнеше әріпті сәйкестендіру (`items[].answers`), 112 — суретке белгілеу (`type: "label"`, `zones`).
Уақыты — 2 сағат (`"timeLimit": 7200`). Ашқанда: `build_ubt_chapter.py . anatomy --append /tmp/exam/test.json`.

`anatomy-exam.enc` 2026-11-11 ашылды (Анатомия, 7-тест).
`anatomy-zachet.enc` 2026-11-12 ашылды (Анатомия, 8-тест).
`anatomy-zachet.enc` 2026-11-19 мұғалімнің өтінішімен қайта жабылды (сайттан алынды; ашу — жоғарыдағы жолмен, --append).

## genetics-exam.enc — «Тараулық тест → Генетика», 7-тест (бақылау тесті, 159 сұрақ) — 2026-12-03

2026-12-04: мұғалімнің өтінішімен 153-сұрақ қосылды — «Пробныйда келген нұсқалар», 5-нұсқа, 13-сұрақ (инсерция суреті), бір жауаптылардың соңында.
2026-12-13: мұғалімнің өтінішімен 154-сұрақ қосылды — «Аталықта екі рет жүрген митоз нәтижесінде неше жасуша пайда болады» (2/3/4/5, жауабы 3), бір жауаптылардың соңында.
2026-12-13: тағы 5 сұрақ (155–159): ДНҚ → нуклеосома → хроматин → хромосома қатары, хроматин/хроматида және центросома/центромера/центриоль (3 балл) сәйкестендіру, нүктелік мутация → плейотропия, «микротүтікшелер … рибосомалар жинақталатын уақыт» → G1.

Мұғалімнің өтінішімен **сайтқа шифрланған күйінде** қосылған: оқушыларға көрінбейді, мұғалім аккаунты «Генетика» тарауында
құпия сөзді енгізіп ашады (`SECRET_TESTS`, `js/app.js`; браузерде WebCrypto арқылы ашылады, құпия сөз тек сессия бойы сақталады).
Формат: `openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -md sha256` (ішінде gzip JSON: `{test, images}` — суреттер data URI).
146, 148 — жазып жауап беру (`type: "write"`, `items[].k` — қабылданатын жауаптар; емле қателері кешіріледі).

`genetics-exam-src.enc` — бастапқы .docx + түрлендіргіш (`parse.py`, `build.py`) — tar.gz, сол құпия сөзбен:
```sh
mkdir -p /tmp/gen7 && openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -md sha256 -in tools/secret/genetics-exam-src.enc -pass pass:'ҚҰПИЯ_СӨЗ' | tar -xz -C /tmp/gen7
cd /tmp/gen7 && mkdir -p x && (cd x && unzip -o -q ../g.docx) && python3 -I parse.py g.docx out/raw.json && python3 -I build.py   # → out/secret.json.gz, out/test.json, out/img/
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -md sha256 -salt -in out/secret.json.gz -out <repo>/tools/secret/genetics-exam.enc -pass pass:'ҚҰПИЯ_СӨЗ'
```
Оқушыларға ашқанда: `out/img/*` → `img/chapters/gen-7/`, `out/test.json` → `build_ubt_chapter.py . genetics --append` (немесе chapters.js-ке тікелей),
`SECRET_TESTS`-тен алып таста.

## anatomy-exam2.enc — «Тараулық тест → Анатомия», ana-9 («Анатомия бойынша бақылау тесті – 2», 147 сұрақ, 252 балл) — 2026-12-04

gen-7 сияқты: шифрланған, тек мұғалімге (сол құпия сөз — бір енгізгенде екеуі де ашылады). 54 бір жауапты, 68 көп жауапты,
23 сәйкестендіру (123–145), 146 — кесте түріндегі сәйкестендіру (ғалым ↔ еңбегі, 9 балл), 147 — суреттегі сандар ↔ жүрек бөлімдері (кесте түріндегі сәйкестендіру, 7 балл).
2026-12-08: 74-сұрақ — B «Аппендикс» → «Айырша без», дұрыс жауабы C, D, E; 90-сұрақ — «Тахикардияның белгілері және болу себебі» (мұғалімнің өтінішімен; build.py-де).
`anatomy-exam2-src.enc` — бастапқы .docx + `parse.py`, `build.py`, `e2e.js` (tar.gz, сол құпия сөзбен):
```sh
mkdir -p /tmp/ana9 && openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -md sha256 -in tools/secret/anatomy-exam2-src.enc -pass pass:'ҚҰПИЯ_СӨЗ' | tar -xz -C /tmp/ana9
cd /tmp/ana9 && mkdir -p x && (cd x && unzip -o -q ../a.docx) && python3 -I parse.py a.docx out/raw.json && python3 -I build.py
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -md sha256 -salt -in out/secret.json.gz -out <repo>/tools/secret/anatomy-exam2.enc -pass pass:'ҚҰПИЯ_СӨЗ'
```
Оқушыларға ашқанда: `out/img/*` → `img/chapters/ana-9/`, `out/test.json` → chapters.js (anatomy), `SECRET_TESTS`-тен алып таста.
(`ana-8` — жабық anatomy-zachet үшін бос қалдырылған.)

`anatomy-exam2.enc` 2026-12-14 мұғалімнің өтінішімен оқушыларға ашылды (Анатомия, ana-9; `SECRET_TESTS`-тен алынды), премиумсыз — бәріне тегін (`"free": true`). gen-7 әлі жабық.

`genetics-exam.enc` 2026-12-14 мұғалімнің өтінішімен оқушыларға ашылды (Генетика, gen-7; `SECRET_TESTS`-тен алынды), бәріне тегін (`"free": true`).

## genetics-problems.enc — «Тараулық тест → Генетика», gen-8 «Генетика есептер» (19 есеп, 23 балл) — 2026-12-17

Мұғалімнің өтінішімен gen-7 бақылау тестіндегі есептер ғана жиналды (gen-7-нің 3, 5, 10, 16, 22, 29, 32, 35, 41, 45, 50, 54, 59, 61, 63, 96, 106, 115, 147-тапсырмалары).
Тек мұғалімге: «Генетика» тарауында құпия сөзді енгізіп ашады (`SECRET_TESTS`). Құпия сөз — бөлек (тек мұғалімде). Формат gen-7 сияқты (gzip JSON `{test, images}`).
2026-12-17: «Жетілмеген қанатты сұр денелі шыбын» есебі (шарты жоқ) мұғалімнің өтінішімен алынды.
