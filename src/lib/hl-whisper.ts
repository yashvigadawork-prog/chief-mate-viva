'use client';
// Local transcription client. Decodes audio to 16 kHz mono and sends it to the background worker.
export const WHISPER_MODEL = 'Xenova/whisper-base.en';
let worker: Worker | null = null; let progress: ((s: string) => void) | null = null;
const waiting = new Map<number, { res: (r: { text: string; seconds: number }) => void; rej: (e: Error) => void }>(); let n = 0;
function get() {
  if (worker) return worker;
  worker = new Worker('/worklets/whisper-worker.js', { type: 'module' });
  worker.onmessage = e => { const m = e.data;
    if (m.type === 'progress') progress?.(`Downloading the speech model ${m.pct}%`);
    else if (m.type === 'progress2') progress?.(`Transcribing ${m.done}%`);
    else if (m.type === 'done') waiting.get(m.id)?.res({ text: m.text, seconds: m.seconds });
    else if (m.type === 'error') waiting.get(m.id)?.rej(new Error(m.message)); };
  return worker;
}
export async function decode16k(blob: Blob): Promise<Float32Array> {
  const buf = await blob.arrayBuffer(); const ctx = new OfflineAudioContext(1, 16000, 16000);
  const dec = await ctx.decodeAudioData(buf.slice(0));
  const off = new OfflineAudioContext(1, Math.ceil(dec.duration * 16000), 16000); const src = off.createBufferSource(); src.buffer = dec; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}
export function transcribe(blob: Blob, onProgress?: (s: string) => void): Promise<{ text: string; seconds: number; audioSeconds: number }> {
  progress = onProgress ?? null;
  return decode16k(blob).then(audio => new Promise((res, rej) => { const id = ++n; const audioSeconds = audio.length / 16000; waiting.set(id, { res: r => res({ ...r, audioSeconds }), rej }); get().postMessage({ id, model: WHISPER_MODEL, audio }, [audio.buffer]); }));
}
