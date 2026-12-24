// Objectifs de la prochaine séance (charge et reps de chaque série). Fonctions pures.
// Principe : on part toujours de la MEILLEURE perf connue de l'exercice (toutes séances, ou la dernière seulement
// selon les réglages), et on vise un cran au-dessus, au RIR prévu cette semaine.
//  - « Meilleure » = le plus grand max estimé, RIR compris : 24 kg × 8 à RIR 3 vaut mieux que 24 kg × 9 à RIR 1.
//  - Même charge tant que les reps à faire restent dans la fourchette ; au-dessus on monte la charge, en dessous on la baisse.
//  - Toutes les séries ont le même objectif.
//  - Décharge : charge -10 % au moins, bas de fourchette, RIR 4.
//  - Bloc avec série lourde : la série lourde suit ces règles ; les séries allégées sont à -10 % de la lourde.
// Le champ `rpe` des séries vaut 10 − RIR (voir planning.ts).
import { planSerie } from './planning';
import type { BlocCible, SerieRealisee } from './types';

export interface ObjectifSerie {
  numero: number;
  charge: number;
  reps: number;
  lourde?: boolean;
}

export interface Objectifs {
  series: ObjectifSerie[];
  /** RIR auquel l'objectif est à faire. */
  rir: number;
  /** La perf qui sert de base au calcul. */
  meilleure: SerieRealisee;
  raison: string;
  action: 'monter' | 'garder' | 'baisser' | 'decharge' | 'debut-lourde';
}

export interface Contexte {
  /** RIR visé cette semaine. */
  rir: number;
  /** Plus petit cran de charge (Réglages). */
  pas: number;
  decharge: boolean;
}

const borne = (x: number, bas: number, haut: number) => Math.min(haut, Math.max(bas, x));
const arrondi2 = (x: number) => Math.round(x * 100) / 100;
const auPas = (v: number, pas: number) => (pas > 0 ? arrondi2(Math.round(v / pas) * pas) : v);
const auPasInferieur = (v: number, pas: number) => (pas > 0 ? arrondi2(Math.floor(v / pas + 1e-9) * pas) : v);
const fmt = (v: number) => (Math.round(v * 10) / 10).toLocaleString('fr-FR');

export const rirDe = (s: Pick<SerieRealisee, 'rpe'>) => borne(10 - (s.rpe ?? 10), 0, 6);

/** Max estimé (Epley) avec les reps en réserve : charge × (1 + (reps + RIR) / 30), fiable jusqu'à ~12 reps. */
export function maxEstime(charge: number, reps: number, rir = 0): number {
  return charge * (1 + borne(reps + rir, 1, 12) / 30);
}

/** Charge qui permet `reps` répétitions en laissant `rir` en réserve, pour un max estimé donné. */
export function chargePourReps(max: number, reps: number, rir = 0): number {
  return max / (1 + (reps + rir) / 30);
}

/** Répétitions possibles à une charge, en laissant `rir` en réserve. */
export function repsPossibles(max: number, charge: number, rir = 0): number {
  return charge > 0 ? Math.floor(30 * (max / charge - 1) - rir + 1e-6) : 0;
}

/** Valeur d'une série, RIR compris, pour comparer deux perfs : max estimé, ou reps possibles au poids du corps. */
export function valeurPerf(charge: number, reps: number, rir: number): number {
  return charge > 0 ? charge * (1 + (reps + rir) / 30) : reps + rir;
}

/** La meilleure perf parmi des séries (à égalité : le plus de reps faites, puis la plus récente). Une série lestée passe avant le poids du corps. */
export function meilleurePerf(series: SerieRealisee[]): SerieRealisee | undefined {
  const lestees = series.filter((s) => s.reps > 0 && s.charge > 0);
  const candidates = lestees.length ? lestees : series.filter((s) => s.reps > 0);
  const v = (s: SerieRealisee) => valeurPerf(s.charge, s.reps, rirDe(s));
  return candidates.reduce<SerieRealisee | undefined>((a, s) => {
    if (!a) return s;
    const ecart = v(s) - v(a);
    if (Math.abs(ecart) > 1e-6) return ecart > 0 ? s : a;
    return s.reps !== a.reps ? (s.reps > a.reps ? s : a) : s.horodatage > a.horodatage ? s : a;
  }, undefined);
}

interface Visee {
  action: 'monter' | 'garder' | 'baisser';
  charge: number;
  reps: number;
}

/** Charge et reps qui battent la perf d'une série, dans la fourchette et au RIR visé. */
export function battre(m: SerieRealisee, repsMin: number, repsMax: number, c: Pick<Contexte, 'rir' | 'pas'>): Visee {
  // Reps à faire pour dépasser (strictement) la meilleure perf à cette charge.
  const valeur = valeurPerf(m.charge, m.reps, rirDe(m));
  if (m.charge === 0) return { action: 'garder', charge: 0, reps: borne(valeur - c.rir + 1, repsMin, repsMax) };
  const repsPourBattre = (charge: number) => repsPossibles(valeur, charge, c.rir) + 1;
  let charge = m.charge;
  if (c.pas > 0 && repsPourBattre(charge) > repsMax) {
    const plafond = Math.max(charge + c.pas, auPas(charge * 1.1, c.pas)); // +10 % au plus d'un coup
    while (repsPourBattre(charge) > repsMax && charge + c.pas <= plafond + 1e-9) charge = arrondi2(charge + c.pas);
  } else if (c.pas > 0) {
    while (repsPourBattre(charge) < repsMin && charge - c.pas > 0) charge = arrondi2(charge - c.pas);
  }
  return {
    action: charge > m.charge ? 'monter' : charge < m.charge ? 'baisser' : 'garder',
    charge,
    reps: borne(repsPourBattre(charge), repsMin, repsMax),
  };
}

const jour = (ms: number) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

/** Objectif de chaque série de la séance à venir, d'après les séries de référence (toutes les séances, ou la dernière). */
export function objectifs(reference: SerieRealisee[], cible: BlocCible, c: Contexte): Objectifs | undefined {
  const m = meilleurePerf(reference);
  if (!m) return undefined;
  const numeros = Array.from({ length: cible.series }, (_, i) => i + 1);
  const texte = (s: SerieRealisee) => `Meilleure perf : ${s.charge > 0 ? `${fmt(s.charge)} kg × ${s.reps}` : `${s.reps} reps`} à RIR ${fmt(rirDe(s))} (${jour(s.horodatage)})`;
  const max = maxEstime(m.charge, m.reps, rirDe(m));

  if (c.decharge) {
    const charge = m.charge > 0 ? auPasInferieur(Math.min(m.charge * 0.9, chargePourReps(max, cible.repsMin, c.rir)), c.pas) : 0;
    return {
      action: 'decharge',
      rir: c.rir,
      meilleure: m,
      series: numeros.map((numero) => ({ numero, charge, reps: cible.repsMin })),
      raison: `${texte(m)}. Semaine de décharge : moins de séries, charge allégée, ${c.rir} reps en réserve`,
    };
  }

  // Bloc avec série lourde en tête, puis séries allégées.
  if (cible.lourde && m.charge > 0) {
    const L = cible.lourde;
    const facteur = cible.allegement ?? 0.9;
    // Deux façons de fixer la série lourde : battre la meilleure série lourde déjà faite, ou la déduire du max estimé. On garde la plus haute.
    const milieu = Math.round((L.repsMin + L.repsMax) / 2);
    const deduite = { charge: auPas(chargePourReps(max, milieu, c.rir), c.pas), reps: milieu };
    const lourdeFaite = meilleurePerf(reference.filter((s) => s.charge > 0 && s.reps <= L.repsMax));
    const battue = lourdeFaite && battre(lourdeFaite, L.repsMin, L.repsMax, c);
    const v = (x: { charge: number; reps: number }) => valeurPerf(x.charge, x.reps, c.rir);
    const depuisLourde = !!battue && v(battue) >= v(deduite);
    const lourde = depuisLourde ? battue : deduite;
    const base = depuisLourde ? lourdeFaite! : m;
    const allegee = auPas(lourde.charge * facteur, c.pas);
    const repsAllegees = borne(repsPossibles(max, allegee, c.rir), cible.repsMin, cible.repsMax);
    return {
      action: depuisLourde ? battue.action : 'debut-lourde',
      rir: c.rir,
      meilleure: base,
      raison: `${texte(base)}. ${depuisLourde ? 'Série lourde : un cran au-dessus' : 'Série lourde déduite de ton max estimé'}, puis séries à -${Math.round((1 - facteur) * 100)} %`,
      series: numeros.map((numero) =>
        planSerie(cible, numero).lourde
          ? { numero, charge: lourde.charge, reps: lourde.reps, lourde: true }
          : { numero, charge: allegee, reps: repsAllegees },
      ),
    };
  }

  const o = battre(m, cible.repsMin, cible.repsMax, c);
  const equivalent = m.reps + rirDe(m) - c.rir; // la même perf, ramenée au RIR visé aujourd'hui
  const suite =
    m.charge === 0 && equivalent >= cible.repsMax
      ? 'Haut de la fourchette atteint : ajoute un peu de lest ou prends une variante plus dure'
      : o.action === 'monter'
        ? `Haut de la fourchette atteint : tu montes à ${fmt(o.charge)} kg`
        : o.action === 'baisser'
          ? `Charge ajustée pour tenir ${cible.repsMin}-${cible.repsMax} reps à RIR ${fmt(c.rir)}`
          : equivalent === m.reps || o.reps !== equivalent + 1
            ? `Vise ${o.reps} reps à RIR ${fmt(c.rir)}`
            : `À RIR ${fmt(c.rir)}, elle vaut ${equivalent} reps : vise ${o.reps}`;
  return { action: o.action, rir: c.rir, meilleure: m, raison: `${texte(m)}. ${suite}`, series: numeros.map((numero) => ({ numero, charge: o.charge, reps: o.reps })) };
}
