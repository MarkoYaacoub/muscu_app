// Catalogue d'exercices en français (données MIT de hasaneyldrm/exercises-dataset, sans leurs médias)
// et images de démonstration du domaine public (free-exercise-db). Voir scripts/build_catalogue.py.
import { db, type MuscuDB } from './db';
import media from './data/programme-media.json';
import type { Exercice } from './types';

export interface EntreeCatalogue {
  id: string;
  nom: string;
  muscle: string;
  secondaires: string[];
  materiel: string;
  etapes: string[];
  image?: string;
}

export const MUSCLES = ['Pecs', 'Dos', 'Épaules', 'Biceps', 'Triceps', 'Avant-bras', 'Abdos', 'Quadriceps', 'Ischios', 'Fessiers', 'Mollets', 'Trapèzes', 'Lombaires', 'Adducteurs', 'Cardio'];
export const MATERIELS = ['Haltères', 'Barre', 'Barre EZ', 'Poulie', 'Machine', 'Smith', 'Poids du corps', 'Kettlebell', 'Lesté', 'Trap bar', 'Machine cardio'];

let cache: Promise<EntreeCatalogue[]> | undefined;

export function chargerCatalogue(): Promise<EntreeCatalogue[]> {
  cache ??= fetch('data/catalogue.json')
    .then((r) => {
      if (!r.ok) throw new Error(`catalogue ${r.status}`);
      return r.json() as Promise<EntreeCatalogue[]>;
    })
    .catch((e) => {
      cache = undefined;
      throw e;
    });
  return cache;
}

export const urlImage = (visuel: string, i: 0 | 1) => `img/ex/${visuel}-${i}.webp`;

export function versExercice(e: EntreeCatalogue): Exercice {
  return {
    id: `cat-${e.id}`,
    nom: e.nom,
    muscleCible: e.muscle,
    musclesSecondaires: e.secondaires,
    materiel: e.materiel,
    visuel: e.image,
    etapes: e.etapes,
    source: 'catalogue',
  };
}

type Media = Record<string, { source: string; secondaires: string[]; materiel: string; etapes: string[]; image: string }>;

/** Complète les exercices du programme (consignes, muscles secondaires, image). Sans effet s'ils le sont déjà. */
export async function enrichirExercices(base: MuscuDB = db): Promise<void> {
  const donnees = media as Media;
  const exercices = await base.exercices.where('id').anyOf(Object.keys(donnees)).toArray();
  for (const ex of exercices) {
    const m = donnees[ex.id];
    if (!m || (ex.etapes.length > 0 && ex.visuel)) continue;
    await base.exercices.update(ex.id, {
      etapes: m.etapes,
      materiel: m.materiel,
      visuel: m.image,
      musclesSecondaires: m.secondaires.filter((x) => x !== ex.muscleCible),
    });
  }
}
