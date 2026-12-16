// Garde l'écran allumé pendant la séance (API Screen Wake Lock).
// Dans une PWA installée, cette API ne marchait pas avant iOS 18.4 : le jalon 0 le vérifie sur l'iPhone.

export type WakeStatut = 'inactif' | 'actif' | 'relache' | 'non_supporte' | 'refuse';

export function wakeLockDisponible(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}

export function creerWakeLock(onChange: (statut: WakeStatut) => void) {
  let sentinelle: WakeLockSentinel | null = null;
  let voulu = false;

  async function acquerir() {
    if (!wakeLockDisponible()) {
      onChange('non_supporte');
      return;
    }
    try {
      const courante = await navigator.wakeLock.request('screen');
      sentinelle = courante;
      onChange('actif');
      courante.addEventListener('release', () => {
        if (sentinelle === courante) onChange('relache');
      });
    } catch {
      onChange('refuse');
    }
  }

  // iOS relâche le verrou quand l'app passe en arrière-plan : on le reprend au retour.
  function auRetour() {
    if (voulu && document.visibilityState === 'visible') void acquerir();
  }
  document.addEventListener('visibilitychange', auRetour);

  return {
    async demarrer() {
      voulu = true;
      await acquerir();
    },
    async arreter() {
      voulu = false;
      const ancienne = sentinelle;
      sentinelle = null;
      try {
        await ancienne?.release();
      } catch {
        /* déjà relâché */
      }
      onChange('inactif');
    },
    detruire() {
      document.removeEventListener('visibilitychange', auRetour);
    },
  };
}
