// Séances bonus : à faire en plus de la semaine prévue, sans décaler le programme.
// Des séances ciblées, ajoutées au programme en cours et modifiables comme les autres. Elles reprennent surtout les
// exercices du programme (même identifiant), pour que l'historique et les objectifs continuent d'une séance à l'autre.
import { versExercice, type EntreeCatalogue } from './catalogue';
import extras from './data/bonus-exos.json';
import { db, type MuscuDB } from './db';
import { cible, type InfoSemaine } from './planning';
import { programmeActif } from './repo';
import { defParNom, parseBloc, parseRepos, slug } from './seed';
import type { Exercice, LigneModele, SeanceModele } from './types';

/** [exercice, séries × reps, superset, fiche si l'exercice n'est pas dans le programme] */
type Ligne = [nom: string, bloc: string, superset?: string, extra?: { id: string; type: 'compose' | 'isolation'; repos: string; consigne: string }];

const COUCHE_HALTERES: Ligne = ['Développé couché haltères', '4×8-12', undefined, { id: 'h0289', type: 'compose', repos: '2 min', consigne: 'Banc à plat, omoplates serrées, coudes à 45°. Descente 2-3 s. Si l’épaule tire : prise neutre, paumes face à face.' }];
const POMPES: Ligne = ['Pompes inclinées', '3×10-20', undefined, { id: 'h0493', type: 'compose', repos: '1,5 min', consigne: 'Mains surélevées sur un banc ou une barre, corps gainé. Pour finir les pecs sans charge.' }];

export const SEANCES_BONUS: { cle: string; nom: string; resume: string; lignes: Ligne[] }[] = [
  {
    cle: 'push', nom: 'Push', resume: 'Pecs, épaules, triceps',
    lignes: [['Développé couché barre', '3×6-10'], ['Développé incliné haltères', '3×8-12'], ['Développé épaules haltères', '3×8-12'], ['Élévations latérales haltères', '3×12-20'], ['Extension triceps poulie haute', '3×10-15'], ['Pushdown triceps corde ou barre V', '3×10-15']],
  },
  {
    cle: 'pull', nom: 'Pull', resume: 'Dos, arrière d’épaules, biceps',
    lignes: [['Tirage vertical poulie haute', '3×8-12'], ['Rowing barre T', '3×8-12'], ['Pull-over poulie haute', '3×10-15'], ['Face pull', '3×15-20'], ['Curl incliné haltères', '3×8-12'], ['Curl marteau corde ou haltères', '3×8-12']],
  },
  {
    cle: 'bras', nom: 'Focus bras', resume: 'Biceps et triceps, en supersets',
    lignes: [['Curl pupitre barre EZ', '3×8-12', 'A'], ['Barre au front', '3×8-12', 'A'], ['Curl incliné haltères', '3×8-12', 'B'], ['Extension triceps poulie haute', '3×10-15', 'B'], ['Curl marteau corde ou haltères', '3×8-12', 'C'], ['Pushdown triceps corde ou barre V', '3×10-15', 'C']],
  },
  {
    cle: 'pecs', nom: 'Focus pecs', resume: 'Haut, milieu et bas des pecs',
    lignes: [COUCHE_HALTERES, ['Développé incliné haltères', '4×8-12'], ['Écarté poulie ou pec deck', '4×10-15'], POMPES],
  },
  {
    cle: 'dos', nom: 'Focus dos', resume: 'Largeur, épaisseur, trapèzes',
    lignes: [['Tirage vertical poulie haute', '4×8-12'], ['Rowing barre T', '3×8-12'], ['Rowing appuyé sur banc incliné', '3×8-12'], ['Pull-over poulie haute', '3×10-15'], ['Haussements d’épaules', '3×10-15']],
  },
  {
    cle: 'epaules', nom: 'Focus épaules', resume: 'Les trois faisceaux et les trapèzes',
    lignes: [['Développé épaules haltères', '4×6-10'], ['Élévations latérales poulie, 1 bras', '4×10-15', 'A'], ['Oiseau inversé', '4×12-15', 'A'], ['Élévations latérales assis', '3×12-20', 'B'], ['Face pull', '3×15-20', 'B'], ['Haussements d’épaules', '3×10-15']],
  },
  // Toute nouvelle séance s'ajoute à la fin : l'ordre d'affichage vient de la position dans cette liste.
  {
    cle: 'dos-epaules', nom: 'Dos épaules', resume: 'Largeur et épaisseur du dos, trois faisceaux d’épaules',
    lignes: [['Tirage vertical poulie haute', '3×8-12'], ['Développé épaules haltères', '3×6-10'], ['Rowing barre T', '3×8-12'], ['Élévations latérales poulie, 1 bras', '4×10-15', 'A'], ['Oiseau inversé', '3×12-15', 'A'], ['Pull-over poulie haute', '3×10-15']],
  },
];

export const resumeBonus = (cle?: string) => SEANCES_BONUS.find((b) => b.cle === cle)?.resume ?? '';

/** Les modèles, lignes et exercices des séances bonus d'un programme. */
export function construireBonus(programmeId: string, cles: string[] = SEANCES_BONUS.map((b) => b.cle)) {
  const exercices = new Map<string, Exercice>();
  const modeles: SeanceModele[] = [];
  const lignes: LigneModele[] = [];
  SEANCES_BONUS.forEach((b, i) => {
    if (!cles.includes(b.cle)) return;
    const seanceModeleId = `sb-${programmeId}-${b.cle}`;
    modeles.push({ id: seanceModeleId, programmeId, jour: 10 + i, nom: b.nom, bonus: b.cle });
    b.lignes.forEach(([nom, bloc, superset, extra], k) => {
      const def = defParNom(nom);
      const entree = extra && (extras as EntreeCatalogue[]).find((e) => e.id === extra.id);
      if (!def && !entree) throw new Error(`Exercice bonus inconnu : ${nom}`);
      const ex: Exercice = entree
        ? { ...versExercice(entree), nom }
        : { id: `ex-${slug(nom)}`, nom, muscleCible: def!.muscle, musclesSecondaires: [], materiel: '', etapes: [], source: 'programme' };
      exercices.set(ex.id, ex);
      const repos = extra?.repos ?? def!.repos;
      lignes.push({
        id: `lb-${programmeId}-${b.cle}-${k + 1}`,
        seanceModeleId,
        exerciceId: ex.id,
        ordre: k + 1,
        blocs: [parseBloc(bloc)], // la même cible toute l'année ; la décharge et le RIR suivent la semaine en cours
        unite: 'reps',
        type: extra?.type ?? def!.type,
        reposSec: parseRepos(repos),
        reposLabel: repos,
        consigne: (extra?.consigne ?? def!.consigne).replace(/ ?(Superset|Bloc 3|Départ|\d+e passage hebdo) [^.]*\./g, '').trim(),
        superset,
      });
    });
  });
  return { modeles, lignes, exercices: [...exercices.values()] };
}

/** Ajoute au programme en cours les séances bonus qui lui manquent. Celles qui existent (et tes modifications) ne sont pas touchées. */
export async function ensureBonus(base: MuscuDB = db): Promise<void> {
  await base.transaction('rw', [base.programmes, base.seancesModeles, base.lignesModeles, base.exercices], async () => {
    const programme = await programmeActif(base);
    if (!programme) return;
    const presentes = new Set((await base.seancesModeles.where('programmeId').equals(programme.id).toArray()).map((m) => m.bonus));
    const manquantes = SEANCES_BONUS.map((b) => b.cle).filter((c) => !presentes.has(c));
    if (manquantes.length === 0) return;
    const { modeles, lignes, exercices } = construireBonus(programme.id, manquantes);
    for (const ex of exercices) if (!(await base.exercices.get(ex.id))) await base.exercices.add(ex);
    await base.seancesModeles.bulkPut(modeles);
    await base.lignesModeles.bulkPut(lignes);
  });
}

/** Durée approximative d'une séance, à 5 min près : 45 s par série, le repos (partagé dans un superset), 5 min d'échauffement. */
export function dureeEstimee(lignes: LigneModele[], info: InfoSemaine): number {
  const secondes = lignes.reduce((t, l) => {
    const c = cible(l, info);
    if (l.unite === 'cardio') return t + c.series * c.repsMin * 60;
    const groupe = l.superset ? lignes.filter((x) => x.superset === l.superset).length : 1;
    return t + c.series * (45 + l.reposSec / groupe);
  }, 300);
  return Math.max(5, Math.round(secondes / 300) * 5);
}
