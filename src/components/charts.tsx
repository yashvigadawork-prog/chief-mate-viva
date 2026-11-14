'use client';
import { motion } from 'framer-motion';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

// Lines trace in left to right on load. Hover shows the exact value. Axis is fixed 1-5.
export function TrendChart({ title, data, color = '#13518a' }: { title: string; data: { session: number; score: number }[]; color?: string }) {
  return (
    <div className="rounded-xl border bg-white p-4">
      <h3 className="text-sm font-semibold text-navy">{title}</h3>
      {!data.length ? <p className="grid h-40 place-items-center text-sm text-muted-foreground">No scored sessions yet.</p> : (
        <div className="mt-2 h-40" role="img" aria-label={`${title}: ${data.map(d => `session ${d.session} ${d.score}`).join(', ')}`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
              <CartesianGrid stroke="#13518a" strokeOpacity={0.1} vertical={false} />
              <XAxis dataKey="session" tick={{ fontSize: 11, fill: '#4b5f78' }} tickLine={false} axisLine={{ stroke: '#cbd7e4' }} allowDecimals={false} />
              <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fontSize: 11, fill: '#4b5f78' }} tickLine={false} axisLine={false} />
              <Tooltip formatter={(v: any) => [Number(v).toFixed(2), 'Average']} labelFormatter={l => `Session ${l}`} contentStyle={{ borderRadius: 8, border: '1px solid #cbd7e4', fontSize: 12 }} />
              <Line type="monotone" dataKey="score" stroke={color} strokeWidth={2.2} dot={{ r: 3, fill: color }} activeDot={{ r: 6 }} isAnimationActive animationDuration={1000} animationEasing="ease-out" />
            </LineChart>
          </ResponsiveContainer>
        </div>)}
    </div>
  );
}

export function Sparkline({ scores }: { scores: number[] }) {
  if (!scores.length) return <span className="text-xs text-muted-foreground">no scores</span>;
  const w = 84, h = 24, pts = scores.map((s, i) => [scores.length === 1 ? w / 2 : (i / (scores.length - 1)) * (w - 6) + 3, h - 3 - ((s - 1) / 4) * (h - 6)]);
  return (
    <svg width={w} height={h} role="img" aria-label={`Recent scores: ${scores.map(s => s.toFixed(1)).join(', ')}`}>
      <motion.path d={pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ')} fill="none" stroke="#13518a" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, ease: 'easeOut' }} />
      {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === pts.length - 1 ? 2.6 : 1.6} fill="#13518a"><title>{scores[i].toFixed(2)}</title></circle>)}
    </svg>
  );
}
