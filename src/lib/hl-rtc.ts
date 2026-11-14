'use client';
// Remote audio call between examiner and candidate. Signalling goes through our own server (polled), media goes peer to peer.
// A free STUN server is used; strict networks may need a relay (TURN) which this free setup does not have.
export class Rtc {
  private pc: RTCPeerConnection | null = null; private last = 0; private timer: any; private hello: any;
  constructor(private id: string, private me: 'examiner' | 'candidate', private local: MediaStream, private onRemote: (s: MediaStream) => void, private onState: (s: string) => void) {}
  private other = () => (this.me === 'examiner' ? 'candidate' : 'examiner');
  private send = (kind: string, payload: unknown) => fetch(`/api/hl/${this.id}/signal`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to: this.other(), kind, payload }) }).catch(() => {});
  private fresh() {
    this.pc?.close(); const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }); this.pc = pc;
    this.local.getTracks().forEach(t => pc.addTrack(t, this.local));
    pc.ontrack = e => this.onRemote(e.streams[0]);
    pc.onicecandidate = e => { if (e.candidate) this.send('ice', e.candidate.toJSON()); };
    pc.onconnectionstatechange = () => this.onState(pc.connectionState);
    return pc;
  }
  start() {
    if (this.me === 'candidate') { const ping = () => { if (this.pc?.connectionState !== 'connected') this.send('hello', {}); }; ping(); this.hello = setInterval(ping, 3000); }
    this.timer = setInterval(async () => {
      const r = await fetch(`/api/hl/${this.id}/signal?as=${this.me}&after=${this.last}`).then(x => x.json()).catch(() => null);
      for (const s of r?.signals ?? []) { this.last = s.id;
        try {
          if (s.kind === 'hello' && this.me === 'examiner') { if (this.pc?.connectionState === 'connected') continue; const pc = this.fresh(); const o = await pc.createOffer(); await pc.setLocalDescription(o); await this.send('offer', pc.localDescription); }
          else if (s.kind === 'offer' && this.me === 'candidate') { const pc = this.fresh(); await pc.setRemoteDescription(s.payload); const a = await pc.createAnswer(); await pc.setLocalDescription(a); await this.send('answer', pc.localDescription); }
          else if (s.kind === 'answer' && this.me === 'examiner') await this.pc?.setRemoteDescription(s.payload);
          else if (s.kind === 'ice') await this.pc?.addIceCandidate(s.payload);
        } catch { /* a stale signal; the next hello restarts the handshake */ }
      }
    }, 1000);
  }
  stop() { clearInterval(this.timer); clearInterval(this.hello); this.pc?.close(); }
}
