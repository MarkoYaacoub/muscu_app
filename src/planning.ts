// Planning des 12 semaines (3 blocs de 4 semaines, décharge en S4, S8 et S12). Fonctions pures.
import type { BlocCible, LigneModele, Programme, SemainePlan } from './types';

export const NB_SEMAINES = 12;

type AvecPlanning = Pick<Programme, 'planning' | 'nbSemaines'> | undefined;

export interface InfoSemaine {
  semaine: number;
  bloc: number;
  nomBloc: string;
  decharge: boolean;
  rirComposes: string;
  rirIso: string;
  objectif: string;
}

const NOMS_BLOCS = ['Fondations', 'Volume', 'Intensification'] as const;

// [RIR composés, RIR isolations, objectif]
const SEMAINES: [string, string, string][] = [
  ['3', '2', 'Caler les charges (RIR 3) et la technique'],
  ['2', '1-2', '+2,5 kg ou +1-2 reps par rapport à S1'],
  ['1-2', '0-1 (dernière série)', 'Semaine la plus dure du bloc : vise le haut des fourchettes'],
  ['4', '4', 'Charges -10 %, garde la technique, épaule au calme'],
  ['3', '2', 'Nouvelles séries sur dos, latérales, squat, leg extension, mollets, soulevé roumain'],
  ['2', '1-2', 'Monte les charges dès que le haut de fourchette est atteint'],
  ['1-2', '0-1 (dernière série)', 'Pic de volume du programme'],
  ['4', '4', 'Charges -10 %, récupère avant l’intensification'],
  ['3', '2', 'Composés en reps plus basses, charges plus lourdes'],
  ['2', '1-2', 'Ajoute les partielles étirées sur les isolations'],
  ['1-2', '0-1 + techniques', 'Myo-reps (leg extension) et drop sets (latérales, curls)'],
  ['4', '4', 'Bilan : photos, tour de taille, poids moyen'],
];

/** La semaine n du programme : son planning s'il en a un (programme importé), sinon le planning par défaut. */
export function infoSemaine(semaine: number, programme?: AvecPlanning): InfoSemaine {
  const plan = programme?.planning;
  if (plan && plan.length > 0) {
    const s = Math.min(plan.length, Math.max(1, Math.round(semaine)));
    return { semaine: s, ...plan[s - 1]! };
  }
  const s = Math.min(NB_SEMAINES, Math.max(1, Math.round(semaine)));
  const bloc = Math.floor((s - 1) / 4);
  const [rirComposes, rirIso, objectif] = SEMAINES[s - 1]!;
  return { semaine: s, bloc, nomBloc: NOMS_BLOCS[bloc]!, decharge: s % 4 === 0, rirComposes, rirIso, objectif };
}

/** Planning de repli quand un fichier importé n'en donne pas : 4 semaines par bloc, la 4e en décharge. */
export function planningParDefaut(nbBlocs: number): SemainePlan[] {
  const rir: [string, string, string][] = [['3', '2', 'Caler les charges et la technique'], ['2', '1-2', '+1 rep ou un cran de charge'], ['1-2', '0-1 (dernière série)', 'Vise le haut des fourchettes'], ['4', '4', 'Décharge : moitié des séries, charges -10 %']];
  return Array.from({ length: Math.max(1, nbBlocs) * 4 }, (_, i) => {
    const bloc = Math.floor(i / 4);
    const [rirComposes, rirIso, objectif] = rir[i % 4]!;
    return { bloc, nomBloc: `Bloc ${bloc + 1}`, decharge: i % 4 === 3, rirComposes, rirIso, objectif };
  });
}

/** Libellés courts des blocs : « S1-4 Fondations ». */
export function resumeBlocs(programme: AvecPlanning, nbSemaines: number): { semaines: string; nom: string }[] {
  const res: { bloc: number; de: number; a: number; nom: string }[] = [];
  for (let s = 1; s <= nbSemaines; s++) {
    const info = infoSemaine(s, programme);
    const dernier = res.at(-1);
    if (dernier && dernier.bloc === info.bloc) dernier.a = s;
    else res.push({ bloc: info.bloc, de: s, a: s, nom: info.nomBloc });
  }
  return res.map((r) => ({ semaines: r.de === r.a ? `S${r.de}` : `S${r.de}-${r.a}`, nom: r.nom }));
}

/** Séries et reps à viser : la décharge garde environ la moitié des séries. */
export function cible(ligne: LigneModele, info: InfoSemaine): BlocCible {
  const base = ligne.blocs[Math.min(info.bloc, ligne.blocs.length - 1)]!;
  if (!info.decharge) return base;
  // Décharge : environ la moitié des séries, sans série lourde.
  return { series: Math.max(1, Math.round(base.series / 2)), repsMin: base.repsMin, repsMax: base.repsMax };
}

export function libelleCible(ligne: LigneModele, info: InfoSemaine): string {
  return texteBloc(cible(ligne, info), ligne);
}

const fourchette = (a: number, b: number) => (a === b ? `${a}` : `${a}-${b}`);

/** Texte d'un bloc, tel qu'on l'écrit dans le tableur : « 3×8-12 par jambe », « 1×3-5 + 3×6-8 (-10 %) », « 15 min ». */
export function texteBloc(c: BlocCible, ligne: Pick<LigneModele, 'unite' | 'cote'>, court = false): string {
  if (ligne.unite === 'cardio') return c.series > 1 ? `${c.series}×${fourchette(c.repsMin, c.repsMax)} min` : `${fourchette(c.repsMin, c.repsMax)} min`;
  const unite = ligne.unite === 'secondes' ? ' s' : '';
  const cote = ligne.cote ? ` ${ligne.cote}` : '';
  if (c.lourde) {
    const allegees = Math.max(0, c.series - c.lourde.series);
    const pct = Math.round((1 - (c.allegement ?? 0.9)) * 100);
    return `${c.lourde.series}×${fourchette(c.lourde.repsMin, c.lourde.repsMax)} + ${allegees}×${fourchette(c.repsMin, c.repsMax)}${unite}${cote}${court ? '' : ` (-${pct} %)`}`;
  }
  return `${c.series}×${fourchette(c.repsMin, c.repsMax)}${unite}${cote}`;
}

/** Ce qu'on vise sur la série n : série lourde ou série de travail. */
export function planSerie(c: BlocCible, numero: number): { lourde: boolean; repsMin: number; repsMax: number } {
  if (c.lourde && numero <= c.lourde.series) return { lourde: true, repsMin: c.lourde.repsMin, repsMax: c.lourde.repsMax };
  return { lourde: false, repsMin: c.repsMin, repsMax: c.repsMax };
}

const POLYARTICULAIRES = /(developpe|squat|presse|souleve|rowing|tirage|traction|dips|pompe|hip thrust|fente|hack|good morning|pull[- ]?up|chin[- ]?up|bench|deadlift|row\b|military|overhead press|leg press)/;

/** Polyarticulaire ou isolation : donné par le programme, sinon deviné d'après le nom. */
export function typeLigne(ligne: Pick<LigneModele, 'type'>, nomExercice: string): 'compose' | 'isolation' {
  if (ligne.type) return ligne.type;
  const nom = nomExercice.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return POLYARTICULAIRES.test(nom) ? 'compose' : 'isolation';
}

/** RIR visé, en texte court (« 1-2 »), pour un polyarticulaire ou une isolation. */
export function rirTexte(info: InfoSemaine, type: 'compose' | 'isolation'): string {
  const t = type === 'isolation' ? info.rirIso : info.rirComposes;
  return /^\s*\d+(?:\s*[-–]\s*\d+)?/.exec(t)?.[0].replace(/\s+/g, '') ?? t;
}

/** RIR visé en chiffre : le haut de la fourchette (« 1-2 » → 2), 4 en décharge. */
export function rirVise(info: InfoSemaine, type: 'compose' | 'isolation'): number {
  if (info.decharge) return 4;
  const m = /^\s*(\d+)(?:\s*[-–]\s*(\d+))?/.exec(type === 'isolation' ? info.rirIso : info.rirComposes);
  if (!m) return type === 'isolation' ? 2 : 3;
  return Math.max(Number(m[1]), Number(m[2] ?? m[1]));
}

/**
 * L'app ne parle qu'en RIR (reps en réserve : 0 = échec). La base garde l'équivalent
 * RPE (10 − RIR) dans le champ `rpe`, pour rester compatible avec les séances et
 * sauvegardes déjà enregistrées et avec la logique de progression.
 */
export const rirDeRpe = (rpe: number): number => 10 - rpe;
export const rpeDeRir = (rir: number): number => 10 - rir;

/** RPE conseillé par défaut : 10 moins le RIR de la semaine (premier chiffre). */
export function rpeParDefaut(info: InfoSemaine): number {
  const rir = Number.parseInt(info.rirComposes, 10);
  return Number.isFinite(rir) ? 10 - rir : 8;
}

export function dateIso(d: Date): string {
  const mois = String(d.getMonth() + 1).padStart(2, '0');
  const jour = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mois}-${jour}`;
}

export function lundiDe(d: Date): string {
  const lundi = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return dateIso(lundi);
}

/** Numéro de semaine du programme (1 à 12) pour une date donnée. */
export function semaineCourante(dateDebut: string, aujourdhui: Date, nbSemaines = NB_SEMAINES): number {
  const [a, m, j] = dateDebut.split('-').map(Number) as [number, number, number];
  const debut = Date.UTC(a, m - 1, j);
  const jour = Date.UTC(aujourdhui.getFullYear(), aujourdhui.getMonth(), aujourdhui.getDate());
  const semaine = Math.floor((jour - debut) / (7 * 86_400_000)) + 1;
  return Math.min(nbSemaines, Math.max(1, semaine));
}

/**
 * L'exercice à ouvrir après celui-ci : le partenaire de superset, sinon le prochain pas terminé.
 * 'debut' : dans l'ordre de la séance depuis le début (on revient sur ceux qu'on a sautés).
 * 'avant' : à partir de l'exercice en cours, puis en reprenant au début.
 */
export function exerciceSuivant<L extends { id: string; superset?: string }>(lignes: L[], courante: L, aFaire: (l: L) => boolean, sens: 'debut' | 'avant'): L | undefined {
  const i = lignes.findIndex((l) => l.id === courante.id);
  const enAvant = [...lignes.slice(i + 1), ...lignes.slice(0, i)].filter(aFaire);
  const partenaire = courante.superset ? enAvant.find((l) => l.superset === courante.superset) : undefined;
  return partenaire ?? (sens === 'avant' ? enAvant[0] : lignes.find((l) => l.id !== courante.id && aFaire(l)));
}
