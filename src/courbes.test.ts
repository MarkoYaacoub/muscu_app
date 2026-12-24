import { describe, expect, it } from 'vitest';
import { construireCourbes, valeurPoint } from './courbes';

const p = (charge: number, reps: number, rir = 2) => ({ charge, reps, rir });

describe('construireCourbes', () => {
  it('rien à comparer : pas de graphique', () => {
    expect(construireCourbes({ avant: [], faites: [], objectifs: [], total: 3 })).toBeUndefined();
  });

  it('range les trois courbes par numéro de série, en max estimé', () => {
    const d = construireCourbes({
      avant: [p(100, 8), p(100, 7), p(100, 6)],
      faites: [p(102, 8)],
      objectifs: [p(102, 8), p(102, 8), p(102, 7)],
      provisoire: { numero: 2, point: p(102, 8) },
      total: 3,
    })!;
    expect(d.metrique).toBe('force');
    expect(d.points).toHaveLength(3);
    expect(d.points[0]).toMatchObject({ numero: 1, avant: p(100, 8), actuel: p(102, 8), objectif: p(102, 8) });
    expect(d.points[0]!.provisoire).toBeUndefined();
    expect(d.points[1]!.provisoire).toEqual(p(102, 8));
    expect(d.points[1]!.actuel).toBeUndefined();
    expect(valeurPoint(p(100, 8), d.metrique)).toBeCloseTo(133.33, 1);
    expect(valeurPoint(p(100, 8, 3), d.metrique)).toBeGreaterThan(valeurPoint(p(100, 9, 1), d.metrique)); // le RIR compte
  });

  it('poids du corps et exercices à la durée : on compare les reps ou les secondes', () => {
    expect(construireCourbes({ avant: [p(0, 10)], faites: [], objectifs: [p(0, 11)], total: 3 })!.metrique).toBe('reps');
    const duree = construireCourbes({ avant: [p(5, 40)], faites: [], objectifs: [], total: 3, duree: true })!;
    expect(duree.metrique).toBe('duree');
    expect(valeurPoint(p(5, 40), duree.metrique)).toBe(40);
  });

  it('une série en plus allonge les courbes', () => {
    const d = construireCourbes({ avant: [p(50, 10)], faites: [p(50, 10), p(50, 9), p(50, 8), p(50, 7)], objectifs: [], total: 3 })!;
    expect(d.points).toHaveLength(4);
  });
});
