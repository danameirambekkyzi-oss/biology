# cut pieces from 48k source, compress long pauses, crossfade; write v_cut.wav + map.json (orig->cut time map)
import numpy as np, soundfile as sf, json
x, sr = sf.read("../tt/a48.wav")
P = [(0.00, 36.12), (41.79, 56.53), (68.05, 76.48), (83.60, 89.24), (94.84, 103.26), (109.71, 124.75), (144.35, 175.83)]
h = int(sr * .01)
def env(a):
    e = np.sqrt(np.convolve(a ** 2, np.ones(h * 3) / (h * 3), "same"))[::h]; return 20 * np.log10(e + 1e-6)
out = []; segs = []  # segs: (orig_s, orig_e, cut_s)
pos = 0; F = int(sr * .012)
def add(a, os, oe):
    global pos
    if out:
        prev = out[-1]; n = min(F, len(prev), len(a)); r = np.linspace(0, 1, n)
        prev[-n:] = prev[-n:] * (1 - r) + a[:n] * r; a = a[n:]; os += n / sr; 
    segs.append((os, oe, pos / sr)); out.append(a.copy()); pos += len(a)
GAP, KEEP = .30, .17
for s, e in P:
    a = x[int(s * sr):int(e * sr)]; db = env(a); q = db < -42
    # find silent runs
    i = 0; cur = 0; runs = []
    while i < len(q):
        if q[i]:
            j = i
            while j < len(q) and q[j]: j += 1
            if (j - i) / 100 >= GAP and i > 0 and j < len(q): runs.append((i, j))
            i = j
        else: i += 1
    for (i, j) in runs:
        mid = (i + j) // 2; k0 = (mid - int(KEEP * 50)) * h; k1 = (mid + int(KEEP * 50)) * h
        add(a[cur:k0], s + cur / sr, s + k0 / sr); cur = k1
    add(a[cur:], s + cur / sr, e)
y = np.concatenate(out); sf.write("v_cut.wav", y.astype(np.float32), sr)
json.dump(segs, open("map.json", "w")); print("cut dur", len(y) / sr, "pieces", len(segs))
