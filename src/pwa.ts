import { registerSW } from 'virtual:pwa-register';

// État de la PWA partagé avec l'interface (réglages).
export const etatPwa = { horsLignePret: false, miseAJourPrete: false, nouvelleVersion: false };

export const EVENEMENT_PWA = 'etat-pwa';

let majSW: ((recharger?: boolean) => Promise<void>) | undefined;

const publier = () => window.dispatchEvent(new Event(EVENEMENT_PWA));

/** Recharge l'app sur la nouvelle version (bouton des réglages, hors séance). */
export function installerMiseAJour() {
  if (majSW && etatPwa.miseAJourPrete) void majSW(true);
  else window.location.reload();
}

export function demarrerPwa() {
  if (!('serviceWorker' in navigator)) return;
  const avaitUnControleur = !!navigator.serviceWorker.controller;
  // Une nouvelle version a pris la main : elle servira au prochain lancement (ou tout de suite via les réglages).
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!avaitUnControleur) return;
    etatPwa.nouvelleVersion = true;
    publier();
  });
  majSW = registerSW({
    onOfflineReady() {
      etatPwa.horsLignePret = true;
      publier();
    },
    onNeedRefresh() {
      etatPwa.miseAJourPrete = true;
      publier();
    },
    // Les navigateurs ne cherchent une nouvelle version qu'environ une fois par 24 h :
    // on la cherche nous-mêmes au lancement, à chaque retour dans l'app et toutes les 30 minutes.
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const verifier = () => {
        if (navigator.onLine) void registration.update().catch(() => {});
      };
      setTimeout(verifier, 2000);
      setInterval(verifier, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') verifier();
      });
    },
  });
}
