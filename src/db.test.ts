import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ecrireReglages, lireReglages, MuscuDB, REGLAGES_PAR_DEFAUT, SCHEMA_VERSION } from './db';

describe('base locale', () => {
  let base: MuscuDB;

  beforeEach(async () => {
    base = new MuscuDB(`test-${Math.random()}`);
    await base.open();
  });

  it('crée les huit tables du modèle, toutes vides', async () => {
    expect(base.tables.map((t) => t.name).sort()).toEqual([
      'exercices',
      'lignesModeles',
      'programmes',
      'reglages',
      'remplacements',
      'seancesModeles',
      'seancesRealisees',
      'seriesRealisees',
    ]);
    for (const table of base.tables) expect(await table.count()).toBe(0);
  });

  it('renvoie les réglages par défaut : repos 90 s, pas de 2,5 kg', async () => {
    const r = await lireReglages(base);
    expect(r.reposSec).toBe(90);
    expect(r.pasCharge).toBe(2.5);
    expect(r.schemaVersion).toBe(SCHEMA_VERSION);
  });

  it('enregistre et relit une modification de réglages', async () => {
    await ecrireReglages({ reposSec: 120 }, base);
    expect((await lireReglages(base)).reposSec).toBe(120);
    expect((await lireReglages(base)).pasCharge).toBe(REGLAGES_PAR_DEFAUT.pasCharge);
  });

  it('retrouve les séries d’un exercice par date (index exercice + date)', async () => {
    const serie = (id: string, exerciceId: string, horodatage: number) => ({
      id,
      seanceRealiseeId: 's1',
      exerciceId,
      numero: 1,
      charge: 30,
      reps: 8,
      rpe: 8,
      horodatage,
    });
    await base.seriesRealisees.bulkAdd([serie('a', 'tractions', 3), serie('b', 'tractions', 1), serie('c', 'rowing', 2)]);
    const trouvees = await base.seriesRealisees
      .where('[exerciceId+horodatage]')
      .between(['tractions', 0], ['tractions', Infinity])
      .toArray();
    expect(trouvees.map((s) => s.id)).toEqual(['b', 'a']);
  });
});
