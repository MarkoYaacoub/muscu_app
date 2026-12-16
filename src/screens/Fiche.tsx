import { useEffect, useState } from 'preact/hooks';
import { Stepper } from '../components/Stepper';
import { db, lireReglages } from '../db';
import { cible, libelleCible, rpeParDefaut, type InfoSemaine } from '../planning';
import { ajouterSerie, dernieresSeries, supprimerSerie, type LigneAvecExercice } from '../repo';
import type { SeanceRealisee, SerieRealisee } from '../types';

interface Props {
  ligne: LigneAvecExercice;
  seance: SeanceRealisee;
  info: InfoSemaine;
  series: SerieRealisee[];
  onChange: () => Promise<void>;
  onBack: () => void;
  onSuivant: () => void;
  /** Nom de l'exercice suivant à faire, ou undefined s'il n'en reste plus. */
  suivant?: string;
}

const resume = (s: SerieRealisee, unite: string) => `${s.charge} kg × ${s.reps}${unite}`;

export function Fiche({ ligne, seance, info, series, onChange, onBack, onSuivant, suivant }: Props) {
  const enSecondes = ligne.unite === 'secondes';
  const unite = enSecondes ? ' s' : '';
  const c = cible(ligne, info);
  const [precedentes, setPrecedentes] = useState<SerieRealisee[]>([]);
  const [pasCharge, setPasCharge] = useState(2.5);
  const [charge, setCharge] = useState(0);
  const [reps, setReps] = useState(c.repsMin);
  const [rpe, setRpe] = useState(rpeParDefaut(info));
  const [enregistre, setEnregistre] = useState(false);
  const [enPlus, setEnPlus] = useState(false);

  useEffect(() => {
    void (async () => {
      const [prec, reglages] = await Promise.all([dernieresSeries(ligne.exerciceId, seance.id), lireReglages()]);
      setPrecedentes(prec);
      setPasCharge(reglages.pasCharge);
      // Préremplissage : dernière série de cette séance, sinon la même série de la dernière fois.
      const reference = series.at(-1) ?? prec[Math.min(series.length, prec.length - 1)] ?? prec.at(-1);
      if (reference) {
        setCharge(reference.charge);
        setReps(reference.reps);
      }
    })();
  }, [ligne.exerciceId]);

  const numero = series.length + 1;
  const complet = series.length >= c.series;
  const saisieOuverte = !complet || enPlus;

  async function valider() {
    await ajouterSerie({ seanceId: seance.id, exerciceId: ligne.exerciceId, numero, charge, reps, rpe });
    await onChange();
    setEnPlus(false);
    setEnregistre(true);
    setTimeout(() => setEnregistre(false), 900);
  }

  async function retirer(id: string) {
    await supprimerSerie(id);
    await db.seriesRealisees.where('seanceRealiseeId').equals(seance.id).filter((s) => s.exerciceId === ligne.exerciceId).sortBy('horodatage').then(async (restantes) => {
      await Promise.all(restantes.map((s, i) => db.seriesRealisees.update(s.id, { numero: i + 1 })));
    });
    await onChange();
  }

  return (
    <main class="avec-barre">
      <div class="haut">
        <button type="button" class="retour" onClick={onBack}>← La séance</button>
        <button type="button" class="retour" onClick={onSuivant}>{suivant ? 'Suivant →' : 'Terminer →'}</button>
      </div>
      <div class="pad">
        <div class="kicker">{ligne.exercice.muscleCible}{ligne.superset ? ' · superset' : ''}</div>
        <h1 class="titre petit">{ligne.exercice.nom}</h1>
      </div>

      <div class="carte sombre">
        <div class="stats">
          <div><strong>{libelleCible(ligne, info)}</strong><span>objectif</span></div>
          <div><strong>{info.rirComposes}</strong><span>RIR visé</span></div>
          <div><strong>{ligne.reposLabel}</strong><span>repos</span></div>
        </div>
        {precedentes.length > 0 && (
          <p>Dernière fois : {precedentes.map((s) => `${s.charge}×${s.reps}`).join(' · ')}</p>
        )}
      </div>

      <div class="carte">
        <div class="kicker">{complet ? (enPlus ? `Série en plus (${numero})` : `${c.series} séries faites ✓`) : `Série ${numero} sur ${c.series}`}</div>
        {saisieOuverte && (<>
        <Stepper label={enSecondes ? 'Charge (lest)' : 'Charge'} unite="kg" valeur={charge} pas={pasCharge} onChange={setCharge} />
        <Stepper label={enSecondes ? 'Durée' : 'Reps'} unite={enSecondes ? 's' : `${c.repsMin}-${c.repsMax}`} valeur={reps} pas={enSecondes ? 5 : 1} onChange={setReps} />
        <Stepper label="RPE" unite="10 = échec" valeur={rpe} pas={0.5} min={1} max={10} onChange={setRpe} />
        </>)}
        {!saisieOuverte && (
          <button type="button" class="btn fantome" onClick={() => setEnPlus(true)}>Ajouter une série en plus</button>
        )}
      </div>

      {series.length > 0 && (
        <div class="carte">
          <div class="kicker">Séries faites</div>
          <ul class="series">
            {series.map((s) => (
              <li key={s.id}>
                <span><strong>Série {s.numero}</strong> {resume(s, unite)} · RPE {s.rpe}</span>
                <button type="button" aria-label={`Supprimer la série ${s.numero}`} onClick={() => retirer(s.id)}>×</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div class="carte">
        <div class="kicker">Consignes</div>
        <p>{ligne.consigne}</p>
      </div>

      <div class="barre-bas">
        {saisieOuverte ? (
          <button type="button" class={`btn ${enregistre ? 'orange' : 'lime'}`} onClick={valider}>
            {enregistre ? 'Série enregistrée ✓' : `Valider la série ${numero}`}
          </button>
        ) : (
          <button type="button" class="btn lime" onClick={onSuivant}>
            {suivant ? `Suivant : ${suivant} →` : 'Terminer la séance →'}
          </button>
        )}
      </div>
    </main>
  );
}
