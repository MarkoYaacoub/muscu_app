import { Icone } from './Icone';

interface Props {
  label: string;
  unite?: string;
  valeur: number;
  pas: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
  compact?: boolean;
}

const arrondir = (v: number) => Math.round(v * 100) / 100;

export function Stepper({ label, unite, valeur, pas, min = 0, max = 999, onChange, compact }: Props) {
  const borne = (v: number) => Math.min(max, Math.max(min, arrondir(v)));
  return (
    <div class={`champ ${compact ? 'compact' : ''}`}>
      <div class="champ-tete">
        <span class="kicker">{label}</span>
        {unite && <span class="kicker light">{unite}</span>}
      </div>
      <div class="stepper">
        <button type="button" aria-label={`${label} : moins`} onClick={() => onChange(borne(valeur - pas))}><Icone nom="moins" taille={compact ? 20 : 24} epaisseur={3} /></button>
        <input
          type="number"
          inputMode="decimal"
          aria-label={label}
          value={valeur}
          onFocus={(e) => (e.currentTarget as HTMLInputElement).select()}
          onInput={(e) => {
            const v = Number.parseFloat((e.currentTarget as HTMLInputElement).value.replace(',', '.'));
            onChange(Number.isFinite(v) ? borne(v) : 0);
          }}
        />
        <button type="button" aria-label={`${label} : plus`} onClick={() => onChange(borne(valeur + pas))}><Icone nom="plus" taille={compact ? 20 : 24} epaisseur={3} /></button>
      </div>
    </div>
  );
}
