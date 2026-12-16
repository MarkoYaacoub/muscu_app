// Objectifs de la prochaine séance (charge et reps de chaque série), d'après la dernière séance de l'exercice
// et le RIR ressenti. Fonctions pures. Règles reprises du moteur « progression.mjs » du programme :
//  1. Beaucoup plus facile que prévu (RIR ressenti ≥ 2 au-dessus du RIR visé) : charge recalculée avec le max estimé (+10 % au plus).
//  2. Haut de fourchette sur toutes les séries (au RIR visé cette semaine) : + un cran de charge, on repart du bas.
//  3. Dans la fourchette : même charge, une rep de plus par série.
//  4. Nettement sous la fourchette, ou bien plus dur que prévu : charge baissée d'environ 5 %.
//  5. Décharge : charge -10 %, bas de fourchette, RIR 4.
//  Bloc avec série lourde : la série lourde suit ces règles ; les séries allégées sont à -10 % de la lourde.
// Le champ `rpe` des séries vaut 10 − RIR (voir planning.ts).
import { planSerie } from './planning';
import type { BlocCible, SerieRealisee } from './types';

export interface ObjectifSerie {
  numero: number;
  charge: number;
  reps: number;
  lourde?: boolean;
  precedente?: SerieRealisee; // la même série, la dernière fois
}

export interface Objectifs {
  series: ObjectifSerie[];
  raison: string;
  action: 'monter' | 'garder' | 'baisser' | 'decharge' | 'debut-lourde';
}

export interface Contexte {
  /** RIR visé lors de la séance de référence, et cette fois-ci. */
  rirAvant: number;
  rirApres: number;
  /** Plus petit cran de charge (Réglages). */
  pas: number;
  decharge: boolean;
  /** Nombre de séries lourdes faites dans la séance de référence (0 si son bloc n'en avait pas). */
  lourdesAvant: number;
}

const borne = (x: number, bas: number, haut: number) => Math.min(haut, Math.max(bas, x));
const arrondi2 = (x: number) => Math.round(x * 100) / 100;
const auPas = (v: number, pas: number) => (pas > 0 ? arrondi2(Math.round(v / pas) * pas) : v);
const auPasInferieur = (v: number, pas: number) => (pas > 0 ? arrondi2(Math.floor(v / pas + 1e-9) * pas) : v);
const moyenne = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const fmt = (v: number) => (Math.round(v * 10) / 10).toLocaleString('fr-FR');

export const rirDe = (s: Pick<SerieRealisee, 'rpe'>) => borne(10 - s.rpe, 0, 6);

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
  return charge > 0 ? Math.floor(30 * (max / charge - 1) - rir + 1e-9) : 0;
}

/** Les séries « de travail » : celles faites à la charge la plus fréquente (à égalité, la plus lourde). */
function travail(series: SerieRealisee[]): SerieRealisee[] {
  const compte = new Map<number, number>();
  for (const s of series) compte.set(s.charge, (compte.get(s.charge) ?? 0) + 1);
  let meilleure = { charge: 0, n: 0 };
  for (const [charge, n] of compte) if (n > meilleure.n || (n === meilleure.n && charge > meilleure.charge)) meilleure = { charge, n };
  return series.filter((s) => s.charge === meilleure.charge);
}

interface Suggestion {
  action: 'monter' | 'garder' | 'baisser';
  charge: number;
  /** Reps visées, une par série de travail de la dernière fois (même ordre). */
  reps: number[];
  max?: number;
  raison: string;
}

/** Cœur du moteur : la prochaine charge et les reps à partir des séries de travail de la dernière fois. */
export function suggerer(series: SerieRealisee[], repsMin: number, repsMax: number, c: Pick<Contexte, 'rirAvant' | 'rirApres' | 'pas'>): Suggestion | undefined {
  const t = travail(series.filter((s) => s.reps > 0));
  if (t.length === 0) return undefined;
  const charge = t[0]!.charge;
  const ressenti = moyenne(t.map(rirDe));
  const ecart = ressenti - c.rirAvant; // > 0 : plus facile que prévu
  const possibles = t.map((s) => s.reps + (rirDe(s) - c.rirApres)); // reps faisables au RIR visé cette fois
  const minPossible = Math.min(...possibles);
  const meilleure = t.reduce((a, s) => (maxEstime(s.charge, s.reps, rirDe(s)) > maxEstime(a.charge, a.reps, rirDe(a)) ? s : a));
  const max = charge > 0 ? arrondi2(maxEstime(meilleure.charge, meilleure.reps, rirDe(meilleure))) : undefined;
  const milieu = Math.round((repsMin + repsMax) / 2);
  const toutes = (n: number) => t.map(() => n);

  // Au poids du corps : on ne propose pas de lest, une rep de plus jusqu'au haut de fourchette.
  if (charge === 0) {
    if (minPossible >= repsMax) return { action: 'garder', charge: 0, reps: toutes(repsMax), raison: `Haut de fourchette atteint : ajoute un peu de lest ou passe à une variante plus dure` };
    return { action: 'garder', charge: 0, reps: t.map((s) => borne(s.reps + 1, repsMin, repsMax)), raison: 'Au poids du corps : une rep de plus par série' };
  }
  if (ecart >= 2 && max) {
    const bas = charge + c.pas;
    const haut = Math.max(bas, auPas(charge * 1.1, c.pas));
    const nouvelle = borne(auPas(chargePourReps(max, milieu, c.rirApres), c.pas), bas, haut);
    return { action: 'monter', charge: nouvelle, reps: toutes(milieu), max, raison: `Plus facile que prévu (RIR ${fmt(ressenti)} ressenti pour ${c.rirAvant} visé) : charge recalculée avec ton max estimé (${fmt(max)} kg)` };
  }
  if (minPossible >= repsMax) {
    return { action: 'monter', charge: arrondi2(charge + c.pas), reps: toutes(repsMin), max, raison: `Haut de fourchette atteint sur toutes les séries : +${fmt(c.pas)} kg, tu repars à ${repsMin} reps` };
  }
  if (minPossible >= repsMin) {
    return { action: 'garder', charge, reps: t.map((s) => borne(s.reps + 1, repsMin, repsMax)), max, raison: `Dans la fourchette : même charge, une rep de plus par série jusqu’à ${repsMax}` };
  }
  const enDessous = possibles.filter((p) => p < repsMin).length;
  if (ecart <= -2 || (enDessous >= Math.ceil(t.length / 2) && minPossible <= repsMin - 2)) {
    const nouvelle = Math.max(0, Math.min(charge - c.pas, auPasInferieur(charge * 0.95, c.pas)));
    return { action: 'baisser', charge: nouvelle, reps: toutes(repsMin), max, raison: `Trop dur par rapport au RIR visé : charge baissée d’environ 5 %, vise ${repsMin} reps` };
  }
  return { action: 'garder', charge, reps: toutes(repsMin), max, raison: `Un peu sous la fourchette : même charge, vise ${repsMin} reps` };
}

/**
 * Objectif de chaque série de la séance à venir.
 * `precedentes` : les séries de la séance de référence (la dernière hors décharge), dans l'ordre.
 */
export function objectifs(precedentes: SerieRealisee[], cible: BlocCible, c: Contexte): Objectifs | undefined {
  const triees = [...precedentes].filter((s) => s.reps > 0).sort((a, b) => a.numero - b.numero);
  if (triees.length === 0) return undefined;
  const numeros = Array.from({ length: cible.series }, (_, i) => i + 1);
  const deLaSerie = (n: number) => triees[n - 1];

  if (c.decharge) {
    const base = travail(triees.slice(c.lourdesAvant).length ? triees.slice(c.lourdesAvant) : triees)[0]!.charge;
    const charge = base > 0 ? auPas(base * 0.9, c.pas) : 0;
    return {
      action: 'decharge',
      series: numeros.map((numero) => ({ numero, charge, reps: cible.repsMin, precedente: deLaSerie(numero) })),
      raison: 'Semaine de décharge : environ la moitié des séries, charge -10 %, 4 reps en réserve',
    };
  }

  // Bloc avec série lourde en tête, puis séries allégées.
  if (cible.lourde) {
    const L = cible.lourde;
    const facteur = cible.allegement ?? 0.9;
    let lourdeCharge: number;
    let lourdeReps: number;
    let max: number | undefined;
    let raison: string;
    let action: Objectifs['action'];
    const lourdes = c.lourdesAvant > 0 ? triees.slice(0, c.lourdesAvant) : [];
    const s = lourdes.length ? suggerer(lourdes, L.repsMin, L.repsMax, c) : undefined;
    if (s) {
      lourdeCharge = s.charge;
      lourdeReps = s.reps[0] ?? L.repsMin;
      max = s.max;
      raison = `Série lourde : ${s.raison.charAt(0).toLowerCase()}${s.raison.slice(1)}`;
      action = s.action;
    } else {
      // Premier passage en série lourde : charge déduite du max estimé de la dernière séance.
      const ref = suggerer(triees, L.repsMin, L.repsMax, c);
      const milieu = Math.round((L.repsMin + L.repsMax) / 2);
      if (!ref?.max) return undefined;
      max = ref.max;
      lourdeCharge = auPas(chargePourReps(ref.max, milieu, c.rirApres), c.pas);
      lourdeReps = milieu;
      raison = `Début des séries lourdes : ${fmt(lourdeCharge)} kg × ${milieu} à RIR ${c.rirApres}, déduit de ton max estimé (${fmt(ref.max)} kg), puis séries à -${Math.round((1 - facteur) * 100)} %`;
      action = 'debut-lourde';
    }
    const allegee = auPas(lourdeCharge * facteur, c.pas);
    const repsAllegees = max ? borne(repsPossibles(max, allegee, c.rirApres), cible.repsMin, cible.repsMax) : cible.repsMin;
    return {
      action,
      raison,
      series: numeros.map((numero) =>
        planSerie(cible, numero).lourde
          ? { numero, charge: lourdeCharge, reps: lourdeReps, lourde: true, precedente: deLaSerie(numero) }
          : { numero, charge: allegee, reps: repsAllegees, precedente: deLaSerie(numero) },
      ),
    };
  }

  // Bloc classique. Si la dernière fois avait une série lourde, on part des séries allégées.
  const base = c.lourdesAvant > 0 && triees.length > c.lourdesAvant ? triees.slice(c.lourdesAvant) : triees;
  const s = suggerer(base, cible.repsMin, cible.repsMax, c)!;
  const t = travail(base);
  return {
    action: s.action,
    raison: s.raison,
    series: numeros.map((numero) => {
      const p = base[numero - 1];
      const i = p ? t.indexOf(p) : -1;
      const reps = s.action === 'garder' && i >= 0 ? s.reps[i]! : s.action === 'garder' ? Math.min(...s.reps) : s.reps[0]!;
      return { numero, charge: s.charge, reps, precedente: p };
    }),
  };
}
