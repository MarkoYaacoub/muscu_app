// Graphiques maison en SVG : une seule série, un seul axe, valeur affichée au toucher.
import { useState } from 'preact/hooks';

export interface Point {
  label: string;
  valeur: number | null;
}

const W = 340;
const H = 168;
const HAUT = 30;
const BAS = 22;
const COTE = 6;

function arrondiHaut(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

export function Graphe({ points, type, unite, format }: { points: Point[]; type: 'ligne' | 'barres'; unite: string; format: (v: number) => string }) {
  const valeurs = points.map((p) => p.valeur).filter((v): v is number => v !== null);
  const dernier = points.map((p) => p.valeur !== null).lastIndexOf(true);
  const [choix, setChoix] = useState<number>(dernier);
  if (valeurs.length === 0 || Math.max(...valeurs) <= 0) return <p class="vide">Pas encore de données.</p>;

  const n = points.length;
  const pas = (W - 2 * COTE) / n;
  const x = (i: number) => COTE + pas * (i + 0.5);
  const maxBrut = Math.max(...valeurs);
  const minBrut = Math.min(...valeurs);
  const yMax = arrondiHaut(maxBrut * 1.05);
  const yMin = type === 'barres' ? 0 : Math.max(0, Math.floor((minBrut - (maxBrut - minBrut || maxBrut * 0.1) * 0.6) / 5) * 5);
  const y = (v: number) => HAUT + (H - HAUT - BAS) * (1 - (v - yMin) / (yMax - yMin || 1));
  const base = H - BAS;

  // Ligne : on coupe le tracé là où il manque une semaine.
  let chemin = '';
  points.forEach((p, i) => {
    if (p.valeur === null) return;
    const precedent = i > 0 && points[i - 1]!.valeur !== null;
    chemin += `${precedent ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.valeur).toFixed(1)} `;
  });
  const sel = choix >= 0 ? points[choix] : undefined;

  return (
    <svg class="graphe" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${unite} : ${points.map((p) => `${p.label} ${p.valeur === null ? 'rien' : format(p.valeur)}`).join(', ')}`}>
      {[yMax, (yMax + yMin) / 2].map((v) => (
        <g key={v}>
          <line x1={COTE} x2={W - COTE} y1={y(v)} y2={y(v)} class="grille" />
          <text x={W - COTE} y={y(v) - 4} text-anchor="end" class="axe">{format(v)}</text>
        </g>
      ))}
      <line x1={COTE} x2={W - COTE} y1={base} y2={base} class="base" />
      {type === 'barres' &&
        points.map((p, i) => {
          if (p.valeur === null || p.valeur <= 0) return null;
          const l = Math.min(18, pas * 0.56);
          const top = y(p.valeur);
          const r = Math.min(4, (base - top) / 2);
          return (
            <path
              key={i}
              class={`barre ${i === choix ? 'on' : ''}`}
              d={`M${x(i) - l / 2} ${base} V${top + r} Q${x(i) - l / 2} ${top} ${x(i) - l / 2 + r} ${top} H${x(i) + l / 2 - r} Q${x(i) + l / 2} ${top} ${x(i) + l / 2} ${top + r} V${base} Z`}
            />
          );
        })}
      {type === 'ligne' && <path d={chemin} class="trait" />}
      {type === 'ligne' &&
        points.map((p, i) => (p.valeur === null ? null : <circle key={i} cx={x(i)} cy={y(p.valeur)} r={i === choix ? 5.5 : 4} class={`point ${i === choix ? 'on' : ''}`} />))}
      {points.map((p, i) => (
        <text key={`l${i}`} x={x(i)} y={H - 6} text-anchor="middle" class={`axe ${i === choix ? 'fort' : ''}`}>{p.label}</text>
      ))}
      {sel && sel.valeur !== null && (
        <text x={Math.min(W - 40, Math.max(40, x(choix)))} y={14} text-anchor="middle" class="bulle">
          {format(sel.valeur)} {unite} · {sel.label}
        </text>
      )}
      {points.map((_, i) => (
        <rect key={`h${i}`} x={COTE + pas * i} y={0} width={pas} height={H} fill="transparent" onClick={() => setChoix(i)} />
      ))}
    </svg>
  );
}

/** Mini courbe pour les listes. */
export function Tendance({ valeurs }: { valeurs: number[] }) {
  if (valeurs.length < 2) return null;
  const max = Math.max(...valeurs);
  const min = Math.min(...valeurs);
  const pts = valeurs.map((v, i) => `${(i / (valeurs.length - 1)) * 60 + 2},${20 - ((v - min) / (max - min || 1)) * 16}`).join(' ');
  return (
    <svg class="tendance" viewBox="0 0 64 24" aria-hidden="true">
      <polyline points={pts} />
    </svg>
  );
}
