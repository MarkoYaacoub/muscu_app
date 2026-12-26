// Accès aux données. Les séries sont rangées sous l'exercice réellement fait (US16).
import { db, type MuscuDB } from './db';
import { dateIso, infoSemaine } from './planning';
import type { Exercice, LigneModele, Programme, Remplacement, SeanceModele, SeanceRealisee, SerieRealisee } from './types';

export interface LigneAvecExercice extends LigneModele {
  exercice: Exercice; // exercice à faire (remplacement compris)
  exerciceBase: Exercice; // exercice prévu au programme
  remplacement?: Remplacement;
}
export interface SeanceAvecLignes {
  modele: SeanceModele;
  lignes: LigneAvecExercice[];
}
export interface ProgrammeCharge {
  programme: Programme;
  /** Les séances prévues chaque semaine. */
  seances: SeanceAvecLignes[];
  /** Les séances ciblées à faire en plus (voir bonus.ts). */
  bonus: SeanceAvecLignes[];
}

/** Une séance du programme ou une séance bonus, d'après son modèle. */
export const trouverSeance = (c: ProgrammeCharge | undefined, modeleId: string): SeanceAvecLignes | undefined => c && [...c.seances, ...c.bonus].find((s) => s.modele.id === modeleId);

export function nouvelId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function programmeActif(base: MuscuDB = db): Promise<Programme | undefined> {
  return (await base.programmes.where('statut').equals('en_cours').first()) ?? (await base.programmes.toCollection().last());
}

export async function chargerProgramme(base: MuscuDB = db, programmeId?: string): Promise<ProgrammeCharge | undefined> {
  const programme = programmeId ? await base.programmes.get(programmeId) : await programmeActif(base);
  if (!programme) return undefined;
  const modeles = (await base.seancesModeles.where('programmeId').equals(programme.id).toArray()).sort((a, b) => a.jour - b.jour || a.nom.localeCompare(b.nom));
  const exercices = new Map((await base.exercices.toArray()).map((e) => [e.id, e]));
  const remplacements = (await base.remplacements.toArray()).filter((r) => r.portee === 'programme' && r.programmeId === programme.id);
  const seances: SeanceAvecLignes[] = [];
  for (const modele of modeles) {
    const lignes = (await base.lignesModeles.where('seanceModeleId').equals(modele.id).toArray())
      .sort((a, b) => a.ordre - b.ordre)
      .flatMap((l) => {
        const exerciceBase = exercices.get(l.exerciceId);
        if (!exerciceBase) return [];
        const r = remplacements.find((x) => x.ligneId === l.id);
        const remplacant = r ? exercices.get(r.exerciceRemplacantId) : undefined;
        return [{ ...l, exerciceBase, exercice: remplacant ?? exerciceBase, remplacement: remplacant ? r : undefined }];
      });
    seances.push({ modele, lignes });
  }
  return { programme, seances: seances.filter((s) => !s.modele.bonus), bonus: seances.filter((s) => s.modele.bonus) };
}

/** Lignes d'une séance réalisée : remplacements « tout le programme » puis « séance seule ». */
export async function lignesDeSeance(seance: SeanceRealisee, base: MuscuDB = db): Promise<{ charge: ProgrammeCharge; modele: SeanceModele; lignes: LigneAvecExercice[] } | undefined> {
  const charge = await chargerProgramme(base, seance.programmeId);
  const bloc = trouverSeance(charge, seance.seanceModeleId);
  if (!charge || !bloc) return undefined;
  const locaux = (await base.remplacements.toArray()).filter((r) => r.portee === 'seance' && r.seanceRealiseeId === seance.id);
  const exercices = new Map((await base.exercices.toArray()).map((e) => [e.id, e]));
  const lignes = bloc.lignes.map((l) => {
    const r = locaux.find((x) => x.ligneId === l.id);
    const ex = r ? exercices.get(r.exerciceRemplacantId) : undefined;
    return ex && r ? { ...l, exercice: ex, remplacement: r } : l;
  });
  return { charge, modele: bloc.modele, lignes };
}

/** Séries rattachées à une ligne (les séries d'avant le jalon 4 n'ont pas de ligneId). */
export function seriesDeLigne(series: SerieRealisee[], ligne: LigneAvecExercice): SerieRealisee[] {
  return series.filter((s) => (s.ligneId ? s.ligneId === ligne.id : s.exerciceId === ligne.exercice.id || s.exerciceId === ligne.exerciceBase.id));
}

export function seancesDeSemaine(programmeId: string, semaine: number, base: MuscuDB = db): Promise<SeanceRealisee[]> {
  return base.seancesRealisees.where('[programmeId+semaine]').equals([programmeId, semaine]).toArray();
}

/** Ouvre la séance en cours du même modèle et de la même semaine, ou en crée une. En bonus, elle ne compte pas dans la semaine prévue. */
export async function demarrerSeance(programmeId: string, seanceModeleId: string, semaine: number, base: MuscuDB = db, bonus = false): Promise<SeanceRealisee> {
  const existantes = await seancesDeSemaine(programmeId, semaine, base);
  const enCours = existantes.find((s) => s.seanceModeleId === seanceModeleId && s.statut === 'en_cours' && !!s.bonus === bonus);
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
    ...(bonus ? { bonus } : {}),
  };
  await base.seancesRealisees.add(seance);
  return seance;
}

/** Passe une séance de la semaine (US05) ; l'accueil propose alors la suivante. */
export async function sauterSeance(programmeId: string, seanceModeleId: string, semaine: number, base: MuscuDB = db): Promise<void> {
  const maintenant = Date.now();
  await base.seancesRealisees.add({
    id: nouvelId(),
    programmeId,
    seanceModeleId,
    semaine,
    date: dateIso(new Date(maintenant)),
    debutMs: maintenant,
    ordreSuivi: [],
    statut: 'sautee',
  });
}

export async function annulerSaut(programmeId: string, seanceModeleId: string, semaine: number, base: MuscuDB = db): Promise<void> {
  const ids = (await seancesDeSemaine(programmeId, semaine, base)).filter((s) => s.seanceModeleId === seanceModeleId && s.statut === 'sautee').map((s) => s.id);
  await base.seancesRealisees.bulkDelete(ids);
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
  ligneId?: string;
  exercicePrevuId?: string;
  appareil?: string;
}

export async function ajouterSerie(s: NouvelleSerie, base: MuscuDB = db): Promise<void> {
  await base.transaction('rw', [base.seriesRealisees, base.seancesRealisees], async () => {
    await base.seriesRealisees.add({
      id: nouvelId(),
      seanceRealiseeId: s.seanceId,
      exerciceId: s.exerciceId,
      exercicePrevuId: s.exercicePrevuId,
      ligneId: s.ligneId,
      appareil: s.appareil,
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

export async function modifierSerie(id: string, valeurs: Pick<SerieRealisee, 'charge' | 'reps' | 'rpe'> & { appareil?: string }, base: MuscuDB = db): Promise<void> {
  await base.seriesRealisees.update(id, valeurs);
}

/** Supprime une série et renumérote les suivantes de la même ligne. */
export async function supprimerSerie(id: string, base: MuscuDB = db): Promise<void> {
  const serie = await base.seriesRealisees.get(id);
  if (!serie) return;
  await base.seriesRealisees.delete(id);
  const memes = (await base.seriesRealisees.where('seanceRealiseeId').equals(serie.seanceRealiseeId).toArray())
    .filter((s) => (serie.ligneId ? s.ligneId === serie.ligneId : s.exerciceId === serie.exerciceId))
    .sort((a, b) => a.horodatage - b.horodatage);
  await Promise.all(memes.map((s, i) => base.seriesRealisees.update(s.id, { numero: i + 1 })));
}

/** Séries de la dernière séance où cet exercice a été fait, hors séance courante. */
export async function dernieresSeries(exerciceId: string, seanceCouranteId: string, base: MuscuDB = db): Promise<SerieRealisee[]> {
  const toutes = await seriesExercice(exerciceId, base);
  const autres = toutes.filter((s) => s.seanceRealiseeId !== seanceCouranteId);
  const derniere = autres.at(-1)?.seanceRealiseeId;
  return autres.filter((s) => s.seanceRealiseeId === derniere).sort((a, b) => a.numero - b.numero);
}

/**
 * Séries de la dernière séance de référence de l'exercice (hors séance courante).
 * Les semaines de décharge sont sautées : on progresse à partir de la dernière vraie séance.
 */
export async function referenceExercice(exerciceId: string, seanceCouranteId: string, base: MuscuDB = db): Promise<SerieRealisee[]> {
  return (await referencesExercice(exerciceId, seanceCouranteId, base)).derniere;
}

/** Séries de référence d'un exercice : la dernière séance et toutes les séances (hors décharge, sauf s'il n'y a que ça). */
export async function referencesExercice(
  exerciceId: string,
  seanceCouranteId: string,
  base: MuscuDB = db,
): Promise<{ derniere: SerieRealisee[]; toutes: SerieRealisee[] }> {
  const series = (await seriesExercice(exerciceId, base)).filter((s) => s.seanceRealiseeId !== seanceCouranteId);
  const seances = new Map((await base.seancesRealisees.bulkGet([...new Set(series.map((s) => s.seanceRealiseeId))])).flatMap((x) => (x ? [[x.id, x] as const] : [])));
  const programmes = new Map((await base.programmes.toArray()).map((p) => [p.id, p]));
  const enDecharge = (s: SerieRealisee) => {
    const seance = seances.get(s.seanceRealiseeId);
    return seance ? infoSemaine(seance.semaine, programmes.get(seance.programmeId)).decharge : false;
  };
  const vraies = series.filter((s) => !enDecharge(s));
  const toutes = vraies.length ? vraies : series;
  const recente = toutes.reduce<SerieRealisee | undefined>((a, s) => (!a || s.horodatage > a.horodatage ? s : a), undefined);
  return { toutes, derniere: toutes.filter((s) => s.seanceRealiseeId === recente?.seanceRealiseeId).sort((a, b) => a.numero - b.numero) };
}

export function seriesExercice(exerciceId: string, base: MuscuDB = db): Promise<SerieRealisee[]> {
  return base.seriesRealisees.where('[exerciceId+horodatage]').between([exerciceId, 0], [exerciceId, Infinity]).toArray();
}

export async function terminerSeance(id: string, base: MuscuDB = db): Promise<void> {
  const seance = await base.seancesRealisees.get(id);
  if (!seance) return;
  await base.seancesRealisees.update(id, { statut: 'terminee', dureeSec: Math.round((Date.now() - seance.debutMs) / 1000) });
}

/** Rouvre une séance terminée par erreur (US07 : corriger une série). */
export async function rouvrirSeance(id: string, base: MuscuDB = db): Promise<void> {
  await base.seancesRealisees.update(id, { statut: 'en_cours' });
}

export async function supprimerSeance(id: string, base: MuscuDB = db): Promise<void> {
  await base.transaction('rw', [base.seancesRealisees, base.seriesRealisees, base.remplacements], async () => {
    await base.seriesRealisees.where('seanceRealiseeId').equals(id).delete();
    const locaux = (await base.remplacements.toArray()).filter((r) => r.seanceRealiseeId === id).map((r) => r.id);
    await base.remplacements.bulkDelete(locaux);
    await base.seancesRealisees.delete(id);
  });
}

export function tonnage(series: SerieRealisee[], exercicesEnSecondes: Set<string>): number {
  return series.reduce((total, s) => (exercicesEnSecondes.has(s.exerciceId) ? total : total + s.charge * s.reps), 0);
}

// ---------- Remplacement d'exercice (US15 à US18) ----------

export async function enregistrerExercice(ex: Exercice, base: MuscuDB = db): Promise<void> {
  if (!(await base.exercices.get(ex.id))) await base.exercices.add(ex);
}

/**
 * Remplace l'exercice d'une ligne. Portée « séance » : cette séance seulement.
 * Portée « programme » : toutes les séances suivantes du programme.
 * Choisir l'exercice prévu annule le remplacement.
 */
export async function remplacer(
  args: { seance: SeanceRealisee; ligne: LigneAvecExercice; exercice: Exercice; portee: 'seance' | 'programme' },
  base: MuscuDB = db,
): Promise<void> {
  const { seance, ligne, exercice, portee } = args;
  await enregistrerExercice(exercice, base);
  const tous = await base.remplacements.toArray();
  const local = tous.filter((r) => r.portee === 'seance' && r.seanceRealiseeId === seance.id && r.ligneId === ligne.id).map((r) => r.id);
  const global = tous.filter((r) => r.portee === 'programme' && r.programmeId === seance.programmeId && r.ligneId === ligne.id).map((r) => r.id);
  // Un remplacement « programme » remplace aussi celui de la séance en cours ; revenir à l'exercice prévu en séance seule ne touche pas au programme.
  await base.remplacements.bulkDelete(portee === 'programme' ? [...local, ...global] : local);
  const programmeRemplace = tous.find((r) => global.includes(r.id));
  const effectifProgramme = portee === 'programme' ? ligne.exerciceBase.id : (programmeRemplace?.exerciceRemplacantId ?? ligne.exerciceBase.id);
  if (exercice.id === effectifProgramme) return;
  await base.remplacements.add({
    id: nouvelId(),
    exerciceOrigineId: ligne.exerciceBase.id,
    exerciceRemplacantId: exercice.id,
    portee,
    programmeId: seance.programmeId,
    seanceRealiseeId: portee === 'seance' ? seance.id : undefined,
    ligneId: ligne.id,
  });
}

// ---------- Historique ----------

export async function historique(base: MuscuDB = db) {
  const [seances, series, exercices] = await Promise.all([base.seancesRealisees.toArray(), base.seriesRealisees.toArray(), base.exercices.toArray()]);
  return {
    seances: new Map(seances.map((s) => [s.id, s])),
    series,
    exercices: new Map(exercices.map((e) => [e.id, e])),
  };
}
