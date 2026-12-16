import { useEffect, useState } from 'preact/hooks';
import { chargerProgramme, seriesDeSeance, terminerSeance, tonnage, type LigneAvecExercice, type ProgrammeCharge } from '../repo';
import { cible, infoSemaine, libelleCible } from '../planning';
import { db } from '../db';
import { formater } from '../timer';
import type { SeanceRealisee, SerieRealisee } from '../types';
import { Fiche } from './Fiche';

export function Seance({ seanceId, onClose }: { seanceId: string; onClose: () => void }) {
  const [seance, setSeance] = useState<SeanceRealisee>();
  const [charge, setCharge] = useState<ProgrammeCharge>();
  const [series, setSeries] = useState<SerieRealisee[]>([]);
  const [ouverte, setOuverte] = useState<LigneAvecExercice | null>(null);
  const [fin, setFin] = useState(false);
  const [maintenant, setMaintenant] = useState(Date.now());

  async function rafraichir() {
    const [s, c, ser] = await Promise.all([db.seancesRealisees.get(seanceId), chargerProgramme(), seriesDeSeance(seanceId)]);
    setSeance(s);
    setCharge(c);
    setSeries(ser);
  }

  useEffect(() => {
    void rafraichir();
    const id = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(id);
  }, [seanceId]);

  if (!seance || !charge) return <main />;
  const bloc = charge.seances.find((s) => s.modele.id === seance.seanceModeleId);
  if (!bloc) return <main />;
  const info = infoSemaine(seance.semaine);
  const seriesDe = (exerciceId: string) => series.filter((s) => s.exerciceId === exerciceId);

  if (ouverte) {
    const i = bloc.lignes.findIndex((l) => l.id === ouverte.id);
    const apres = [...bloc.lignes.slice(i + 1), ...bloc.lignes.slice(0, i)];
    const suivante = apres.find((l) => seriesDe(l.exerciceId).length < cible(l, info).series);
    return (
      <Fiche
        ligne={ouverte}
        seance={seance}
        info={info}
        series={seriesDe(ouverte.exerciceId)}
        onChange={rafraichir}
        onBack={() => setOuverte(null)}
        suivant={suivante?.exercice.nom}
        onSuivant={() => {
          setOuverte(suivante ?? null);
          if (!suivante) setFin(true);
          window.scrollTo(0, 0);
        }}
      />
    );
  }

  const faits = bloc.lignes.filter((l) => seriesDe(l.exerciceId).length >= cible(l, info).series).length;
  const duree = seance.statut === 'terminee' ? (seance.dureeSec ?? 0) : Math.round((maintenant - seance.debutMs) / 1000);
  const enSecondes = new Set(bloc.lignes.filter((l) => l.unite === 'secondes').map((l) => l.exerciceId));

  if (fin) {
    return (
      <main>
        <div class="pad">
          <div class="kicker">Fin de séance</div>
          <h1 class="titre">{seance.statut === 'terminee' ? 'Séance enregistrée' : 'Bien joué'}</h1>
        </div>
        <div class="carte sombre">
          <div class="kicker light">{bloc.modele.nom} · semaine {info.semaine}</div>
          <div class="stats">
            <div><strong>{formater(duree)}</strong><span>durée</span></div>
            <div><strong>{series.length}</strong><span>séries</span></div>
            <div><strong>{Math.round(tonnage(series, enSecondes)).toLocaleString('fr-FR')}</strong><span>kg soulevés</span></div>
          </div>
          <p>{faits} exercice{faits > 1 ? 's' : ''} sur {bloc.lignes.length} terminé{faits > 1 ? 's' : ''}.</p>
        </div>
        {seance.statut === 'en_cours' ? (
          <button type="button" class="btn lime" onClick={async () => { await terminerSeance(seance.id); onClose(); }}>
            Enregistrer la séance
          </button>
        ) : (
          <button type="button" class="btn lime" onClick={onClose}>Retour à l’accueil</button>
        )}
        <button type="button" class="btn fantome" onClick={() => setFin(false)}>Continuer la séance</button>
      </main>
    );
  }

  return (
    <main class="avec-barre">
      <button type="button" class="retour" onClick={onClose}>← Accueil</button>
      <div class="pad">
        <div class="kicker">Semaine {info.semaine} · {info.nomBloc}{info.decharge ? ' · décharge' : ''}</div>
        <h1 class="titre">{bloc.modele.nom}</h1>
        <div class="kicker" style="margin-top:10px">{faits}/{bloc.lignes.length} exercices · {formater(duree)}</div>
      </div>
      <div class="liste-ex">
        {bloc.lignes.map((l) => {
          const faites = seriesDe(l.exerciceId).length;
          const total = cible(l, info).series;
          const complet = faites >= total;
          return (
            <button key={l.id} type="button" class={`ex ${complet ? 'complet' : ''}`} onClick={() => setOuverte(l)}>
              <span class="ex-texte">
                <strong>{l.exercice.nom}</strong>
                <small>
                  {libelleCible(l, info)} · {l.exercice.muscleCible}
                  {l.superset ? ' · superset' : ''}
                </small>
              </span>
              <span class={`badge ${complet ? 'ok' : faites > 0 ? 'neutre' : 'neutre'}`}>{faites}/{total}</span>
            </button>
          );
        })}
      </div>
      <div class="barre-bas">
        <button type="button" class="btn lime" onClick={() => setFin(true)}>Terminer la séance</button>
      </div>
    </main>
  );
}
