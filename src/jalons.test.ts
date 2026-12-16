import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { enrichirExercices } from './catalogue';
import { MuscuDB } from './db';
import { ajouterLigne, changerExercice, changerSemaineActuelle, deplacerLigne, libelleRepos, nouveauCycle, supprimerLigne } from './edition';
import { construireClasseur, donneesExport, resumeSeries } from './exportExcel';
import { semaineCourante } from './planning';
import { ajouterSerie, chargerProgramme, demarrerSeance, lignesDeSeance, referenceExercice, remplacer, seriesDeLigne, seriesDeSeance, supprimerSerie } from './repo';
import { creerSauvegarde, lireSauvegarde, restaurer } from './sauvegarde';
import { ensureSeed } from './seed';
import { e1rm, objectifs, parSeance, parSemaine, plateau, records, recordsBattus, suggestion } from './stats';
import type { Exercice, SerieRealisee } from './types';

const serie = (p: Partial<SerieRealisee>): SerieRealisee => ({ id: Math.random().toString(), seanceRealiseeId: 's1', exerciceId: 'ex', numero: 1, charge: 80, reps: 8, rpe: 8, horodatage: 1, ...p });
const traction: Exercice = { id: 'cat-h0652', nom: 'Tractions', muscleCible: 'Dos', musclesSecondaires: ['Biceps'], materiel: 'Poids du corps', etapes: [], source: 'catalogue' };

describe('progression', () => {
  it('estime le 1RM (Epley)', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(90, 8)).toBeCloseTo(114, 0);
    expect(e1rm(0, 8)).toBe(0);
  });

  it('propose +2,5 kg quand toute la fourchette est atteinte (double progression)', () => {
    const der = [serie({ reps: 10, rpe: 7 }), serie({ reps: 10, rpe: 7.5 }), serie({ reps: 10, rpe: 7.5 })];
    expect(suggestion(der, 6, 10, 7, 2.5)).toMatchObject({ charge: 82.5, reps: 6 });
    expect(suggestion([serie({ reps: 8 }), serie({ reps: 7 })], 6, 10, 8, 2.5)).toMatchObject({ charge: 80, reps: 8 });
    expect(suggestion([serie({ reps: 5, rpe: 10 })], 6, 10, 8, 2.5)).toMatchObject({ charge: 80, reps: 6 });
    expect(suggestion([], 6, 10, 8, 2.5)).toBeUndefined();
  });

  it('agrège par séance, par semaine et trouve les records', () => {
    const seances = new Map([
      ['a', { id: 'a', programmeId: 'p', seanceModeleId: 'm', semaine: 1, date: '2026-12-14', debutMs: 1, ordreSuivi: [], statut: 'terminee' as const }],
      ['b', { id: 'b', programmeId: 'p', seanceModeleId: 'm', semaine: 2, date: '2026-12-21', debutMs: 2, ordreSuivi: [], statut: 'terminee' as const }],
    ]);
    const series = [
      serie({ seanceRealiseeId: 'a', charge: 80, reps: 8, horodatage: 1 }),
      serie({ seanceRealiseeId: 'a', charge: 80, reps: 7, horodatage: 2 }),
      serie({ seanceRealiseeId: 'b', charge: 85, reps: 6, horodatage: 3 }),
    ];
    const pts = parSeance(series, seances);
    expect(pts.map((p) => p.chargeMax)).toEqual([80, 85]);
    expect(pts[0]!.volume).toBe(80 * 15);
    const sem = parSemaine(pts, 'p');
    expect(sem[0]).toMatchObject({ chargeMax: 80, volume: 1200 });
    expect(sem[2]).toMatchObject({ chargeMax: null, volume: null });
    const r = records(pts);
    expect(r.charge).toMatchObject({ valeur: 85, reps: 6, date: '2026-12-21' });
    expect(r.volume?.date).toBe('2026-12-14');
    expect(recordsBattus([serie({ charge: 90, reps: 6 })], [serie({ charge: 85, reps: 6 })])).toHaveLength(1);
    expect(recordsBattus([serie({ charge: 80, reps: 6 })], [serie({ charge: 85, reps: 6 })])).toHaveLength(0);
  });

  it('résume les séries comme dans le tableur', () => {
    expect(resumeSeries([serie({ charge: 85, reps: 8, horodatage: 1 }), serie({ charge: 85, reps: 7, horodatage: 2 }), serie({ charge: 80, reps: 10, horodatage: 3 })])).toBe('85 × 8/7 · 80 × 10');
    expect(resumeSeries([serie({ charge: 22.5, reps: 10 })])).toBe('22,5 × 10');
  });
});

describe('remplacement, édition, sauvegarde et export', () => {
  let base: MuscuDB;
  beforeEach(async () => {
    base = new MuscuDB(`test-${Math.random()}`);
    await base.open();
    await ensureSeed(base, new Date(2026, 11, 16));
    await enrichirExercices(base);
  });

  it('complète les exercices du programme avec consignes et image', async () => {
    const squat = await base.exercices.get('ex-squat-barre');
    expect(squat?.etapes.length).toBeGreaterThan(3);
    expect(squat?.visuel).toBe('Barbell_Full_Squat');
    expect(squat?.musclesSecondaires).not.toContain('Quadriceps');
  });

  it('remplace pour la séance seule, puis pour tout le programme, et garde les séries sous l’exercice fait', async () => {
    const prog = (await chargerProgramme(base))!;
    const s1 = await demarrerSeance(prog.programme.id, 'sm-upper-a', 1, base);
    let l = (await lignesDeSeance(s1, base))!.lignes.find((x) => x.exerciceId === 'ex-tirage-vertical-poulie-haute')!;

    await remplacer({ seance: s1, ligne: l, exercice: traction, portee: 'seance' }, base);
    l = (await lignesDeSeance(s1, base))!.lignes.find((x) => x.id === l.id)!;
    expect(l.exercice.nom).toBe('Tractions');
    expect(l.exerciceBase.id).toBe('ex-tirage-vertical-poulie-haute');
    await ajouterSerie({ seanceId: s1.id, exerciceId: l.exercice.id, exercicePrevuId: l.exerciceBase.id, ligneId: l.id, numero: 1, charge: 0, reps: 8, rpe: 8 }, base);
    expect(seriesDeLigne(await seriesDeSeance(s1.id, base), l)).toHaveLength(1);

    // L'autre séance n'est pas touchée.
    const s2 = await demarrerSeance(prog.programme.id, 'sm-upper-a', 2, base);
    expect((await lignesDeSeance(s2, base))!.lignes.find((x) => x.id === l.id)!.exercice.id).toBe('ex-tirage-vertical-poulie-haute');

    // Tout le programme.
    await remplacer({ seance: s2, ligne: (await lignesDeSeance(s2, base))!.lignes.find((x) => x.id === l.id)!, exercice: traction, portee: 'programme' }, base);
    const s3 = await demarrerSeance(prog.programme.id, 'sm-upper-a', 3, base);
    expect((await lignesDeSeance(s3, base))!.lignes.find((x) => x.id === l.id)!.exercice.id).toBe(traction.id);

    // Retour à l'exercice prévu pour tout le programme.
    const l3 = (await lignesDeSeance(s3, base))!.lignes.find((x) => x.id === l.id)!;
    await remplacer({ seance: s3, ligne: l3, exercice: l3.exerciceBase, portee: 'programme' }, base);
    expect((await lignesDeSeance(s3, base))!.lignes.find((x) => x.id === l.id)!.exercice.id).toBe('ex-tirage-vertical-poulie-haute');
    expect(await base.remplacements.count()).toBe(1); // celui de la séance 1 seulement
  });

  it('modifie le programme : ajout, ordre, changement, suppression', async () => {
    const id = await ajouterLigne('sm-lower-b', traction, 90, base);
    let lignes = (await chargerProgramme(base))!.seances.find((s) => s.modele.id === 'sm-lower-b')!.lignes;
    expect(lignes.at(-1)!.id).toBe(id);
    await deplacerLigne(id, -1, base);
    lignes = (await chargerProgramme(base))!.seances.find((s) => s.modele.id === 'sm-lower-b')!.lignes;
    expect(lignes.at(-2)!.id).toBe(id);
    await changerExercice(lignes[0]!.id, traction, base);
    await supprimerLigne(id, base);
    lignes = (await chargerProgramme(base))!.seances.find((s) => s.modele.id === 'sm-lower-b')!.lignes;
    expect(lignes).toHaveLength(9);
    expect(lignes[0]!.exercice.id).toBe(traction.id);
    expect(libelleRepos(150)).toBe('2,5 min');
    expect(libelleRepos(45)).toBe('45 s');
  });

  it('règle la semaine actuelle et lance un nouveau cycle sans perdre l’historique', async () => {
    const p = (await chargerProgramme(base))!.programme;
    await changerSemaineActuelle(p, 5, new Date(2026, 11, 16), base);
    const p2 = (await base.programmes.get(p.id))!;
    expect(semaineCourante(p2.dateDebut, new Date(2026, 11, 16))).toBe(5);
    const s = await demarrerSeance(p.id, 'sm-lower-a', 5, base);
    await ajouterSerie({ seanceId: s.id, exerciceId: 'ex-squat-barre', numero: 1, charge: 90, reps: 8, rpe: 8 }, base);

    const nouveau = await nouveauCycle(p2, true, new Date(2026, 11, 16), base);
    const c = (await chargerProgramme(base))!;
    expect(c.programme.id).toBe(nouveau.id);
    expect(c.seances.map((x) => x.lignes.length)).toEqual([10, 9, 11, 9]);
    expect((await base.programmes.get(p.id))!.statut).toBe('termine');
    expect(await base.seriesRealisees.count()).toBe(1);

    const vierge = await nouveauCycle(nouveau, false, new Date(2026, 11, 16), base);
    expect((await chargerProgramme(base, vierge.id))!.seances.every((x) => x.lignes.length === 0)).toBe(true);
  });

  it('sauvegarde puis restaure toutes les données à l’identique', async () => {
    const prog = (await chargerProgramme(base))!;
    const s = await demarrerSeance(prog.programme.id, 'sm-lower-a', 1, base);
    await ajouterSerie({ seanceId: s.id, exerciceId: 'ex-squat-barre', numero: 1, charge: 85, reps: 8, rpe: 7 }, base);
    const texte = JSON.stringify(await creerSauvegarde(base, 'test'));

    const autre = new MuscuDB(`test-${Math.random()}`);
    await autre.open();
    await ensureSeed(autre);
    const res = await restaurer(lireSauvegarde(texte), autre);
    expect(res).toEqual({ seances: 1, series: 1 });
    expect((await autre.seriesRealisees.toArray())[0]!.charge).toBe(85);
    expect(() => lireSauvegarde('{"app":"autre"}')).toThrow();
    expect(() => lireSauvegarde('pas du json')).toThrow();
  });

  it('construit le classeur Excel : une ligne par série, récap, vue par semaine', async () => {
    const prog = (await chargerProgramme(base))!;
    const s = await demarrerSeance(prog.programme.id, 'sm-lower-a', 1, base);
    await ajouterSerie({ seanceId: s.id, exerciceId: 'ex-squat-barre', numero: 1, charge: 85, reps: 8, rpe: 7 }, base);
    await ajouterSerie({ seanceId: s.id, exerciceId: 'ex-squat-barre', numero: 2, charge: 85, reps: 7, rpe: 8 }, base);
    const ser = await seriesDeSeance(s.id, base);
    await supprimerSerie(ser.find((x) => x.reps === 8)!.id, base);
    expect((await seriesDeSeance(s.id, base)).map((x) => x.numero)).toEqual([1]);
    await ajouterSerie({ seanceId: s.id, exerciceId: 'ex-squat-barre', numero: 2, charge: 87.5, reps: 6, rpe: 8.5 }, base);

    const classeur = construireClasseur((await donneesExport(undefined, base))!);
    expect(classeur.map((f) => f.sheet)).toEqual(['Séries', 'Récap', 'Par semaine', 'Séances', 'Programme']);
    const donnees = (f: (typeof classeur)[number]) => (f as { data: unknown[][] }).data;
    expect(donnees(classeur[0]!)).toHaveLength(3);
    // L'app parle en RIR : la colonne d'effort est le RIR (10 − RPE stocké)
    const series = donnees(classeur[0]!) as { value?: unknown }[][];
    const col = series[0]!.findIndex((c) => c.value === 'RIR');
    expect(col).toBeGreaterThan(0);
    expect(series.slice(1).map((l) => l[col]?.value)).toEqual([2, 1.5]);
    expect(donnees(classeur[1]!)).toHaveLength(2);
    expect(JSON.stringify(donnees(classeur[2]!))).toContain('85 × 7 · 87,5 × 6');
    expect(donnees(classeur[4]!)).toHaveLength(40);
  });
});

describe('objectifs par série', () => {
  const c = { series: 3, repsMin: 6, repsMax: 10 };
  const prec = (reps: number[], charge = 80, rpe = 8) => reps.map((r, i) => serie({ numero: i + 1, charge, reps: r, rpe }));

  it('vise une rep de plus sur chaque série, à la même charge', () => {
    const o = objectifs(prec([10, 9, 8]), c, 8, 2.5, false)!;
    expect(o.series.map((s) => `${s.charge}x${s.reps}`)).toEqual(['80x10', '80x10', '80x9']);
    expect(o.series[1]!.precedente?.reps).toBe(9);
  });

  it('monte d’un cran quand toute la fourchette est faite, et repart du bas', () => {
    expect(objectifs(prec([10, 10, 10]), c, 8, 2.5, false)!.series.map((s) => `${s.charge}x${s.reps}`)).toEqual(['82.5x6', '82.5x6', '82.5x6']);
    // Trop dur (RPE 10) : pas de montée, et pas de rep en plus sur la série à l'échec.
    expect(objectifs(prec([10, 10, 10], 80, 10), c, 8, 2.5, false)!.series.map((s) => s.reps)).toEqual([10, 10, 10]);
  });

  it('allège de 10 % en semaine de décharge', () => {
    expect(objectifs(prec([10, 9, 8]), c, 6, 2.5, true)!.series[0]).toMatchObject({ charge: 72.5, reps: 6 });
  });

  it('repère un plateau après 3 séances sans progrès', () => {
    const pts = (v: number[]) => v.map((e, i) => ({ seanceId: `${i}`, date: '', horodatage: i, chargeMax: 0, repsAChargeMax: 0, volume: 0, e1rmMax: e, repsMax: 0, repsTotal: 0, series: [] }));
    expect(plateau(pts([100, 104, 102, 103, 104]))).toBe(true);
    expect(plateau(pts([100, 102, 101, 103]))).toBe(false);
    expect(plateau(pts([100, 101]))).toBe(false);
  });
});

describe('séance de référence', () => {
  it('saute les semaines de décharge', async () => {
    const base = new MuscuDB(`test-${Math.random()}`);
    await base.open();
    await ensureSeed(base, new Date(2026, 11, 16));
    const s3 = await demarrerSeance('prog-1', 'sm-lower-a', 3, base);
    await ajouterSerie({ seanceId: s3.id, exerciceId: 'ex-squat-barre', numero: 1, charge: 90, reps: 8, rpe: 8 }, base);
    await new Promise((r) => setTimeout(r, 5));
    const s4 = await demarrerSeance('prog-1', 'sm-lower-a', 4, base);
    await ajouterSerie({ seanceId: s4.id, exerciceId: 'ex-squat-barre', numero: 1, charge: 80, reps: 6, rpe: 6 }, base);
    const s5 = await demarrerSeance('prog-1', 'sm-lower-a', 5, base);
    expect((await referenceExercice('ex-squat-barre', s5.id, base)).map((s) => s.charge)).toEqual([90]);
  });
});
