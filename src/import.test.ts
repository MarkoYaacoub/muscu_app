import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { enrichirExercices } from './catalogue';
import { MuscuDB } from './db';
import { appliquerImport, feuillesModele } from './importer';
import { devinerMuscle, lireBloc, lireClasseur, lireRepos, rapprocher, separerNom, type Feuille } from './importProgramme';
import { cible, infoSemaine, libelleCible } from './planning';
import { ajouterSerie, chargerProgramme, demarrerSeance } from './repo';
import { ensureSeed, migrerProgramme, SEED_VERSION } from './seed';

describe('lecture des cellules', () => {
  it('lit séries × reps sous plusieurs formes', () => {
    expect(lireBloc('3×8-12')?.bloc).toEqual({ series: 3, repsMin: 8, repsMax: 12 });
    expect(lireBloc('4x10')?.bloc).toEqual({ series: 4, repsMin: 10, repsMax: 10 });
    expect(lireBloc('4 x 8 à 12')?.bloc).toEqual({ series: 4, repsMin: 8, repsMax: 12 });
    expect(lireBloc('3×30-45 s')).toMatchObject({ secondes: true });
    expect(lireBloc('3×8-12 par jambe')?.cote).toBe('par jambe');
    expect(lireBloc('3×10-15 + 1 série myo-reps')?.bloc.series).toBe(3);
    expect(lireBloc('—')).toBeUndefined();
  });

  it('lit le repos en minutes ou en secondes', () => {
    expect(lireRepos('2-3 min').sec).toBe(150);
    expect(lireRepos('90 s').sec).toBe(90);
    expect(lireRepos(2).sec).toBe(120);
    expect(lireRepos(75).sec).toBe(75);
    expect(lireRepos('').sec).toBe(90);
  });

  it('sépare le nom de ses précisions et devine le muscle', () => {
    expect(separerNom('Curl marteau à la corde (poulie basse) ou aux haltères')).toEqual({ nom: 'Curl marteau à la corde', detail: 'Poulie basse ou aux haltères' });
    expect(separerNom('Leg extension')).toEqual({ nom: 'Leg extension' });
    expect(devinerMuscle('Leg extension')).toBe('Quadriceps');
    expect(devinerMuscle('Extension triceps à la poulie')).toBe('Triceps');
    expect(devinerMuscle('Pushdown prise inversée ou extension unilatérale')).toBe('Triceps');
    expect(devinerMuscle('Soulevé de terre roumain')).toBe('Ischios');
  });
});

const classeur = (avecPlanning: boolean): Feuille[] => [
  { sheet: 'Notes', data: [['Mon programme'], ['Bon courage']] },
  ...(avecPlanning
    ? [
        {
          sheet: 'Planning',
          data: [
            ['Planning'],
            ['Semaine', 'Bloc', 'Type', 'RIR composés', 'RIR isolations', 'Objectif'],
            ['S1', 'Bloc 1 — Base', 'Progression', 3, 2, 'Technique'],
            ['S2', 'Bloc 1 — Base', 'Progression', 2, 1, ''],
            ['S3', 'Bloc 1 — Base', 'Décharge', 4, 4, ''],
            ['S4', 'Bloc 2 — Force', 'Progression', 2, 1, ''],
            ['S5', 'Bloc 2 — Force', 'Progression', 1, 0, ''],
            ['S6', 'Bloc 2 — Force', 'Décharge', 4, 4, ''],
          ],
        },
      ]
    : []),
  {
    sheet: 'J1 Push',
    data: [
      ['Jour 1 — Push'],
      ['Exercice', 'Bloc 1', 'Bloc 2', 'Repos', 'Consignes'],
      ['Développé couché barre', '4×6-8', '5×4-6', '3 min', ''],
      ['Élévations latérales haltères', '3×12-15', '', '1 min', 'Superset avec le pushdown.'],
      ['Pushdown corde', '3×10-12', '3×10-12', '1 min', ''],
      ['Ligne sans schéma', 'à voir', '', '', ''],
    ],
  },
  {
    sheet: 'J2 Pull',
    data: [
      ['Exercice', 'Séries', 'Repos', 'Muscle', 'Superset'],
      ['Tractions lestées', '4×6-10', '2 min', 'Dos', ''],
      ['Curl haltères', '3×10', '90 s', 'Biceps', 'A'],
      ['Face pull', '3×15', '60 s', '', 'A'],
    ],
  },
];

describe('lecture d’un classeur', () => {
  it('lit le planning, les séances, les blocs et les supersets', () => {
    const p = lireClasseur(classeur(true), 'Mon_programme_PPL.xlsx');
    expect(p.nom).toBe('Mon programme PPL');
    expect(p.planningFourni).toBe(true);
    expect(p.planning).toHaveLength(6);
    expect(p.planning.map((s) => `${s.bloc}${s.decharge ? 'D' : ''}`)).toEqual(['0', '0', '0D', '1', '1', '1D']);
    expect(p.planning[3]!.nomBloc).toBe('Force');
    expect(p.seances.map((s) => s.nom)).toEqual(['Push', 'Pull']);
    const push = p.seances[0]!;
    expect(push.lignes).toHaveLength(3);
    expect(push.lignes[0]!.blocs).toEqual([{ series: 4, repsMin: 6, repsMax: 8 }, { series: 5, repsMin: 4, repsMax: 6 }]);
    expect(push.lignes[1]!.blocs).toHaveLength(2); // le bloc vide reprend le précédent
    expect(push.lignes[1]!.superset).toBe('A');
    expect(push.lignes[2]!.superset).toBe('A');
    expect(p.seances[1]!.lignes.map((l) => l.superset ?? '-')).toEqual(['-', 'A', 'A']);
    expect(p.seances[1]!.lignes[0]!.muscle).toBe('Dos');
    expect(p.avertissements.join(' ')).toContain('Ligne sans schéma');
  });

  it('crée un planning par défaut sans onglet Planning, et refuse un fichier sans séance', () => {
    const p = lireClasseur(classeur(false), 'x.xlsx');
    expect(p.planningFourni).toBe(false);
    expect(p.planning).toHaveLength(8); // 2 blocs × 4 semaines
    expect(p.planning[3]!.decharge).toBe(true);
    expect(() => lireClasseur([{ sheet: 'Notes', data: [['rien']] }], 'x.xlsx')).toThrow(/Aucune séance/);
  });
});

describe('import dans l’app', () => {
  it('relit le modèle téléchargé à l’identique (aller-retour)', async () => {
    const base = new MuscuDB(`t-${Math.random()}`);
    await base.open();
    await ensureSeed(base, new Date(2026, 11, 16));
    await enrichirExercices(base);
    const charge = (await chargerProgramme(base))!;
    const p = lireClasseur(feuillesModele(charge), 'modele.xlsx');
    expect(p.avertissements).toEqual([]);
    expect(p.planning).toHaveLength(12);
    expect(p.seances.map((s) => s.lignes.length)).toEqual(charge.seances.map((s) => s.lignes.length));
    expect(p.seances[0]!.lignes.map((l) => l.superset ?? '-')).toEqual(charge.seances[0]!.lignes.map((l) => l.superset ?? '-'));
    expect(p.seances[3]!.lignes.at(-1)!.unite).toBe('cardio');
    expect(p.seances[3]!.lignes.at(-1)!.options).toEqual(['Vélo', 'Elliptique', 'Marche inclinée']);
    expect(p.seances[3]!.lignes.at(-3)!.unite).toBe('secondes');
    const r = rapprocher(p, await base.exercices.toArray(), []);
    expect(r.flat().every((x) => x.statut === 'connu')).toBe(true);
  });

  it('remplace le programme en gardant l’historique, et suit le planning importé', async () => {
    const base = new MuscuDB(`t-${Math.random()}`);
    await base.open();
    await ensureSeed(base, new Date(2026, 11, 16));
    const s = await demarrerSeance('prog-1', 'sm-lower-a', 1, base);
    await ajouterSerie({ seanceId: s.id, exerciceId: 'ex-squat-barre', numero: 1, charge: 90, reps: 8, rpe: 8 }, base);

    const p = lireClasseur(classeur(true), 'PPL.xlsx');
    const nouveau = await appliquerImport(p, rapprocher(p, await base.exercices.toArray(), []), base, new Date(2026, 11, 16));
    const c = (await chargerProgramme(base))!;
    expect(c.programme.id).toBe(nouveau.id);
    expect(c.programme.nbSemaines).toBe(6);
    expect(c.seances.map((x) => x.modele.nom)).toEqual(['Push', 'Pull']);
    expect((await base.programmes.get('prog-1'))!.statut).toBe('termine');
    expect(await base.seriesRealisees.count()).toBe(1);
    // Semaine 4 = bloc 2 : 5×4-6 pour le développé couché ; semaine 3 = décharge.
    const dc = c.seances[0]!.lignes[0]!;
    expect(cible(dc, infoSemaine(4, c.programme))).toEqual({ series: 5, repsMin: 4, repsMax: 6 });
    expect(infoSemaine(3, c.programme).decharge).toBe(true);
    // Une mise à jour du programme pré-chargé ne touche jamais un programme importé.
    expect(await migrerProgramme(base)).toBe(false);
  });
});

describe('cardio', () => {
  it('lit les durées de cardio', () => {
    expect(lireBloc('15 min')).toMatchObject({ bloc: { series: 1, repsMin: 15, repsMax: 15 }, minutes: true });
    expect(lireBloc('25-30 min')?.bloc).toEqual({ series: 1, repsMin: 25, repsMax: 30 });
    expect(lireBloc('6×1 min')?.bloc).toEqual({ series: 6, repsMin: 1, repsMax: 1 });
    expect(lireBloc('3×10-12 par côté')?.cote).toBe('par côté');
    expect(devinerMuscle('Développé couché barre')).toBe('Pecs'); // « velo » ne doit pas être trouvé dans « développé »
    expect(devinerMuscle('Pallof press à la poulie (obliques)')).toBe('Abdos');
    expect(devinerMuscle('Vélo')).toBe('Cardio');
  });

  it('importe une ligne de cardio avec ses appareils au choix', () => {
    const p = lireClasseur(
      [{ sheet: 'S1 Haut', data: [['Exercice', 'Bloc 1', 'Repos', 'Consignes'], ['Curl', '3×10', '1 min', ''], ['Cardio facile : marche inclinée, vélo ou elliptique', '15 min', '-', 'Zone 2.']] }],
      'x.xlsx',
    );
    const cardio = p.seances[0]!.lignes[1]!;
    expect(cardio).toMatchObject({ nom: 'Cardio facile', unite: 'cardio', muscle: 'Cardio', reposSec: 0, options: ['Marche inclinée', 'Vélo', 'Elliptique'] });
    expect(cible({ ...cardio, id: 'l', seanceModeleId: 's', exerciceId: 'e', ordre: 1 }, infoSemaine(4))).toEqual({ series: 1, repsMin: 15, repsMax: 15 });
    expect(libelleCible({ ...cardio, id: 'l', seanceModeleId: 's', exerciceId: 'e', ordre: 1 }, infoSemaine(1))).toBe('15 min');
  });

  it('met à jour un programme installé en v2 avec le cardio, sans toucher à l’historique', async () => {
    const base = new MuscuDB(`t-${Math.random()}`);
    await base.open();
    await ensureSeed(base, new Date(2026, 11, 16));
    const cardioIds = (await base.lignesModeles.toArray()).filter((l) => l.unite === 'cardio' || l.exerciceId === 'ex-pallof-press-a-la-poulie').map((l) => l.id);
    await base.lignesModeles.bulkDelete(cardioIds);
    await base.programmes.update('prog-1', { seedVersion: 2 });
    const s = await demarrerSeance('prog-1', 'sm-upper-a', 1, base);
    await ajouterSerie({ seanceId: s.id, exerciceId: 'ex-squat-barre', numero: 1, charge: 90, reps: 8, rpe: 8 }, base);
    await ensureSeed(base);
    const c = (await chargerProgramme(base))!;
    expect(c.seances.map((x) => x.lignes.length)).toEqual([10, 9, 11, 9]);
    expect(c.seances[0]!.lignes.at(-1)!.exercice.id).toBe(c.seances[3]!.lignes.at(-1)!.exercice.id); // le même exercice cardio, un seul historique
    expect(c.programme.seedVersion).toBe(SEED_VERSION);
    expect(await base.seriesRealisees.count()).toBe(1);
  });
});


describe('consigne pour une IA', () => {
  it('l’exemple de la consigne est lu par l’import tel quel', async () => {
    const { EXEMPLE_ENTETE, EXEMPLE_LIGNES } = await import('./consigneIA');
    const p = lireClasseur([{ sheet: 'S1 Upper A', data: [['Upper A'], EXEMPLE_ENTETE, ...EXEMPLE_LIGNES] }], 'exemple.xlsx');
    expect(p.avertissements).toEqual([]);
    expect(p.seances).toHaveLength(1);
    const l = p.seances[0]!.lignes;
    expect(p.seances[0]!.nom).toBe('Upper A');
    expect(l).toHaveLength(6);
    expect(l[0]!.blocs[0]).toMatchObject({ series: 4, repsMin: 6, repsMax: 8, lourde: { series: 1, repsMin: 3, repsMax: 5 }, allegement: 0.9 });
    expect(l[0]!.muscle).toBe('Pecs');
    expect(l[1]!.cote).toBe('par bras');
    expect(l[2]!.superset).toBe('A');
    expect(l[3]!.superset).toBe('A');
    expect(l[4]!.unite).toBe('secondes');
    expect(l[5]).toMatchObject({ unite: 'cardio', nom: 'Cardio facile', options: ['Vélo', 'Elliptique'] });
  });

  it('le modèle contient l’onglet « Pour une IA » et reste lisible par l’import', async () => {
    const base = new MuscuDB(`t-${Math.random()}`);
    await base.open();
    await ensureSeed(base, new Date(2026, 11, 16));
    const charge = (await chargerProgramme(base))!;
    const feuilles = feuillesModele(charge);
    expect(feuilles.map((f) => f.sheet).slice(0, 2)).toEqual(['Mode d’emploi', 'Pour une IA']);
    const consigne = feuilles[1]!.data.map((l) => String(l[0] ?? '')).join('\n');
    expect(consigne).toContain('Pecs, Dos');
    expect(consigne).toContain('1×3-5 + 3×6-8 (-10 %)');
    const p = lireClasseur(feuilles, 'modele.xlsx');
    expect(p.avertissements).toEqual([]);
    expect(p.seances).toHaveLength(charge.seances.length);
  });
});
