import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { MuscuDB } from './db';
import { cible, infoSemaine, lundiDe, rpeParDefaut, semaineCourante } from './planning';
import { ajouterSerie, chargerProgramme, demarrerSeance, dernieresSeries, seriesDeSeance, terminerSeance, tonnage } from './repo';
import { construireProgramme, ensureSeed, parseBloc, parseRepos } from './seed';

describe('programme pré-chargé', () => {
  it('contient 4 séances de 7, 7, 9 et 7 exercices', () => {
    const { seances, lignes } = construireProgramme(new Date(2026, 11, 16));
    expect(seances.map((s) => s.nom)).toEqual(['Upper A', 'Lower A', 'Upper B', 'Lower B']);
    const nb = (id: string) => lignes.filter((l) => l.seanceModeleId === id).length;
    expect([nb('sm-upper-a'), nb('sm-lower-a'), nb('sm-upper-b'), nb('sm-lower-b')]).toEqual([7, 7, 9, 7]);
  });

  it('lit les séries, reps et repos du tableur', () => {
    expect(parseBloc('3×8-12 par jambe')).toEqual({ series: 3, repsMin: 8, repsMax: 12 });
    expect(parseBloc('3×10-15 + 1 série myo-reps').series).toBe(3);
    expect(parseRepos('2-3 min')).toBe(150);
    expect(parseRepos('1,5 min')).toBe(90);
    expect(parseRepos('1-1,5 min')).toBe(75);
    expect(parseRepos('1,5-2 min')).toBe(105);
  });

  it('place les 4 séances lundi, mardi, jeudi et vendredi', () => {
    expect(construireProgramme(new Date(2026, 11, 16)).seances.map((s) => s.jour)).toEqual([1, 2, 4, 5]);
  });

  it('a des exercices tous distincts', () => {
    const { exercices } = construireProgramme(new Date());
    expect(new Set(exercices.map((e) => e.id)).size).toBe(exercices.length);
  });
});

describe('planning', () => {
  it('démarre le programme le lundi de la semaine courante', () => {
    expect(lundiDe(new Date(2026, 11, 16))).toBe('2026-12-14'); // mercredi 16 → lundi 14
    expect(lundiDe(new Date(2026, 11, 20))).toBe('2026-12-14'); // dimanche 20
  });

  it('calcule la semaine du programme', () => {
    expect(semaineCourante('2026-12-14', new Date(2026, 11, 16))).toBe(1);
    expect(semaineCourante('2026-12-14', new Date(2026, 11, 21))).toBe(2);
    expect(semaineCourante('2026-12-14', new Date(2027, 5, 1))).toBe(12);
  });

  it('range les semaines en 3 blocs avec décharge en S4, S8 et S12', () => {
    expect([1, 4, 5, 9, 12].map((s) => infoSemaine(s).bloc)).toEqual([0, 0, 1, 2, 2]);
    expect([3, 4, 8, 12].map((s) => infoSemaine(s).decharge)).toEqual([false, true, true, true]);
  });

  it('garde la moitié des séries en décharge', () => {
    const { lignes } = construireProgramme(new Date());
    const squat = lignes.find((l) => l.exerciceId === 'ex-squat-barre')!;
    expect(cible(squat, infoSemaine(2)).series).toBe(3);
    expect(cible(squat, infoSemaine(5)).series).toBe(4);
    expect(cible(squat, infoSemaine(8)).series).toBe(2);
    expect(cible(squat, infoSemaine(9))).toEqual({ series: 4, repsMin: 5, repsMax: 8 });
  });

  it('propose un RPE de 10 moins le RIR de la semaine', () => {
    expect([1, 2, 3].map((s) => rpeParDefaut(infoSemaine(s)))).toEqual([7, 8, 9]);
  });
});

describe('séance en base', () => {
  let base: MuscuDB;
  beforeEach(async () => {
    base = new MuscuDB(`test-${Math.random()}`);
    await base.open();
    await ensureSeed(base, new Date(2026, 11, 16));
  });

  it('ne pré-charge le programme qu’une seule fois', async () => {
    await ensureSeed(base);
    expect(await base.programmes.count()).toBe(1);
    expect(await base.lignesModeles.count()).toBe(30);
    const charge = await chargerProgramme(base);
    expect(charge?.seances.map((s) => s.lignes.length)).toEqual([7, 7, 9, 7]);
  });

  it('enregistre des séries, garde l’ordre suivi et retrouve la dernière perf', async () => {
    const prog = (await chargerProgramme(base))!;
    const seance = await demarrerSeance(prog.programme.id, 'sm-lower-a', 1, base);
    expect((await demarrerSeance(prog.programme.id, 'sm-lower-a', 1, base)).id).toBe(seance.id);

    await ajouterSerie({ seanceId: seance.id, exerciceId: 'ex-presse-a-cuisses', numero: 1, charge: 160, reps: 10, rpe: 8 }, base);
    await ajouterSerie({ seanceId: seance.id, exerciceId: 'ex-squat-barre', numero: 1, charge: 85, reps: 8, rpe: 7 }, base);
    await ajouterSerie({ seanceId: seance.id, exerciceId: 'ex-squat-barre', numero: 2, charge: 85, reps: 8, rpe: 8 }, base);

    const faite = await base.seancesRealisees.get(seance.id);
    expect(faite?.ordreSuivi).toEqual(['ex-presse-a-cuisses', 'ex-squat-barre']);
    const series = await seriesDeSeance(seance.id, base);
    expect(series).toHaveLength(3);
    expect(tonnage(series, new Set())).toBe(160 * 10 + 85 * 8 * 2);

    await terminerSeance(seance.id, base);
    expect((await base.seancesRealisees.get(seance.id))?.statut).toBe('terminee');

    const prochaine = await demarrerSeance(prog.programme.id, 'sm-lower-a', 2, base);
    const derniere = await dernieresSeries('ex-squat-barre', prochaine.id, base);
    expect(derniere.map((s) => `${s.charge}x${s.reps}`)).toEqual(['85x8', '85x8']);
    expect(await dernieresSeries('ex-squat-barre', seance.id, base)).toEqual([]);
  });
});
