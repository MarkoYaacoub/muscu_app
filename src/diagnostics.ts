import { wakeLockDisponible } from './wakelock';

export interface Environnement {
  standalone: boolean;
  ios: boolean;
  versionIos?: string;
  wakeLockApi: boolean;
  serviceWorker: boolean;
  indexedDb: boolean;
  vibration: boolean;
  agent: string;
}

export function lireEnvironnement(): Environnement {
  const agent = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(agent);
  const version = /OS (\d+)[_.](\d+)/.exec(agent);
  const standalone =
    (navigator as unknown as { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches;
  return {
    standalone,
    ios,
    versionIos: ios && version ? `${version[1]}.${version[2]}` : undefined,
    wakeLockApi: wakeLockDisponible(),
    serviceWorker: 'serviceWorker' in navigator,
    indexedDb: typeof indexedDB !== 'undefined',
    vibration: 'vibrate' in navigator,
    agent,
  };
}

export interface Stockage {
  persistant?: boolean; // undefined : non disponible
  usageOctets?: number;
  quotaOctets?: number;
}

export async function lireStockage(): Promise<Stockage> {
  const resultat: Stockage = {};
  if (navigator.storage?.persisted) resultat.persistant = await navigator.storage.persisted();
  if (navigator.storage?.estimate) {
    const e = await navigator.storage.estimate();
    resultat.usageOctets = e.usage;
    resultat.quotaOctets = e.quota;
  }
  return resultat;
}

/** Demande au navigateur de ne pas effacer les données de l'app. */
export async function demanderStockagePersistant(): Promise<boolean | undefined> {
  if (!navigator.storage?.persist) return undefined;
  return navigator.storage.persist();
}

export function formaterOctets(octets?: number): string {
  if (octets === undefined) return 'inconnu';
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`;
  return `${(octets / 1024 / 1024).toFixed(1)} Mo`;
}
