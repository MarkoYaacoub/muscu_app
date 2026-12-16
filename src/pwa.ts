import { registerSW } from 'virtual:pwa-register';

// État de la PWA partagé avec l'interface (réglages).
export const etatPwa = { horsLignePret: false, miseAJourPrete: false };

export const EVENEMENT_PWA = 'etat-pwa';

export function demarrerPwa() {
  registerSW({
    onOfflineReady() {
      etatPwa.horsLignePret = true;
      window.dispatchEvent(new Event(EVENEMENT_PWA));
    },
    // La nouvelle version attend le prochain lancement : on ne recharge jamais pendant une séance.
    onNeedRefresh() {
      etatPwa.miseAJourPrete = true;
      window.dispatchEvent(new Event(EVENEMENT_PWA));
    },
  });
}
