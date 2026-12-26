// Modification du programme (US03), nouveau cycle (US04), semaine actuelle.
import { db, type MuscuDB } from './db';
import { dateIso, lundiDe } from './planning';
import { enregistrerExercice, nouvelId } from './repo';
import type { Exercice, LigneModele, Programme } from './types';

export async function majLigne(id: string, modifs: Partial<Omit<LigneModele, 'id' | 'seanceModeleId'>>, base: MuscuDB = db) {
  await base.lignesModeles.update(id, modifs);
}

export async function supprimerLigne(id: string, base: MuscuDB = db) {
  await base.transaction('rw', [base.lignesModeles, base.remplacements], async () => {
    await base.lignesModeles.delete(id);
    const lies = (await base.remplacements.toArray()).filter((r) => r.ligneId === id).map((r) => r.id);
    await base.remplacements.bulkDelete(lies);
  });
}

/** Déplace une ligne d'un cran vers le haut (-1) ou le bas (+1). */
export async function deplacerLigne(id: string, sens: -1 | 1, base: MuscuDB = db) {
  const ligne = await base.lignesModeles.get(id);
  if (!ligne) return;
  const lignes = (await base.lignesModeles.where('seanceModeleId').equals(ligne.seanceModeleId).toArray()).sort((a, b) => a.ordre - b.ordre);
  const i = lignes.findIndex((l) => l.id === id);
  const j = i + sens;
  if (j < 0 || j >= lignes.length) return;
  [lignes[i], lignes[j]] = [lignes[j]!, lignes[i]!];
  await Promise.all(lignes.map((l, k) => base.lignesModeles.update(l.id, { ordre: k + 1 })));
}

export async function ajouterLigne(seanceModeleId: string, exercice: Exercice, reposSec: number, base: MuscuDB = db): Promise<string> {
  await enregistrerExercice(exercice, base);
  const lignes = await base.lignesModeles.where('seanceModeleId').equals(seanceModeleId).toArray();
  const bloc = { series: 3, repsMin: 8, repsMax: 12 };
  // Autant de blocs que les autres exercices de la séance, ou que le planning du programme.
  const modele = await base.seancesModeles.get(seanceModeleId);
  const programme = modele ? await base.programmes.get(modele.programmeId) : undefined;
  const nbBlocs = lignes[0]?.blocs.length ?? (programme?.planning ? Math.max(...programme.planning.map((p) => p.bloc)) + 1 : 3);
  const id = `lm-${nouvelId()}`;
  await base.lignesModeles.add({
    id,
    seanceModeleId,
    exerciceId: exercice.id,
    ordre: Math.max(0, ...lignes.map((l) => l.ordre)) + 1,
    blocs: Array.from({ length: nbBlocs }, () => (exercice.muscleCible === 'Cardio' ? { series: 1, repsMin: 20, repsMax: 20 } : { ...bloc })),
    unite: exercice.muscleCible === 'Cardio' ? 'cardio' : 'reps',
    reposSec: exercice.muscleCible === 'Cardio' ? 0 : reposSec,
    reposLabel: exercice.muscleCible === 'Cardio' ? '—' : libelleRepos(reposSec),
    consigne: '',
  });
  return id;
}

/** Change l'exercice d'une ligne pour de bon (les remplacements « programme » de la ligne sont effacés). */
export async function changerExercice(ligneId: string, exercice: Exercice, base: MuscuDB = db) {
  await enregistrerExercice(exercice, base);
  await base.transaction('rw', [base.lignesModeles, base.remplacements], async () => {
    await base.lignesModeles.update(ligneId, { exerciceId: exercice.id });
    const lies = (await base.remplacements.toArray()).filter((r) => r.ligneId === ligneId && r.portee === 'programme').map((r) => r.id);
    await base.remplacements.bulkDelete(lies);
  });
}

export function libelleRepos(sec: number): string {
  if (sec < 60) return `${sec} s`;
  const min = sec / 60;
  return `${Number.isInteger(min) ? min : min.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} min`;
}

/** Décale la semaine actuelle du programme (pour un programme commencé avant l'app, par exemple). */
export async function changerSemaineActuelle(programme: Programme, semaineVoulue: number, aujourdhui = new Date(), base: MuscuDB = db) {
  const lundi = lundiDe(aujourdhui);
  const [a, m, j] = lundi.split('-').map(Number) as [number, number, number];
  const debut = new Date(a, m - 1, j - 7 * (semaineVoulue - 1));
  await base.programmes.update(programme.id, { dateDebut: dateIso(debut) });
}

/** Termine le programme et en crée un nouveau : copie du programme (US04) ou vierge. */
export async function nouveauCycle(ancien: Programme, copie: boolean, aujourdhui = new Date(), base: MuscuDB = db): Promise<Programme> {
  const id = `prog-${Date.now().toString(36)}`;
  const nouveau: Programme = { ...ancien, id, dateDebut: lundiDe(aujourdhui), statut: 'en_cours' };
  await base.transaction('rw', [base.programmes, base.seancesModeles, base.lignesModeles, base.remplacements], async () => {
    await base.programmes.update(ancien.id, { statut: 'termine' });
    await base.programmes.add(nouveau);
    const modeles = await base.seancesModeles.where('programmeId').equals(ancien.id).toArray();
    const remplacements = (await base.remplacements.toArray()).filter((r) => r.portee === 'programme' && r.programmeId === ancien.id);
    for (const m of modeles) {
      const smId = `sm-${id}-${m.id.replace(/^sm-/, '')}`;
      await base.seancesModeles.add({ ...m, id: smId, programmeId: id });
      if (!copie && !m.bonus) continue; // un programme vierge garde ses séances bonus
      const lignes = await base.lignesModeles.where('seanceModeleId').equals(m.id).toArray();
      for (const l of lignes) {
        // Un remplacement « tout le programme » devient l'exercice normal du nouveau cycle.
        const r = remplacements.find((x) => x.ligneId === l.id);
        await base.lignesModeles.add({ ...l, id: `lm-${nouvelId()}`, seanceModeleId: smId, exerciceId: r?.exerciceRemplacantId ?? l.exerciceId });
      }
    }
  });
  return nouveau;
}
