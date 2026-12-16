// Chrono de repos global : survit au changement d'écran, à la fermeture et au redémarrage de l'app.
import { useEffect, useState } from 'preact/hooks';
import { ajuster, demarrer, restantSec } from './timer';

export interface Repos {
  finMs: number;
  totalSec: number;
  libelle: string;
  signale: boolean; // la fin a déjà été signalée (flash, bip)
  type?: 'repos' | 'cardio';
}

const CLE = 'muscu-repos';
const abonnes = new Set<() => void>();
let etat: Repos | null = lire();

function lire(): Repos | null {
  try {
    const texte = localStorage.getItem(CLE);
    return texte ? (JSON.parse(texte) as Repos) : null;
  } catch {
    return null;
  }
}

function publier(suivant: Repos | null) {
  etat = suivant;
  try {
    if (etat) localStorage.setItem(CLE, JSON.stringify(etat));
    else localStorage.removeItem(CLE);
  } catch {
    /* stockage indisponible : le chrono reste en mémoire */
  }
  abonnes.forEach((f) => f());
}

export const reposActuel = () => etat;

export function lancerRepos(secondes: number, libelle: string, type: 'repos' | 'cardio' = 'repos') {
  publier({ finMs: demarrer(Date.now(), secondes).finMs, totalSec: secondes, libelle, signale: false, type });
}

export function ajusterRepos(deltaSec: number) {
  if (!etat) return;
  const maintenant = Date.now();
  const finMs = ajuster({ finMs: etat.finMs }, deltaSec, maintenant).finMs;
  publier({ ...etat, finMs, totalSec: Math.max(1, etat.totalSec + deltaSec), signale: finMs <= maintenant ? etat.signale : false });
}

export const arreterRepos = () => publier(null);

export function marquerSignale() {
  if (etat && !etat.signale) publier({ ...etat, signale: true });
}

export function abonnerRepos(f: () => void) {
  abonnes.add(f);
  return () => {
    abonnes.delete(f);
  };
}

/** État du chrono, rafraîchi 4 fois par seconde tant qu'il tourne. */
export function useRepos() {
  const [repos, setRepos] = useState(etat);
  const [maintenant, setMaintenant] = useState(Date.now());
  useEffect(() => abonnerRepos(() => setRepos(etat)), []);
  useEffect(() => {
    if (!repos) return;
    const id = setInterval(() => setMaintenant(Date.now()), 250);
    return () => clearInterval(id);
  }, [repos]);
  if (!repos) return { repos: null, restant: 0, termine: false, progression: 0 };
  const restant = restantSec({ finMs: repos.finMs }, maintenant);
  return {
    repos,
    restant,
    termine: maintenant >= repos.finMs,
    progression: Math.min(1, Math.max(0, 1 - (repos.finMs - maintenant) / (repos.totalSec * 1000))),
  };
}
