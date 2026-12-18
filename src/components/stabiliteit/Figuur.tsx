import { POSE } from "@/lib/stabiliteit/figuren";

/**
 * Lijntekening van een oefening. Tekent in currentColor; bewegingen in de
 * accentkleur. Werkt zowel op de server als in de browser.
 */
export function Figuur({ k, className = "", accent = "#ef4444" }: { k: string; className?: string; accent?: string }) {
  const p = POSE[k];
  if (!p) return null;
  const [hx, hy] = p.hd;
  const [n, h] = p.sp;
  return (
    <svg viewBox="0 0 100 72" aria-hidden="true" className={className}>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        {(p.pr ?? []).map((o, i) => {
          if (o[0] === "l") return <line key={i} x1={o[1]} y1={o[2]} x2={o[3]} y2={o[4]} strokeWidth={1.2} opacity={0.35} />;
          if (o[0] === "c") return <circle key={i} cx={o[1]} cy={o[2]} r={o[3]} strokeWidth={1.2} opacity={0.35} />;
          if (o[0] === "d") return <line key={i} x1={o[1]} y1={o[2]} x2={o[3]} y2={o[4]} stroke={accent} strokeWidth={1.6} strokeDasharray="2.5 2.5" />;
          return <path key={i} d={o[1]} stroke={accent} strokeWidth={1.6} strokeDasharray="2.5 2.5" />;
        })}
        {p.lg.map((l, i) => (
          <polyline key={`l${i}`} points={[h, ...l].map((q) => q.join(",")).join(" ")} strokeWidth={3.6} opacity={i ? 0.45 : 1} />
        ))}
        <line x1={n[0]} y1={n[1]} x2={h[0]} y2={h[1]} strokeWidth={4.2} />
        <line x1={hx} y1={hy + 5.4} x2={n[0]} y2={n[1]} strokeWidth={3.2} />
        {p.ar.map((a, i) => (
          <polyline key={`a${i}`} points={[n, ...a].map((q) => q.join(",")).join(" ")} strokeWidth={3} opacity={i ? 0.45 : 1} />
        ))}
        <circle cx={hx} cy={hy} r={5.4} fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}
