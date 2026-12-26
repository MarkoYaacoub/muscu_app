import { rirDeRpe } from '../planning';
import { useEffect, useState } from 'preact/hooks';
import { db } from '../db';
import { useNav } from '../nav';
import { lignesDeSeance, rouvrirSeance, seriesDeSeance, supprimerSeance } from '../repo';
import { formatKg } from '../stats';
import { formater } from '../timer';
import type { Exercice, SeanceRealisee, SerieRealisee } from '../types';

/** Séance passée, consultable (US10) : exercice prévu et exercice fait (US18). */
export function SeanceDetail({ seanceId }: { seanceId: string }) {
  const nav = useNav();
  const [seance, setSeance] = useState<SeanceRealisee>();
  const [nom, setNom] = useState('');
  const [series, setSeries] = useState<SerieRealisee[]>([]);
  const [exercices, setExercices] = useState<Map<string, Exercice>>(new Map());
  const [supprimer, setSupprimer] = useState(false);

  useEffect(() => {
    void (async () => {
      const s = await db.seancesRealisees.get(seanceId);
      if (!s) return;
      setSeance(s);
      setNom((await lignesDeSeance(s))?.modele.nom ?? 'Séance');
      setSeries(await seriesDeSeance(seanceId));
      setExercices(new Map((await db.exercices.toArray()).map((e) => [e.id, e])));
    })();
  }, [seanceId]);

  if (!seance) return <main />;
  const ordre = [...new Set(series.map((s) => s.exerciceId))];

  return (
    <main>
      <button type="button" class="retour" onClick={nav.fermer}>← Retour</button>
      <div class="pad">
        <div class="kicker">
          {new Date(`${seance.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} · semaine {seance.semaine}{seance.bonus ? ' · bonus' : ''}
        </div>
        <h1 class="titre">{nom}</h1>
      </div>
      <div class="carte sombre">
        <div class="stats">
          <div><strong>{formater(seance.dureeSec ?? 0)}</strong><span>durée</span></div>
          <div><strong>{series.length}</strong><span>séries</span></div>
          <div><strong>{Math.round(series.reduce((t, s) => t + s.charge * s.reps, 0)).toLocaleString('fr-FR')}</strong><span>kg soulevés</span></div>
        </div>
      </div>
      {ordre.map((id, i) => {
        const ex = exercices.get(id);
        const liste = series.filter((s) => s.exerciceId === id);
        const prevu = liste.find((s) => s.exercicePrevuId)?.exercicePrevuId;
        return (
          <div key={id} class="carte">
            <div class="kicker">{i + 1}. {ex?.muscleCible}</div>
            <button type="button" class="lien-titre" onClick={() => nav.ouvrir({ type: 'exercice', exerciceId: id })}>{ex?.nom ?? id} ↗</button>
            {prevu && <p>Prévu : {exercices.get(prevu)?.nom ?? prevu}</p>}
            <ul class="series">
              {liste.map((s) => (
                <li key={s.id}>
                  <span>
                    <strong>{ex?.muscleCible === 'Cardio' ? 'Cardio' : `Série ${s.numero}`}</strong>{' '}
                    {ex?.muscleCible === 'Cardio'
                      ? `${s.reps} min${s.appareil ? ` · ${s.appareil}` : ''} · effort ${formatKg(s.rpe)}/10`
                      : `${formatKg(s.charge)} kg × ${s.reps} · RIR ${formatKg(rirDeRpe(s.rpe))}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <button type="button" class="btn fantome" onClick={async () => { await rouvrirSeance(seance.id); nav.remplacer({ type: 'seance', id: seance.id }); }}>
        Rouvrir pour corriger
      </button>
      {supprimer ? (
        <button type="button" class="btn orange" onClick={async () => { await supprimerSeance(seance.id); nav.fermer(); }}>Confirmer la suppression</button>
      ) : (
        <button type="button" class="btn fantome" onClick={() => setSupprimer(true)}>Supprimer cette séance</button>
      )}
    </main>
  );
}
