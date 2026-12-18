// Import d'un programme Excel dans l'app, et modèle à télécharger (même format que le tableur du programme).
import { LIGNES_CONSIGNE_IA } from './consigneIA';
import { chargerCatalogue, type EntreeCatalogue } from './catalogue';
import { db, type MuscuDB } from './db';
import { lireClasseur, rapprocher, type Feuille, type ProgrammeImporte, type Rapprochement } from './importProgramme';
import { infoSemaine, lundiDe, resumeBlocs, texteBloc } from './planning';
import type { ProgrammeCharge } from './repo';
import type { Programme } from './types';

export async function lireFichierExcel(fichier: File): Promise<ProgrammeImporte> {
  let lire: typeof import('read-excel-file/browser').default;
  try {
    lire = (await import('read-excel-file/browser')).default;
  } catch {
    throw new Error('une nouvelle version de l’app vient de s’installer : ferme l’app, rouvre-la et recommence');
  }
  let feuilles;
  try {
    feuilles = await lire(fichier);
  } catch {
    throw new Error('Ce fichier n’est pas un classeur Excel (.xlsx) lisible.');
  }
  return lireClasseur(feuilles as Feuille[], fichier.name);
}

export async function preparerImport(p: ProgrammeImporte, base: MuscuDB = db): Promise<Rapprochement[][]> {
  let catalogue: EntreeCatalogue[] = [];
  try {
    catalogue = await chargerCatalogue();
  } catch {
    /* hors ligne sans catalogue : les exercices seront créés sans visuels */
  }
  const avecHistorique = new Set((await base.seriesRealisees.toArray()).map((s) => s.exerciceId));
  return rapprocher(p, await base.exercices.toArray(), catalogue, avecHistorique);
}

/** Archive le programme en cours et installe le programme importé. L'historique (séances, séries) est conservé. */
export async function appliquerImport(p: ProgrammeImporte, r: Rapprochement[][], base: MuscuDB = db, aujourdhui = new Date()): Promise<Programme> {
  const id = `prog-${Date.now().toString(36)}`;
  const programme: Programme = {
    id,
    nom: p.nom,
    nbSemaines: p.planning.length,
    seancesParSemaine: p.seances.length,
    dateDebut: lundiDe(aujourdhui),
    statut: 'en_cours',
    planning: p.planning,
    importe: true,
  };
  await base.transaction('rw', [base.programmes, base.seancesModeles, base.lignesModeles, base.exercices], async () => {
    for (const ancien of await base.programmes.toArray()) {
      if (ancien.statut === 'en_cours') await base.programmes.update(ancien.id, { statut: 'termine' });
    }
    for (const x of r.flat()) {
      if (!(await base.exercices.get(x.exercice.id))) await base.exercices.add(x.exercice);
    }
    await base.programmes.add(programme);
    for (const [i, s] of p.seances.entries()) {
      const smId = `sm-${id}-${i + 1}`;
      await base.seancesModeles.add({ id: smId, programmeId: id, jour: i + 1, nom: s.nom });
      await base.lignesModeles.bulkAdd(
        r[i]!.map((x, j) => ({
          id: `lm-${id}-${i + 1}-${j + 1}`,
          seanceModeleId: smId,
          exerciceId: x.exercice.id,
          ordre: j + 1,
          blocs: x.ligne.blocs,
          unite: x.ligne.unite,
          cote: x.ligne.cote,
          options: x.ligne.options,
          reposSec: x.ligne.reposSec,
          reposLabel: x.ligne.reposLabel,
          consigne: [x.ligne.detail && `${x.ligne.detail.replace(/\.$/, '')}.`, x.ligne.consigne].filter(Boolean).join(' '),
          superset: x.ligne.superset,
        })),
      );
    }
  });
  return programme;
}

// ---------- Modèle à télécharger ----------

const MODE_EMPLOI = [
  ['Importer ton programme dans 1more'],
  [''],
  ['1. Un onglet par séance (son nom devient le nom de la séance, ex. « S1 Upper A » → « Upper A »).'],
  ['2. Dans chaque onglet, une ligne d’en-tête qui commence par « Exercice », puis une colonne par bloc (« Bloc 1 », « Bloc 2 »…), « Repos » et « Consignes ».'],
  ['3. Une case de bloc s’écrit séries × reps : 3×8-12, 4×10, 3×30-45 s, 3×8-12 par jambe. Cardio : 15 min, 25-30 min, 6×1 min (« Cardio facile : vélo ou elliptique » pour proposer les appareils).'],
  ['4. Repos : 90 s, 2 min, 2-3 min. Colonnes facultatives : « Muscle » (Pecs, Dos, Épaules, Biceps, Triceps, Quadriceps, Ischios, Fessiers, Mollets, Abdos, Trapèzes) et « Superset » (même lettre = enchaînés sans repos).'],
  ['5. Onglet « Planning » facultatif : une ligne par semaine avec son bloc (« Bloc 1 — Fondations »), son type (Progression ou Décharge), les RIR et l’objectif. Sans lui : 4 semaines par bloc, la 4e en décharge.'],
  ['6. Dans l’app : Programme > Importer un programme Excel. Ton historique est conservé, l’ancien programme est archivé.'],
  [''],
  ['Pas envie de tout saisir ? L’onglet « Pour une IA » contient une consigne à coller dans ChatGPT, Claude… avec ton programme actuel : l’IA te rend un fichier prêt à importer.'],
];
const ONGLETS_TEXTE = ['Mode d’emploi', 'Pour une IA'];

/** Le programme en cours au format d'import (valeurs brutes, une feuille par onglet). */
export function feuillesModele(charge: ProgrammeCharge): Feuille[] {
  const p = charge.programme;
  const nbBlocs = Math.max(1, ...charge.seances.flatMap((s) => s.lignes.map((l) => l.blocs.length)));
  const blocs = resumeBlocs(p, p.nbSemaines);
  const enteteBlocs = Array.from({ length: nbBlocs }, (_, i) => `Bloc ${i + 1}${blocs[i] ? ` (${blocs[i]!.semaines})` : ''}`);
  const planning: Feuille = {
    sheet: 'Planning',
    data: [
      [`Planning des ${p.nbSemaines} semaines`],
      ['Semaine', 'Bloc', 'Type', 'RIR composés', 'RIR isolations', 'Objectif de la semaine'],
      ...Array.from({ length: p.nbSemaines }, (_, i) => {
        const info = infoSemaine(i + 1, p);
        return [`S${i + 1}`, `Bloc ${info.bloc + 1} — ${info.nomBloc}`, info.decharge ? 'Décharge' : 'Progression', info.rirComposes, info.rirIso, info.objectif];
      }),
    ],
  };
  const seances = charge.seances.map((s, i): Feuille => ({
    sheet: `S${i + 1} ${s.modele.nom}`.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31),
    data: [
      [`Séance ${i + 1} — ${s.modele.nom}`],
      ['Exercice', ...enteteBlocs, 'Repos', 'Consignes', 'Muscle', 'Superset'],
      ...s.lignes.map((l) => [
        l.unite === 'cardio' && l.options?.length ? `${l.exercice.nom} : ${l.options.map((o) => o.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' ou $1')}` : l.exercice.nom,
        ...Array.from({ length: nbBlocs }, (_, k) => texteBloc(l.blocs[Math.min(k, l.blocs.length - 1)]!, l)),
        l.reposLabel,
        l.consigne,
        l.exercice.muscleCible,
        l.superset ?? '',
      ]),
    ],
  }));
  return [{ sheet: 'Mode d’emploi', data: MODE_EMPLOI }, { sheet: 'Pour une IA', data: LIGNES_CONSIGNE_IA.map((l) => [l]) }, planning, ...seances];
}

export async function genererModele(charge: ProgrammeCharge): Promise<{ blob: Blob; nom: string }> {
  const { default: ecrire } = await import('write-excel-file/browser');
  const feuilles = feuillesModele(charge).map((f) => ({
    sheet: f.sheet,
    data: f.data.map((ligne, i) =>
      ligne.map((v) => {
        const texteLong = ONGLETS_TEXTE.includes(f.sheet);
        const titre = f.sheet === 'Mode d’emploi' ? i === 0 : f.sheet === 'Pour une IA' ? /^[A-ZÉÈ][^a-zé]{5,}/.test(String(ligne[0] ?? '').slice(0, 12)) : i <= 1;
        if (titre) return { value: String(v ?? ''), fontWeight: 'bold' as const };
        if (v === null || v === undefined || v === '') return null;
        return texteLong ? { value: String(v), wrap: true } : String(v);
      }),
    ),
    columns: ONGLETS_TEXTE.includes(f.sheet) ? [{ width: 140 }] : f.sheet === 'Planning' ? [10, 26, 13, 13, 16, 60].map((width) => ({ width })) : [40, ...f.data[1]!.slice(1, -4).map(() => 16), 12, 70, 12, 9].map((width) => ({ width })),
  }));
  const blob = await ecrire(feuilles, { fontFamily: 'Arial', fontSize: 11 }).toBlob();
  return { blob, nom: `Modele programme 1more ${new Date().toISOString().slice(0, 10)}.xlsx` };
}
