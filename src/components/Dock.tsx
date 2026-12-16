export type Onglet = 'aujourdhui' | 'programme' | 'progression' | 'reglages';

const ONGLETS: { id: Onglet; nom: string; chemins: string }[] = [
  { id: 'aujourdhui', nom: 'Aujourd’hui', chemins: 'M4 8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM4 10h16M9 3v4M15 3v4' },
  { id: 'programme', nom: 'Programme', chemins: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01' },
  { id: 'progression', nom: 'Progression', chemins: 'M4 19V5M4 19h16M8 15l4-4 3 3 5-6' },
  { id: 'reglages', nom: 'Réglages', chemins: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0' },
];

export function Dock({ actif, onChange }: { actif: Onglet; onChange: (o: Onglet) => void }) {
  return (
    <nav class="dock" aria-label="Navigation">
      {ONGLETS.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-label={o.nom}
          aria-current={o.id === actif ? 'page' : undefined}
          onClick={() => onChange(o.id)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={o.chemins} />
          </svg>
        </button>
      ))}
    </nav>
  );
}
