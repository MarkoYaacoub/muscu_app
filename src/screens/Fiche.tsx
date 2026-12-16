import { useEffect, useState } from 'preact/hooks';
import { debloquerAudio } from '../alerte';
import { urlImage } from '../catalogue';
import { ChoixExercice } from '../components/ChoixExercice';
import { Corps } from '../components/Corps';
import { Icone } from '../components/Icone';
import { Feuille } from '../components/Feuille';
import { CarteRepos } from '../components/Repos';
import { Stepper } from '../components/Stepper';
import { db, lireReglages, REGLAGES_PAR_DEFAUT } from '../db';
import { useNav } from '../nav';
import { cible, infoSemaine, libelleCible, rpeParDefaut } from '../planning';
import { arreterRepos, lancerRepos } from '../repos';
import {
  ajouterSerie,
  dernieresSeries,
  lignesDeSeance,
  modifierSerie,
  remplacer,
  seriesDeLigne,
  seriesDeSeance,
  supprimerSerie,
  type LigneAvecExercice,
} from '../repo';
import { formatKg, suggestion, type Suggestion } from '../stats';
import type { Exercice, Reglages, SeanceRealisee, SerieRealisee } from '../types';
import { useEcranAllume } from './Seance';

export function Fiche({ seanceId, ligneId }: { seanceId: string; ligneId: string }) {
  const nav = useNav();
  const [seance, setSeance] = useState<SeanceRealisee>();
  const [lignes, setLignes] = useState<LigneAvecExercice[]>([]);
  const [toutes, setToutes] = useState<SerieRealisee[]>([]);
  const [precedentes, setPrecedentes] = useState<SerieRealisee[]>([]);
  const [reglages, setReglages] = useState<Reglages>(REGLAGES_PAR_DEFAUT);
  const [conseil, setConseil] = useState<Suggestion>();
  const [charge, setCharge] = useState(0);
  const [reps, setReps] = useState(8);
  const [rpe, setRpe] = useState(8);
  const [edition, setEdition] = useState<SerieRealisee | null>(null);
  const [enPlus, setEnPlus] = useState(false);
  const [flash, setFlash] = useState('');
  const [enchainer, setEnchainer] = useState<LigneAvecExercice | null>(null);
  const [feuille, setFeuille] = useState<'' | 'remplacer' | 'demo'>('');
  const [portee, setPortee] = useState<'seance' | 'programme'>('seance');
  useEcranAllume(seance?.statut === 'en_cours');

  async function charger(prefill: boolean) {
    const s = await db.seancesRealisees.get(seanceId);
    if (!s) return;
    const [l, series, r] = await Promise.all([lignesDeSeance(s), seriesDeSeance(seanceId), lireReglages()]);
    const lgn = l?.lignes ?? [];
    const ligne = lgn.find((x) => x.id === ligneId);
    setSeance(s);
    setLignes(lgn);
    setToutes(series);
    setReglages(r);
    if (!ligne) return;
    const prec = await dernieresSeries(ligne.exercice.id, s.id);
    setPrecedentes(prec);
    const info = infoSemaine(s.semaine);
    const c = cible(ligne, info);
    const sug = ligne.unite === 'reps' ? suggestion(prec, c.repsMin, c.repsMax, rpeParDefaut(info), r.pasCharge) : undefined;
    setConseil(sug);
    if (!prefill) return;
    const miennes = seriesDeLigne(series, ligne);
    const derniere = miennes.at(-1);
    if (derniere) {
      setCharge(derniere.charge);
      setReps(derniere.reps);
      setRpe(derniere.rpe);
    } else if (sug) {
      setCharge(sug.charge);
      setReps(sug.reps);
      setRpe(rpeParDefaut(info));
    } else {
      const ref = prec[0];
      setCharge(ref?.charge ?? 0);
      setReps(ref?.reps ?? c.repsMin);
      setRpe(rpeParDefaut(info));
    }
  }

  useEffect(() => {
    void charger(true);
  }, [seanceId, ligneId]);

  const ligne = lignes.find((l) => l.id === ligneId);
  if (!seance || !ligne) return <main />;

  const info = infoSemaine(seance.semaine);
  const c = cible(ligne, info);
  const series = seriesDeLigne(toutes, ligne);
  const enSecondes = ligne.unite === 'secondes';
  const unite = enSecondes ? ' s' : '';
  const numero = series.length + 1;
  const complet = series.length >= c.series;
  const saisieOuverte = !complet || enPlus || edition !== null;
  const faitesDe = (l: LigneAvecExercice) => seriesDeLigne(toutes, l).length;
  const ex = ligne.exercice;

  // Exercice suivant : d'abord le partenaire de superset, puis le prochain non terminé.
  const i = lignes.findIndex((l) => l.id === ligne.id);
  const restants = [...lignes.slice(i + 1), ...lignes.slice(0, i)].filter((l) => faitesDe(l) < cible(l, info).series);
  const partenaire = ligne.superset ? restants.find((l) => l.superset === ligne.superset) : undefined;
  const suivante = partenaire ?? restants[0];
  const allerA = (l?: LigneAvecExercice) => (l ? nav.remplacer({ type: 'fiche', seanceId, ligneId: l.id }) : nav.remplacer({ type: 'seance', id: seanceId, fin: true }));

  async function valider() {
    debloquerAudio();
    if (edition) {
      await modifierSerie(edition.id, { charge, reps, rpe });
      setEdition(null);
      setFlash(`Série ${edition.numero} corrigée ✓`);
      await charger(false);
      setTimeout(() => setFlash(''), 1200);
      return;
    }
    await ajouterSerie({
      seanceId,
      exerciceId: ex.id,
      exercicePrevuId: ligne!.remplacement ? ligne!.exerciceBase.id : undefined,
      ligneId: ligne!.id,
      numero,
      charge,
      reps,
      rpe,
    });
    setEnPlus(false);
    setFlash(`Série ${numero} enregistrée ✓`);
    setTimeout(() => setFlash(''), 1200);
    const apres = numero;
    // Superset : on enchaîne sur le partenaire sans repos tant qu'il a une série de retard.
    const lePartenaire = ligne!.superset
      ? lignes.find((l) => l.id !== ligne!.id && l.superset === ligne!.superset && faitesDe(l) < Math.min(apres, cible(l, info).series))
      : undefined;
    if (lePartenaire) {
      arreterRepos();
      setEnchainer(lePartenaire);
    } else {
      setEnchainer(null);
      if (reglages.chronoAuto) lancerRepos(ligne!.reposSec || reglages.reposSec, ex.nom);
    }
    await charger(false);
  }

  async function choisirRemplacant(e: Exercice) {
    await remplacer({ seance: seance!, ligne: ligne!, exercice: e, portee });
    setFeuille('');
    await charger(true);
  }

  return (
    <main class="avec-barre">
      <div class="haut">
        <button type="button" class="retour" onClick={() => nav.remplacer({ type: 'seance', id: seanceId })}>← La séance</button>
        <button type="button" class="retour" onClick={() => allerA(suivante)}>{suivante ? 'Suivant →' : 'Terminer →'}</button>
      </div>
      <div class="pad">
        <div class="kicker">
          {ex.muscleCible}
          {ligne.superset ? ` · superset ${ligne.superset}` : ''}
          {ex.materiel ? ` · ${ex.materiel}` : ''}
        </div>
        <h1 class="titre petit">{ex.nom}</h1>
        {ligne.remplacement && (
          <div class="kicker" style="margin-top:8px">
            Au lieu de {ligne.exerciceBase.nom} · {ligne.remplacement.portee === 'programme' ? 'tout le programme' : 'cette séance'}
          </div>
        )}
        <div class="actions">
          {(ex.visuel || ex.etapes.length > 0) && <button type="button" class="action" onClick={() => setFeuille('demo')}><Icone nom="demo" taille={16} />Démo</button>}
          {seance.statut === 'en_cours' && <button type="button" class="action" onClick={() => setFeuille('remplacer')}><Icone nom="remplacer" taille={16} epaisseur={2.2} />Remplacer</button>}
          <button type="button" class="action" onClick={() => nav.ouvrir({ type: 'exercice', exerciceId: ex.id })}><Icone nom="progression" taille={16} epaisseur={2.2} />Progression</button>
        </div>
      </div>

      <CarteRepos />

      {enchainer && (
        <button type="button" class="carte enchainer" onClick={() => allerA(enchainer)}>
          <div class="kicker">Superset · pas de repos</div>
          <h2>Enchaîne : {enchainer.exercice.nom} →</h2>
        </button>
      )}

      <div class="carte sombre">
        <div class="stats">
          <div><strong>{libelleCible(ligne, info)}</strong><span>objectif</span></div>
          <div><strong>{info.rirComposes}</strong><span>RIR visé</span></div>
          <div><strong>{ligne.reposLabel}</strong><span>repos</span></div>
        </div>
        {precedentes.length > 0 && <p>Dernière fois : {precedentes.map((s) => `${formatKg(s.charge)}×${s.reps}`).join(' · ')}</p>}
        {conseil && series.length === 0 && <p class="conseil">Objectif du jour : {formatKg(conseil.charge)} kg × {conseil.reps}. {conseil.raison}.</p>}
      </div>

      <div class="carte">
        <div class="kicker">
          {edition ? `Correction de la série ${edition.numero}` : complet ? (enPlus ? `Série en plus (${numero})` : `${c.series} séries faites ✓`) : `Série ${numero} sur ${c.series}`}
        </div>
        {saisieOuverte && (
          <>
            <Stepper label={enSecondes ? 'Charge (lest)' : 'Charge'} unite="kg" valeur={charge} pas={reglages.pasCharge} onChange={setCharge} />
            <Stepper label={enSecondes ? 'Durée' : 'Reps'} unite={enSecondes ? 's' : `${c.repsMin}-${c.repsMax}`} valeur={reps} pas={enSecondes ? 5 : 1} onChange={setReps} />
            <Stepper label="RPE" unite="10 = échec" valeur={rpe} pas={0.5} min={1} max={10} onChange={setRpe} />
          </>
        )}
        {edition && <button type="button" class="btn fantome" onClick={() => { setEdition(null); void charger(true); }}>Annuler la correction</button>}
        {!saisieOuverte && <button type="button" class="btn fantome" onClick={() => setEnPlus(true)}>Ajouter une série en plus</button>}
      </div>

      {series.length > 0 && (
        <div class="carte">
          <div class="kicker">Séries faites · touche pour corriger</div>
          <ul class="series">
            {series.map((s) => (
              <li key={s.id} class={edition?.id === s.id ? 'on' : ''}>
                <button
                  type="button"
                  class="serie-texte"
                  onClick={() => {
                    setEdition(s);
                    setCharge(s.charge);
                    setReps(s.reps);
                    setRpe(s.rpe);
                  }}
                >
                  <strong>Série {s.numero}</strong> {formatKg(s.charge)} kg × {s.reps}{unite} · RPE {s.rpe}
                </button>
                <button type="button" aria-label={`Supprimer la série ${s.numero}`} onClick={async () => { await supprimerSerie(s.id); if (edition?.id === s.id) setEdition(null); await charger(false); }}><Icone nom="fermer" taille={18} /></button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div class="carte">
        <div class="kicker">Muscles</div>
        <Corps principal={ex.muscleCible} secondaires={ex.musclesSecondaires} />
      </div>

      {ligne.consigne && (
        <div class="carte">
          <div class="kicker">Consignes du programme</div>
          <p>{ligne.consigne}</p>
        </div>
      )}

      <div class="barre-bas">
        {saisieOuverte ? (
          <button type="button" class={`btn ${flash ? 'orange' : 'lime'}`} onClick={valider}>
            {flash || (edition ? `Corriger la série ${edition.numero}` : `Valider la série ${numero}`)}
          </button>
        ) : (
          <button type="button" class={`btn ${flash ? 'orange' : 'lime'}`} onClick={() => allerA(suivante)}>
            {flash || (suivante ? `Suivant : ${suivante.exercice.nom} →` : 'Terminer la séance →')}
          </button>
        )}
      </div>

      {feuille === 'demo' && <Demo nom={ex.nom} visuel={ex.visuel} etapes={ex.etapes} onClose={() => setFeuille('')} />}
      {feuille === 'remplacer' && (
        <ChoixExercice
          titre="Remplacer par"
          muscle={ligne.exerciceBase.muscleCible}
          exclure={[ex.id]}
          onClose={() => setFeuille('')}
          onChoisir={choisirRemplacant}
          entete={
            <>
              <div class="segment" role="radiogroup" aria-label="Portée du remplacement">
                <button type="button" role="radio" aria-checked={portee === 'seance'} class={portee === 'seance' ? 'on' : ''} onClick={() => setPortee('seance')}>Cette séance</button>
                <button type="button" role="radio" aria-checked={portee === 'programme'} class={portee === 'programme' ? 'on' : ''} onClick={() => setPortee('programme')}>Tout le programme</button>
              </div>
              {ligne.remplacement && (
                <button type="button" class="btn fantome" onClick={() => choisirRemplacant(ligne.exerciceBase)}>
                  Revenir à {ligne.exerciceBase.nom}
                </button>
              )}
            </>
          }
        />
      )}
    </main>
  );
}

/** Démo d'exécution (US22) : les deux positions en alternance et les étapes en texte. */
function Demo({ nom, visuel, etapes, onClose }: { nom: string; visuel?: string; etapes: string[]; onClose: () => void }) {
  const [image, setImage] = useState<0 | 1>(0);
  useEffect(() => {
    if (!visuel) return;
    const id = setInterval(() => setImage((i) => (i === 0 ? 1 : 0)), 900);
    return () => clearInterval(id);
  }, [visuel]);
  return (
    <Feuille titre={nom} onClose={onClose}>
      {visuel && (
        <figure class="demo">
          <img src={urlImage(visuel, image)} alt={`Position ${image === 0 ? 'de départ' : 'd’arrivée'}`} />
          <figcaption>Image : free-exercise-db, domaine public</figcaption>
        </figure>
      )}
      {etapes.length > 0 && (
        <ol class="etapes">
          {etapes.map((e) => <li key={e}>{e}</li>)}
        </ol>
      )}
    </Feuille>
  );
}
