// Graphique « série par série » : la dernière fois, aujourd'hui et l'objectif, en trois courbes.
// Identité par la forme et le trait, pas seulement par la couleur (marqueur carré / rond / losange, plein / tireté).
import { valeurPoint, type DonneesCourbes, type PointCourbe, type PointSerie } from '../courbes';

type Courbe = 'avant' | 'actuel' | 'objectif';
const COULEUR: Record<Courbe, string> = { avant: '#8f8b7e', actuel: '#14130f', objectif: '#ff4a1c' };
const NOM: Record<Courbe, string> = { avant: 'Dernière fois', actuel: 'Aujourd’hui', objectif: 'Objectif' };
const NOTE = { force: 'axe : max estimé en kg (charge, reps et RIR)', reps: 'axe : reps faites + RIR', duree: 'axe : secondes' };
const L = 40, R = 14, T = 12, B = 26, W = 340, H = 168;

function Marqueur({ type, x, y, creux }: { type: Courbe | 'provisoire'; x: number; y: number; creux?: boolean }) {
  if (type === 'avant') return <rect x={x - 3.5} y={y - 3.5} width={7} height={7} rx={1.2} fill={COULEUR.avant} />;
  if (type === 'objectif') return <rect x={x - 3.5} y={y - 3.5} width={7} height={7} rx={1} fill={COULEUR.objectif} transform={`rotate(45 ${x} ${y})`} />;
  return creux ? (
    <circle cx={x} cy={y} r={4.2} fill="#f7f5f0" stroke={COULEUR.actuel} stroke-width={2} />
  ) : (
    <circle cx={x} cy={y} r={4.2} fill={COULEUR.actuel} stroke="#f7f5f0" stroke-width={1.5} />
  );
}

function Pastille({ type }: { type: Courbe }) {
  return (
    <svg class="pastille-courbe" width="26" height="12" viewBox="0 0 26 12" aria-hidden="true">
      <line x1="1" y1="6" x2="25" y2="6" stroke={COULEUR[type]} stroke-width={type === 'actuel' ? 2.6 : 2} stroke-dasharray={type === 'objectif' ? '5 4' : undefined} stroke-linecap="round" />
      <Marqueur type={type} x={13} y={6} />
    </svg>
  );
}

export function CourbesSeries({
  donnees,
  selection,
  onSelect,
  formater,
}: {
  donnees: DonneesCourbes;
  selection: number;
  onSelect: (k: number) => void;
  formater: (p: PointSerie) => string;
}) {
  const { points, metrique } = donnees;
  const n = points.length;
  const val = (p: PointSerie) => valeurPoint(p, metrique);
  const toutes = points.flatMap((pt) => [pt.avant, pt.actuel, pt.objectif, pt.provisoire]).filter((p): p is PointSerie => !!p).map(val);
  let lo = Math.min(...toutes);
  let hi = Math.max(...toutes);
  const marge = Math.max((hi - lo) * 0.2, hi * 0.04, 1);
  lo = Math.max(0, lo - marge);
  hi += marge;
  const x = (k: number) => (n === 1 ? L + (W - L - R) / 2 : L + (k * (W - L - R)) / (n - 1));
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const pas = n === 1 ? W - L - R : (W - L - R) / (n - 1);
  const graduations = [lo, (lo + hi) / 2, hi].map((v) => Math.round(v));

  const trait = (cle: Courbe) => {
    const segments: string[] = [];
    let courant = '';
    points.forEach((pt, k) => {
      const p = pt[cle];
      if (!p) {
        if (courant) segments.push(courant);
        courant = '';
        return;
      }
      courant += `${courant ? 'L' : 'M'}${x(k).toFixed(1)} ${y(val(p)).toFixed(1)}`;
    });
    if (courant) segments.push(courant);
    return segments;
  };
  const ordre: Courbe[] = ['avant', 'objectif', 'actuel'];
  const sel: PointCourbe | undefined = points[Math.min(selection, n - 1)];
  const pointSel = (cle: Courbe) => sel?.[cle] ?? (cle === 'actuel' ? sel?.provisoire : undefined);
  const resume = points.map((pt) => `Série ${pt.numero} : ${(['avant', 'actuel', 'objectif'] as Courbe[]).map((c) => `${NOM[c]} ${pt[c] ? `${formater(pt[c]!)}${metrique === 'duree' ? '' : ` à RIR ${pt[c]!.rir}`}` : 'aucune donnée'}`).join(', ')}`).join('. ');

  return (
    <div class="courbes">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Comparaison série par série. ${resume}`}>
        {graduations.map((g) => (
          <g key={g}>
            <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="rgba(20,19,15,.12)" stroke-width={1} />
            <text x={L - 6} y={y(g) + 3.5} text-anchor="end" font-size="10" font-weight="700" fill="#6b665b">{g}</text>
          </g>
        ))}
        {sel && <rect x={x(sel.numero - 1) - Math.min(pas / 2, 40)} y={T - 4} width={Math.min(pas, 80)} height={H - T - B + 8} rx={10} fill="rgba(20,19,15,.06)" />}
        {points.map((pt, k) => (
          <text key={pt.numero} x={x(k)} y={H - 8} text-anchor="middle" font-size="11" font-weight="800" fill="#6b665b">S{pt.numero}</text>
        ))}
        {ordre.map((cle) =>
          trait(cle).map((d, i) => (
            <path key={`${cle}${i}`} d={d} fill="none" stroke={COULEUR[cle]} stroke-width={cle === 'actuel' ? 2.6 : 2} stroke-dasharray={cle === 'objectif' ? '5 4' : undefined} stroke-linecap="round" stroke-linejoin="round" />
          )),
        )}
        {ordre.map((cle) => points.map((pt, k) => pt[cle] && <Marqueur key={`${cle}${k}`} type={cle} x={x(k)} y={y(val(pt[cle]!))} />))}
        {points.map((pt, k) => pt.provisoire && <Marqueur key={`p${k}`} type="provisoire" creux x={x(k)} y={y(val(pt.provisoire))} />)}
        {points.map((pt, k) => (
          <rect
            key={`h${pt.numero}`}
            x={x(k) - pas / 2}
            y={0}
            width={pas}
            height={H}
            fill="transparent"
            tabIndex={0}
            role="button"
            aria-label={`Voir la série ${pt.numero}`}
            onClick={() => onSelect(k)}
            onKeyDown={(e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && onSelect(k)}
          />
        ))}
      </svg>
      <div class="courbes-legende" aria-live="polite">
        {(['avant', 'actuel', 'objectif'] as Courbe[]).map((cle) => (
          <div key={cle}>
            <span class="nom"><Pastille type={cle} />{cle === 'actuel' && !sel?.actuel && sel?.provisoire ? 'En saisie' : NOM[cle]}</span>
            <strong class={cle === 'actuel' && !sel?.actuel && sel?.provisoire ? 'prov' : ''}>{pointSel(cle) ? formater(pointSel(cle)!) : '—'}</strong>
            {pointSel(cle) && metrique !== 'duree' && <small>RIR {pointSel(cle)!.rir}</small>}
          </div>
        ))}
      </div>
      <p class="courbes-note">Série {sel?.numero} · {NOTE[metrique]} · touche une série pour comparer</p>
    </div>
  );
}
