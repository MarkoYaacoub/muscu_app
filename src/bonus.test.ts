import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { construireBonus, dureeEstimee, ensureBonus, SEANCES_BONUS } from './bonus';
import { MuscuDB } from './db';
import { nouveauCycle, supprimerLigne } from './edition';
import { construireClasseur, donneesExport } from './exportExcel';
import { infoSemaine } from './planning';
import { ajouterSerie, chargerProgramme, demarrerSeance, lignesDeSeance, referencesExercice, seancesDeSemaine, terminerSeance } from './repo';
import { statutDe } from './screens/Aujourdhui';
import { ensureSeed } from './seed';

async function neuve() {
  const base = new MuscuDB(`bonus-${Math.random()}`);
  await base.open();
  await ensureSeed(base, new Date(2026, 11, 21));
  await ensureBonus(base);
  return base;
}

describe('séances bonus', () => {
  it('les séances ciblées, à part des séances de la semaine', async () => {
    const c = (await chargerProgramme(await neuve()))!;
    expect(c.seances.map((s) => s.modele.nom)).toEqual(['Upper A', 'Lower A', 'Upper B', 'Lower B']);
    expect(c.bonus.map((s) => s.modele.nom)).toEqual(['Push', 'Pull', 'Focus bras', 'Focus pecs', 'Focus dos', 'Focus épaules', 'Dos épaules']);
    for (const s of c.bonus) {
      expect(s.lignes.length).toBe(SEANCES_BONUS.find((b) => b.cle === s.modele.bonus)!.lignes.length);
      const min = dureeEstimee(s.lignes, infoSemaine(1));
      expect(min, s.modele.nom).toBeGreaterThanOrEqual(25);
      expect(min, s.modele.nom).toBeLessThanOrEqual(65);
    }
  });

  it('consignes sans référence aux blocs ou aux supersets du programme', () => {
    for (const l of construireBonus('p').lignes) {
      expect(l.consigne.length, l.exerciceId).toBeGreaterThan(10);
      expect(l.consigne).not.toMatch(/Bloc 3|Superset|Départ|hebdo/);
    }
  });

  it('se relance sans rien dupliquer ni écraser tes modifications', async () => {
    const base = await neuve();
    const avant = (await chargerProgramme(base))!.bonus[0]!;
    await supprimerLigne(avant.lignes[0]!.id, base);
    await Promise.all([ensureBonus(base), ensureBonus(base)]);
    const c = (await chargerProgramme(base))!;
    expect(c.bonus).toHaveLength(SEANCES_BONUS.length);
    expect(c.bonus[0]!.lignes).toHaveLength(avant.lignes.length - 1);
  });

  it('une séance ajoutée plus tard arrive à la fin, sans toucher aux autres', async () => {
    const base = await neuve();
    // L'app telle qu'elle était en 1.10.0 : sans « Dos épaules », et une séance déjà modifiée.
    const nouvelle = (await chargerProgramme(base))!.bonus.at(-1)!;
    await base.seancesModeles.delete(nouvelle.modele.id);
    await base.lignesModeles.bulkDelete(nouvelle.lignes.map((l) => l.id));
    await supprimerLigne((await chargerProgramme(base))!.bonus[0]!.lignes[0]!.id, base);
    await ensureBonus(base);
    const c = (await chargerProgramme(base))!;
    expect(c.bonus.at(-1)!.modele.nom).toBe('Dos épaules');
    expect(c.bonus.map((s) => s.lignes.length)).toEqual([5, 6, 6, 4, 5, 6, 6]);
  });

  it('refaire Upper A en bonus ne touche pas à la semaine, et ses perfs comptent', async () => {
    const base = await neuve();
    const c = (await chargerProgramme(base))!;
    const upper = c.seances[0]!.modele.id;
    const p = c.programme.id;
    const serie = (seanceId: string, charge: number) => ajouterSerie({ seanceId, exerciceId: 'ex-developpe-epaules-halteres', ligneId: 'lm-upper-a-1', numero: 1, charge, reps: 8, rpe: 8 }, base);
    const prevue = await demarrerSeance(p, upper, 1, base);
    await serie(prevue.id, 24);
    await terminerSeance(prevue.id, base);
    const bonus = await demarrerSeance(p, upper, 1, base, true);
    expect(bonus.id).not.toBe(prevue.id);
    expect((await demarrerSeance(p, upper, 1, base, true)).id).toBe(bonus.id); // on reprend la même
    expect(statutDe(await seancesDeSemaine(p, 1, base), upper)).toBe('faite'); // pas « en cours »
    await new Promise((r) => setTimeout(r, 3));
    await serie(bonus.id, 26);
    await terminerSeance(bonus.id, base);
    expect((await lignesDeSeance(bonus, base))!.lignes).toHaveLength(10);
    expect((await referencesExercice('ex-developpe-epaules-halteres', 'autre', base)).derniere.map((s) => s.charge)).toEqual([26]);
    // Une séance ciblée n'avance aucune séance prévue.
    await demarrerSeance(p, c.bonus[2]!.modele.id, 1, base, true);
    const semaine = await seancesDeSemaine(p, 1, base);
    expect(c.seances.slice(1).map((s) => statutDe(semaine, s.modele.id))).toEqual(['a_faire', 'a_faire', 'a_faire']);
  });

  it('dans l’export Excel, les bonus sont repérées et ont leur propre bloc', async () => {
    const base = await neuve();
    const c = (await chargerProgramme(base))!;
    const ex = 'ex-developpe-epaules-halteres';
    for (const [bonus, charge] of [[false, 24], [true, 26]] as const) {
      const s = await demarrerSeance(c.programme.id, c.seances[0]!.modele.id, 1, base, bonus);
      await ajouterSerie({ seanceId: s.id, exerciceId: ex, numero: 1, charge, reps: 8, rpe: 8 }, base);
    }
    const feuilles = construireClasseur((await donneesExport(undefined, base))!);
    const texte = (nom: string) => JSON.stringify((feuilles.find((f) => f.sheet === nom) as { data?: unknown }).data);
    expect(texte('Séries')).toContain('Upper A (bonus)');
    const semaine = texte('Par semaine');
    expect(semaine).toContain('Séances bonus');
    expect(semaine.slice(0, semaine.indexOf('Séances bonus'))).not.toContain('26 × 8');
    expect(texte('Programme')).not.toContain('Focus bras');
  });

  it('un nouveau cycle vierge garde ses séances bonus', async () => {
    const base = await neuve();
    const ancien = (await chargerProgramme(base))!.programme;
    await nouveauCycle(ancien, false, new Date(2026, 11, 28), base);
    await ensureBonus(base);
    const c = (await chargerProgramme(base))!;
    expect(c.seances.map((s) => s.lignes.length)).toEqual([0, 0, 0, 0]);
    expect(c.bonus.map((s) => s.lignes.length)).toEqual([6, 6, 6, 4, 5, 6, 6]);
  });
});
