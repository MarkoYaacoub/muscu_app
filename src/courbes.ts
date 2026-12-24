// Données du graphique « série par série » : la dernière fois, aujourd'hui, l'objectif.
import { valeurPerf } from './progression';

export interface PointSerie {
  charge: number;
  reps: number;
  rir: number;
}
export interface PointCourbe {
  numero: number;
  avant?: PointSerie;
  actuel?: PointSerie;
  objectif?: PointSerie;
  /** Ce qui est réglé dans la saisie pour la série en cours, pas encore validé. */
  provisoire?: PointSerie;
}
export interface DonneesCourbes {
  /** « force » = max estimé (kg), RIR compris, la même mesure que les objectifs ; « reps » = reps + RIR (poids du corps) ; « duree » = secondes. */
  metrique: 'force' | 'reps' | 'duree';
  points: PointCourbe[];
}

export const valeurPoint = (p: PointSerie, metrique: DonneesCourbes['metrique']) => (metrique === 'duree' ? p.reps : valeurPerf(metrique === 'force' ? p.charge : 0, p.reps, p.rir));

interface Entree {
  avant: PointSerie[];
  faites: PointSerie[];
  objectifs: (PointSerie | undefined)[];
  provisoire?: { numero: number; point: PointSerie };
  total: number;
  /** Exercice à la durée (gainage) : on compare les secondes, pas le poids. */
  duree?: boolean;
}

/** undefined s'il n'y a rien à comparer (première fois, sans objectif, rien de fait). */
export function construireCourbes(e: Entree): DonneesCourbes | undefined {
  const objectifs = e.objectifs.filter((o): o is PointSerie => !!o);
  if (e.avant.length === 0 && objectifs.length === 0 && e.faites.length === 0) return undefined;
  const n = Math.min(10, Math.max(e.total, e.avant.length, e.faites.length, e.objectifs.length));
  const tous = [...e.avant, ...e.faites, ...objectifs, ...(e.provisoire ? [e.provisoire.point] : [])];
  const metrique = e.duree ? 'duree' : tous.every((p) => p.charge === 0) ? 'reps' : 'force';
  const points: PointCourbe[] = Array.from({ length: n }, (_, k) => ({
    numero: k + 1,
    avant: e.avant[k],
    actuel: e.faites[k],
    objectif: e.objectifs[k],
    provisoire: e.provisoire && e.provisoire.numero === k + 1 && !e.faites[k] ? e.provisoire.point : undefined,
  }));
  return { metrique, points };
}
