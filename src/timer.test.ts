import { describe, expect, it } from 'vitest';
import { ajuster, demarrer, estTermine, formater, restantSec } from './timer';

describe('chrono de repos', () => {
  const t0 = 1_000_000;

  it('calcule le temps restant sur une heure de fin', () => {
    const c = demarrer(t0, 90);
    expect(restantSec(c, t0)).toBe(90);
    expect(restantSec(c, t0 + 30_000)).toBe(60);
  });

  it('reste juste après un long saut de temps (écran verrouillé)', () => {
    const c = demarrer(t0, 90);
    expect(restantSec(c, t0 + 200_000)).toBe(0);
    expect(estTermine(c, t0 + 200_000)).toBe(true);
  });

  it('arrondit à la seconde supérieure pour ne pas afficher 00:00 trop tôt', () => {
    const c = demarrer(t0, 90);
    expect(restantSec(c, t0 + 89_500)).toBe(1);
    expect(estTermine(c, t0 + 89_500)).toBe(false);
  });

  it('ajoute et retire 15 s sans passer sous zéro', () => {
    const c = demarrer(t0, 90);
    expect(restantSec(ajuster(c, 15, t0), t0)).toBe(105);
    expect(restantSec(ajuster(c, -15, t0), t0)).toBe(75);
    expect(restantSec(ajuster(c, -500, t0), t0)).toBe(0);
  });

  it('formate en minutes et secondes', () => {
    expect(formater(72)).toBe('01:12');
    expect(formater(0)).toBe('00:00');
    expect(formater(-5)).toBe('00:00');
    expect(formater(605)).toBe('10:05');
  });
});
