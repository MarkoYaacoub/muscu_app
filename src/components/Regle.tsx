// Réglette à faire glisser : précision au demi-kilo, sans viser des petits boutons.
import { useEffect, useRef } from 'preact/hooks';

const CRAN = 12; // pixels par 0,5 kg

export function Regle({ valeur, onChange, max = 400 }: { valeur: number; onChange: (v: number) => void; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const parCode = useRef(false); // défilement lancé par le code, pas par le doigt
  const fin = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const derniere = useRef(valeur);
  const crans = Math.round(max / 0.5);

  // La valeur change ailleurs (boutons, saisie) : la réglette suit.
  useEffect(() => {
    const el = ref.current;
    if (!el || Math.abs(valeur - derniere.current) < 0.001 && el.dataset.pret) return;
    derniere.current = valeur;
    parCode.current = true;
    el.scrollLeft = (valeur / 0.5) * CRAN;
    el.dataset.pret = '1';
  }, [valeur]);

  function auDefilement() {
    const el = ref.current;
    if (!el) return;
    if (parCode.current) {
      parCode.current = false;
      return;
    }
    const v = Math.min(max, Math.max(0, Math.round(el.scrollLeft / CRAN) * 0.5));
    if (v !== derniere.current) {
      derniere.current = v;
      onChange(v);
    }
    // À l'arrêt, on cale la réglette pile sur le cran.
    clearTimeout(fin.current);
    fin.current = setTimeout(() => {
      parCode.current = true;
      el.scrollTo({ left: (derniere.current / 0.5) * CRAN, behavior: 'smooth' });
    }, 140);
  }

  const etiquettes = [];
  for (let kg = 0; kg <= max; kg += 5) {
    etiquettes.push(<span key={kg} style={{ left: `${(kg / 0.5) * CRAN}px` }}>{kg}</span>);
  }

  return (
    <div class="regle-cadre">
      <div class="regle" ref={ref} onScroll={auDefilement} role="slider" aria-label="Charge en kg, à faire glisser" aria-valuemin={0} aria-valuemax={max} aria-valuenow={valeur}>
        <div class="regle-piste" style={{ width: `${crans * CRAN}px`, '--cran': `${CRAN}px` }}>
          {etiquettes}
        </div>
      </div>
      <div class="regle-repere" aria-hidden="true" />
    </div>
  );
}
