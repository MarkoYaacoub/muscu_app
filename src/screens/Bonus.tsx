import { useEffect, useState } from 'preact/hooks';
import { dureeEstimee, ensureBonus, resumeBonus } from '../bonus';
import { enrichirExercices } from '../catalogue';
import { useNav } from '../nav';
import { infoSemaine, semaineCourante } from '../planning';
import { chargerProgramme, seancesDeSemaine, type ProgrammeCharge, type SeanceAvecLignes } from '../repo';
import type { SeanceRealisee } from '../types';
import { LIBELLE_STATUT, statutDe } from './Aujourdhui';

/** Choisir une séance à faire en plus : une séance du programme à refaire, ou une séance ciblée. Toucher ouvre l'aperçu, rien ne démarre. */
export function Bonus() {
  const nav = useNav();
  const [charge, setCharge] = useState<ProgrammeCharge>();
  const [faites, setFaites] = useState<SeanceRealisee[]>([]);

  useEffect(() => {
    void (async () => {
      await ensureBonus();
      await enrichirExercices();
      const c = await chargerProgramme();
      if (!c) return;
      setCharge(c);
      setFaites(await seancesDeSemaine(c.programme.id, semaineCourante(c.programme.dateDebut, new Date(), c.programme.nbSemaines)));
    })();
  }, []);

  if (!charge) return <main />;
  const info = infoSemaine(semaineCourante(charge.programme.dateDebut, new Date(), charge.programme.nbSemaines), charge.programme);
  const detail = (s: SeanceAvecLignes) => `${s.lignes.length} exercices · environ ${dureeEstimee(s.lignes, info)} min`;
  const ouvrir = (s: SeanceAvecLignes) => nav.ouvrir({ type: 'apercu', modeleId: s.modele.id });

  return (
    <main>
      <button type="button" class="retour" onClick={nav.fermer}>← Retour</button>
      <div class="pad">
        <div class="kicker">En plus de ta semaine · touche pour voir</div>
        <h1 class="titre">Séance bonus</h1>
      </div>

      <div class="carte">
        <div class="kicker">Reprendre une séance du programme</div>
        <div class="semaine">
          {charge.seances.map((s) => {
            const st = statutDe(faites, s.modele.id);
            return (
              <button key={s.modele.id} type="button" class="ligne-seance" onClick={() => ouvrir(s)}>
                <span>
                  <strong>{s.modele.nom}</strong>
                  <small>{detail(s)}</small>
                </span>
                <span class={`badge ${st === 'faite' ? 'ok' : st === 'sautee' ? 'ko' : 'neutre'}`}>{LIBELLE_STATUT[st]}</span>
              </button>
            );
          })}
        </div>
        <p>Déjà faite cette semaine : elle compte en bonus. Pas encore faite : elle compte dans ta semaine.</p>
      </div>

      <div class="carte">
        <div class="kicker">Séances ciblées</div>
        <div class="semaine">
          {charge.bonus.map((s) => (
            <button key={s.modele.id} type="button" class="ligne-seance" onClick={() => ouvrir(s)}>
              <span>
                <strong>{s.modele.nom}</strong>
                <small>{resumeBonus(s.modele.bonus)}</small>
                <small>{detail(s)}</small>
              </span>
              {faites.some((f) => f.bonus && f.seanceModeleId === s.modele.id && f.statut === 'en_cours') && <span class="badge neutre">En cours</span>}
            </button>
          ))}
        </div>
      </div>
    </main>
  );
}
