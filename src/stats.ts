// Calculs de progression, purs et testables.
import type { SeanceRealisee, SerieRealisee } from './types';

/** Charge maximale estimée sur 1 rep (formule d'Epley). */
export function e1rm(charge: number, reps: number): number {
  if (reps <= 0 || charge <= 0) return 0;
  return reps === 1 ? charge : charge * (1 + reps / 30);
}

export interface PointSeance {
  seanceId: string;
  date: string;
  horodatage: number;
  programmeId?: string;
  semaine?: number;
  chargeMax: number;
  repsAChargeMax: number;
  volume: number; // somme charge × reps
  e1rmMax: number;
  repsMax: number;
  repsTotal: number;
  series: SerieRealisee[];
}

/** Regroupe les séries d'un exercice par séance, de la plus ancienne à la plus récente. */
export function parSeance(series: SerieRealisee[], seances: Map<string, SeanceRealisee>): PointSeance[] {
  const groupes = new Map<string, SerieRealisee[]>();
  for (const s of series) {
    const liste = groupes.get(s.seanceRealiseeId) ?? [];
    liste.push(s);
    groupes.set(s.seanceRealiseeId, liste);
  }
  const points: PointSeance[] = [];
  for (const [seanceId, liste] of groupes) {
    liste.sort((a, b) => a.horodatage - b.horodatage);
    const seance = seances.get(seanceId);
    let chargeMax = 0;
    let repsAChargeMax = 0;
    for (const s of liste) {
      if (s.charge > chargeMax || (s.charge === chargeMax && s.reps > repsAChargeMax)) {
        chargeMax = s.charge;
        repsAChargeMax = s.reps;
      }
    }
    points.push({
      seanceId,
      date: seance?.date ?? new Date(liste[0]!.horodatage).toISOString().slice(0, 10),
      horodatage: liste[0]!.horodatage,
      programmeId: seance?.programmeId,
      semaine: seance?.semaine,
      chargeMax,
      repsAChargeMax,
      volume: liste.reduce((t, s) => t + s.charge * s.reps, 0),
      e1rmMax: Math.max(...liste.map((s) => e1rm(s.charge, s.reps))),
      repsMax: Math.max(...liste.map((s) => s.reps)),
      repsTotal: liste.reduce((t, s) => t + s.reps, 0),
      series: liste,
    });
  }
  return points.sort((a, b) => a.horodatage - b.horodatage);
}

export interface PointSemaine {
  semaine: number;
  chargeMax: number | null;
  volume: number | null;
  repsMax: number | null;
  repsTotal: number | null;
}

/** Exercice au poids du corps : aucune charge saisie, on suit alors les répétitions. */
export const auPoidsDuCorps = (points: PointSeance[]) => points.length > 0 && points.every((p) => p.chargeMax === 0);

/** Charge max et volume par semaine d'un programme (null si rien cette semaine-là). */
export function parSemaine(points: PointSeance[], programmeId: string, nbSemaines = 12): PointSemaine[] {
  return Array.from({ length: nbSemaines }, (_, i) => {
    const semaine = i + 1;
    const p = points.filter((x) => x.programmeId === programmeId && x.semaine === semaine);
    if (p.length === 0) return { semaine, chargeMax: null, volume: null, repsMax: null, repsTotal: null };
    return {
      semaine,
      chargeMax: Math.max(...p.map((x) => x.chargeMax)),
      volume: p.reduce((t, x) => t + x.volume, 0),
      repsMax: Math.max(...p.map((x) => x.repsMax)),
      repsTotal: p.reduce((t, x) => t + x.repsTotal, 0),
    };
  });
}

export interface Records {
  charge?: { valeur: number; reps: number; date: string };
  volume?: { valeur: number; date: string };
  e1rm?: { valeur: number; charge: number; reps: number; date: string };
  reps?: { valeur: number; date: string };
  repsSeance?: { valeur: number; date: string };
}

export function records(points: PointSeance[]): Records {
  const r: Records = {};
  for (const p of points) {
    if (!r.charge || p.chargeMax > r.charge.valeur || (p.chargeMax === r.charge.valeur && p.repsAChargeMax > r.charge.reps)) {
      r.charge = { valeur: p.chargeMax, reps: p.repsAChargeMax, date: p.date };
    }
    if (!r.volume || p.volume > r.volume.valeur) r.volume = { valeur: p.volume, date: p.date };
    if (!r.reps || p.repsMax > r.reps.valeur) r.reps = { valeur: p.repsMax, date: p.date };
    if (!r.repsSeance || p.repsTotal > r.repsSeance.valeur) r.repsSeance = { valeur: p.repsTotal, date: p.date };
    for (const s of p.series) {
      const v = e1rm(s.charge, s.reps);
      if (!r.e1rm || v > r.e1rm.valeur) r.e1rm = { valeur: v, charge: s.charge, reps: s.reps, date: p.date };
    }
  }
  return r;
}

export interface Suggestion {
  charge: number;
  reps: number;
  raison: string;
}

/**
 * Double progression : quand toutes les séries de travail ont atteint le haut de la fourchette
 * sans dépasser l'effort visé, on monte la charge d'un cran et on repart du bas.
 */
export function suggestion(dernieres: SerieRealisee[], repsMin: number, repsMax: number, rpeCible: number, pas: number): Suggestion | undefined {
  if (dernieres.length === 0) return undefined;
  const top = Math.max(...dernieres.map((s) => s.charge));
  const travail = dernieres.filter((s) => s.charge === top);
  const repsMini = Math.min(...travail.map((s) => s.reps));
  const rpeMaxi = Math.max(...travail.map((s) => s.rpe));
  if (top > 0 && repsMini >= repsMax && rpeMaxi <= rpeCible + 0.5) {
    return { charge: arrondir(top + pas), reps: repsMin, raison: `Haut de fourchette atteint la dernière fois : +${formatKg(pas)} kg` };
  }
  if (repsMini < repsMin || rpeMaxi >= 10) {
    return { charge: top, reps: repsMin, raison: 'Garde la charge et vise le bas de la fourchette' };
  }
  return { charge: top, reps: Math.min(repsMax, repsMini + 1), raison: 'Même charge, vise une rep de plus' };
}

export interface NouveauRecord {
  exerciceId: string;
  e1rm: number;
  charge: number;
  reps: number;
  ancien: number;
}

/** Records battus pendant une séance, comparés à tout l'historique antérieur. */
export function recordsBattus(seanceSeries: SerieRealisee[], anterieures: SerieRealisee[]): NouveauRecord[] {
  const parExercice = new Map<string, SerieRealisee[]>();
  for (const s of seanceSeries) parExercice.set(s.exerciceId, [...(parExercice.get(s.exerciceId) ?? []), s]);
  const resultats: NouveauRecord[] = [];
  for (const [exerciceId, liste] of parExercice) {
    const avant = anterieures.filter((s) => s.exerciceId === exerciceId);
    if (avant.length === 0) continue;
    const ancien = Math.max(...avant.map((s) => e1rm(s.charge, s.reps)));
    const meilleure = liste.reduce((a, b) => (e1rm(b.charge, b.reps) > e1rm(a.charge, a.reps) ? b : a));
    const valeur = e1rm(meilleure.charge, meilleure.reps);
    if (valeur > ancien + 0.01) resultats.push({ exerciceId, e1rm: valeur, charge: meilleure.charge, reps: meilleure.reps, ancien });
  }
  return resultats;
}

export const arrondir = (v: number) => Math.round(v * 100) / 100;
export const formatKg = (v: number) => (Math.round(v * 10) / 10).toLocaleString('fr-FR');

export interface ObjectifSerie {
  numero: number;
  charge: number;
  reps: number;
  precedente?: SerieRealisee; // la même série, la dernière fois
}

export interface Objectifs {
  series: ObjectifSerie[];
  raison: string;
}

const auPas = (v: number, pas: number) => Math.max(0, Math.round(v / pas) * pas);

/**
 * Objectif de chaque série (double progression), à partir de la dernière séance « normale » de l'exercice.
 * - Toutes les séries au haut de la fourchette, sans dépasser l'effort visé : + un cran de charge, on repart du bas.
 * - Sinon : même charge que la même série la dernière fois, une rep de plus (sauf si elle était à l'échec).
 * - Semaine de décharge : charge -10 %, bas de fourchette.
 */
export function objectifs(
  precedentes: SerieRealisee[],
  cible: { series: number; repsMin: number; repsMax: number },
  rpeCible: number,
  pas: number,
  decharge: boolean,
): Objectifs | undefined {
  if (precedentes.length === 0) return undefined;
  const triees = [...precedentes].sort((a, b) => a.numero - b.numero);
  const top = Math.max(...triees.map((s) => s.charge));
  const travail = triees.filter((s) => s.charge === top);
  const deLaSerie = (n: number) => triees[n - 1] ?? triees.at(-1)!;
  const numeros = Array.from({ length: cible.series }, (_, i) => i + 1);

  if (decharge) {
    const charge = top > 0 ? auPas(top * 0.9, pas) : 0;
    return {
      series: numeros.map((numero) => ({ numero, charge, reps: cible.repsMin, precedente: deLaSerie(numero) })),
      raison: 'Semaine de décharge : charge -10 % et 4 reps en réserve, pour récupérer',
    };
  }
  const fourchetteFaite = travail.every((s) => s.reps >= cible.repsMax) && Math.max(...travail.map((s) => s.rpe)) <= rpeCible + 0.5;
  if (top > 0 && fourchetteFaite && travail.length >= Math.min(cible.series, triees.length)) {
    return {
      series: numeros.map((numero) => ({ numero, charge: arrondir(top + pas), reps: cible.repsMin, precedente: deLaSerie(numero) })),
      raison: `Haut de fourchette atteint partout la dernière fois : +${formatKg(pas)} kg et tu repars à ${cible.repsMin} reps`,
    };
  }
  return {
    series: numeros.map((numero) => {
      const p = deLaSerie(numero);
      const reps = p.rpe >= 10 ? Math.max(cible.repsMin, p.reps) : Math.min(cible.repsMax, Math.max(cible.repsMin, p.reps + 1));
      return { numero, charge: p.charge, reps, precedente: triees[numero - 1] };
    }),
    raison: `Même charge, une rep de plus par série jusqu’à ${cible.repsMax} reps partout`,
  };
}

/** Plateau : le meilleur 1RM estimé des n dernières séances ne dépasse pas celui d'avant. */
export function plateau(points: PointSeance[], n = 3): boolean {
  if (points.length < n + 1) return false;
  const avant = Math.max(...points.slice(0, -n).map((p) => p.e1rmMax));
  const recent = Math.max(...points.slice(-n).map((p) => p.e1rmMax));
  return avant > 0 && recent <= avant;
}
