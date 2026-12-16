import { useEffect, useState } from 'preact/hooks';
import { chargerProgramme, demarrerSeance, seancesDeSemaine, type ProgrammeCharge } from '../repo';
import { infoSemaine, semaineCourante } from '../planning';
import { ensureSeed } from '../seed';
import type { SeanceRealisee } from '../types';

export function Aujourdhui({ ouvrir, apercu }: { ouvrir: (seanceId: string) => void; apercu: (modeleId: string) => void }) {
  const [charge, setCharge] = useState<ProgrammeCharge | null | undefined>(undefined);
  const [faites, setFaites] = useState<SeanceRealisee[]>([]);
  const [erreur, setErreur] = useState('');
  const semaine = charge ? semaineCourante(charge.programme.dateDebut, new Date()) : 1;

  useEffect(() => {
    void (async () => {
      try {
        await ensureSeed();
        const c = (await chargerProgramme()) ?? null;
        setCharge(c);
        if (c) setFaites(await seancesDeSemaine(c.programme.id, semaineCourante(c.programme.dateDebut, new Date())));
      } catch (e) {
        setErreur(String(e));
      }
    })();
  }, []);

  const jour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' });

  if (erreur) {
    return <div class="carte"><div class="kicker">Erreur</div><p>{erreur}</p></div>;
  }
  if (!charge) {
    return <div class="pad"><div class="kicker">{jour}</div><h1 class="titre">Muscu</h1></div>;
  }

  const info = infoSemaine(semaine);
  const statut = (modeleId: string) => {
    const s = faites.filter((x) => x.seanceModeleId === modeleId);
    if (s.some((x) => x.statut === 'terminee')) return 'faite';
    if (s.some((x) => x.statut === 'en_cours')) return 'en_cours';
    return 'a_faire';
  };
  const prochaine = charge.seances.find((s) => statut(s.modele.id) !== 'faite');

  async function lancer(modeleId: string) {
    const seance = await demarrerSeance(charge!.programme.id, modeleId, semaine);
    ouvrir(seance.id);
  }

  return (
    <section>
      <div class="pad">
        <div class="kicker">{jour}</div>
        <h1 class="titre">{prochaine ? prochaine.modele.nom : 'Semaine finie'}</h1>
      </div>

      <div class="carte sombre">
        <div class="entete">
          <div class="kicker light">Semaine {info.semaine} · {info.nomBloc}</div>
          <span class={`badge ${info.decharge ? 'ko' : 'neutre'}`}>{info.decharge ? 'Décharge' : `Bloc ${info.bloc + 1}`}</span>
        </div>
        {prochaine ? (
          <>
            <h2>{prochaine.lignes.length} exercices</h2>
            <p>Vise RIR {info.rirComposes} sur les gros exercices, RIR {info.rirIso} sur l’isolation. {info.objectif}.</p>
            <button type="button" class="btn lime" onClick={() => lancer(prochaine.modele.id)}>
              {statut(prochaine.modele.id) === 'en_cours' ? 'Reprendre la séance' : 'Commencer la séance'}
            </button>
          </>
        ) : (
          <>
            <h2>Bravo, 4 séances faites</h2>
            <p>Repos jusqu’à la semaine prochaine.</p>
          </>
        )}
      </div>

      <div class="carte">
        <div class="kicker">Cette semaine</div>
        <div class="semaine">
          {charge.seances.map((s) => {
            const st = statut(s.modele.id);
            return (
              <button key={s.modele.id} type="button" class="ligne-seance" onClick={() => apercu(s.modele.id)}>
                <span>
                  <strong>{s.modele.nom}</strong>
                  <small>{s.lignes.length} exercices</small>
                </span>
                <span class={`badge ${st === 'faite' ? 'ok' : 'neutre'}`}>{st === 'faite' ? 'Faite' : st === 'en_cours' ? 'En cours' : 'À faire'}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
