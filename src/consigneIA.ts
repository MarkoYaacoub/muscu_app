// Consigne à coller dans une IA (ChatGPT, Claude…) avec son programme pour obtenir un fichier que l'import sait lire.
// L'exemple est de la vraie donnée : un test le fait lire par l'import, pour que la consigne ne dérive pas du format.
import { MUSCLES_CONNUS, type Cellule } from './importProgramme';

export const EXEMPLE_ENTETE: Cellule[] = ['Exercice', 'Bloc 1', 'Bloc 2', 'Repos', 'Consignes', 'Muscle', 'Superset'];
export const EXEMPLE_LIGNES: Cellule[][] = [
  ['Développé couché barre', '1×3-5 + 3×6-8 (-10 %)', '4×6-8', '2-3 min', 'Omoplates serrées, pieds ancrés', 'Pecs', ''],
  ['Rowing haltère (appui sur banc)', '3×8-12 par bras', '4×8-10 par bras', '90 s', '', 'Dos', ''],
  ['Curl haltères', '3×10-12', '3×8-12', '60 s', '', 'Biceps', 'A'],
  ['Extension triceps poulie', '3×10-12', '3×8-12', '60 s', '', 'Triceps', 'A'],
  ['Gainage planche', '3×30-45 s', '3×45-60 s', '60 s', '', 'Abdos', ''],
  ['Cardio facile : vélo ou elliptique', '15 min', '20 min', '', '', 'Cardio', ''],
];
const ligneTableau = (c: Cellule[]) => c.map((x) => String(x ?? '')).join(' | ');

export const LIGNES_CONSIGNE_IA: string[] = [
  'Tu convertis des programmes de musculation. Je te donne mon programme (texte, photo, PDF ou tableur) : réécris-le dans le format Excel ci-dessous, que mon app 1more sait importer. Recopie, ne réinvente rien.',
  '',
  'FORMAT DU FICHIER (.xlsx)',
  '• Un onglet par séance. Le nom de l’onglet est le nom de la séance : « S1 Upper A », « S2 Lower A »… (31 caractères max, sans [ ] : * ? / \\).',
  '• Dans chaque onglet : ligne 1 = titre libre, ligne 2 = en-tête, puis un exercice par ligne.',
  '• En-tête, dans cet ordre : Exercice | Bloc 1 | Bloc 2 (autant de colonnes « Bloc » que nécessaire) | Repos | Consignes | Muscle | Superset.',
  '',
  'LA COLONNE « BLOC »',
  '• Un bloc est une phase de plusieurs semaines (souvent 4) avec ses séries × reps. Si mon programme garde le même schéma toute la durée, une seule colonne « Bloc 1 ».',
  '• Chaque case s’écrit séries × reps : 3×8-12, 4×10, 3×30-45 s (exercice à la durée, comme le gainage), 3×8-12 par jambe (ou par bras).',
  '• Série lourde suivie de séries allégées, seulement si mon programme en prévoit : 1×3-5 + 3×6-8 (-10 %) = 1 série lourde de 3 à 5 reps, puis 3 séries de 6 à 8 reps avec une charge allégée de 10 %.',
  '• Cardio : 15 min, 25-30 min ou 6×1 min. Pour proposer des appareils : « Cardio facile : vélo ou elliptique » dans la colonne Exercice. Repos vide.',
  '',
  'LES AUTRES COLONNES',
  '• Repos : 90 s, 2 min ou 2-3 min.',
  '• Consignes : texte libre (tempo, placement, remarques). Un détail du matériel peut aller entre parenthèses dans le nom : « Développé incliné haltères (banc à 30°) ».',
  `• Muscle (facultatif), un seul parmi : ${MUSCLES_CONNUS.join(', ')}.`,
  '• Superset (facultatif) : la même lettre (A, B…) sur deux exercices enchaînés sans repos, placés l’un sous l’autre. Vide sinon.',
  '',
  'ONGLET « PLANNING » (SI NÉCESSAIRE)',
  '• Crée-le seulement si mon programme décrit des semaines, une progression ou des décharges.',
  '• Ligne 1 = titre, ligne 2 = en-tête : Semaine | Bloc | Type | RIR composés | RIR isolations | Objectif de la semaine.',
  '• Une ligne par semaine : S1 | Bloc 1 — Fondations | Progression (ou Décharge) | 2 | 1-2 | texte libre.',
  '• RIR = répétitions en réserve : combien de reps je pourrais encore faire en fin de série (2 = je m’arrête à 2 reps de l’échec).',
  '',
  'RÈGLES',
  '• Garde mes exercices, mes séries, mes reps et mes repos tels quels. Écris les noms d’exercices en français.',
  '• Pas de charges (kg) dans le fichier : l’app les calcule et les suit.',
  '• S’il manque une information indispensable (séries × reps d’un exercice, nombre de séances), pose-moi la question avant de produire le fichier.',
  '',
  'EXEMPLE (ONGLET « S1 UPPER A », COLONNES SÉPARÉES PAR « | »)',
  ligneTableau(EXEMPLE_ENTETE),
  ...EXEMPLE_LIGNES.map(ligneTableau),
  '',
  'RÉPONSE ATTENDUE',
  '• Le fichier .xlsx à télécharger. Si tu ne peux pas créer de fichier, donne un tableau Markdown par onglet que je collerai dans Excel.',
  '• Termine par 3 lignes maximum sur ce que tu as dû supposer ou ce qui était ambigu.',
  '',
  'Voici mon programme :',
];

export const CONSIGNE_IA = LIGNES_CONSIGNE_IA.join('\n');
