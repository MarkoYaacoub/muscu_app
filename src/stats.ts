// Calculs de progression, purs et testables.
import { rirDe } from './progression';
import type { SeanceRealisee, SerieRealisee } from './types';

/** Charge maximale estimée sur 1 rep (formule d'Epley), en comptant les reps gardées en réserve. */
export function e1rm(charge: number, reps: number, rir = 0): number {
  if (reps <= 0 || charge <= 0) return 0;
  return reps + rir === 1 ? charge : charge * (1 + (reps + rir) / 30);
}
export const e1rmSerie = (s: SerieRealisee) => e1rm(s.charge, s.reps, rirDe(s));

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
      e1rmMax: Math.max(...liste.map(e1rmSerie)),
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
      const v = e1rmSerie(s);
      if (!r.e1rm || v > r.e1rm.valeur) r.e1rm = { valeur: v, charge: s.charge, reps: s.reps, date: p.date };
    }
  }
  return r;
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
    const ancien = Math.max(...avant.map(e1rmSerie));
    const meilleure = liste.reduce((a, b) => (e1rmSerie(b) > e1rmSerie(a) ? b : a));
    const valeur = e1rmSerie(meilleure);
    if (valeur > ancien + 0.01) resultats.push({ exerciceId, e1rm: valeur, charge: meilleure.charge, reps: meilleure.reps, ancien });
  }
  return resultats;
}

export const arrondir = (v: number) => Math.round(v * 100) / 100;
export const formatKg = (v: number) => (Math.round(v * 10) / 10).toLocaleString('fr-FR');

/** Plateau : le meilleur 1RM estimé des n dernières séances ne dépasse pas celui d'avant. */
export function plateau(points: PointSeance[], n = 3): boolean {
  if (points.length < n + 1) return false;
  const avant = Math.max(...points.slice(0, -n).map((p) => p.e1rmMax));
  const recent = Math.max(...points.slice(-n).map((p) => p.e1rmMax));
  return avant > 0 && recent <= avant;
}
