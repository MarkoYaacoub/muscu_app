import { useEffect, useState } from 'preact/hooks';
import { chargerProgramme, demarrerSeance, seancesDeSemaine, type ProgrammeCharge } from '../repo';
import { infoSemaine, libelleCible, semaineCourante } from '../planning';

/** Lecture seule : on voit les exercices d'une séance sans la lancer. */
export function Apercu({ modeleId, onStart, onClose }: { modeleId: string; onStart: (seanceId: string) => void; onClose: () => void }) {
  const [charge, setCharge] = useState<ProgrammeCharge>();
  const [statut, setStatut] = useState<'a_faire' | 'en_cours' | 'faite'>('a_faire');
  const semaine = charge ? semaineCourante(charge.programme.dateDebut, new Date()) : 1;

  useEffect(() => {
    void (async () => {
      const c = await chargerProgramme();
      if (!c) return;
      setCharge(c);
      const s = (await seancesDeSemaine(c.programme.id, semaineCourante(c.programme.dateDebut, new Date()))).filter((x) => x.seanceModeleId === modeleId);
      setStatut(s.some((x) => x.statut === 'en_cours') ? 'en_cours' : s.some((x) => x.statut === 'terminee') ? 'faite' : 'a_faire');
    })();
  }, [modeleId]);

  const bloc = charge?.seances.find((s) => s.modele.id === modeleId);
  if (!charge || !bloc) return <main />;
  const info = infoSemaine(semaine);

  async function lancer() {
    onStart((await demarrerSeance(charge!.programme.id, modeleId, semaine)).id);
  }

  return (
    <main class="avec-barre">
      <button type="button" class="retour" onClick={onClose}>← Accueil</button>
      <div class="pad">
        <div class="kicker">Aperçu · semaine {info.semaine} · {info.nomBloc}{info.decharge ? ' · décharge' : ''}</div>
        <h1 class="titre">{bloc.modele.nom}</h1>
      </div>
      <div class="liste-ex">
        {bloc.lignes.map((l) => (
          <div key={l.id} class="ex">
            <span class="ex-texte">
              <strong>{l.exercice.nom}</strong>
              <small>
                {libelleCible(l, info)} · {l.exercice.muscleCible} · repos {l.reposLabel}
                {l.superset ? ' · superset' : ''}
              </small>
            </span>
          </div>
        ))}
      </div>
      {statut === 'faite' && <p class="apercu-note">Déjà faite cette semaine. Tu peux la refaire si tu veux.</p>}
      <div class="barre-bas">
        <button type="button" class="btn lime" onClick={lancer}>
          {statut === 'en_cours' ? 'Reprendre la séance' : statut === 'faite' ? 'Refaire la séance' : 'Commencer la séance'}
        </button>
      </div>
    </main>
  );
}
