import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { Icone } from './Icone';

/** Panneau qui monte du bas de l'écran (remplacement, démo, choix d'exercice). */
export function Feuille({ titre, onClose, children }: { titre: string; onClose: () => void; children: ComponentChildren }) {
  useEffect(() => {
    const avant = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = avant;
    };
  }, []);
  return (
    <div class="voile" onClick={onClose}>
      <div class="feuille" role="dialog" aria-modal="true" aria-label={titre} onClick={(e) => e.stopPropagation()}>
        <div class="feuille-tete">
          <h2>{titre}</h2>
          <button type="button" class="fermer" aria-label="Fermer" onClick={onClose}><Icone nom="fermer" taille={20} epaisseur={2.6} /></button>
        </div>
        <div class="feuille-corps">{children}</div>
      </div>
    </div>
  );
}

export function Interrupteur({ label, detail, actif, onChange }: { label: string; detail?: string; actif: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" class="interrupteur" role="switch" aria-checked={actif} onClick={() => onChange(!actif)}>
      <span>
        <strong>{label}</strong>
        {detail && <small>{detail}</small>}
      </span>
      <span class={`bascule ${actif ? 'on' : ''}`} aria-hidden="true"><span /></span>
    </button>
  );
}

export function Puces<T extends string>({ options, valeur, onChange }: { options: readonly T[]; valeur: T | ''; onChange: (v: T | '') => void }) {
  return (
    <div class="puces">
      {options.map((o) => (
        <button key={o} type="button" class={`puce ${valeur === o ? 'on' : ''}`} aria-pressed={valeur === o} onClick={() => onChange(valeur === o ? '' : o)}>
          {o}
        </button>
      ))}
    </div>
  );
}
