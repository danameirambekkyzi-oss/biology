# Background music for the 92.6 s TikTok cut (synthesized, no samples). Writes m_tiktok.wav
import numpy as np, wave
from scipy.signal import lfilter
SR = 44100; DUR = 92.6; N = int(SR * DUR); t_all = np.arange(N) / SR
rng = np.random.default_rng(5); BEAT = 60 / 124
HOOK_END, VEND = 15.1, 88.6
CLICKS = [19.4, 19.9, 25.0, 26.8, 27.3, 29.9, 35.3, 37.0, 38.0, 38.5, 39.9, 40.8, 48.6, 49.1, 52.2, 55.9, 56.8, 68.9, 69.6, 70.0, 70.5, 70.9, 71.4, 71.8, 72.3, 72.7, 76.2, 78.0, 78.6, 83.9]
WHOOSH = [2.35, 3.95, 7.0, 9.6, 11.3, 18.4, 26.6, 37.8, 44.2, 48.4, 61.6, 73.0, 77.8]
def lp(x, fc): a = 1 - np.exp(-2 * np.pi * fc / SR); return lfilter([a], [1, a - 1], x)
def hp(x, fc): return x - lp(x, fc)
def place(buf, sig, at, g=1.0):
    i = int(at * SR)
    if i >= len(buf) or i < 0: return
    n = min(len(sig), len(buf) - i); buf[i:i + n] += sig[:n] * g
note = lambda m: 440 * 2 ** ((m - 69) / 12)
def saw(f, n, ph=0.0): return 2 * ((f * np.arange(n) / SR + ph) % 1) - 1
def env(n, a=.005, d=.2, s=0., r=.05, hold=None):
    tt = np.arange(n) / SR; e = np.where(tt < a, tt / max(a, 1e-4), s + (1 - s) * np.exp(-(tt - a) / max(d, 1e-4)))
    if hold is not None: e = e * np.clip((hold + r - tt) / r, 0, 1)
    return e
CH = [[57, 60, 64], [53, 57, 60], [48, 55, 60], [55, 59, 62]]; RT = [45, 41, 36, 43]
BAR = 4 * BEAT
chord_at = lambda t: int(max(t, 0) // (2 * BEAT * 2)) % 4
drums, bass, pad, lead, fx = (np.zeros(N) for _ in range(5))
def kick(big=False):
    n = int(SR * (.6 if big else .32)); tt = np.arange(n) / SR
    k = np.sin(2 * np.pi * np.cumsum(48 + 110 * np.exp(-tt * 28)) / SR) * np.exp(-tt * (5 if big else 9)) + .25 * np.exp(-tt * 300) * rng.standard_normal(n)
    return np.tanh(k * 1.6)
def clap():
    n = int(SR * .25); tt = np.arange(n) / SR
    return hp(rng.standard_normal(n) * (np.exp(-tt * 22) + .6 * np.exp(-((tt - .012) % .011) * 400) * (tt < .035)), 900)
def hat(o=False):
    n = int(SR * (.18 if o else .05)); tt = np.arange(n) / SR; return hp(rng.standard_normal(n), 7000) * np.exp(-tt * (18 if o else 80))
K, C, HC, HO = kick(), clap(), hat(), hat(True)
beats = np.arange(0, DUR, BEAT)
kick_t = []
for b in beats:
    if b < HOOK_END: 
        if (b / BEAT) % 2 < 1e-6 and b > 1.0: kick_t.append(b)
    elif b < VEND - .05: kick_t.append(b)
for b in kick_t: place(drums, K, b, .8 if b < HOOK_END else .9)
for b in [HOOK_END, VEND]: place(drums, kick(True), b, 1.0); kick_t.append(b)
for b in beats:
    i = round(b / BEAT)
    if HOOK_END <= b < VEND and i % 2 == 1: place(drums, C, b, .3)
    if HOOK_END <= b < VEND: place(drums, HO, b + BEAT / 2, .16); place(drums, HC, b + BEAT / 4, .07); place(drums, HC, b + 3 * BEAT / 4, .07)
for i in range(16): place(drums, C, HOOK_END - 1 + i / 16, .06 + .22 * i / 16)
sc = np.ones(N)
for kt in kick_t:
    i = int(kt * SR); n = min(int(.3 * SR), N - i)
    if n > 0: sc[i:i + n] = np.minimum(sc[i:i + n], 1 - .7 * np.exp(-np.arange(n) / SR * 12))
for b in np.arange(HOOK_END, VEND, BEAT / 2):
    if round(b / (BEAT / 2)) % 2 == 0: continue
    f = note(RT[chord_at(b)]); n = int(.2 * SR)
    place(bass, (saw(f, n) + .5 * np.sin(np.pi * f * np.arange(n) / SR)) * env(n, .003, .12, .3, .03, hold=.17), b, .32)
def supersaw(fs, n):
    o = np.zeros(n)
    for f in fs:
        for d in (-.12, -.05, 0, .06, .13): o += saw(f * 2 ** (d / 12), n, rng.random())
    return o / (len(fs) * 5)
cb = 2 * BAR / 2
for st in np.arange(0, VEND, 2 * BEAT * 2):
    n = int((min(st + 4 * BEAT, VEND) - st) * SR); ch = CH[chord_at(st + .01)]
    place(pad, supersaw([note(m) for m in ch] + [note(ch[0] + 12)], n) * env(n, .05, 3, 1, .05, hold=n / SR - .05), st, 1.0)
n = int(4.2 * SR); place(pad, supersaw([note(m) for m in [53, 60, 64, 69, 72]], n) * env(n, .01, 4, .6, 1.0, hold=3.2), VEND, 1.3)
pad = lp(lp(pad, 2600), 2600) * .5 * np.where(t_all < HOOK_END, .7 + .3 * t_all / HOOK_END, 1)
def pluck(f, n): return (saw(f, n) * .6 + np.sign(np.sin(2 * np.pi * f * np.arange(n) / SR)) * .25) * env(n, .002, .09)
for i, tt in enumerate(np.arange(HOOK_END, VEND, BEAT / 2)):
    ch = CH[chord_at(tt)]; seq = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 24, ch[2] + 12, ch[0] + 24, ch[1] + 12, ch[2] + 24]
    place(lead, pluck(note(seq[i % 8]), int(.2 * SR)), tt, .13)
for j, m in enumerate([72, 76, 79, 84, 88]):
    n = int(1.2 * SR); place(lead, np.sin(2 * np.pi * note(m) * np.arange(n) / SR) * env(n, .002, .5), VEND + .1 + j * .06, .12)
lead = lp(lead, 5000)
def whoosh(d=.45):
    n = int(d * SR); tt = np.arange(n) / SR; nz = rng.standard_normal(n)
    y = np.zeros(n); fcs = 400 * (7000 / 400) ** (tt / d)
    for k in range(8):  # piecewise filtered sweep
        a, b = k * n // 8, (k + 1) * n // 8; y[a:b] = lp(hp(nz[a:b], fcs[a] * .4), fcs[a])
    return y * np.sin(np.pi * tt / d) ** 2
def riser(d):
    n = int(d * SR); tt = np.arange(n) / SR
    return (hp(rng.standard_normal(n), 2000) * .5 + .3 * np.sin(2 * np.pi * np.cumsum(200 + 1600 * (tt / d) ** 2) / SR)) * (tt / d) ** 2
def click(f=2400, d=.03):
    n = int(d * SR); tt = np.arange(n) / SR; return np.sin(2 * np.pi * f * tt) * np.exp(-tt * 180) + .3 * rng.standard_normal(n) * np.exp(-tt * 600)
def impact():
    n = int(2 * SR); tt = np.arange(n) / SR; return lp(rng.standard_normal(n), 2500) * np.exp(-tt * 3) + np.sin(2 * np.pi * 45 * tt) * np.exp(-tt * 2.5)
place(fx, impact(), .9, .3); place(fx, impact(), 13.4, .3)
place(fx, riser(1.6), HOOK_END - 1.6, .3); place(fx, impact(), HOOK_END, .4); place(fx, impact(), VEND, .45)
for w in WHOOSH: place(fx, whoosh(), w, .35)
for c in CLICKS: place(fx, click(), c, .35)
for k in range(10): place(fx, click(4200, .015), 74.9 + k * .1, .1)
for k in range(8): place(fx, click(4200, .015), 36.0 + k * .1, .1)
mix = drums * .9 + (bass + pad + lead * .9) * sc + fx
mix = hp(mix, 25) * np.clip(t_all / .03, 0, 1) * np.clip((DUR - t_all) / 1.0, 0, 1)
L = mix + .15 * np.roll(pad * sc + lead * .5, int(.011 * SR)); R = mix + .15 * np.roll(pad * sc + lead * .5, int(.017 * SR))
st = np.stack([L, R], 1); st = np.tanh(st / np.max(np.abs(st)) * 1.4) / np.tanh(1.4) * .89
with wave.open("m_tiktok.wav", "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((st * 32767).astype("<i2").tobytes())
print("ok")
