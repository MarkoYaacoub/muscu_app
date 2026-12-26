// Programme pré-chargé : Upper/Lower 4 séances par semaine, 12 semaines.
// Source : le tableur « Programme Musculation 12 semaines ». Modifiable ensuite (jalon 5).
import { db, type MuscuDB } from './db';
import { lireBloc } from './importProgramme';
import { lundiDe } from './planning';
import type { BlocCible, Exercice, LigneModele, Programme, SeanceModele } from './types';

export function slug(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** « 3×8-12 par jambe » → 3 séries de 8 à 12 ; « 1×3-5 + 3×6-8 (-10 %) » → série lourde puis séries allégées. */
export function parseBloc(texte: string): BlocCible {
  const lu = lireBloc(texte);
  if (!lu) throw new Error(`Bloc illisible : ${texte}`);
  return lu.bloc;
}

/** « 2-3 min » → 150 s (moyenne, arrondie à 5 s). */
export function parseRepos(texte: string): number {
  const nombres = (texte.match(/\d+(?:,\d+)?/g) ?? []).map((n) => Number(n.replace(',', '.')));
  if (nombres.length === 0) throw new Error(`Repos illisible : ${texte}`);
  const moyenne = nombres.reduce((a, b) => a + b, 0) / nombres.length;
  return Math.round((moyenne * 60) / 5) * 5;
}

export interface Def {
  nom: string;
  muscle: string;
  blocs: [string, string, string];
  repos: string;
  consigne: string;
  superset?: string;
  unite?: 'secondes' | 'cardio';
  cote?: string;
  options?: string[];
  type?: 'compose' | 'isolation';
}

const UPPER_A: Def[] = [
  { nom: 'Développé épaules haltères', type: 'compose', muscle: 'Épaules', blocs: ['3×6-10', '3×6-10', '3×5-8'], repos: '2-3 min', consigne: 'Banc à 70-80°, prise neutre. Paumes face à face, coudes à 30-45° du buste, ne verrouille pas en haut. Si l’épaule tire : développé Smith incliné ou landmine press.' },
  { nom: 'Rowing appuyé sur banc incliné', type: 'compose', muscle: 'Dos', blocs: ['3×8-12', '4×8-12', '3×6-10'], repos: '2-3 min', consigne: 'Haltères ou machine. Poitrine collée au banc, tire les coudes vers les hanches, 1 s de contraction, descente 2 s avec étirement complet.' },
  { nom: 'Tirage vertical poulie haute', type: 'compose', muscle: 'Dos', blocs: ['3×8-12', '3×8-12', '3×6-10'], repos: '2 min', consigne: 'Prise neutre ou pronation moyenne. Buste légèrement incliné, amène la barre au haut des pecs, sans élan.' },
  { nom: 'Élévations latérales poulie, 1 bras', type: 'isolation', muscle: 'Épaules', blocs: ['4×10-15', '5×10-15', '4×12-20'], repos: '1-1,5 min', superset: 'A', consigne: 'Priorité épaules. Poulie basse, monte à hauteur d’épaule, descente 2 s. Superset avec l’oiseau inversé. Bloc 3 : dernière série en drop set + 5 partielles en bas.' },
  { nom: 'Oiseau inversé', type: 'isolation', muscle: 'Épaules', blocs: ['3×12-15', '3×12-15', '4×12-20'], repos: '1-1,5 min', superset: 'A', consigne: 'Reverse pec deck ou poulies. Superset avec les latérales. Coudes légèrement fléchis, omoplates relâchées, mouvement lent.' },
  { nom: 'Curl incliné haltères', type: 'isolation', muscle: 'Biceps', blocs: ['3×8-12', '3×8-12', '3×8-12'], repos: '1,5 min', superset: 'B', consigne: 'Banc à 45-60°. Position étirée, descente 3 s. Superset avec l’extension triceps.' },
  { nom: 'Extension triceps poulie haute', type: 'isolation', muscle: 'Triceps', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1,5 min', superset: 'B', consigne: 'Au-dessus de la tête, à la corde. Coudes pointant vers le haut, étirement complet derrière la tête. Alternative : barre au front à la poulie.' },
  { nom: 'Curl marteau corde ou haltères', type: 'isolation', muscle: 'Biceps', blocs: ['3×8-12', '3×8-12', '3×8-12'], repos: '1,5 min', superset: 'C', consigne: 'Corde à la poulie basse, ou haltères. Cible le brachial et le long supinateur (épaisseur du bras). Superset avec le pushdown.' },
  { nom: 'Pushdown triceps corde ou barre V', type: 'isolation', muscle: 'Triceps', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1,5 min', superset: 'C', consigne: 'Poulie haute. Coudes collés, écarte la corde en bas. Cible les chefs latéral et médial. Superset avec le curl marteau.' },
  { nom: 'Cardio facile', muscle: 'Cardio', blocs: ['1×15', '1×15', '1×15'], repos: '-', unite: 'cardio', options: ['Marche inclinée', 'Vélo', 'Elliptique'], consigne: 'Zone 2 : tu peux encore parler. À la fin de la séance. Si la séance dépasse 1h30, fais-le un jour de repos.' },
];

const LOWER_A: Def[] = [
  { nom: 'Squat barre', type: 'compose', muscle: 'Quadriceps', blocs: ['3×6-10', '4×6-10', '1×3-5 + 3×6-8 (-10 %)'], repos: '3 min', consigne: 'Talons plats ou légèrement surélevés. Profondeur au moins parallèle, RIR strict. Départ ≈ 85-90 kg × 8 (indicatif). Bloc 3 : 1 série lourde de 3-5 reps (RIR 2), puis 3 séries de 6-8 reps à -10 %.' },
  { nom: 'Presse à cuisses', type: 'compose', muscle: 'Quadriceps', blocs: ['3×8-12', '3×8-12', '3×6-10'], repos: '2-3 min', consigne: 'Pieds bas ou centrés. Amplitude profonde, bassin collé, genoux vers les aisselles, descente 2 s.' },
  { nom: 'Leg extension', type: 'isolation', muscle: 'Quadriceps', blocs: ['3×10-15', '4×10-15', '3×10-15'], repos: '1,5 min', consigne: 'Pause 1 s en haut. Bloc 3 : ajoute 1 série en myo-reps (12-15 reps, puis 3-4 mini-séries de 3-5 reps avec 10-15 s de repos).' },
  { nom: 'Leg curl assis', type: 'isolation', muscle: 'Ischios', blocs: ['3×8-12', '3×8-12', '4×8-12'], repos: '1,5-2 min', consigne: 'Assis, les ischios sont étirés : meilleure croissance. Descente 3 s, étirement complet.' },
  { nom: 'Mollets debout', type: 'isolation', muscle: 'Mollets', blocs: ['3×8-12', '4×8-12', '4×8-12'], repos: '1,5 min', consigne: 'Machine ou presse. Pause 1-2 s en bas, étirement complet, montée complète.' },
  { nom: 'Élévations latérales assis', type: 'isolation', muscle: 'Épaules', blocs: ['3×12-20', '3×12-20', '4×12-20'], repos: '1 min', superset: 'A', consigne: 'Haltères ou machine. 3e passage hebdo des latérales : séries légères, sans élan. Superset avec l’oiseau penché. Bloc 3 : dernière série en drop set.' },
  { nom: 'Oiseau penché haltères ou poulies', type: 'isolation', muscle: 'Épaules', blocs: ['3×12-20', '3×12-20', '3×12-20'], repos: '1 min', superset: 'A', consigne: 'Haltères ou poulies croisées. 2e passage hebdo des deltoïdes postérieurs. Buste penché, coudes légèrement fléchis, mouvement lent. Superset avec les latérales.' },
  { nom: 'Haussements d’épaules', type: 'isolation', muscle: 'Trapèzes', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1,5 min', consigne: 'Haltères ou barre. Monte les épaules vers les oreilles, pause 1 s en haut, descente 2 s. Pas de rotation d’épaules.' },
  { nom: 'Abdos : crunch poulie ou relevé de jambes', type: 'isolation', muscle: 'Abdos', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1 min', consigne: 'Crunch poulie à genoux ou relevé de jambes suspendu. Arrondis le dos, ne tire pas sur la nuque.' },
];

const UPPER_B: Def[] = [
  { nom: 'Développé couché barre', type: 'compose', muscle: 'Pecs', blocs: ['3×6-10', '3×6-10', '1×3-5 + 2×6-8 (-10 %)'], repos: '3 min', consigne: 'Prise un peu moins large que d’habitude, omoplates serrées, coudes à 45°. Départ ≈ 80 kg × 8 (indicatif). Si l’épaule tire : haltères prise neutre ou Smith. Bloc 3 : 1 série lourde de 3-5 reps (RIR 2), puis 2 séries de 6-8 reps à -10 %.' },
  { nom: 'Développé incliné haltères', type: 'compose', muscle: 'Pecs', blocs: ['3×8-12', '3×8-12', '3×6-10'], repos: '2 min', consigne: 'Banc à 30°. Descente 2-3 s, étirement sans douleur d’épaule.' },
  { nom: 'Écarté poulie ou pec deck', type: 'isolation', muscle: 'Pecs', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1,5 min', consigne: 'Poulies basses vers le haut, ou pec deck. Amplitude contrôlée, arrête avant la gêne. Si l’épaule proteste : pec deck.' },
  { nom: 'Élévations latérales haltères', type: 'isolation', muscle: 'Épaules', blocs: ['4×12-20', '4×12-20', '4×12-20'], repos: '1 min', superset: 'A', consigne: 'Debout, légère inclinaison. Superset avec le face pull. Bloc 3 : dernière série en drop set.' },
  { nom: 'Face pull', type: 'isolation', muscle: 'Épaules', blocs: ['3×15-20', '3×15-20', '3×15-20'], repos: '1 min', superset: 'A', consigne: 'Poulie, corde, vers le visage. Superset avec les latérales. Coudes hauts, rotation externe en fin de mouvement : bon aussi pour l’épaule.' },
  { nom: 'Rowing barre T', type: 'compose', muscle: 'Dos', blocs: ['3×8-12', '3×8-12', '3×6-10'], repos: '2 min', consigne: 'Poitrine appuyée si possible : moins de lombaires. Pause 1 s en contraction.' },
  { nom: 'Pull-over poulie haute', type: 'isolation', muscle: 'Dos', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1,5 min', consigne: 'Bras presque tendus, étirement du grand dorsal en haut.' },
  { nom: 'Barre au front', type: 'isolation', muscle: 'Triceps', blocs: ['3×8-12', '3×8-12', '3×8-12'], repos: '1,5 min', superset: 'B', consigne: 'Barre EZ, banc à 30°. Superset avec le curl. Si le coude tire : extension poulie corde.' },
  { nom: 'Curl pupitre barre EZ', type: 'isolation', muscle: 'Biceps', blocs: ['3×8-12', '3×8-12', '3×8-12'], repos: '1,5 min', superset: 'B', consigne: 'Ou curl spider. Chef court du biceps. Descente 3 s. Superset avec la barre au front.' },
  { nom: 'Pushdown prise inversée', type: 'isolation', muscle: 'Triceps', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1,5 min', superset: 'C', consigne: 'Prise en supination, ou extension unilatérale à la poulie. Cible le chef médial du triceps. Superset avec le curl poulie. Si le poignet tire : pushdown barre V.' },
  { nom: 'Curl poulie derrière le corps', type: 'isolation', muscle: 'Biceps', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1,5 min', superset: 'C', consigne: 'Poulie basse, ou curl bayesian. Biceps étiré (chef long). Superset avec le pushdown inversé.' },
];

const LOWER_B: Def[] = [
  { nom: 'Soulevé de terre roumain', type: 'compose', muscle: 'Ischios', blocs: ['3×6-10', '4×6-10', '1×3-5 + 3×6-8 (-10 %)'], repos: '3 min', consigne: 'Barre. Hanches en arrière, barre collée, dos neutre, descends jusqu’à l’étirement maximal des ischios. Départ ≈ 80-90 kg × 8 (indicatif). Bloc 3 : 1 série lourde de 3-5 reps (RIR 2), puis 3 séries de 6-8 reps à -10 %.' },
  { nom: 'Hack squat', type: 'compose', muscle: 'Quadriceps', blocs: ['3×8-12', '3×8-12', '4×6-10'], repos: '2-3 min', consigne: 'Ou squat Smith pieds avancés. Pieds bas, amplitude maximale, descente 2 s.' },
  { nom: 'Hip thrust', type: 'compose', muscle: 'Fessiers', blocs: ['3×8-12', '3×8-12', '3×6-10'], repos: '2 min', consigne: 'Barre ou machine. Point fort à entretenir : 3 séries suffisent. Pause 1 s en haut, menton rentré.' },
  { nom: 'Leg curl allongé', type: 'isolation', muscle: 'Ischios', blocs: ['4×10-15', '4×10-15', '4×10-15'], repos: '1,5 min', consigne: 'Hanches collées au banc, descente 3 s.' },
  { nom: 'Fentes bulgares', type: 'compose', muscle: 'Quadriceps', blocs: ['3×8-12', '3×8-12', '3×8-10'], repos: '1,5 min', cote: 'par jambe', consigne: 'Smith ou haltères. Buste légèrement penché : plus de fessiers ; droit : plus de quadriceps. Descente 2 s.' },
  { nom: 'Mollets assis', type: 'isolation', muscle: 'Mollets', blocs: ['3×10-15', '4×10-15', '4×10-15'], repos: '1,5 min', consigne: 'Cible le soléaire. Pause 1-2 s en bas.' },
  { nom: 'Abdos : gainage lesté ou ab wheel', type: 'isolation', muscle: 'Abdos', blocs: ['3×30-45', '3×30-45', '3×30-45'], repos: '1 min', unite: 'secondes', consigne: 'Bassin en rétroversion, ne creuse pas le dos. Les reps sont des secondes : note la durée tenue.' },
  { nom: 'Pallof press à la poulie', type: 'isolation', muscle: 'Abdos', blocs: ['3×10-12', '3×10-12', '3×10-12'], repos: '1 min', cote: 'par côté', consigne: 'Obliques. Résiste à la rotation : poulie à hauteur de poitrine, bras tendus, pause 1 s. Alternative : crunch oblique à la poulie.' },
  { nom: 'Cardio facile', muscle: 'Cardio', blocs: ['1×15', '1×15', '1×15'], repos: '-', unite: 'cardio', options: ['Vélo', 'Elliptique', 'Marche inclinée'], consigne: 'Zone 2 : tu peux encore parler. À la fin de la séance, sans forcer sur les jambes.' },
];

const SEANCES: { id: string; nom: string; jour: number; defs: Def[] }[] = [
  { id: 'upper-a', nom: 'Upper A', jour: 1, defs: UPPER_A },
  { id: 'lower-a', nom: 'Lower A', jour: 2, defs: LOWER_A },
  { id: 'upper-b', nom: 'Upper B', jour: 4, defs: UPPER_B },
  { id: 'lower-b', nom: 'Lower B', jour: 5, defs: LOWER_B },
];

/** La fiche d'un exercice du programme (muscle, repos, consignes), pour la réutiliser dans une séance bonus. */
export const defParNom = (nom: string): Def | undefined => SEANCES.flatMap((s) => s.defs).find((d) => d.nom === nom);

export function construireProgramme(aujourdhui: Date) {
  const programme: Programme = {
    id: 'prog-1',
    nom: 'Upper/Lower 12 semaines',
    nbSemaines: 12,
    seancesParSemaine: 4,
    dateDebut: lundiDe(aujourdhui),
    statut: 'en_cours',
    seedVersion: SEED_VERSION,
  };
  const exercices: Exercice[] = [];
  const seances: SeanceModele[] = [];
  const lignes: LigneModele[] = [];

  for (const s of SEANCES) {
    const seanceModeleId = `sm-${s.id}`;
    seances.push({ id: seanceModeleId, programmeId: programme.id, jour: s.jour, nom: s.nom });
    s.defs.forEach((d, i) => {
      const exerciceId = `ex-${slug(d.nom)}`;
      if (!exercices.some((e) => e.id === exerciceId)) exercices.push({ id: exerciceId, nom: d.nom, muscleCible: d.muscle, musclesSecondaires: [], materiel: d.unite === 'cardio' ? 'Machine cardio' : '', etapes: [], source: 'programme' });
      lignes.push({
        id: `lm-${s.id}-${i + 1}`,
        seanceModeleId,
        exerciceId,
        ordre: i + 1,
        blocs: d.blocs.map(parseBloc),
        unite: d.unite ?? 'reps',
        cote: d.cote,
        options: d.options,
        type: d.type,
        reposSec: d.unite === 'cardio' ? 0 : parseRepos(d.repos),
        reposLabel: d.unite === 'cardio' ? '—' : d.repos,
        consigne: d.consigne,
        superset: d.superset,
      });
    });
  }
  return { programme, exercices, seances, lignes };
}

/** Version du programme pré-chargé. 2 : programme retravaillé (toutes les portions des bras, épaules, trapèzes). 3 : cardio et Pallof press.
 * 4 : série lourde + séries à -10 % au bloc 3 (squat, développé couché, roumain), type polyarticulaire / isolation. */
export const SEED_VERSION = 4;

/** Pré-charge le programme au premier lancement, ou met à jour le programme en cours s'il vient d'une version plus ancienne. */
export async function ensureSeed(base: MuscuDB = db, aujourdhui = new Date()): Promise<void> {
  if ((await base.programmes.count()) > 0) {
    await migrerProgramme(base);
    return;
  }
  const { programme, exercices, seances, lignes } = construireProgramme(aujourdhui);
  await base.transaction('rw', [base.exercices, base.programmes, base.seancesModeles, base.lignesModeles], async () => {
    await base.exercices.bulkPut(exercices);
    await base.programmes.add(programme);
    await base.seancesModeles.bulkAdd(seances);
    await base.lignesModeles.bulkAdd(lignes);
  });
}

/**
 * Remplace les séances du programme en cours par la nouvelle version du programme pré-chargé.
 * L'historique (séances, séries) n'est pas touché ; une ligne dont l'exercice ne change pas garde son identifiant.
 */
export async function migrerProgramme(base: MuscuDB = db): Promise<boolean> {
  const aMettreAJour = (await base.programmes.toArray()).filter((p) => p.statut === 'en_cours' && !p.importe && (p.seedVersion ?? 1) < SEED_VERSION);
  if (aMettreAJour.length === 0) return false;
  const nouveau = construireProgramme(new Date());
  await base.transaction('rw', [base.programmes, base.seancesModeles, base.lignesModeles, base.exercices, base.remplacements], async () => {
    for (const ex of nouveau.exercices) {
      if (!(await base.exercices.get(ex.id))) await base.exercices.add(ex);
    }
    for (const p of aMettreAJour) {
      const modeles = await base.seancesModeles.where('programmeId').equals(p.id).toArray();
      for (const s of nouveau.seances) {
        const suffixe = s.id.replace(/^sm-/, '');
        const sm = modeles.find((m) => m.id === s.id || m.id.endsWith(`-${suffixe}`));
        if (!sm) continue;
        const anciennes = await base.lignesModeles.where('seanceModeleId').equals(sm.id).toArray();
        const lignes = nouveau.lignes
          .filter((l) => l.seanceModeleId === s.id)
          .map((l) => ({ ...l, seanceModeleId: sm.id, id: anciennes.find((a) => a.exerciceId === l.exerciceId)?.id ?? `lm-${sm.id.replace(/^sm-/, '')}-${l.exerciceId.replace(/^ex-/, '')}` }));
        const gardees = new Set(lignes.map((l) => l.id));
        await base.lignesModeles.bulkDelete(anciennes.filter((a) => !gardees.has(a.id)).map((a) => a.id));
        await base.lignesModeles.bulkPut(lignes);
      }
      await base.programmes.update(p.id, { seedVersion: SEED_VERSION });
    }
    // Les remplacements « tout le programme » d'une ligne disparue n'ont plus d'objet.
    const lignesExistantes = new Set((await base.lignesModeles.toArray()).map((l) => l.id));
    const orphelins = (await base.remplacements.toArray()).filter((r) => r.portee === 'programme' && !lignesExistantes.has(r.ligneId)).map((r) => r.id);
    await base.remplacements.bulkDelete(orphelins);
  });
  return true;
}
