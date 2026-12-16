import sys, base64, json, numpy as np, onnxruntime as ort, soundfile as sf, librosa
D, wav, silf, out = sys.argv[1:5]
so = ort.SessionOptions(); so.intra_op_num_threads = 4
enc = ort.InferenceSession(f"{D}/turbo-encoder.int8.onnx", so); dec = ort.InferenceSession(f"{D}/turbo-decoder.int8.onnx", so)
toks = {int(p[1]): base64.b64decode(p[0]) for p in (l.split() for l in open(f"{D}/turbo-tokens.txt", encoding="utf-8")) if len(p) == 2}
x, sr = sf.read(wav); total = len(x) / sr
MEL = librosa.filters.mel(sr=16000, n_fft=400, n_mels=128)
def logmel(a):
    a = np.pad(a, (0, 480000 - len(a))).astype(np.float32)
    mag = np.abs(librosa.stft(a, n_fft=400, hop_length=160, window="hann")[:, :-1]) ** 2
    m = np.log10(np.maximum(MEL @ mag, 1e-10)); m = np.maximum(m, m.max() - 8); return ((m + 4) / 4)[None].astype(np.float32)
sil = [tuple(map(float, l.split()[:2])) for l in open(silf)]
# speech chunks between silences; merge so each chunk 2..12 s
cuts = [0.0] + [(a + b) / 2 for a, b in sil] + [total]
chunks = []; s = cuts[0]
for c in cuts[1:]:
    if c - s >= 2.0 or c == total: chunks.append((s, c)); s = c
def run(a):
    ck, cv = enc.run(None, {"mel": logmel(a)})
    kc = np.zeros((4, 1, 448, 1280), np.float32); vc = np.zeros_like(kc)
    seq = [50258, 50359 - 1 - 0, 50360, 50364]
    seq[1] = 50259 + 57  # kk
    lg, kc, vc = dec.run(None, {"tokens": np.array([seq], np.int64), "in_n_layer_self_k_cache": kc, "in_n_layer_self_v_cache": vc, "n_layer_cross_k": ck, "n_layer_cross_v": cv, "offset": np.array([0], np.int64)})
    off = len(seq); o = []
    for _ in range(150):
        l = lg[0, -1].copy(); l[50258:] = -1e9; t = int(l.argmax())
        if t == 50257: break
        o.append(t)
        if len(o) > 12 and o[-6:] == o[-12:-6]: break
        lg, kc, vc = dec.run(None, {"tokens": np.array([[t]], np.int64), "in_n_layer_self_k_cache": kc, "in_n_layer_self_v_cache": vc, "n_layer_cross_k": ck, "n_layer_cross_v": cv, "offset": np.array([off], np.int64)}); off += 1
    return b"".join(toks.get(i, b"") for i in o).decode("utf-8", "replace").strip()
res = []
for s, e in chunks:
    t = run(x[int(s * sr): int(e * sr)]); res.append({"s": round(s, 2), "e": round(e, 2), "t": t}); print(f"{s:6.2f}-{e:6.2f} {t}", flush=True)
json.dump(res, open(out, "w"), ensure_ascii=False, indent=1)
