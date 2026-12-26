import { useEffect, useState } from 'preact/hooks';
import { PastilleRepos } from '../components/Repos';
import { db } from '../db';
import { useNav } from '../nav';
import { cible, infoSemaine, libelleCible } from '../planning';
import { arreterRepos } from '../repos';
import { lignesDeSeance, seriesDeLigne, seriesDeSeance, supprimerSeance, terminerSeance, tonnage, type LigneAvecExercice } from '../repo';
import { recordsBattus, formatKg } from '../stats';
import { formater } from '../timer';
import type { Programme, SeanceRealisee, SerieRealisee } from '../types';
import { creerWakeLock } from '../wakelock';

/** Garde l'écran allumé tant que la séance est ouverte (US13). */
export function useEcranAllume(actif: boolean) {
  useEffect(() => {
    if (!actif) return;
    const wl = creerWakeLock(() => {});
    void wl.demarrer();
    return () => {
      void wl.arreter();
      wl.detruire();
    };
  }, [actif]);
}

export function Seance({ seanceId, fin: finInitiale }: { seanceId: string; fin?: boolean }) {
  const nav = useNav();
  const [seance, setSeance] = useState<SeanceRealisee>();
  const [programme, setProgramme] = useState<Programme>();
  const [nom, setNom] = useState('');
  const [lignes, setLignes] = useState<LigneAvecExercice[]>([]);
  const [series, setSeries] = useState<SerieRealisee[]>([]);
  const [fin, setFin] = useState(finInitiale ?? false);
  const [maintenant, setMaintenant] = useState(Date.now());
  const [records, setRecords] = useState<{ nom: string; texte: string }[]>([]);
  useEcranAllume(seance?.statut === 'en_cours');

  useEffect(() => {
    void (async () => {
      const s = await db.seancesRealisees.get(seanceId);
      if (!s) return;
      const l = await lignesDeSeance(s);
      setSeance(s);
      setNom(l?.modele.nom ?? '');
      setProgramme(l?.charge.programme);
      setLignes(l?.lignes ?? []);
      setSeries(await seriesDeSeance(seanceId));
    })();
    const id = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(id);
  }, [seanceId]);

  useEffect(() => {
    if (!fin || !seance) return;
    void (async () => {
      const anterieures = (await db.seriesRealisees.toArray()).filter((s) => s.seanceRealiseeId !== seance.id && s.horodatage < seance.debutMs);
      const battus = recordsBattus(series, anterieures);
      const noms = new Map(lignes.map((l) => [l.exercice.id, l.exercice.nom]));
      setRecords(battus.map((r) => ({ nom: noms.get(r.exerciceId) ?? 'Exercice', texte: `${formatKg(r.charge)} kg × ${r.reps} (1RM estimé ${formatKg(r.e1rm)} kg)` })));
    })();
  }, [fin]);

  if (!seance) return <main />;
  const info = infoSemaine(seance.semaine, programme);
  const faitesDe = (l: LigneAvecExercice) => seriesDeLigne(series, l).length;
  const complets = lignes.filter((l) => faitesDe(l) >= cible(l, info).series);
  const nonFaits = lignes.filter((l) => faitesDe(l) === 0);
  const duree = seance.statut === 'terminee' ? (seance.dureeSec ?? 0) : Math.round((maintenant - seance.debutMs) / 1000);
  const enSecondes = new Set(lignes.filter((l) => l.unite !== 'reps').map((l) => l.exercice.id));
  const minutesCardio = series.filter((s) => lignes.some((l) => l.unite === 'cardio' && l.exercice.id === s.exerciceId)).reduce((t, s) => t + s.reps, 0);
  const ouvrir = (l: LigneAvecExercice) => nav.remplacer({ type: 'fiche', seanceId, ligneId: l.id });

  if (fin) {
    return (
      <main>
        <div class="pad">
          <div class="kicker">Fin de séance</div>
          <h1 class="titre">Bien joué</h1>
        </div>
        <div class="carte sombre">
          <div class="kicker light">{nom} · {seance.bonus ? 'bonus · ' : ''}semaine {info.semaine}</div>
          <div class="stats">
            <div><strong>{formater(duree)}</strong><span>durée</span></div>
            <div><strong>{series.length}</strong><span>séries</span></div>
            <div><strong>{Math.round(tonnage(series, enSecondes)).toLocaleString('fr-FR')}</strong><span>kg soulevés</span></div>
          </div>
          <p>
            {complets.length} exercice{complets.length > 1 ? 's' : ''} terminé{complets.length > 1 ? 's' : ''} sur {lignes.length}
            {minutesCardio > 0 ? `, dont ${minutesCardio} min de cardio` : ''}.
          </p>
        </div>
        {records.length > 0 && (
          <div class="carte record">
            <div class="kicker">Nouveaux records</div>
            <ul class="series">
              {records.map((r) => (
                <li key={r.nom}><span><strong>{r.nom}</strong><br />{r.texte}</span></li>
              ))}
            </ul>
          </div>
        )}
        {nonFaits.length > 0 && (
          <div class="carte avertissement">
            <div class="kicker">À confirmer</div>
            <p>
              {nonFaits.length} exercice{nonFaits.length > 1 ? 's' : ''} sans aucune série : {nonFaits.map((l) => l.exercice.nom).join(', ')}.
              Tu peux quand même enregistrer.
            </p>
          </div>
        )}
        <button
          type="button"
          class="btn lime"
          onClick={async () => {
            await terminerSeance(seance.id);
            arreterRepos();
            nav.accueil();
          }}
        >
          Enregistrer la séance
        </button>
        <button type="button" class="btn fantome" onClick={() => setFin(false)}>Continuer la séance</button>
        {series.length === 0 && (
          <button type="button" class="btn fantome" onClick={async () => { await supprimerSeance(seance.id); arreterRepos(); nav.accueil(); }}>Annuler cette séance</button>
        )}
      </main>
    );
  }

  return (
    <>
    <main class="avec-barre">
      <div class="haut">
        <button type="button" class="retour" onClick={nav.accueil}>← Accueil</button>
        <PastilleRepos />
      </div>
      <div class="pad">
        <div class="kicker">{seance.bonus ? `Séance bonus · semaine ${info.semaine}` : `Semaine ${info.semaine} · ${info.nomBloc}`}{info.decharge ? ' · décharge' : ''}</div>
        <h1 class="titre">{nom}</h1>
        <div class="kicker" style="margin-top:10px">{complets.length}/{lignes.length} exercices · {formater(duree)}</div>
      </div>
      <p class="aide">Choisis l’exercice selon les machines libres : l’ordre est libre.</p>
      <div class="liste-ex">
        {lignes.map((l) => {
          const faites = faitesDe(l);
          const total = cible(l, info).series;
          const complet = faites >= total;
          return (
            <button key={l.id} type="button" class={`ex ${complet ? 'complet' : faites > 0 ? 'entame' : ''}`} onClick={() => ouvrir(l)}>
              <span class="ex-texte">
                <strong>{l.exercice.nom}</strong>
                <small>
                  {libelleCible(l, info)} · {l.exercice.muscleCible}
                  {l.superset ? ` · superset ${l.superset}` : ''}
                  {l.remplacement ? ` · au lieu de ${l.exerciceBase.nom}` : ''}
                </small>
              </span>
              <span class={`badge ${complet ? 'ok' : 'neutre'}`}>{faites}/{total}</span>
            </button>
          );
        })}
      </div>
    </main>
      <div class="barre-bas">
        <button type="button" class="btn lime" onClick={() => setFin(true)}>Terminer la séance</button>
      </div>
    </>
  );
}
