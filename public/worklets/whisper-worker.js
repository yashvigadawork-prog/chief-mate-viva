// Local speech-to-text. Runs in a background thread so the page never freezes. Audio never leaves the device:
// only the model files are downloaded (once, then cached by the browser).
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.5';
env.allowLocalModels = false;
let asr = null, loading = null;
async function load(model, device) {
  if (asr) return asr;
  loading ??= pipeline('automatic-speech-recognition', model, { device, dtype: device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8',
    progress_callback: p => { if (p.status === 'progress') postMessage({ type: 'progress', file: p.file, pct: Math.round(p.progress) }); } });
  asr = await loading; return asr;
}
onmessage = async e => {
  const { id, model, audio } = e.data;
  try {
    const device = typeof navigator !== 'undefined' && navigator.gpu ? 'webgpu' : 'wasm';
    let a; try { a = await load(model, device); } catch { loading = null; a = await load(model, 'wasm'); }
    const t0 = performance.now(); const SR = 16000, WIN = 30 * SR, TAIL = 3 * SR, FR = 800;
    // Cut at the quietest moment near each 30 s mark so a word is never split in half.
    const texts = []; let pos = 0;
    while (pos < audio.length) {
      let end = Math.min(pos + WIN, audio.length);
      if (end < audio.length) { let best = end, bestE = Infinity; for (let f = end - TAIL; f + FR <= end; f += FR) { let e = 0; for (let i = f; i < f + FR; i++) e += audio[i] * audio[i]; if (e < bestE) { bestE = e; best = f + FR / 2; } } end = Math.floor(best); }
      const piece = audio.slice(pos, end);
      if (piece.length > SR / 2) { const out = await a(piece); texts.push(out.text.trim()); }
      pos = end; postMessage({ type: 'progress2', done: Math.min(100, Math.round((pos / audio.length) * 100)) });
    }
    postMessage({ type: 'done', id, text: texts.join(' ').replace(/\s+/g, ' ').trim(), seconds: (performance.now() - t0) / 1000 });
  } catch (err) { postMessage({ type: 'error', id, message: String(err?.message ?? err) }); }
};
