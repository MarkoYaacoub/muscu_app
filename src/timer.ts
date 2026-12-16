// Chrono de repos calculé sur une heure de fin, jamais par comptage de secondes :
// iOS suspend les traitements web quand l'écran se verrouille, mais l'heure de fin reste juste.

export interface Chrono {
  finMs: number;
}

export function demarrer(maintenantMs: number, secondes: number): Chrono {
  return { finMs: maintenantMs + secondes * 1000 };
}

export function restantSec(chrono: Chrono, maintenantMs: number): number {
  return Math.max(0, Math.ceil((chrono.finMs - maintenantMs) / 1000));
}

export function estTermine(chrono: Chrono, maintenantMs: number): boolean {
  return maintenantMs >= chrono.finMs;
}

/** Ajoute ou retire des secondes ; le chrono ne passe jamais avant « maintenant ». */
export function ajuster(chrono: Chrono, deltaSec: number, maintenantMs: number): Chrono {
  return { finMs: Math.max(maintenantMs, chrono.finMs + deltaSec * 1000) };
}

export function formater(secondes: number): string {
  const s = Math.max(0, Math.floor(secondes));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}
