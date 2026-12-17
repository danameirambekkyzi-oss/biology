const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs');
const [,, mode, out, fps = 30, dumps = ''] = process.argv;
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
  await p.goto('http://localhost:8767/jan.html'); await p.evaluate(() => window.ready); const DUR = await p.evaluate(() => window.DUR); const N = Math.round(DUR * fps);
  console.error('DUR', DUR);
  if (mode === 'preview') { fs.mkdirSync(out, { recursive: true }); for (const t of dumps.split(',').map(Number)) { await p.evaluate(t => step(t), t); await p.screenshot({ path: `${out}/p_${t.toFixed(1).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 70 }); } }
  else { const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < N; i++) { await p.evaluate(t => step(t), i / fps); const buf = await p.screenshot({ type: 'jpeg', quality: 93 }); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); }
    ff.stdin.end(); await new Promise(r => ff.on('close', r)); }
  await b.close();
})();
