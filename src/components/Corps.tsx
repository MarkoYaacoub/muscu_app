// Schéma des muscles, face et dos (US21) : principal en orange, secondaires en orange clair.
import type { JSX } from 'preact';

type Forme = JSX.Element;
const N = 'neutre';

function face(cx: number, m: (g: string) => string): Forme[] {
  const sym = (f: (s: 1 | -1) => Forme) => [f(-1), f(1)];
  return [
    <circle key="t" cx={cx} cy={14} r={8.5} class={N} />,
    <rect key="c" x={cx - 3.5} y={21} width={7} height={7} rx={2} class={N} />,
    ...sym((s) => <path key={`tr${s}`} d={`M${cx + s * 4} 24 L${cx + s * 13} 30 L${cx + s * 4} 30 Z`} class={m('Trapèzes')} />),
    ...sym((s) => <ellipse key={`ep${s}`} cx={cx + s * 19} cy={36} rx={7} ry={6.5} class={m('Épaules')} />),
    ...sym((s) => <rect key={`pe${s}`} x={s < 0 ? cx - 13 : cx + 1} y={31} width={12} height={14} rx={3} class={m('Pecs')} />),
    ...sym((s) => <ellipse key={`bi${s}`} cx={cx + s * 23} cy={52} rx={4.5} ry={9} class={m('Biceps')} />),
    ...sym((s) => <ellipse key={`ab${s}`} cx={cx + s * 26} cy={72} rx={4} ry={10} class={m('Avant-bras')} />),
    ...sym((s) => <circle key={`ma${s}`} cx={cx + s * 27.5} cy={86} r={3.5} class={N} />),
    ...[47, 55.5, 64].flatMap((y) => sym((s) => <rect key={`ad${y}${s}`} x={s < 0 ? cx - 6 : cx + 0.75} y={y} width={5.25} height={7} rx={2} class={m('Abdos')} />)),
    <rect key="adb" x={cx - 5} y={72.5} width={10} height={7} rx={3} class={m('Abdos')} />,
    ...sym((s) => <rect key={`ob${s}`} x={s < 0 ? cx - 12.5 : cx + 7.5} y={48} width={5} height={26} rx={2.5} class={m('Obliques')} />),
    ...sym((s) => <ellipse key={`qu${s}`} cx={cx + s * 8.5} cy={104} rx={6.5} ry={19} class={m('Quadriceps')} />),
    ...sym((s) => <ellipse key={`ad${s}`} cx={cx + s * 2.4} cy={94} rx={1.9} ry={9} class={m('Adducteurs')} />),
    ...sym((s) => <circle key={`ge${s}`} cx={cx + s * 8.5} cy={126.5} r={3.5} class={N} />),
    ...sym((s) => <ellipse key={`mo${s}`} cx={cx + s * 8.5} cy={146} rx={4.5} ry={13} class={m('Mollets')} />),
    ...sym((s) => <ellipse key={`pi${s}`} cx={cx + s * 9} cy={163} rx={4.5} ry={2.5} class={N} />),
  ];
}

function dos(cx: number, m: (g: string) => string): Forme[] {
  const sym = (f: (s: 1 | -1) => Forme) => [f(-1), f(1)];
  return [
    <circle key="t" cx={cx} cy={14} r={8.5} class={N} />,
    <rect key="c" x={cx - 3.5} y={21} width={7} height={5} rx={2} class={N} />,
    <path key="tr" d={`M${cx} 23 L${cx - 14} 31 L${cx} 50 L${cx + 14} 31 Z`} class={m('Trapèzes')} />,
    ...sym((s) => <ellipse key={`ep${s}`} cx={cx + s * 19} cy={36} rx={7} ry={6.5} class={m('Épaules')} />),
    ...sym((s) => <path key={`do${s}`} d={`M${cx + s * 14.5} 36 L${cx + s * 2} 51.5 L${cx + s * 2.5} 62 L${cx + s * 11} 62 L${cx + s * 15.5} 46 Z`} class={m('Dos')} />),
    ...sym((s) => <ellipse key={`tri${s}`} cx={cx + s * 23} cy={52} rx={4.5} ry={9} class={m('Triceps')} />),
    ...sym((s) => <ellipse key={`ab${s}`} cx={cx + s * 26} cy={72} rx={4} ry={10} class={m('Avant-bras')} />),
    ...sym((s) => <circle key={`ma${s}`} cx={cx + s * 27.5} cy={86} r={3.5} class={N} />),
    <rect key="lo" x={cx - 7} y={64} width={14} height={13} rx={3} class={m('Lombaires')} />,
    ...sym((s) => <ellipse key={`fe${s}`} cx={cx + s * 6.8} cy={87} rx={7} ry={7.5} class={m('Fessiers')} />),
    ...sym((s) => <ellipse key={`is${s}`} cx={cx + s * 8.5} cy={111} rx={6.5} ry={16} class={m('Ischios')} />),
    ...sym((s) => <circle key={`ge${s}`} cx={cx + s * 8.5} cy={130} r={3} class={N} />),
    ...sym((s) => <ellipse key={`mo${s}`} cx={cx + s * 8.5} cy={146} rx={5.5} ry={13} class={m('Mollets')} />),
    ...sym((s) => <ellipse key={`pi${s}`} cx={cx + s * 9} cy={163} rx={4.5} ry={2.5} class={N} />),
  ];
}

export function Corps({ principal, secondaires }: { principal: string; secondaires: string[] }) {
  const classe = (g: string) => (g === principal ? 'principal' : secondaires.includes(g) ? 'secondaire' : 'muscle');
  return (
    <div class="corps">
      <svg viewBox="0 0 220 178" role="img" aria-label={`Muscle principal : ${principal}${secondaires.length ? `. Secondaires : ${secondaires.join(', ')}` : ''}`}>
        {face(55, classe)}
        {dos(165, classe)}
        <text x={55} y={176} text-anchor="middle">FACE</text>
        <text x={165} y={176} text-anchor="middle">DOS</text>
      </svg>
      <div class="legende">
        <span><i class="principal" />{principal}</span>
        {secondaires.length > 0 && <span><i class="secondaire" />{secondaires.join(', ')}</span>}
      </div>
    </div>
  );
}
