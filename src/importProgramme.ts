// Lecture d'un programme Excel (fonctions pures, testables).
// Format attendu, celui du tableur du programme : un onglet par séance avec une ligne d'en-tête
// « Exercice | Bloc 1 … | Repos | Consignes » (+ « Muscle » et « Superset » facultatifs),
// et un onglet « Planning » facultatif : « Semaine | Bloc | Type | RIR composés | RIR isolations | … | Objectif ».
import type { EntreeCatalogue } from './catalogue';
import { planningParDefaut } from './planning';
import type { BlocCible, Exercice, SemainePlan } from './types';

export type Cellule = string | number | boolean | Date | null | undefined;
export interface Feuille {
  sheet: string;
  data: Cellule[][];
}

export interface LigneImportee {
  nom: string;
  detail?: string; // ce qui suivait le nom dans le fichier (« banc à 70-80°, prise neutre »)
  muscle?: string;
  blocs: BlocCible[];
  unite: 'reps' | 'secondes' | 'cardio';
  cote?: string;
  options?: string[];
  reposSec: number;
  reposLabel: string;
  consigne: string;
  superset?: string;
}
export interface SeanceImportee {
  nom: string;
  lignes: LigneImportee[];
}
export interface ProgrammeImporte {
  nom: string;
  planning: SemainePlan[];
  planningFourni: boolean;
  seances: SeanceImportee[];
  avertissements: string[];
}

export const norm = (t: unknown) =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
const texte = (c: Cellule) => (c === null || c === undefined ? '' : c instanceof Date ? c.toISOString().slice(0, 10) : String(c).trim());
const majuscule = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t);

export function slug(t: string): string {
  return norm(t).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** « 3×8-12 », « 3x10 », « 4 x 8 à 12 », « 3×30-45 s », « 3×8-12 par jambe » ; cardio : « 15 min », « 25-30 min », « 6×1 min ». */
export function lireBloc(c: Cellule): { bloc: BlocCible; secondes: boolean; cote?: string; minutes?: boolean } | undefined {
  const t = texte(c).replace(/,/g, '.');
  const duree = /^(?:(\d+)\s*[×xX*]\s*)?(\d+)(?:\s*(?:-|–|à|a)\s*(\d+))?\s*(?:min|mn|minutes?|′|')(?:\b|$)/i.exec(t);
  if (duree) {
    const a = Number(duree[2]);
    const b = duree[3] ? Number(duree[3]) : a;
    return { bloc: { series: duree[1] ? Number(duree[1]) : 1, repsMin: Math.min(a, b), repsMax: Math.max(a, b) }, secondes: false, minutes: true };
  }
  // Série lourde puis séries allégées : « 1×3-5 + 3×6-8 (-10 %) »
  const lourd = /(\d+)\s*[×xX*]\s*(\d+)(?:\s*(?:-|–|à|a)\s*(\d+))?\s*\+\s*(\d+)\s*[×xX*]\s*(\d+)(?:\s*(?:-|–|à|a)\s*(\d+))?/.exec(t);
  if (lourd) {
    const [l1, l2, l3, n, a, b] = [1, 2, 3, 4, 5, 6].map((i) => (lourd[i] ? Number(lourd[i]) : undefined));
    const apres = t.slice(lourd.index + lourd[0].length);
    const pct = /[-−–]\s*(\d+(?:\.\d+)?)\s*%/.exec(apres);
    if (l1! >= 1 && n! >= 1 && l2! >= 1 && a! >= 1) {
      return {
        bloc: {
          series: l1! + n!,
          repsMin: Math.min(a!, b ?? a!),
          repsMax: Math.max(a!, b ?? a!),
          lourde: { series: l1!, repsMin: Math.min(l2!, l3 ?? l2!), repsMax: Math.max(l2!, l3 ?? l2!) },
          allegement: pct ? Math.round((1 - Number(pct[1]) / 100) * 100) / 100 : 0.9,
        },
        secondes: false,
        cote: /par (jambe|bras|côté|cote)/i.exec(apres)?.[0]?.replace(/cote$/i, 'côté'),
      };
    }
  }
  const m = /(\d+)\s*[×xX*]\s*(\d+)(?:\s*(?:-|–|à|a)\s*(\d+))?/.exec(t);
  if (!m) return undefined;
  const series = Number(m[1]);
  const a = Number(m[2]);
  const b = m[3] ? Number(m[3]) : a;
  const apres = t.slice(m.index + m[0].length);
  if (series < 1 || a < 1) return undefined;
  return {
    bloc: { series, repsMin: Math.min(a, b), repsMax: Math.max(a, b) },
    secondes: /^\s*(s|sec|secondes?)\b/i.test(apres),
    cote: /par (jambe|bras|côté|cote)/i.exec(apres)?.[0]?.replace(/cote$/i, 'côté'),
  };
}

export function libelleRepos(sec: number): string {
  if (sec < 60) return `${sec} s`;
  const min = sec / 60;
  return `${Number.isInteger(min) ? min : min.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} min`;
}

/** « 2-3 min », « 1,5 min », « 90 s », 90, 2 (minutes). Moyenne d'une fourchette, arrondie à 5 s. */
export function lireRepos(c: Cellule, defautSec = 90): { sec: number; label: string } {
  const t = texte(c);
  const nombres = (t.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(',', '.')));
  if (nombres.length === 0) return { sec: defautSec, label: libelleRepos(defautSec) };
  const moyenne = nombres.reduce((x, y) => x + y, 0) / nombres.length;
  const minutes = /min/i.test(t) || (!/\bs\b|sec/i.test(t) && moyenne <= 10);
  const sec = Math.max(15, Math.round((minutes ? moyenne * 60 : moyenne) / 5) * 5);
  const label = t && t.length <= 14 && !/^\d+([.,]\d+)?$/.test(t) ? t.replace(/\s+entre.*$/i, '') : libelleRepos(sec);
  return { sec, label };
}

/** « Curl marteau à la corde (poulie basse) ou aux haltères » → « Curl marteau à la corde » + « Poulie basse ou aux haltères ». */
export function separerNom(nom: string): { nom: string; detail?: string } {
  const t = nom.replace(/\s+/g, ' ').trim();
  const i = t.search(/\s\(|,\s/);
  if (i < 6) return { nom: t };
  const detail = t
    .slice(i)
    .replace(/[()]/g, '')
    .replace(/^[\s,]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return { nom: t.slice(0, i).trim(), detail: detail ? majuscule(detail) : undefined };
}

// Mots entiers : « velo » ne doit pas trouver « dé-velo-ppé ».
const CARDIO = /\b(cardio|marche|velo|elliptique|rameur|course|tapis|zone 2|hiit|intervalles?|corde a sauter|stepper|natation|bike|run)\b/;

const REGLES_MUSCLE: [RegExp, string][] = [
  [CARDIO, 'Cardio'],
  [/pallof|oblique|russian twist|rotation du buste/, 'Abdos'],
  [/leg curl|ischio|roumain|good morning|jambes tendues/, 'Ischios'],
  [/mollet/, 'Mollets'],
  [/hip thrust|fessier|pont fessier|abduct/, 'Fessiers'],
  [/squat|presse|fente|leg extension|hack|step-?up/, 'Quadriceps'],
  [/haussement|shrug|trapeze/, 'Trapèzes'],
  [/face pull|oiseau|elevation|\blaterales?\b|developpe (epaule|militaire|arnold)|deltoide/, 'Épaules'],
  [/triceps|pushdown|barre au front|dips|kickback|skull|extension/, 'Triceps'],
  [/curl/, 'Biceps'],
  [/rowing|tirage|traction|pull-? ?over|dorsal|souleve de terre/, 'Dos'],
  [/developpe|ecarte|pec|pompe|butterfly/, 'Pecs'],
  [/abdo|crunch|gainage|planche|releve de jambes|ab wheel/, 'Abdos'],
  [/poignet|avant-bras/, 'Avant-bras'],
];

export function devinerMuscle(nom: string): string | undefined {
  const t = norm(nom);
  return REGLES_MUSCLE.find(([r]) => r.test(t))?.[1];
}

export const MUSCLES_CONNUS = ['Pecs', 'Dos', 'Épaules', 'Biceps', 'Triceps', 'Avant-bras', 'Abdos', 'Quadriceps', 'Ischios', 'Fessiers', 'Mollets', 'Trapèzes', 'Lombaires', 'Adducteurs', 'Cardio'];
const muscleDe = (c: Cellule) => {
  const t = norm(c);
  return t ? MUSCLES_CONNUS.find((m) => norm(m) === t || norm(m).startsWith(t) || t.startsWith(norm(m))) : undefined;
};

function ligneEntete(f: Feuille, premier: string): number {
  for (let i = 0; i < Math.min(8, f.data.length); i++) if (norm(f.data[i]?.[0]).startsWith(premier)) return i;
  return -1;
}

function lirePlanning(f: Feuille): SemainePlan[] | undefined {
  const h = ligneEntete(f, 'semaine');
  if (h < 0) return undefined;
  const entete = (f.data[h] ?? []).map(norm);
  const col = (test: (t: string) => boolean) => entete.findIndex(test);
  const cBloc = col((t) => t.startsWith('bloc'));
  const cType = col((t) => t.startsWith('type'));
  const cRirC = col((t) => t.includes('rir') && t.includes('compos'));
  const cRirI = col((t) => t.includes('rir') && t.includes('iso'));
  const cObj = col((t) => t.startsWith('objectif'));
  const plan: SemainePlan[] = [];
  let blocPrecedent = 0;
  for (const ligne of f.data.slice(h + 1)) {
    const s = texte(ligne[0]);
    if (!/\d/.test(s)) continue;
    const blocTexte = cBloc >= 0 ? texte(ligne[cBloc]) : '';
    const m = /(\d+)/.exec(blocTexte);
    const bloc = m ? Number(m[1]) - 1 : blocPrecedent;
    blocPrecedent = bloc;
    const nomBloc = blocTexte.split(/\s[—–-]\s/).slice(1).join(' - ').trim() || `Bloc ${bloc + 1}`;
    const decharge = /decharge|deload/.test(norm(cType >= 0 ? ligne[cType] : '')) || /dech/.test(norm(s));
    plan.push({
      bloc,
      nomBloc,
      decharge,
      rirComposes: (cRirC >= 0 ? texte(ligne[cRirC]) : '') || (decharge ? '4' : '2'),
      rirIso: (cRirI >= 0 ? texte(ligne[cRirI]) : '') || (decharge ? '4' : '1-2'),
      objectif: (cObj >= 0 ? texte(ligne[cObj]) : '') || (decharge ? 'Décharge : moitié des séries, charges -10 %' : ''),
    });
  }
  return plan.length > 0 ? plan : undefined;
}

function nomSeance(f: Feuille): string {
  const sansNumero = f.sheet.replace(/^(s|seance|séance|j|jour|day)\s*\d+\s*[-—:·.]?\s*/i, '').trim();
  if (sansNumero) return sansNumero;
  const titre = texte(f.data[0]?.[0]);
  return titre.split(/\s[—–-]\s/)[1]?.split('·')[0]?.trim() || f.sheet;
}

function lireSeance(f: Feuille, avertissements: string[]): SeanceImportee | undefined {
  const h = ligneEntete(f, 'exercice');
  if (h < 0) return undefined;
  const entete = (f.data[h] ?? []).map(norm);
  const blocs = entete.flatMap((t, i) => (i > 0 && (t.startsWith('bloc') || /^series|^sets|^schema|^series ?x ?reps/.test(t)) ? [i] : []));
  const col = (test: (t: string) => boolean) => entete.findIndex((t, i) => i > 0 && test(t));
  const cRepos = col((t) => t.startsWith('repos') || t.startsWith('recup'));
  const cConsigne = col((t) => t.includes('consigne') || t.startsWith('note') || t.includes('commentaire'));
  const cMuscle = col((t) => t.startsWith('muscle'));
  const cSuperset = col((t) => t.includes('superset') || t.includes('biset'));
  if (blocs.length === 0) {
    avertissements.push(`Onglet « ${f.sheet} » ignoré : pas de colonne « Bloc » ou « Séries » à côté de « Exercice ».`);
    return undefined;
  }
  const lignes: LigneImportee[] = [];
  for (const row of f.data.slice(h + 1)) {
    const brut = texte(row[0]);
    if (!brut) continue;
    const lus = blocs.map((i) => lireBloc(row[i]));
    const premier = lus.find((x) => x);
    if (!premier) {
      avertissements.push(`« ${brut} » (${f.sheet}) ignoré : séries × reps illisibles.`);
      continue;
    }
    // Un bloc vide reprend le précédent (ou le suivant pour le premier).
    let dernier = premier;
    const parBloc = lus.map((x) => (dernier = x ?? dernier));
    const cardio = parBloc.some((x) => x.minutes) || (CARDIO.test(norm(brut)) && !parBloc.some((x) => x.bloc.repsMax > 60));
    // « Cardio facile : marche inclinée, vélo ou elliptique » → nom « Cardio facile », appareils au choix.
    const [avant, apres] = brut.split(/\s*:\s*/, 2);
    const options = cardio && apres ? apres.split(/,\s*|\s+ou\s+/).map((o) => majuscule(o.replace(/[()]/g, '').trim())).filter(Boolean) : undefined;
    const { nom, detail } = cardio && apres ? { nom: avant!, detail: undefined } : separerNom(brut);
    const repos = cardio ? { sec: 0, label: '—' } : lireRepos(cRepos >= 0 ? row[cRepos] : undefined);
    const supersetCol = cSuperset >= 0 ? texte(row[cSuperset]).toUpperCase().slice(0, 2) : '';
    lignes.push({
      nom,
      detail,
      muscle: cardio ? 'Cardio' : ((cMuscle >= 0 ? muscleDe(row[cMuscle]) : undefined) ?? devinerMuscle(nom) ?? devinerMuscle(brut)),
      blocs: parBloc.map((x) => x.bloc),
      unite: cardio ? 'cardio' : parBloc.some((x) => x.secondes) ? 'secondes' : 'reps',
      cote: premier.cote,
      options,
      reposSec: repos.sec,
      reposLabel: repos.label,
      consigne: cConsigne >= 0 ? texte(row[cConsigne]) : '',
      superset: supersetCol || undefined,
    });
  }
  // Pas de colonne Superset : une ligne qui dit « superset avec … » s'enchaîne avec sa voisine
  // (celle dont le nom ressemble le plus au texte après « avec », sinon la suivante).
  if (cSuperset < 0) {
    let lettre = 0;
    lignes.forEach((a, i) => {
      if (a.superset) return;
      const m = /(?:superset|biset)(?:\s+avec)?\s+(.*)/.exec(norm(a.consigne));
      if (!m) return;
      const cible = jetons(m[1]!.split(/[.;]/)[0]!);
      const voisines = [lignes[i + 1], lignes[i - 1]].filter((x): x is LigneImportee => !!x && !x.superset);
      if (voisines.length === 0) return;
      const score = (l: LigneImportee) => [...jetons(l.nom)].filter((t) => cible.has(t)).length;
      const partenaire = [...voisines].sort((x, y) => score(y) - score(x))[0]!;
      a.superset = partenaire.superset = String.fromCharCode(65 + lettre++);
    });
  }
  if (lignes.length === 0) {
    avertissements.push(`Onglet « ${f.sheet} » ignoré : aucun exercice lisible.`);
    return undefined;
  }
  return { nom: nomSeance(f), lignes };
}

/** Lit un classeur entier. Lève une erreur lisible si aucune séance n'est trouvée. */
export function lireClasseur(feuilles: Feuille[], nomFichier: string): ProgrammeImporte {
  const avertissements: string[] = [];
  const planningFeuille = feuilles.find((f) => norm(f.sheet).startsWith('planning'));
  const seances = feuilles.flatMap((f) => (f === planningFeuille ? [] : (lireSeance(f, avertissements) ?? [])));
  if (seances.length === 0) {
    throw new Error('Aucune séance trouvée. Chaque séance doit être un onglet avec une colonne « Exercice » et au moins une colonne « Bloc 1 » (ex. 3×8-12).');
  }
  const nbBlocs = Math.max(...seances.flatMap((s) => s.lignes.map((l) => l.blocs.length)));
  const lu = planningFeuille ? lirePlanning(planningFeuille) : undefined;
  if (planningFeuille && !lu) avertissements.push('Onglet Planning illisible : planning par défaut utilisé (4 semaines par bloc, la 4e en décharge).');
  const nom =
    nomFichier
      .replace(/\.[^.]+$/, '')
      .replace(/[_]+/g, ' ')
      .replace(/^[a-f0-9]{6,}-/i, '')
      .trim() || 'Programme importé';
  return { nom, planning: lu ?? planningParDefaut(nbBlocs), planningFourni: !!lu, seances, avertissements };
}

// ---------- Rapprochement avec les exercices connus et le catalogue ----------

const VIDES = new Set(['a', 'au', 'aux', 'de', 'des', 'du', 'd', 'la', 'le', 'les', 'l', 'en', 'sur', 'avec', 'ou', 'et', 'un', 'une']);
export const jetons = (t: string) => new Set(norm(t).split(/[^a-z0-9]+/).filter((x) => x && !VIDES.has(x)));
/** Jaccard, ou 0,75 quand le nom le plus court (au moins 2 mots) est entièrement dans l'autre. */
function ressemblance(a: Set<string>, b: Set<string>): number {
  const commun = [...a].filter((x) => b.has(x)).length;
  const jaccard = commun / (a.size + b.size - commun || 1);
  const petit = Math.min(a.size, b.size);
  return petit >= 2 && commun === petit ? Math.max(jaccard, 0.75) : jaccard;
}

export interface Rapprochement {
  ligne: LigneImportee;
  exercice: Exercice;
  statut: 'connu' | 'catalogue' | 'nouveau';
}

/**
 * Pour chaque ligne :
 * - un exercice déjà dans l'app au nom quasi identique, ou au nom proche s'il a un historique : on le reprend (l'historique continue) ;
 * - sinon un exercice au nom du fichier, avec la démo et les muscles de l'exercice ou de l'entrée du catalogue qui ressemble ;
 * - sinon un exercice nouveau, sans démo.
 */
export function rapprocher(p: ProgrammeImporte, existants: Exercice[], catalogue: EntreeCatalogue[], avecHistorique: Set<string> = new Set()): Rapprochement[][] {
  const crees = new Map<string, Exercice>();
  const jEx = existants.map((e) => ({ e, j: jetons(e.nom) }));
  const jCat = catalogue.map((c) => ({ c, j: jetons(c.nom) }));
  return p.seances.map((s) =>
    s.lignes.map((ligne): Rapprochement => {
      const j = jetons(ligne.nom);
      const jComplet = jetons(`${ligne.nom} ${ligne.detail ?? ''}`);
      const meilleur = <T,>(liste: { j: Set<string> }[], filtre: (x: T) => boolean) =>
        (liste as ({ j: Set<string> } & T)[])
          .filter(filtre)
          .map((x) => ({ x, r: Math.max(ressemblance(j, x.j), ressemblance(jComplet, x.j)) }))
          .sort((a, b) => b.r - a.r)[0];
      const connu = meilleur<{ e: Exercice }>(jEx, () => true);
      if (connu && (connu.r >= 0.8 || (connu.r >= 0.6 && avecHistorique.has(connu.x.e.id)))) return { ligne, exercice: connu.x.e, statut: 'connu' };
      const id = `imp-${slug(ligne.nom)}`;
      const deja = crees.get(id) ?? existants.find((e) => e.id === id);
      if (deja) return { ligne, exercice: deja, statut: deja.visuel || deja.etapes.length ? 'catalogue' : 'nouveau' };
      if (connu && connu.r >= 0.6) {
        const e = connu.x.e;
        const exercice: Exercice = { id, nom: ligne.nom, muscleCible: ligne.muscle ?? e.muscleCible, musclesSecondaires: e.musclesSecondaires, materiel: e.materiel, visuel: e.visuel, etapes: e.etapes, source: 'import' };
        crees.set(id, exercice);
        return { ligne, exercice, statut: 'catalogue' };
      }
      const cat = meilleur<{ c: EntreeCatalogue }>(jCat, (x) => !ligne.muscle || x.c.muscle === ligne.muscle);
      const exercice: Exercice =
        cat && cat.r >= 0.6
          ? { id, nom: ligne.nom, muscleCible: ligne.muscle ?? cat.x.c.muscle, musclesSecondaires: cat.x.c.secondaires.filter((m) => m !== (ligne.muscle ?? cat.x.c.muscle)), materiel: cat.x.c.materiel, visuel: cat.x.c.image, etapes: cat.x.c.etapes, source: 'import' }
          : { id, nom: ligne.nom, muscleCible: ligne.muscle ?? 'Autre', musclesSecondaires: [], materiel: '', etapes: [], source: 'import' };
      crees.set(id, exercice);
      return { ligne, exercice, statut: cat && cat.r >= 0.6 ? 'catalogue' : 'nouveau' };
    }),
  );
}
