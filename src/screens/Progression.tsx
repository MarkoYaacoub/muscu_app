import { useEffect, useState } from 'preact/hooks';
import { Tendance } from '../components/Graphe';
import { useNav } from '../nav';
import { historique } from '../repo';
import { auPoidsDuCorps, formatKg, parSeance, records } from '../stats';
import { formater } from '../timer';
import type { Exercice, SeanceRealisee, SerieRealisee } from '../types';
import { db } from '../db';

interface LigneProgres {
  exercice: Exercice;
  derniere: string;
  record: string;
  tendance: number[];
  evolution?: number;
}

export function Progression() {
  const nav = useNav();
  const [vue, setVue] = useState<'exercices' | 'seances'>('exercices');
  const [lignes, setLignes] = useState<LigneProgres[]>([]);
  const [seances, setSeances] = useState<(SeanceRealisee & { nom: string; nbSeries: number; volume: number })[]>([]);
  const [pret, setPret] = useState(false);

  useEffect(() => {
    void (async () => {
      const h = await historique();
      const modeles = new Map((await db.seancesModeles.toArray()).map((m) => [m.id, m.nom]));
      const parEx = new Map<string, SerieRealisee[]>();
      for (const s of h.series) parEx.set(s.exerciceId, [...(parEx.get(s.exerciceId) ?? []), s]);
      const res: LigneProgres[] = [];
      for (const [id, series] of parEx) {
        const ex = h.exercices.get(id);
        if (!ex) continue;
        const points = parSeance(series, h.seances);
        const r = records(points);
        const cardio = ex.muscleCible === 'Cardio';
        const pdc = auPoidsDuCorps(points);
        const mesure = (p: (typeof points)[number]) => (cardio ? p.repsTotal : pdc ? p.repsMax : p.e1rmMax);
        const premier = mesure(points[0]!);
        const dernier = points.at(-1)!;
        res.push({
          exercice: ex,
          derniere: cardio ? `${dernier.repsTotal} min` : pdc ? `${dernier.repsMax} reps` : `${formatKg(dernier.chargeMax)} kg × ${dernier.repsAChargeMax}`,
          record: cardio ? `${points.reduce((t, p) => t + p.repsTotal, 0)} min au total` : pdc ? `${r.reps?.valeur ?? 0} reps` : `1RM ${formatKg(r.e1rm?.valeur ?? 0)} kg`,
          tendance: points.map(mesure),
          evolution: points.length > 1 && premier > 0 ? (mesure(dernier) / premier - 1) * 100 : undefined,
        });
      }
      res.sort((a, b) => a.exercice.muscleCible.localeCompare(b.exercice.muscleCible) || a.exercice.nom.localeCompare(b.exercice.nom));
      setLignes(res);
      const terminees = [...h.seances.values()].filter((s) => s.statut === 'terminee').sort((a, b) => b.debutMs - a.debutMs);
      setSeances(
        terminees.map((s) => {
          const ser = h.series.filter((x) => x.seanceRealiseeId === s.id);
          return { ...s, nom: modeles.get(s.seanceModeleId) ?? 'Séance', nbSeries: ser.length, volume: ser.reduce((t, x) => t + x.charge * x.reps, 0) };
        }),
      );
      setPret(true);
    })();
  }, []);

  const groupes = [...new Set(lignes.map((l) => l.exercice.muscleCible))];

  return (
    <section>
      <div class="pad">
        <div class="kicker">Tes chiffres</div>
        <h1 class="titre">Progression</h1>
      </div>
      <div class="segment large" role="tablist">
        <button type="button" role="tab" aria-selected={vue === 'exercices'} class={vue === 'exercices' ? 'on' : ''} onClick={() => setVue('exercices')}>Exercices</button>
        <button type="button" role="tab" aria-selected={vue === 'seances'} class={vue === 'seances' ? 'on' : ''} onClick={() => setVue('seances')}>Séances ({seances.length})</button>
      </div>

      {pret && vue === 'exercices' && lignes.length === 0 && (
        <div class="carte"><h2>Rien pour l’instant</h2><p>Tes courbes apparaîtront après ta première séance.</p></div>
      )}
      {vue === 'exercices' &&
        groupes.map((g) => (
          <div key={g}>
            <div class="kicker petit-titre pad">{g}</div>
            <div class="liste-ex">
              {lignes.filter((l) => l.exercice.muscleCible === g).map((l) => (
                <button key={l.exercice.id} type="button" class="ex" onClick={() => nav.ouvrir({ type: 'exercice', exerciceId: l.exercice.id })}>
                  <span class="ex-texte">
                    <strong>{l.exercice.nom}</strong>
                    <small>Dernière : {l.derniere} · record {l.record}</small>
                  </span>
                  <Tendance valeurs={l.tendance} />
                  {l.evolution !== undefined && (
                    <span class={`badge ${l.evolution >= 0 ? 'ok' : 'neutre'}`}>{l.evolution >= 0 ? '+' : ''}{Math.round(l.evolution)} %</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}

      {pret && vue === 'seances' && seances.length === 0 && (
        <div class="carte"><h2>Aucune séance terminée</h2><p>Termine une séance pour la retrouver ici.</p></div>
      )}
      {vue === 'seances' && (
        <div class="liste-ex">
          {seances.map((s) => (
            <button key={s.id} type="button" class="ex" onClick={() => nav.ouvrir({ type: 'historique', seanceId: s.id })}>
              <span class="ex-texte">
                <strong>{s.nom} · S{s.semaine}{s.bonus ? ' · bonus' : ''}</strong>
                <small>
                  {new Date(`${s.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · {formater(s.dureeSec ?? 0)} · {s.nbSeries} séries · {Math.round(s.volume).toLocaleString('fr-FR')} kg
                </small>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
