// Règles du moteur de progression (reprises des tests de progression.mjs du programme, adaptées à l'app).
import { describe, expect, it } from 'vitest';
import { cible, infoSemaine, rirTexte, rirVise, texteBloc, typeLigne } from './planning';
import { chargePourReps, maxEstime, objectifs, suggerer, type Contexte } from './progression';
import { parseBloc } from './seed';
import type { BlocCible, SerieRealisee } from './types';

const rpe = (rir: number) => 10 - rir;
const serie = (numero: number, charge: number, reps: number, rir: number): SerieRealisee => ({
  id: `${numero}-${Math.random()}`, seanceRealiseeId: 's', exerciceId: 'ex', numero, charge, reps, rpe: rpe(rir), horodatage: numero,
});
const series = (n: number, charge: number, reps: number, rir: number) => Array.from({ length: n }, (_, i) => serie(i + 1, charge, reps, rir));
const ctx = (p: Partial<Contexte> = {}): Contexte => ({ rirAvant: 2, rirApres: 2, pas: 2.5, decharge: false, lourdesAvant: 0, ...p });
const vise = (o?: { series: { charge: number; reps: number }[] }) => o?.series.map((s) => `${s.charge}x${s.reps}`);
const c3 = { series: 3, repsMin: 6, repsMax: 10 };

describe('max estimé avec le RIR', () => {
  it('80 kg × 5 à RIR 2 ≈ 99 kg, et retour', () => {
    expect(maxEstime(80, 5, 2)).toBeCloseTo(98.67, 1);
    expect(chargePourReps(98.67, 5, 2)).toBeCloseTo(80, 1);
  });
});

describe('prochaine charge et reps', () => {
  it('haut de fourchette partout : +1 cran, on repart du bas', () => {
    const r = suggerer(series(3, 90, 10, 2), 6, 10, ctx())!;
    expect(r).toMatchObject({ action: 'monter', charge: 92.5, reps: [6, 6, 6] });
  });

  it('dans la fourchette : même charge, une rep de plus par série', () => {
    const r = suggerer([serie(1, 90, 8, 2), serie(2, 90, 8, 2), serie(3, 90, 7, 2)], 6, 10, ctx())!;
    expect(r).toMatchObject({ action: 'garder', charge: 90, reps: [9, 9, 8] });
  });

  it('semaine suivante plus exigeante (RIR 3 → 2) : une rep de plus permise', () => {
    expect(suggerer(series(3, 90, 8, 3), 6, 10, ctx({ rirAvant: 3, rirApres: 2 }))).toMatchObject({ action: 'garder', reps: [9, 9, 9] });
  });

  it('beaucoup plus facile que prévu (RIR 4 pour 2 visé) : charge recalculée, environ +5 %', () => {
    const r = suggerer(series(3, 80, 8, 4), 6, 10, ctx())!;
    expect(r.action).toBe('monter');
    expect(r.charge).toBeGreaterThan(80);
    expect(r.charge).toBeLessThanOrEqual(88);
  });

  it('à l’échec sous la fourchette alors que RIR 2 était visé : on baisse', () => {
    const r = suggerer(series(3, 100, 4, 0), 6, 10, ctx())!;
    expect(r.action).toBe('baisser');
    expect(r.charge).toBeLessThan(100);
    expect(r.charge).toBeGreaterThanOrEqual(92.5);
  });

  it('à l’échec mais dans la fourchette : pas de montée', () => {
    const r = suggerer(series(3, 90, 8, 0), 6, 10, ctx())!;
    expect(r.charge).toBeLessThanOrEqual(90);
  });

  it('charge légère : la hausse n’est jamais bloquée par le plafond de +10 %', () => {
    expect(suggerer(series(3, 10, 12, 5), 8, 12, ctx())!.charge).toBe(12.5);
  });

  it('au poids du corps : pas de lest proposé, une rep de plus', () => {
    expect(suggerer(series(3, 0, 8, 2), 6, 12, ctx())).toMatchObject({ charge: 0, reps: [9, 9, 9] });
  });

  it('avec le cran de 1 kg des réglages', () => {
    expect(suggerer(series(3, 30, 12, 2), 8, 12, ctx({ pas: 1 }))).toMatchObject({ action: 'monter', charge: 31, reps: [8, 8, 8] });
  });
});

describe('objectifs de chaque série', () => {
  it('même charge et une rep de plus, série par série', () => {
    const o = objectifs([serie(1, 80, 10, 2), serie(2, 80, 9, 2), serie(3, 80, 8, 2)], c3, ctx())!;
    expect(vise(o)).toEqual(['80x10', '80x10', '80x9']);
    expect(o.series[1]!.precedente?.reps).toBe(9);
  });

  it('décharge : -10 %, bas de fourchette', () => {
    expect(objectifs(series(3, 90, 8, 2), { series: 2, repsMin: 6, repsMax: 10 }, ctx({ decharge: true, rirApres: 4 }))!.series[0]).toMatchObject({ charge: 80, reps: 6 });
  });

  it('bloc 3 : première série lourde déduite du max estimé, séries allégées à -10 %', () => {
    // 100 kg × 8 à RIR 2 = max estimé ≈ 133 kg : 4 reps à RIR 2 se font vers 110 kg
    const bloc = parseBloc('1×3-5 + 3×6-8 (-10 %)');
    const o = objectifs(series(3, 100, 8, 2), bloc, ctx())!;
    expect(o.action).toBe('debut-lourde');
    expect(o.series).toHaveLength(4);
    expect(o.series[0]).toMatchObject({ charge: 110, reps: 4, lourde: true });
    expect(o.series[1]!.charge).toBe(100); // 110 × 0,9 = 99 → 100 au cran de 2,5
    expect(o.series[1]!.reps).toBeGreaterThanOrEqual(6);
    expect(o.series[1]!.reps).toBeLessThanOrEqual(8);
  });

  it('bloc 3, deuxième passage : la série lourde pilote la progression', () => {
    const bloc = parseBloc('1×3-5 + 3×6-8 (-10 %)');
    const derniere = [serie(1, 110, 5, 2), serie(2, 99, 8, 2), serie(3, 99, 8, 2), serie(4, 99, 8, 2)];
    const o = objectifs(derniere, bloc, ctx({ lourdesAvant: 1 }))!;
    expect(o.series[0]).toMatchObject({ charge: 112.5, reps: 3, lourde: true });
    expect(o.series[1]!.charge).toBe(102.5); // 112,5 × 0,9 = 101,25 → 102,5
  });

  it('nouveau cycle après le bloc 3 : on repart des séries allégées', () => {
    const derniere = [serie(1, 110, 5, 2), serie(2, 100, 8, 2), serie(3, 100, 8, 2), serie(4, 100, 8, 2)];
    expect(vise(objectifs(derniere, c3, ctx({ lourdesAvant: 1 })))).toEqual(['100x9', '100x9', '100x9']);
  });
});

describe('blocs et RIR visé', () => {
  it('lit et réécrit une série lourde', () => {
    const b: BlocCible = parseBloc('1×3-5 + 2×6-8 (-10 %)');
    expect(b).toEqual({ series: 3, repsMin: 6, repsMax: 8, lourde: { series: 1, repsMin: 3, repsMax: 5 }, allegement: 0.9 });
    expect(texteBloc(b, { unite: 'reps' })).toBe('1×3-5 + 2×6-8 (-10 %)');
  });

  it('décharge : moitié des séries, sans série lourde', () => {
    const ligne = { id: 'l', seanceModeleId: 's', exerciceId: 'e', ordre: 1, blocs: [parseBloc('3×6-10'), parseBloc('4×6-10'), parseBloc('1×3-5 + 3×6-8 (-10 %)')], unite: 'reps' as const, reposSec: 180, reposLabel: '3 min', consigne: '' };
    expect(cible(ligne, infoSemaine(12))).toEqual({ series: 2, repsMin: 6, repsMax: 8 });
    expect(cible(ligne, infoSemaine(9)).lourde).toBeDefined();
  });

  it('RIR visé : haut de la fourchette du tableur, 4 en décharge', () => {
    expect([1, 2, 3, 4].map((s) => rirVise(infoSemaine(s), 'compose'))).toEqual([3, 2, 2, 4]);
    expect([1, 2, 3, 4].map((s) => rirVise(infoSemaine(s), 'isolation'))).toEqual([2, 2, 1, 4]);
    expect(rirTexte(infoSemaine(3), 'isolation')).toBe('0-1');
  });

  it('devine polyarticulaire ou isolation d’après le nom', () => {
    expect(typeLigne({}, 'Développé couché barre')).toBe('compose');
    expect(typeLigne({}, 'Tractions')).toBe('compose');
    expect(typeLigne({}, 'Curl incliné haltères')).toBe('isolation');
    expect(typeLigne({}, 'Pallof press à la poulie')).toBe('isolation');
    expect(typeLigne({ type: 'isolation' }, 'Squat')).toBe('isolation');
  });
});
