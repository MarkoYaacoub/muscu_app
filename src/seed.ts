// Programme pré-chargé : Upper/Lower 4 séances par semaine, 12 semaines.
// Source : le tableur « Programme Musculation 12 semaines ». Modifiable ensuite (jalon 5).
import { db, type MuscuDB } from './db';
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

/** « 3×8-12 par jambe » → 3 séries de 8 à 12. */
export function parseBloc(texte: string): BlocCible {
  const m = /^(\d+)×(\d+)-(\d+)/.exec(texte);
  if (!m) throw new Error(`Bloc illisible : ${texte}`);
  return { series: Number(m[1]), repsMin: Number(m[2]), repsMax: Number(m[3]) };
}

/** « 2-3 min » → 150 s (moyenne, arrondie à 5 s). */
export function parseRepos(texte: string): number {
  const nombres = (texte.match(/\d+(?:,\d+)?/g) ?? []).map((n) => Number(n.replace(',', '.')));
  if (nombres.length === 0) throw new Error(`Repos illisible : ${texte}`);
  const moyenne = nombres.reduce((a, b) => a + b, 0) / nombres.length;
  return Math.round((moyenne * 60) / 5) * 5;
}

interface Def {
  nom: string;
  muscle: string;
  blocs: [string, string, string];
  repos: string;
  consigne: string;
  superset?: string;
  unite?: 'secondes';
  cote?: string;
}

const UPPER_A: Def[] = [
  { nom: 'Développé épaules haltères', muscle: 'Épaules', blocs: ['3×6-10', '3×6-10', '3×5-8'], repos: '2-3 min', consigne: 'Banc à 70-80°, prise neutre. Paumes face à face, coudes à 30-45° du buste, ne verrouille pas en haut. Si l’épaule tire : développé Smith incliné ou landmine press.' },
  { nom: 'Rowing appuyé sur banc incliné', muscle: 'Dos', blocs: ['3×8-12', '4×8-12', '3×6-10'], repos: '2-3 min', consigne: 'Haltères ou machine. Poitrine collée au banc, tire les coudes vers les hanches, 1 s de contraction, descente 2 s avec étirement complet.' },
  { nom: 'Tirage vertical poulie haute', muscle: 'Dos', blocs: ['3×8-12', '3×8-12', '3×6-10'], repos: '2 min', consigne: 'Prise neutre ou pronation moyenne. Buste légèrement incliné, amène la barre au haut des pecs, sans élan.' },
  { nom: 'Élévations latérales poulie, 1 bras', muscle: 'Épaules', blocs: ['4×10-15', '5×10-15', '4×12-20'], repos: '1-1,5 min', superset: 'A', consigne: 'Priorité épaules. Poulie basse, monte à hauteur d’épaule, descente 2 s. Superset avec l’oiseau inversé. Bloc 3 : dernière série en drop set + 5 partielles en bas.' },
  { nom: 'Oiseau inversé', muscle: 'Épaules', blocs: ['3×12-15', '3×12-15', '4×12-20'], repos: '1-1,5 min', superset: 'A', consigne: 'Reverse pec deck ou poulies. Superset avec les latérales. Coudes légèrement fléchis, omoplates relâchées, mouvement lent.' },
  { nom: 'Curl incliné haltères', muscle: 'Biceps', blocs: ['3×8-12', '3×8-12', '3×8-12'], repos: '1,5 min', superset: 'B', consigne: 'Banc à 45-60°. Position étirée, descente 3 s. Superset avec l’extension triceps.' },
  { nom: 'Extension triceps poulie haute', muscle: 'Triceps', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1,5 min', superset: 'B', consigne: 'Au-dessus de la tête, à la corde. Coudes pointant vers le haut, étirement complet derrière la tête. Alternative : barre au front à la poulie.' },
];

const LOWER_A: Def[] = [
  { nom: 'Squat barre', muscle: 'Quadriceps', blocs: ['3×6-10', '4×6-10', '4×5-8'], repos: '3 min', consigne: 'Talons plats ou légèrement surélevés. Profondeur au moins parallèle, RIR strict. Départ ≈ 85-90 kg × 8 (indicatif).' },
  { nom: 'Presse à cuisses', muscle: 'Quadriceps', blocs: ['3×8-12', '3×8-12', '3×6-10'], repos: '2-3 min', consigne: 'Pieds bas ou centrés. Amplitude profonde, bassin collé, genoux vers les aisselles, descente 2 s.' },
  { nom: 'Leg extension', muscle: 'Quadriceps', blocs: ['3×10-15', '4×10-15', '3×10-15'], repos: '1,5 min', consigne: 'Pause 1 s en haut. Bloc 3 : ajoute 1 série en myo-reps (12-15 reps, puis 3-4 mini-séries de 3-5 reps avec 10-15 s de repos).' },
  { nom: 'Leg curl assis', muscle: 'Ischios', blocs: ['3×8-12', '3×8-12', '4×8-12'], repos: '1,5-2 min', consigne: 'Assis, les ischios sont étirés : meilleure croissance. Descente 3 s, étirement complet.' },
  { nom: 'Mollets debout', muscle: 'Mollets', blocs: ['3×8-12', '4×8-12', '4×8-12'], repos: '1,5 min', consigne: 'Machine ou presse. Pause 1-2 s en bas, étirement complet, montée complète.' },
  { nom: 'Élévations latérales assis', muscle: 'Épaules', blocs: ['3×12-20', '3×12-20', '4×12-20'], repos: '1 min', consigne: 'Haltères ou machine. 3e passage hebdo des latérales : séries légères, sans élan. Bloc 3 : dernière série en drop set.' },
  { nom: 'Abdos : crunch poulie ou relevé de jambes', muscle: 'Abdos', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1 min', consigne: 'Crunch poulie à genoux ou relevé de jambes suspendu. Arrondis le dos, ne tire pas sur la nuque.' },
];

const UPPER_B: Def[] = [
  { nom: 'Développé couché barre', muscle: 'Pecs', blocs: ['3×6-10', '3×6-10', '3×4-8'], repos: '3 min', consigne: 'Prise un peu moins large que d’habitude, omoplates serrées, coudes à 45°. Départ ≈ 80 kg × 8 (indicatif). Si l’épaule tire : haltères prise neutre ou Smith.' },
  { nom: 'Développé incliné haltères', muscle: 'Pecs', blocs: ['3×8-12', '3×8-12', '3×6-10'], repos: '2 min', consigne: 'Banc à 30°. Descente 2-3 s, étirement sans douleur d’épaule.' },
  { nom: 'Écarté poulie ou pec deck', muscle: 'Pecs', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1,5 min', consigne: 'Poulies basses vers le haut, ou pec deck. Amplitude contrôlée, arrête avant la gêne. Si l’épaule proteste : pec deck.' },
  { nom: 'Élévations latérales haltères', muscle: 'Épaules', blocs: ['4×12-20', '4×12-20', '4×12-20'], repos: '1 min', superset: 'A', consigne: 'Debout, légère inclinaison. Superset avec le face pull. Bloc 3 : dernière série en drop set.' },
  { nom: 'Face pull', muscle: 'Épaules', blocs: ['3×15-20', '3×15-20', '3×15-20'], repos: '1 min', superset: 'A', consigne: 'Poulie, corde, vers le visage. Superset avec les latérales. Coudes hauts, rotation externe en fin de mouvement : bon aussi pour l’épaule.' },
  { nom: 'Rowing barre T', muscle: 'Dos', blocs: ['3×8-12', '3×8-12', '3×6-10'], repos: '2 min', consigne: 'Poitrine appuyée si possible : moins de lombaires. Pause 1 s en contraction.' },
  { nom: 'Pull-over poulie haute', muscle: 'Dos', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1,5 min', consigne: 'Bras presque tendus, étirement du grand dorsal en haut.' },
  { nom: 'Barre au front', muscle: 'Triceps', blocs: ['3×8-12', '3×8-12', '3×8-12'], repos: '1,5 min', superset: 'B', consigne: 'Barre EZ, banc à 30°. Superset avec le curl. Si le coude tire : extension poulie corde.' },
  { nom: 'Curl pupitre ou curl marteau', muscle: 'Biceps', blocs: ['3×8-12', '3×8-12', '3×8-12'], repos: '1,5 min', superset: 'B', consigne: 'Barre EZ ou haltères. Descente 3 s. Superset avec le triceps.' },
];

const LOWER_B: Def[] = [
  { nom: 'Soulevé de terre roumain', muscle: 'Ischios', blocs: ['3×6-10', '4×6-10', '4×5-8'], repos: '3 min', consigne: 'Barre. Hanches en arrière, barre collée, dos neutre, descends jusqu’à l’étirement maximal des ischios. Départ ≈ 80-90 kg × 8 (indicatif).' },
  { nom: 'Hack squat', muscle: 'Quadriceps', blocs: ['3×8-12', '3×8-12', '4×6-10'], repos: '2-3 min', consigne: 'Ou squat Smith pieds avancés. Pieds bas, amplitude maximale, descente 2 s.' },
  { nom: 'Hip thrust', muscle: 'Fessiers', blocs: ['3×8-12', '3×8-12', '3×6-10'], repos: '2 min', consigne: 'Barre ou machine. Point fort à entretenir : 3 séries suffisent. Pause 1 s en haut, menton rentré.' },
  { nom: 'Leg curl allongé', muscle: 'Ischios', blocs: ['3×10-15', '3×10-15', '3×10-15'], repos: '1,5 min', consigne: 'Hanches collées au banc, descente 3 s.' },
  { nom: 'Fentes bulgares', muscle: 'Quadriceps', blocs: ['3×8-12', '3×8-12', '3×8-10'], repos: '1,5 min', cote: 'par jambe', consigne: 'Smith ou haltères. Buste légèrement penché : plus de fessiers ; droit : plus de quadriceps. Descente 2 s.' },
  { nom: 'Mollets assis', muscle: 'Mollets', blocs: ['3×10-15', '4×10-15', '4×10-15'], repos: '1,5 min', consigne: 'Cible le soléaire. Pause 1-2 s en bas.' },
  { nom: 'Abdos : gainage lesté ou ab wheel', muscle: 'Abdos', blocs: ['3×30-45', '3×30-45', '3×30-45'], repos: '1 min', unite: 'secondes', consigne: 'Bassin en rétroversion, ne creuse pas le dos. Les reps sont des secondes : note la durée tenue.' },
];

const SEANCES: { id: string; nom: string; jour: number; defs: Def[] }[] = [
  { id: 'upper-a', nom: 'Upper A', jour: 1, defs: UPPER_A },
  { id: 'lower-a', nom: 'Lower A', jour: 2, defs: LOWER_A },
  { id: 'upper-b', nom: 'Upper B', jour: 4, defs: UPPER_B },
  { id: 'lower-b', nom: 'Lower B', jour: 5, defs: LOWER_B },
];

export function construireProgramme(aujourdhui: Date) {
  const programme: Programme = {
    id: 'prog-1',
    nom: 'Upper/Lower 12 semaines',
    nbSemaines: 12,
    seancesParSemaine: 4,
    dateDebut: lundiDe(aujourdhui),
    statut: 'en_cours',
  };
  const exercices: Exercice[] = [];
  const seances: SeanceModele[] = [];
  const lignes: LigneModele[] = [];

  for (const s of SEANCES) {
    const seanceModeleId = `sm-${s.id}`;
    seances.push({ id: seanceModeleId, programmeId: programme.id, jour: s.jour, nom: s.nom });
    s.defs.forEach((d, i) => {
      const exerciceId = `ex-${slug(d.nom)}`;
      exercices.push({ id: exerciceId, nom: d.nom, muscleCible: d.muscle, musclesSecondaires: [], materiel: '', etapes: [], source: 'programme' });
      lignes.push({
        id: `lm-${s.id}-${i + 1}`,
        seanceModeleId,
        exerciceId,
        ordre: i + 1,
        blocs: d.blocs.map(parseBloc) as LigneModele['blocs'],
        unite: d.unite ?? 'reps',
        cote: d.cote,
        reposSec: parseRepos(d.repos),
        reposLabel: d.repos,
        consigne: d.consigne,
        superset: d.superset,
      });
    });
  }
  return { programme, exercices, seances, lignes };
}

/** Pré-charge le programme au premier lancement. Ne fait rien si un programme existe déjà. */
export async function ensureSeed(base: MuscuDB = db, aujourdhui = new Date()): Promise<void> {
  if ((await base.programmes.count()) > 0) return;
  const { programme, exercices, seances, lignes } = construireProgramme(aujourdhui);
  await base.transaction('rw', [base.exercices, base.programmes, base.seancesModeles, base.lignesModeles], async () => {
    await base.exercices.bulkPut(exercices);
    await base.programmes.add(programme);
    await base.seancesModeles.bulkAdd(seances);
    await base.lignesModeles.bulkAdd(lignes);
  });
}
