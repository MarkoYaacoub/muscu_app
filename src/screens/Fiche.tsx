import { useEffect, useState } from 'preact/hooks';
import { debloquerAudio } from '../alerte';
import { urlImage } from '../catalogue';
import { ChoixExercice } from '../components/ChoixExercice';
import { Corps } from '../components/Corps';
import { CourbesSeries } from '../components/CourbesSeries';
import { Icone } from '../components/Icone';
import { Feuille, Puces } from '../components/Feuille';
import { CarteRepos } from '../components/Repos';
import { Stepper } from '../components/Stepper';
import { db, lireReglages, REGLAGES_PAR_DEFAUT } from '../db';
import { construireCourbes } from '../courbes';
import { useNav } from '../nav';
import { cible, infoSemaine, libelleCible, planSerie, rirDeRpe, rirVise, rpeDeRir, typeLigne } from '../planning';
import { objectifs, type Objectifs } from '../progression';
import { arreterRepos, lancerRepos } from '../repos';
import {
  ajouterSerie,
  lignesDeSeance,
  modifierSerie,
  referenceDetaillee,
  remplacer,
  seriesDeLigne,
  seriesDeSeance,
  seriesExercice,
  supprimerSerie,
  type LigneAvecExercice,
} from '../repo';
import { formatKg, parSeance, plateau } from '../stats';
import type { Exercice, Programme, Reglages, SeanceRealisee, SerieRealisee } from '../types';
import { useEcranAllume } from './Seance';

// Superset : l'écran passe d'un exercice à l'autre ; ce qu'il faut afficher à l'arrivée.
let aLArrivee: { flash?: string; editionId?: string } = {};

export function Fiche({ seanceId, ligneId }: { seanceId: string; ligneId: string }) {
  const nav = useNav();
  const [seance, setSeance] = useState<SeanceRealisee>();
  const [programme, setProgramme] = useState<Programme>();
  const [lignes, setLignes] = useState<LigneAvecExercice[]>([]);
  const [toutes, setToutes] = useState<SerieRealisee[]>([]);
  const [precedentes, setPrecedentes] = useState<SerieRealisee[]>([]);
  const [reglages, setReglages] = useState<Reglages>(REGLAGES_PAR_DEFAUT);
  const [obj, setObj] = useState<Objectifs>();
  const [enPlateau, setEnPlateau] = useState(false);
  const [charge, setCharge] = useState(0);
  const [reps, setReps] = useState(8);
  const [rpe, setRpe] = useState(8);
  const [appareil, setAppareil] = useState('');
  const [edition, setEdition] = useState<SerieRealisee | null>(null);
  const [enPlus, setEnPlus] = useState(false);
  const [flash, setFlash] = useState('');
  const [feuille, setFeuille] = useState<'' | 'remplacer' | 'demo'>('');
  const [portee, setPortee] = useState<'seance' | 'programme'>('seance');
  const [selCourbe, setSelCourbe] = useState<{ cle: string; k: number }>();
  useEcranAllume(seance?.statut === 'en_cours');

  async function charger(prefill: boolean) {
    const s = await db.seancesRealisees.get(seanceId);
    if (!s) return;
    const [l, series, r] = await Promise.all([lignesDeSeance(s), seriesDeSeance(seanceId), lireReglages()]);
    const lgn = l?.lignes ?? [];
    const ligne = lgn.find((x) => x.id === ligneId);
    setSeance(s);
    setProgramme(l?.charge.programme);
    setLignes(lgn);
    setToutes(series);
    setReglages(r);
    if (!ligne) return;
    const reference = await referenceDetaillee(ligne.exercice.id, s.id);
    const ref = reference.series;
    setPrecedentes(ref);
    const info = infoSemaine(s.semaine, l?.charge.programme);
    const c = cible(ligne, info);
    const type = typeLigne(ligne, ligne.exercice.nom);
    // La dernière fois : son RIR visé et ses séries lourdes éventuelles.
    const infoAvant = reference.seance ? infoSemaine(reference.seance.semaine, reference.programme) : info;
    const lourdesAvant = reference.seance ? (cible(ligne, infoAvant).lourde?.series ?? 0) : 0;
    const o =
      ligne.unite === 'reps'
        ? objectifs(ref, c, { rirAvant: rirVise(infoAvant, type), rirApres: rirVise(info, type), pas: r.pasCharge, decharge: info.decharge, lourdesAvant })
        : undefined;
    setObj(o);
    // Plateau : calculé sur les vraies séances (hors décharge) de cet exercice.
    const historiqueEx = (await seriesExercice(ligne.exercice.id)).filter((x) => x.seanceRealiseeId !== s.id);
    const seancesEx = new Map((await db.seancesRealisees.bulkGet([...new Set(historiqueEx.map((x) => x.seanceRealiseeId))])).flatMap((x) => (x ? [[x.id, x] as const] : [])));
    setEnPlateau(plateau(parSeance(historiqueEx, seancesEx).filter((p) => !infoSemaine(p.semaine ?? 1, l?.charge.programme).decharge)));
    if (!prefill) return;
    // Préremplissage : la charge de ta série précédente (si tu l'as changée, on la garde), les reps à viser pour cette série.
    const miennes = seriesDeLigne(series, ligne);
    const derniere = miennes.at(-1);
    const prochaine = o?.series[miennes.length];
    // Passage de la série lourde aux séries allégées : on part de la charge allégée.
    const versAllegees = !!c.lourde && miennes.length === c.lourde.series && derniere;
    const allegee = derniere ? Math.round((derniere.charge * (c.allegement ?? 0.9)) / r.pasCharge) * r.pasCharge : 0;
    setCharge(versAllegees ? (prochaine?.charge ?? allegee) : (derniere?.charge ?? prochaine?.charge ?? ref[miennes.length]?.charge ?? ref[0]?.charge ?? 0));
    setReps(prochaine?.reps ?? ref[miennes.length]?.reps ?? derniere?.reps ?? c.repsMin);
    const cardio = ligne.unite === 'cardio';
    if (cardio) setReps(c.repsMin);
    const depart = Math.round(derniere?.rpe ?? (cardio ? (ref[0]?.rpe ?? 4) : rpeDeRir(rirVise(info, type))));
    setRpe(cardio ? depart : Math.min(10, Math.max(4, depart))); // RIR 0 à 6
    setAppareil(derniere?.appareil ?? ref[0]?.appareil ?? ligne.options?.[0] ?? '');
    const arrivee = aLArrivee;
    aLArrivee = {};
    if (arrivee.flash) {
      setFlash(arrivee.flash);
      setTimeout(() => setFlash(''), 1200);
    }
    const aCorriger = arrivee.editionId ? miennes.find((x) => x.id === arrivee.editionId) : undefined;
    if (aCorriger) {
      setEdition(aCorriger);
      setCharge(aCorriger.charge);
      setReps(aCorriger.reps);
      setRpe(Math.round(aCorriger.rpe));
    }
  }

  useEffect(() => {
    void charger(true);
  }, [seanceId, ligneId]);

  const ligne = lignes.find((l) => l.id === ligneId);
  if (!seance || !ligne) return <main />;

  const info = infoSemaine(seance.semaine, programme);
  const c = cible(ligne, info);
  const series = seriesDeLigne(toutes, ligne);
  const enSecondes = ligne.unite === 'secondes';
  const cardio = ligne.unite === 'cardio';
  const unite = enSecondes ? ' s' : '';
  const resumeCardio = (s: SerieRealisee) => `${s.reps} min${s.appareil ? ` · ${s.appareil}` : ''} · effort ${formatKg(s.rpe)}/10`;
  const numero = series.length + 1;
  const complet = series.length >= c.series;
  const saisieOuverte = !complet || enPlus || edition !== null;
  const objectifSerie = obj?.series[numero - 1];
  const precedenteSerie = objectifSerie?.precedente ?? precedentes[numero - 1];
  const faitesDe = (l: LigneAvecExercice) => seriesDeLigne(toutes, l).length;
  const ex = ligne.exercice;

  // Exercice suivant : d'abord le partenaire de superset, puis le prochain non terminé.
  const i = lignes.findIndex((l) => l.id === ligne.id);
  const restants = [...lignes.slice(i + 1), ...lignes.slice(0, i)].filter((l) => faitesDe(l) < cible(l, info).series);
  const partenaire = ligne.superset ? restants.find((l) => l.superset === ligne.superset) : undefined;

  // Superset : les exercices de la même lettre, dans l'ordre de la séance, sur un seul écran.
  const groupe = ligne.superset && !cardio ? lignes.filter((l) => l.superset === ligne.superset) : [];
  const enSuperset = groupe.length >= 2;
  const toursMax = Math.max(0, ...groupe.map((l) => cible(l, info).series));
  /** Après la série n de cet exercice : l'exercice suivant du tour (sans repos), sinon repos puis le premier à reprendre. */
  function apresSerie(n: number): { suivant?: LigneAvecExercice; repos: boolean } {
    const faites = (l: LigneAvecExercice) => (l.id === ligne!.id ? n : faitesDe(l));
    const reste = (l: LigneAvecExercice) => faites(l) < cible(l, info).series;
    const j = groupe.findIndex((l) => l.id === ligne!.id);
    const duTour = [...groupe.slice(j + 1), ...groupe.slice(0, j)].find((l) => reste(l) && faites(l) < n);
    if (duTour) return { suivant: duTour, repos: false };
    const aReprendre = groupe.filter(reste).sort((a, b) => faites(a) - faites(b))[0];
    return { suivant: aReprendre, repos: true };
  }
  const apresCelleCi = enSuperset && !edition ? apresSerie(numero) : undefined;
  const suivante = partenaire ?? restants[0];
  const allerA = (l?: LigneAvecExercice) => (l ? nav.remplacer({ type: 'fiche', seanceId, ligneId: l.id }) : nav.remplacer({ type: 'seance', id: seanceId, fin: true }));

  async function valider() {
    debloquerAudio();
    if (edition) {
      await modifierSerie(edition.id, cardio ? { charge: 0, reps, rpe, appareil } : { charge, reps, rpe });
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
      charge: cardio ? 0 : charge,
      reps,
      rpe,
      appareil: cardio ? appareil || undefined : undefined,
    });
    setEnPlus(false);
    setFlash(cardio ? 'Cardio enregistré ✓' : `Série ${numero} enregistrée ✓`);
    setTimeout(() => setFlash(''), 1200);
    if (cardio) {
      arreterRepos(); // le cardio est fait : on coupe son chrono, pas de repos après
    } else if (enSuperset) {
      // Superset : on passe tout seul à l'exercice suivant du tour ; repos seulement à la fin du tour.
      const { suivant: prochain, repos } = apresSerie(numero);
      if (repos) {
        if (reglages.chronoAuto) lancerRepos(ligne!.reposSec || reglages.reposSec, `Superset ${ligne!.superset}`);
      } else arreterRepos();
      if (prochain && prochain.id !== ligne!.id) {
        aLArrivee = { flash: `${ex.nom} : série ${numero} ✓` };
        nav.remplacer({ type: 'fiche', seanceId, ligneId: prochain.id });
        return;
      }
    } else if (reglages.chronoAuto) {
      lancerRepos(ligne!.reposSec || reglages.reposSec, ex.nom);
    }
    await charger(true);
  }

  // Graphique série par série : dernière fois, aujourd'hui, objectif (pas pour le cardio).
  const cleCourbe = `${ligne.id}:${series.length}`;
  const enSaisie = saisieOuverte && !edition && !cardio;
  const courbes = cardio
    ? undefined
    : construireCourbes({
        avant: precedentes.map((x) => ({ charge: x.charge, reps: x.reps })),
        faites: series.map((x) => ({ charge: x.charge, reps: x.reps })),
        objectifs: (obj?.series ?? []).map((o) => ({ charge: o.charge, reps: o.reps })),
        provisoire: enSaisie ? { numero, point: { charge: enSecondes ? 0 : charge, reps } } : undefined,
        total: c.series,
        duree: enSecondes,
      });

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
        {enSuperset ? (
          <>
            <div class="kicker">
              {groupe.every((l) => faitesDe(l) >= cible(l, info).series)
                ? `Superset ${ligne.superset} terminé ✓`
                : series.length >= c.series
                  ? `Superset ${ligne.superset} · cet exercice est fini`
                  : `Superset ${ligne.superset} · tour ${numero} sur ${toursMax}`}
            </div>
            <div class="superset" role="tablist">
              {groupe.map((l, k) => {
                const faites = faitesDe(l);
                const total = cible(l, info).series;
                const actif = l.id === ligne.id;
                const etat = actif ? 'en cours' : faites >= total ? 'terminé' : apresCelleCi?.suivant?.id === l.id ? 'ensuite' : 'à faire';
                return (
                  <button
                    key={l.id}
                    type="button"
                    role="tab"
                    aria-selected={actif}
                    class={`membre${actif ? ' on' : ''}${faites >= total ? ' fini' : ''}`}
                    onClick={() => !actif && nav.remplacer({ type: 'fiche', seanceId, ligneId: l.id })}
                  >
                    <span class="petit">{ligne.superset}{k + 1} · {etat}</span>
                    <strong>{l.exercice.nom}</strong>
                    <span class="petit">{faites}/{total} faites</span>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div class="kicker">
              {cardio ? 'Cardio · endurance' : ex.muscleCible}
              {ligne.superset ? ` · superset ${ligne.superset}` : ''}
              {ex.materiel && !cardio ? ` · ${ex.materiel}` : ''}
            </div>
            <h1 class="titre petit">{ex.nom}</h1>
          </>
        )}
        {ligne.remplacement && (
          <div class="kicker" style="margin-top:8px">
            Au lieu de {ligne.exerciceBase.nom} · {ligne.remplacement.portee === 'programme' ? 'tout le programme' : 'cette séance'}
          </div>
        )}
      </div>

      <CarteRepos />


      {enPlateau && (
        <p class="aide">Plateau : 3 séances sans progrès sur cet exercice. Garde la charge et respecte le RIR visé. Si ça dure, change de variante au prochain bloc.</p>
      )}

      <div class="carte">
        <div class="kicker">
          {cardio
            ? edition ? 'Correction du cardio' : complet ? (enPlus ? 'Cardio en plus' : 'Cardio fait ✓') : c.series > 1 ? `Bloc ${numero} sur ${c.series}` : 'Cardio'
            : edition ? `Correction de la série ${edition.numero}` : complet ? (enPlus ? `Série en plus (${numero})` : `${c.series} séries faites ✓`) : `Série ${numero} sur ${c.series}${c.lourde ? (planSerie(c, numero).lourde ? ' · lourde' : ` · à -${Math.round((1 - (c.allegement ?? 0.9)) * 100)} %`) : ''}`}
        </div>
        {saisieOuverte && !edition && (precedenteSerie || objectifSerie) && (
          <div class="reperes">
            {precedenteSerie && (
              <div>
                <span>La dernière fois</span>
                <strong>{cardio ? `${precedenteSerie.reps} min${precedenteSerie.appareil ? ` · ${precedenteSerie.appareil}` : ''}` : `${formatKg(precedenteSerie.charge)} kg × ${precedenteSerie.reps}${unite}`}</strong>
                <small>{cardio ? `effort ${formatKg(precedenteSerie.rpe)}/10` : `RIR ${formatKg(rirDeRpe(precedenteSerie.rpe))}`}</small>
              </div>
            )}
            {objectifSerie && (
              <button type="button" class="vise" onClick={() => { setCharge(objectifSerie.charge); setReps(objectifSerie.reps); }}>
                <span>À viser</span>
                <strong>{formatKg(objectifSerie.charge)} kg × {objectifSerie.reps}</strong>
                <small>Toucher pour reprendre</small>
              </button>
            )}
          </div>
        )}
        {saisieOuverte && cardio && (
          <>
            {ligne.options && ligne.options.length > 1 && (
              <>
                <div class="kicker petit-titre">Appareil</div>
                <Puces options={ligne.options} valeur={appareil} onChange={(v) => v && setAppareil(v)} />
              </>
            )}
            <Stepper label="Durée" unite={`objectif ${libelleCible(ligne, info)}`} valeur={reps} pas={1} min={1} max={240} onChange={setReps} clavier={false} />
            <Stepper label="Effort /10" unite="zone 2 ≈ 3-4" valeur={rpe} pas={1} min={1} max={10} onChange={setRpe} clavier={false} />
            <button type="button" class="btn fantome" onClick={() => lancerRepos(reps * 60, ex.nom, 'cardio')}>Lancer un chrono de {reps} min</button>
          </>
        )}
        {saisieOuverte && !cardio && (
          <>
            <Stepper label={enSecondes ? 'Charge (lest)' : 'Charge'} unite="kg" valeur={charge} pas={reglages.pasCharge} onChange={setCharge} regle clavier={false} />
            <Stepper label={enSecondes ? 'Durée' : 'Reps'} unite={enSecondes ? 's' : `${planSerie(c, numero).repsMin}-${planSerie(c, numero).repsMax}`} valeur={reps} pas={enSecondes ? 5 : 1} onChange={setReps} clavier={false} />
            <Stepper label="RIR" unite="reps en réserve · 0 = échec" valeur={rirDeRpe(rpe)} pas={1} min={0} max={6} onChange={(v) => setRpe(rpeDeRir(v))} clavier={false} />
          </>
        )}
        {edition && (
          <div class="deux-boutons">
            <button type="button" class="btn fantome" onClick={() => { setEdition(null); void charger(true); }}>Annuler</button>
            <button
              type="button"
              class="btn fantome"
              onClick={async () => {
                await supprimerSerie(edition.id);
                setEdition(null);
                await charger(true);
              }}
            >
              Supprimer la série
            </button>
          </div>
        )}
        {!saisieOuverte && <button type="button" class="btn fantome" onClick={() => setEnPlus(true)}>{cardio ? 'Ajouter du cardio en plus' : 'Ajouter une série en plus'}</button>}
      </div>

      {saisieOuverte && !edition && obj && series.length === 0 && <p class="aide">{obj.raison}.</p>}
      <div class="actions">
        {(ex.visuel || ex.etapes.length > 0 || !cardio || ligne.consigne) && <button type="button" class="action" onClick={() => setFeuille('demo')}><Icone nom="demo" taille={16} />Démo</button>}
        {seance.statut === 'en_cours' && <button type="button" class="action" onClick={() => setFeuille('remplacer')}><Icone nom="remplacer" taille={16} epaisseur={2.2} />Remplacer</button>}
        <button type="button" class="action" onClick={() => nav.ouvrir({ type: 'exercice', exerciceId: ex.id })}><Icone nom="progression" taille={16} epaisseur={2.2} />Progression</button>
      </div>

      {courbes && (
        <div class="carte">
          <div class="kicker">Série par série</div>
          <CourbesSeries
            donnees={courbes}
            selection={selCourbe?.cle === cleCourbe ? selCourbe.k : Math.min(numero, courbes.points.length) - 1}
            onSelect={(k) => setSelCourbe({ cle: cleCourbe, k })}
            formater={(p) => (courbes.metrique === 'reps' ? `${p.reps}${unite}` : `${formatKg(p.charge)} kg × ${p.reps}`)}
          />
        </div>
      )}

      {enSuperset && groupe.some((l) => faitesDe(l) > 0) && (
        <div class="carte">
          <div class="kicker">Tours faits · touche pour corriger</div>
          <ul class="tours">
            {Array.from({ length: Math.max(...groupe.map(faitesDe)) }, (_, r) => (
              <li key={r}>
                <strong>Tour {r + 1}</strong>
                {groupe.map((l, k) => {
                  const s = seriesDeLigne(toutes, l)[r];
                  if (!s) return <span key={l.id} class="vide">{ligne.superset}{k + 1} —</span>;
                  return (
                    <button
                      key={l.id}
                      type="button"
                      class={edition?.id === s.id ? 'on' : ''}
                      onClick={() => {
                        if (l.id === ligne.id) {
                          setEdition(s);
                          setCharge(s.charge);
                          setReps(s.reps);
                          setRpe(Math.round(s.rpe));
                        } else {
                          aLArrivee = { editionId: s.id };
                          nav.remplacer({ type: 'fiche', seanceId, ligneId: l.id });
                        }
                      }}
                    >
                      {ligne.superset}{k + 1} {formatKg(s.charge)}×{s.reps}
                    </button>
                  );
                })}
              </li>
            ))}
          </ul>
        </div>
      )}

      {series.length > 0 && !enSuperset && (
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
                    setRpe(Math.round(s.rpe));
                    if (s.appareil) setAppareil(s.appareil);
                  }}
                >
                  <strong>{cardio ? (series.length > 1 ? `Bloc ${s.numero}` : 'Fait') : `Série ${s.numero}`}</strong> {cardio ? resumeCardio(s) : `${formatKg(s.charge)} kg × ${s.reps}${unite} · RIR ${formatKg(rirDeRpe(s.rpe))}`}
                </button>
                <button type="button" aria-label={`Supprimer la série ${s.numero}`} onClick={async () => { await supprimerSerie(s.id); if (edition?.id === s.id) setEdition(null); await charger(false); }}><Icone nom="fermer" taille={18} /></button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div class="barre-bas">
        {saisieOuverte ? (
          <button type="button" class={`btn ${flash ? 'orange' : 'lime'}`} onClick={valider}>
            {flash ||
              (cardio
                ? edition ? 'Corriger le cardio' : `Valider ${reps} min de cardio`
                : edition
                  ? `Corriger la série ${edition.numero}`
                  : apresCelleCi?.suivant && !apresCelleCi.repos
                    ? `Valider, puis ${apresCelleCi.suivant.exercice.nom} →`
                    : apresCelleCi?.repos && (reglages.chronoAuto)
                      ? `Valider · repos ${ligne.reposLabel}`
                      : `Valider la série ${numero}`)}
          </button>
        ) : (
          <button type="button" class={`btn ${flash ? 'orange' : 'lime'}`} onClick={() => allerA(suivante)}>
            {flash || (suivante ? `Suivant : ${suivante.exercice.nom} →` : 'Terminer la séance →')}
          </button>
        )}
      </div>

      {feuille === 'demo' && <Demo nom={ex.nom} visuel={ex.visuel} etapes={ex.etapes} principal={cardio ? undefined : ex.muscleCible} secondaires={ex.musclesSecondaires} consigne={ligne.consigne} onClose={() => setFeuille('')} />}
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
function Demo({ nom, visuel, etapes, principal, secondaires, consigne, onClose }: { nom: string; visuel?: string; etapes: string[]; principal?: string; secondaires: string[]; consigne?: string; onClose: () => void }) {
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
      {consigne && (
        <>
          <div class="kicker demo-titre">Consignes du programme</div>
          <p class="demo-texte">{consigne}</p>
        </>
      )}
      {etapes.length > 0 && (
        <>
          <div class="kicker demo-titre">Installation et exécution</div>
          <ol class="etapes">
            {etapes.map((e) => <li key={e}>{e}</li>)}
          </ol>
        </>
      )}
      {principal && (
        <>
          <div class="kicker demo-titre">Muscles travaillés</div>
          <Corps principal={principal} secondaires={secondaires} />
        </>
      )}
    </Feuille>
  );
}
