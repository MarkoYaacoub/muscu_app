import Dexie, { type Table } from 'dexie';
import type {
  Exercice,
  LigneModele,
  Programme,
  Remplacement,
  Reglages,
  SeanceModele,
  SeanceRealisee,
  SerieRealisee,
} from './types';

export const SCHEMA_VERSION = 1;

/** 2 : cran de charge passé de 2,5 kg à 1 kg. */
export const REGLAGES_VERSION = 2;

export const REGLAGES_PAR_DEFAUT: Reglages = {
  id: 'reglages',
  reposSec: 90,
  pasCharge: 1,
  baseObjectif: 'record',
  schemaVersion: SCHEMA_VERSION,
  chronoAuto: true,
  bip: true,
  rappelSauvegarde: true,
  reglagesVersion: REGLAGES_VERSION,
};

export class MuscuDB extends Dexie {
  exercices!: Table<Exercice, string>;
  programmes!: Table<Programme, string>;
  seancesModeles!: Table<SeanceModele, string>;
  lignesModeles!: Table<LigneModele, string>;
  seancesRealisees!: Table<SeanceRealisee, string>;
  seriesRealisees!: Table<SerieRealisee, string>;
  remplacements!: Table<Remplacement, string>;
  reglages!: Table<Reglages, string>;

  constructor(nom = 'muscu') {
    super(nom);
    // Chaque évolution du modèle ajoute une version ici, pour ne jamais perdre l'historique.
    this.version(1).stores({
      exercices: 'id, nom, muscleCible',
      programmes: 'id, statut',
      seancesModeles: 'id, programmeId',
      lignesModeles: 'id, seanceModeleId',
      seancesRealisees: 'id, seanceModeleId, date, [programmeId+semaine]',
      seriesRealisees: 'id, seanceRealiseeId, exerciceId, [exerciceId+horodatage]',
      remplacements: 'id, exerciceOrigineId',
      reglages: 'id',
    });
  }
}

export const db = new MuscuDB();

export async function lireReglages(base: MuscuDB = db): Promise<Reglages> {
  const enBase = await base.reglages.get('reglages');
  if (enBase && (enBase.reglagesVersion ?? 1) < REGLAGES_VERSION) {
    const maj: Reglages = { ...REGLAGES_PAR_DEFAUT, ...enBase, pasCharge: 1, reglagesVersion: REGLAGES_VERSION };
    await base.reglages.put(maj);
    return maj;
  }
  return { ...REGLAGES_PAR_DEFAUT, ...enBase };
}

export async function ecrireReglages(
  modifs: Partial<Omit<Reglages, 'id'>>,
  base: MuscuDB = db,
): Promise<Reglages> {
  const suivant = { ...(await lireReglages(base)), ...modifs, id: 'reglages' as const };
  await base.reglages.put(suivant);
  return suivant;
}
