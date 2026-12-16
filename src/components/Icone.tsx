// Icônes dessinées (traits arrondis comme le dock) : centrées au pixel, contrairement aux caractères −, +, ▶.
const CHEMINS = {
  moins: 'M6 12h12',
  plus: 'M12 6v12M6 12h12',
  fermer: 'M7 7l10 10M17 7L7 17',
  demo: 'M9 6.5v11l9-5.5z',
  remplacer: 'M5 9h13M14 5l4 4-4 4M19 15H6M10 11l-4 4 4 4',
  progression: 'M4 20V4M4 20h16M8 15l3.5-3.5 3 3L20 8',
  haut: 'M12 19V5M6 11l6-6 6 6',
  bas: 'M12 5v14M6 13l6 6 6-6',
} as const;

export type NomIcone = keyof typeof CHEMINS;

export function Icone({ nom, taille = 20, epaisseur = 2.4 }: { nom: NomIcone; taille?: number; epaisseur?: number }) {
  const plein = nom === 'demo';
  return (
    <svg class={`icone ${plein ? 'plein' : ''}`} viewBox="0 0 24 24" width={taille} height={taille} aria-hidden="true" style={plein ? undefined : { strokeWidth: epaisseur }}>
      <path d={CHEMINS[nom]} />
    </svg>
  );
}
