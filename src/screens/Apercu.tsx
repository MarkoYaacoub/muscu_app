import { useEffect, useState } from 'preact/hooks';
import { useNav } from '../nav';
import { infoSemaine, libelleCible, semaineCourante } from '../planning';
import { annulerSaut, chargerProgramme, demarrerSeance, sauterSeance, seancesDeSemaine, type ProgrammeCharge } from '../repo';
import type { SeanceRealisee } from '../types';
import { statutDe } from './Aujourdhui';

/** Lecture seule : on voit les exercices d'une séance sans la lancer. */
export function Apercu({ modeleId }: { modeleId: string }) {
  const nav = useNav();
  const [charge, setCharge] = useState<ProgrammeCharge>();
  const [faites, setFaites] = useState<SeanceRealisee[]>([]);
  const semaine = charge ? semaineCourante(charge.programme.dateDebut, new Date(), charge.programme.nbSemaines) : 1;

  async function charger() {
    const c = await chargerProgramme();
    if (!c) return;
    setCharge(c);
    setFaites(await seancesDeSemaine(c.programme.id, semaineCourante(c.programme.dateDebut, new Date(), c.programme.nbSemaines)));
  }
  useEffect(() => {
    void charger();
  }, [modeleId]);

  const bloc = charge?.seances.find((s) => s.modele.id === modeleId);
  if (!charge || !bloc) return <main />;
  const info = infoSemaine(semaine, charge.programme);
  const statut = statutDe(faites, modeleId);

  async function lancer() {
    const s = await demarrerSeance(charge!.programme.id, modeleId, semaine);
    nav.remplacer({ type: 'seance', id: s.id });
  }

  return (
    <>
    <main class="avec-barre">
      <div class="haut">
        <button type="button" class="retour" onClick={nav.fermer}>← Retour</button>
        <button type="button" class="retour" onClick={() => nav.ouvrir({ type: 'editeur', modeleId })}>Modifier</button>
      </div>
      <div class="pad">
        <div class="kicker">Aperçu · semaine {info.semaine} · {info.nomBloc}{info.decharge ? ' · décharge' : ''}</div>
        <h1 class="titre">{bloc.modele.nom}</h1>
      </div>
      <div class="liste-ex">
        {bloc.lignes.map((l) => (
          <button key={l.id} type="button" class="ex" onClick={() => nav.ouvrir({ type: 'exercice', exerciceId: l.exercice.id })}>
            <span class="ex-texte">
              <strong>{l.exercice.nom}</strong>
              <small>
                {libelleCible(l, info)} · {l.exercice.muscleCible} · repos {l.reposLabel}
                {l.superset ? ` · superset ${l.superset}` : ''}
              </small>
            </span>
          </button>
        ))}
      </div>
      {statut === 'faite' && <p class="aide">Déjà faite cette semaine. Tu peux la refaire si tu veux.</p>}
      {statut === 'a_faire' && (
        <button type="button" class="btn fantome" onClick={async () => { await sauterSeance(charge.programme.id, modeleId, semaine); nav.fermer(); }}>
          Passer cette séance cette semaine
        </button>
      )}
      {statut === 'sautee' && (
        <button type="button" class="btn fantome" onClick={async () => { await annulerSaut(charge.programme.id, modeleId, semaine); await charger(); }}>
          Annuler : je la fais finalement
        </button>
      )}
    </main>
      <div class="barre-bas">
        <button type="button" class="btn lime" onClick={lancer}>
          {statut === 'en_cours' ? 'Reprendre la séance' : statut === 'faite' ? 'Refaire la séance' : 'Commencer la séance'}
        </button>
      </div>
    </>
  );
}
