import { registerSW } from 'virtual:pwa-register';

// État de la PWA partagé avec l'interface (réglages).
export const etatPwa = { horsLignePret: false, miseAJourPrete: false };

export const EVENEMENT_PWA = 'etat-pwa';

let majSW: ((recharger?: boolean) => Promise<void>) | undefined;

/** Installe la mise à jour téléchargée et recharge l'app (bouton des réglages, hors séance). */
export function installerMiseAJour() {
  void majSW?.(true);
}

export function demarrerPwa() {
  majSW = registerSW({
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
