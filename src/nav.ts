import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

export type Vue =
  | { type: 'seance'; id: string; fin?: boolean }
  | { type: 'fiche'; seanceId: string; ligneId: string }
  | { type: 'apercu'; modeleId: string }
  | { type: 'exercice'; exerciceId: string }
  | { type: 'historique'; seanceId: string }
  | { type: 'editeur'; modeleId: string }
  | { type: 'bonus' };

export interface Navigation {
  ouvrir: (v: Vue) => void;
  remplacer: (v: Vue) => void;
  fermer: () => void;
  accueil: () => void;
  onglet: (o: 'aujourdhui' | 'programme' | 'progression' | 'reglages') => void;
}

export const NavContexte = createContext<Navigation>({
  ouvrir: () => {},
  remplacer: () => {},
  fermer: () => {},
  accueil: () => {},
  onglet: () => {},
});

export const useNav = () => useContext(NavContexte);

/** Remet l'écran en haut (c'est <main> qui défile, pas la page). */
export const remonter = () => document.querySelector('main')?.scrollTo(0, 0);
