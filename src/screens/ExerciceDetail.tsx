import { useEffect, useState } from 'preact/hooks';
import { Corps } from '../components/Corps';
import { Graphe } from '../components/Graphe';
import { db } from '../db';
import { useNav } from '../nav';
import { programmeActif, seriesExercice } from '../repo';
import { auPoidsDuCorps, formatKg, parSeance, parSemaine, records, type PointSeance, type PointSemaine, type Records } from '../stats';
import type { Exercice } from '../types';

const dateCourte = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

/** Progression d'un exercice (US24, US25) : courbes par semaine, records, historique. */
export function ExerciceDetail({ exerciceId }: { exerciceId: string }) {
  const nav = useNav();
  const [ex, setEx] = useState<Exercice>();
  const [points, setPoints] = useState<PointSeance[]>([]);
  const [semaines, setSemaines] = useState<PointSemaine[]>([]);
  const [rec, setRec] = useState<Records>({});
  const [tableau, setTableau] = useState(false);

  useEffect(() => {
    void (async () => {
      const [e, series, seances, prog] = await Promise.all([db.exercices.get(exerciceId), seriesExercice(exerciceId), db.seancesRealisees.toArray(), programmeActif()]);
      setEx(e);
      const p = parSeance(series, new Map(seances.map((s) => [s.id, s])));
      setPoints(p);
      setRec(records(p));
      if (prog) setSemaines(parSemaine(p, prog.id, prog.nbSemaines));
    })();
  }, [exerciceId]);

  if (!ex) return <main />;
  const avecSemaines = semaines.some((s) => s.chargeMax !== null);
  const cardio = ex.muscleCible === 'Cardio';
  const pdc = !cardio && auPoidsDuCorps(points);
  const entier = (v: number) => Math.round(v).toLocaleString('fr-FR');

  return (
    <main>
      <button type="button" class="retour" onClick={nav.fermer}>← Retour</button>
      <div class="pad">
        <div class="kicker">{cardio ? 'Cardio · endurance' : `${ex.muscleCible}${ex.materiel ? ` · ${ex.materiel}` : ''}`}</div>
        <h1 class="titre petit">{ex.nom}</h1>
      </div>

      {points.length === 0 ? (
        <div class="carte"><h2>Pas encore fait</h2><p>Les courbes et les records apparaîtront dès ta première série sur cet exercice.</p></div>
      ) : (
        <>
          <div class="carte sombre">
            <div class="kicker light">Records</div>
            {cardio ? (
              <div class="stats">
                <div><strong>{rec.repsSeance?.valeur ?? '—'}</strong><span>min max</span></div>
                <div><strong>{points.reduce((t, p) => t + p.repsTotal, 0)}</strong><span>min au total</span></div>
                <div><strong>{points.length}</strong><span>séances</span></div>
              </div>
            ) : pdc ? (
              <div class="stats">
                <div><strong>{rec.reps?.valeur ?? '—'}</strong><span>reps max</span></div>
                <div><strong>{rec.repsSeance?.valeur ?? '—'}</strong><span>reps en 1 séance</span></div>
                <div><strong>{points.length}</strong><span>séances</span></div>
              </div>
            ) : (
              <div class="stats">
                <div><strong>{rec.charge ? `${formatKg(rec.charge.valeur)}` : '—'}</strong><span>charge max{rec.charge ? ` · ${rec.charge.reps} reps` : ''}</span></div>
                <div><strong>{rec.e1rm ? formatKg(rec.e1rm.valeur) : '—'}</strong><span>1RM estimé</span></div>
                <div><strong>{rec.volume ? entier(rec.volume.valeur) : '—'}</strong><span>volume séance</span></div>
              </div>
            )}
            <p>
              {cardio
                ? `Cardio : on suit tes minutes. Plus longue séance le ${dateCourte(rec.repsSeance!.date)}.`
                : pdc
                ? `Au poids du corps : on suit tes répétitions. Record le ${dateCourte(rec.reps!.date)}.`
                : `Charge max : ${dateCourte(rec.charge!.date)} · meilleur volume : ${dateCourte(rec.volume!.date)}. Le 1RM estimé (formule d’Epley) permet de comparer des séries de reps différentes.`}
            </p>
          </div>

          {avecSemaines && (
            <>
              <div class="carte">
                <div class="entete">
                  <div class="kicker">{cardio ? 'Minutes de cardio par semaine' : pdc ? 'Reps max par semaine' : 'Charge max par semaine'}</div>
                  <button type="button" class="lien sombre" onClick={() => setTableau(!tableau)}>{tableau ? 'Graphiques' : 'Tableau'}</button>
                </div>
                {tableau ? (
                  <table class="tableau">
                    <thead><tr><th>Semaine</th><th>{cardio ? 'Minutes' : pdc ? 'Reps max' : 'Charge max'}</th><th>{cardio ? 'Séances' : pdc ? 'Reps totales' : 'Volume'}</th></tr></thead>
                    <tbody>
                      {semaines.map((s) => (
                        <tr key={s.semaine}>
                          <td>S{s.semaine}</td>
                          <td>{cardio ? (s.repsTotal ?? '—') : pdc ? (s.repsMax ?? '—') : s.chargeMax === null ? '—' : `${formatKg(s.chargeMax)} kg`}</td>
                          <td>{cardio ? (s.repsTotal === null ? '—' : points.filter((p) => p.semaine === s.semaine).length) : pdc ? (s.repsTotal ?? '—') : s.volume === null ? '—' : `${entier(s.volume)} kg`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : cardio ? (
                    <Graphe type="barres" unite="min" format={entier} points={semaines.map((s) => ({ label: `S${s.semaine}`, valeur: s.repsTotal }))} />
                  ) : (
                    <Graphe type="ligne" unite={pdc ? 'reps' : 'kg'} format={formatKg} points={semaines.map((s) => ({ label: `S${s.semaine}`, valeur: pdc ? s.repsMax : s.chargeMax }))} />
                )}
              </div>
              {!tableau && !cardio && (
                <div class="carte">
                  <div class="kicker">{pdc ? 'Reps totales par semaine' : 'Volume par semaine (charge × reps)'}</div>
                  <Graphe type="barres" unite={pdc ? 'reps' : 'kg'} format={entier} points={semaines.map((s) => ({ label: `S${s.semaine}`, valeur: pdc ? s.repsTotal : s.volume }))} />
                </div>
              )}
            </>
          )}

          <div class="carte">
            <div class="kicker">Historique</div>
            <ul class="series">
              {[...points].reverse().map((p) => (
                <li key={p.seanceId}>
                  <button type="button" class="serie-texte" onClick={() => nav.ouvrir({ type: 'historique', seanceId: p.seanceId })}>
                    <strong>{dateCourte(p.date)}{p.semaine ? ` · S${p.semaine}` : ''}</strong> {p.series.map((s) => (cardio ? `${s.reps} min${s.appareil ? ` ${s.appareil.toLowerCase()}` : ''}` : pdc ? `${s.reps} reps` : `${formatKg(s.charge)}×${s.reps}`)).join(' · ')}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      {!cardio && (
        <div class="carte">
          <div class="kicker">Muscles</div>
          <Corps principal={ex.muscleCible} secondaires={ex.musclesSecondaires} />
        </div>
      )}
    </main>
  );
}
