// Accès aux données de la séance. Les séries sont rangées sous l'exercice réellement fait.
import { db, type MuscuDB } from './db';
import { dateIso } from './planning';
import type { Exercice, LigneModele, Programme, SeanceModele, SeanceRealisee, SerieRealisee } from './types';

export interface LigneAvecExercice extends LigneModele {
  exercice: Exercice;
}
export interface SeanceAvecLignes {
  modele: SeanceModele;
  lignes: LigneAvecExercice[];
}
export interface ProgrammeCharge {
  programme: Programme;
  seances: SeanceAvecLignes[];
}

export function nouvelId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function chargerProgramme(base: MuscuDB = db): Promise<ProgrammeCharge | undefined> {
  const programme = (await base.programmes.where('statut').equals('en_cours').first()) ?? (await base.programmes.toCollection().first());
  if (!programme) return undefined;
  const modeles = (await base.seancesModeles.where('programmeId').equals(programme.id).toArray()).sort((a, b) => a.jour - b.jour);
  const exercices = new Map((await base.exercices.toArray()).map((e) => [e.id, e]));
  const seances: SeanceAvecLignes[] = [];
  for (const modele of modeles) {
    const lignes = (await base.lignesModeles.where('seanceModeleId').equals(modele.id).toArray())
      .sort((a, b) => a.ordre - b.ordre)
      .flatMap((l) => {
        const exercice = exercices.get(l.exerciceId);
        return exercice ? [{ ...l, exercice }] : [];
      });
    seances.push({ modele, lignes });
  }
  return { programme, seances };
}

export function seancesDeSemaine(programmeId: string, semaine: number, base: MuscuDB = db): Promise<SeanceRealisee[]> {
  return base.seancesRealisees.where('[programmeId+semaine]').equals([programmeId, semaine]).toArray();
}

/** Ouvre la séance en cours du même modèle et de la même semaine, ou en crée une. */
export async function demarrerSeance(programmeId: string, seanceModeleId: string, semaine: number, base: MuscuDB = db): Promise<SeanceRealisee> {
  const existantes = await seancesDeSemaine(programmeId, semaine, base);
  const enCours = existantes.find((s) => s.seanceModeleId === seanceModeleId && s.statut === 'en_cours');
  if (enCours) return enCours;
  const maintenant = Date.now();
  const seance: SeanceRealisee = {
    id: nouvelId(),
    programmeId,
    seanceModeleId,
    semaine,
    date: dateIso(new Date(maintenant)),
    debutMs: maintenant,
    ordreSuivi: [],
    statut: 'en_cours',
  };
  await base.seancesRealisees.add(seance);
  return seance;
}

export function seriesDeSeance(seanceId: string, base: MuscuDB = db): Promise<SerieRealisee[]> {
  return base.seriesRealisees.where('seanceRealiseeId').equals(seanceId).sortBy('horodatage');
}

export interface NouvelleSerie {
  seanceId: string;
  exerciceId: string;
  numero: number;
  charge: number;
  reps: number;
  rpe: number;
}

export async function ajouterSerie(s: NouvelleSerie, base: MuscuDB = db): Promise<void> {
  await base.transaction('rw', [base.seriesRealisees, base.seancesRealisees], async () => {
    await base.seriesRealisees.add({
      id: nouvelId(),
      seanceRealiseeId: s.seanceId,
      exerciceId: s.exerciceId,
      numero: s.numero,
      charge: s.charge,
      reps: s.reps,
      rpe: s.rpe,
      horodatage: Date.now(),
    });
    const seance = await base.seancesRealisees.get(s.seanceId);
    if (seance && !seance.ordreSuivi.includes(s.exerciceId)) {
      await base.seancesRealisees.update(s.seanceId, { ordreSuivi: [...seance.ordreSuivi, s.exerciceId] });
    }
  });
}

export async function supprimerSerie(id: string, base: MuscuDB = db): Promise<void> {
  await base.seriesRealisees.delete(id);
}

/** Séries de la dernière séance où cet exercice a été fait, hors séance courante. */
export async function dernieresSeries(exerciceId: string, seanceCouranteId: string, base: MuscuDB = db): Promise<SerieRealisee[]> {
  const toutes = await base.seriesRealisees.where('[exerciceId+horodatage]').between([exerciceId, 0], [exerciceId, Infinity]).toArray();
  const autres = toutes.filter((s) => s.seanceRealiseeId !== seanceCouranteId);
  const derniere = autres.at(-1)?.seanceRealiseeId;
  return autres.filter((s) => s.seanceRealiseeId === derniere).sort((a, b) => a.numero - b.numero);
}

export async function terminerSeance(id: string, base: MuscuDB = db): Promise<void> {
  const seance = await base.seancesRealisees.get(id);
  if (!seance) return;
  await base.seancesRealisees.update(id, { statut: 'terminee', dureeSec: Math.round((Date.now() - seance.debutMs) / 1000) });
}

export function tonnage(series: SerieRealisee[], exercicesEnSecondes: Set<string>): number {
  return series.reduce((total, s) => (exercicesEnSecondes.has(s.exerciceId) ? total : total + s.charge * s.reps), 0);
}
