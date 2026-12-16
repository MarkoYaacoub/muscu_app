// Sauvegarde et restauration de toutes les données en JSON (US28), partage de fichiers.
import { db, SCHEMA_VERSION, type MuscuDB } from './db';
import { dateIso } from './planning';

const TABLES = ['exercices', 'programmes', 'seancesModeles', 'lignesModeles', 'seancesRealisees', 'seriesRealisees', 'remplacements', 'reglages'] as const;
type NomTable = (typeof TABLES)[number];

export interface FichierSauvegarde {
  app: 'muscu';
  version: string;
  schemaVersion: number;
  date: string;
  tables: Record<NomTable, unknown[]>;
}

export async function creerSauvegarde(base: MuscuDB = db, version = '0'): Promise<FichierSauvegarde> {
  const tables = {} as Record<NomTable, unknown[]>;
  for (const t of TABLES) tables[t] = await base.table(t).toArray();
  return { app: 'muscu', version, schemaVersion: SCHEMA_VERSION, date: new Date().toISOString(), tables };
}

export function lireSauvegarde(texte: string): FichierSauvegarde {
  let donnees: unknown;
  try {
    donnees = JSON.parse(texte);
  } catch {
    throw new Error('Ce fichier n’est pas un JSON valide.');
  }
  const f = donnees as Partial<FichierSauvegarde>;
  if (f.app !== 'muscu' || !f.tables) throw new Error('Ce fichier n’est pas une sauvegarde de 1more.');
  if ((f.schemaVersion ?? 0) > SCHEMA_VERSION) throw new Error('Sauvegarde faite avec une version plus récente de l’app : mets l’app à jour d’abord.');
  for (const t of TABLES) if (!Array.isArray(f.tables[t] ?? [])) throw new Error(`Table « ${t} » illisible.`);
  return f as FichierSauvegarde;
}

/** Remplace toutes les données par celles de la sauvegarde, en une seule transaction (rien n'est perdu si ça échoue). */
export async function restaurer(f: FichierSauvegarde, base: MuscuDB = db): Promise<{ seances: number; series: number }> {
  await base.transaction('rw', TABLES.map((t) => base.table(t)), async () => {
    for (const t of TABLES) {
      await base.table(t).clear();
      await base.table(t).bulkAdd((f.tables[t] ?? []) as object[]);
    }
  });
  return { seances: f.tables.seancesRealisees?.length ?? 0, series: f.tables.seriesRealisees?.length ?? 0 };
}

export const nomFichier = (prefixe: string, extension: string) => `${prefixe} ${dateIso(new Date())}.${extension}`;

/** Partage le fichier (feuille de partage iOS) ou, à défaut, le télécharge. */
export async function partagerFichier(blob: Blob, nom: string): Promise<'partage' | 'telecharge' | 'annule'> {
  const fichier = new File([blob], nom, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [fichier] })) {
    try {
      await nav.share({ files: [fichier], title: nom });
      return 'partage';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'annule';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'telecharge';
}
