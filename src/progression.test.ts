// Règles du moteur d'objectifs : toujours un cran au-dessus de la meilleure perf, RIR compris.
import { describe, expect, it } from 'vitest';
import { cible, exerciceSuivant, infoSemaine, rirTexte, rirVise, texteBloc, typeLigne } from './planning';
import { battre, chargePourReps, maxEstime, meilleurePerf, objectifs, valeurPerf, type Contexte } from './progression';
import { parseBloc } from './seed';
import type { BlocCible, SerieRealisee } from './types';

const serie = (numero: number, charge: number, reps: number, rir: number, horodatage = numero): SerieRealisee => ({
  id: `${numero}-${Math.random()}`, seanceRealiseeId: 's', exerciceId: 'ex', numero, charge, reps, rpe: 10 - rir, horodatage,
});
const ctx = (p: Partial<Contexte> = {}): Contexte => ({ rir: 2, pas: 1, decharge: false, ...p });
const vise = (o?: { series: { charge: number; reps: number }[] }) => o?.series.map((s) => `${s.charge}x${s.reps}`);
const c3 = { series: 3, repsMin: 6, repsMax: 10 };

describe('max estimé avec le RIR', () => {
  it('80 kg × 5 à RIR 2 ≈ 99 kg, et retour', () => {
    expect(maxEstime(80, 5, 2)).toBeCloseTo(98.67, 1);
    expect(chargePourReps(98.67, 5, 2)).toBeCloseTo(80, 1);
  });
});

describe('meilleure perf', () => {
  it('le RIR compte : 24 × 8 à RIR 3 bat 24 × 9 à RIR 1', () => {
    expect(meilleurePerf([serie(1, 24, 9, 1), serie(2, 24, 8, 3)])).toMatchObject({ reps: 8, rpe: 7 });
  });
  it('une seule série plus lourde suffit, même si les autres sont plus légères', () => {
    expect(meilleurePerf([serie(1, 24, 8, 2), serie(2, 28, 8, 2), serie(3, 24, 8, 2)])!.charge).toBe(28);
  });
  it('à valeur égale : le plus de reps faites, puis la plus récente', () => {
    expect(meilleurePerf([serie(1, 24, 8, 3), serie(2, 24, 10, 1)])!.reps).toBe(10);
    expect(meilleurePerf([serie(1, 24, 8, 2, 100), serie(2, 24, 8, 2, 50)])!.horodatage).toBe(100);
  });
  it('rien de fait : pas de perf, pas d’objectif', () => {
    expect(meilleurePerf([])).toBeUndefined();
    expect(objectifs([serie(1, 24, 0, 2)], c3, ctx())).toBeUndefined();
  });
});

describe('objectif de chaque série', () => {
  it('toutes les séries visent un cran au-dessus de la meilleure, pas de leur propre série', () => {
    const o = objectifs([serie(1, 24, 8, 2), serie(2, 24, 7, 2), serie(3, 24, 6, 2)], c3, ctx())!;
    expect(vise(o)).toEqual(['24x9', '24x9', '24x9']);
    expect(o).toMatchObject({ action: 'garder', rir: 2 });
    expect(o.raison).toContain('24 kg × 8 à RIR 2');
  });

  it('la meilleure série seule plus lourde donne la charge (avant, elle était ignorée)', () => {
    expect(vise(objectifs([serie(1, 24, 8, 2), serie(2, 28, 7, 2), serie(3, 24, 8, 2)], c3, ctx()))).toEqual(['28x8', '28x8', '28x8']);
  });

  it('un vieux record compte autant que la dernière séance', () => {
    expect(objectifs([serie(1, 30, 8, 2, 10), serie(1, 26, 8, 2, 999)], c3, ctx())!.series[0]).toMatchObject({ charge: 30, reps: 9 });
  });

  it('ramène la perf au RIR visé', () => {
    // 8 reps à RIR 3 = 9 reps à RIR 2 : on vise 10. 10 reps à l'échec = 8 à RIR 2 : on vise 9.
    expect(objectifs([serie(1, 24, 8, 3)], c3, ctx())!.series[0]).toMatchObject({ charge: 24, reps: 10 });
    expect(objectifs([serie(1, 24, 10, 0)], c3, ctx())!.series[0]).toMatchObject({ charge: 24, reps: 9 });
  });

  it('haut de fourchette : la charge monte, et l’objectif reste au-dessus de la meilleure perf', () => {
    const o = objectifs([serie(1, 24, 10, 2)], c3, ctx())!;
    expect(o.action).toBe('monter');
    expect(o.series[0]).toMatchObject({ charge: 25, reps: 9 }); // 25 × 8 vaudrait un peu moins que 24 × 10
  });

  it('jamais plus de +10 % d’un coup, sauf si le cran est plus gros', () => {
    expect(battre(serie(1, 60, 10, 6), 6, 10, ctx()).charge).toBeLessThanOrEqual(66);
    expect(battre(serie(1, 10, 12, 5), 8, 12, ctx({ pas: 2.5 })).charge).toBe(12.5);
  });

  it('à l’échec en bas de fourchette : charge un peu plus basse pour tenir le RIR', () => {
    const o = objectifs([serie(1, 100, 6, 0)], c3, ctx())!;
    expect(o.action).toBe('baisser');
    expect(o.series[0]).toMatchObject({ charge: 97, reps: 6 });
  });

  it('propriété : dans la fourchette, l’objectif dépasse toujours la meilleure perf, d’un cran au plus', () => {
    for (const charge of [12, 24, 47.5, 80, 120])
      for (let reps = 5; reps <= 12; reps++)
        for (let rir = 0; rir <= 4; rir++)
          for (const rirCible of [1, 2, 3]) {
            const m = serie(1, charge, reps, rir);
            const v = battre(m, 6, 10, ctx({ rir: rirCible }));
            expect(v.reps).toBeGreaterThanOrEqual(6);
            expect(v.reps).toBeLessThanOrEqual(10);
            const avant = valeurPerf(charge, reps, rir);
            const apres = valeurPerf(v.charge, v.reps, rirCible);
            const plafonne = v.reps === 10 && v.charge >= Math.round(charge * 1.1) - 0.5;
            if (!plafonne && charge >= 24) {
              expect(apres).toBeGreaterThan(avant);
              expect(apres).toBeLessThan(avant * 1.06);
            }
          }
  });

  it('au poids du corps : une rep de plus, jusqu’au haut de fourchette', () => {
    expect(vise(objectifs([serie(1, 0, 8, 2), serie(2, 0, 6, 2)], { ...c3, repsMax: 12 }, ctx()))).toEqual(['0x9', '0x9', '0x9']);
    expect(objectifs([serie(1, 0, 12, 2)], { ...c3, repsMax: 12 }, ctx())!.raison).toContain('lest');
  });

  it('décharge : au moins -10 %, bas de fourchette, et vraiment facile même après un record lourd', () => {
    expect(objectifs([serie(1, 90, 8, 2)], { series: 2, repsMin: 6, repsMax: 10 }, ctx({ decharge: true, rir: 4 }))!.series).toEqual([
      { numero: 1, charge: 81, reps: 6 },
      { numero: 2, charge: 81, reps: 6 },
    ]);
    const apresLourd = objectifs([serie(1, 110, 4, 1)], { series: 2, repsMin: 6, repsMax: 8 }, ctx({ decharge: true, rir: 4 }))!.series[0]!;
    expect(apresLourd.charge * (1 + 10 / 30)).toBeLessThanOrEqual(maxEstime(110, 4, 1) + 0.01);
  });
});

describe('bloc avec série lourde', () => {
  const bloc = parseBloc('1×3-5 + 3×6-8 (-10 %)');

  it('première fois : lourde déduite du max estimé, séries allégées à -10 %', () => {
    // 100 kg × 8 à RIR 2 = max estimé ≈ 133 kg : 4 reps à RIR 2 se font vers 111 kg
    const o = objectifs([serie(1, 100, 8, 2)], bloc, ctx())!;
    expect(o.action).toBe('debut-lourde');
    expect(o.series[0]).toMatchObject({ charge: 111, reps: 4, lourde: true });
    expect(o.series.slice(1).map((s) => s.charge)).toEqual([100, 100, 100]);
    for (const s of o.series.slice(1)) expect(s.reps).toBeGreaterThanOrEqual(6);
  });

  it('ensuite : on bat la meilleure série lourde', () => {
    const o = objectifs([serie(1, 110, 5, 2), serie(2, 99, 8, 2), serie(3, 99, 8, 2)], bloc, ctx())!;
    expect(o.series[0]).toMatchObject({ charge: 111, reps: 5, lourde: true });
    expect(o.series[1]!.charge).toBe(100);
  });

  it('une série lourde ratée ne fait pas oublier la meilleure perf', () => {
    const o = objectifs([serie(1, 100, 8, 2), serie(1, 111, 3, 0)], bloc, ctx())!;
    expect(o.series[0]).toMatchObject({ charge: 111, reps: 4 });
  });
});

describe('exercice suivant', () => {
  const l = (id: string, superset?: string) => ({ id, superset });
  const lignes = [l('1'), l('2'), l('3', 'A'), l('4', 'A'), l('5')];
  const sauf = (...faits: string[]) => (x: { id: string }) => !faits.includes(x.id);

  it('bouton du bas : revient au premier exercice sauté', () => {
    expect(exerciceSuivant(lignes, lignes[4]!, sauf('1', '3', '4', '5'), 'debut')?.id).toBe('2');
    expect(exerciceSuivant(lignes, lignes[1]!, sauf('2'), 'debut')?.id).toBe('1');
  });
  it('rien de sauté : on avance', () => {
    expect(exerciceSuivant(lignes, lignes[0]!, sauf('1'), 'debut')?.id).toBe('2');
  });
  it('en superset, le partenaire d’abord', () => {
    expect(exerciceSuivant(lignes, lignes[2]!, sauf('3'), 'debut')?.id).toBe('4');
  });
  it('bouton du haut : va vers l’avant, puis reprend au début', () => {
    expect(exerciceSuivant(lignes, lignes[1]!, () => true, 'avant')?.id).toBe('3');
    expect(exerciceSuivant(lignes, lignes[4]!, () => true, 'avant')?.id).toBe('1');
  });
  it('tout est fait : plus rien', () => {
    expect(exerciceSuivant(lignes, lignes[0]!, () => false, 'debut')).toBeUndefined();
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
