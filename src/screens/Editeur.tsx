import { useEffect, useState } from 'preact/hooks';
import { ChoixExercice } from '../components/ChoixExercice';
import { Icone } from '../components/Icone';
import { Feuille, Puces } from '../components/Feuille';
import { Stepper } from '../components/Stepper';
import { db, lireReglages } from '../db';
import { ajouterLigne, changerExercice, deplacerLigne, libelleRepos, majLigne, supprimerLigne } from '../edition';
import { useNav } from '../nav';
import { texteBloc } from '../planning';
import { chargerProgramme, type LigneAvecExercice } from '../repo';
import type { LigneModele, SeanceModele } from '../types';

/** Modifier une séance du programme (US03) : ajouter, retirer, réordonner, séries, reps, repos. */
export function Editeur({ modeleId }: { modeleId: string }) {
  const nav = useNav();
  const [modele, setModele] = useState<SeanceModele>();
  const [lignes, setLignes] = useState<LigneAvecExercice[]>([]);
  const [edite, setEdite] = useState<LigneAvecExercice | null>(null);
  const [ajout, setAjout] = useState(false);
  const [aSupprimer, setASupprimer] = useState('');

  async function charger() {
    const m = await db.seancesModeles.get(modeleId);
    if (!m) return;
    const c = await chargerProgramme(db, m.programmeId);
    setModele(m);
    setLignes(c?.seances.find((s) => s.modele.id === modeleId)?.lignes ?? []);
  }
  useEffect(() => {
    void charger();
  }, [modeleId]);

  if (!modele) return <main />;

  return (
    <main>
      <button type="button" class="retour" onClick={nav.fermer}>← Retour</button>
      <div class="pad">
        <div class="kicker">Modifier la séance · s’applique aux prochaines séances</div>
        <h1 class="titre">{modele.nom}</h1>
      </div>
      <div class="liste-ex">
        {lignes.map((l, i) => (
          <div key={l.id} class="ex edition">
            <button type="button" class="ex-texte" onClick={() => setEdite(l)}>
              <strong>{i + 1}. {l.exercice.nom}</strong>
              <small>
                {l.unite === 'cardio' ? texteBloc(l.blocs[0]!, l) : `${l.blocs.map((b) => texteBloc(b, l)).join(' · ')} · repos ${l.reposLabel}`}
                {l.superset ? ` · superset ${l.superset}` : ''}
              </small>
              {l.remplacement && <small>Remplace {l.exerciceBase.nom} pour tout le programme</small>}
            </button>
            <span class="outils">
              <button type="button" aria-label="Monter" disabled={i === 0} onClick={async () => { await deplacerLigne(l.id, -1); await charger(); }}><Icone nom="haut" taille={18} /></button>
              <button type="button" aria-label="Descendre" disabled={i === lignes.length - 1} onClick={async () => { await deplacerLigne(l.id, 1); await charger(); }}><Icone nom="bas" taille={18} /></button>
              {aSupprimer === l.id ? (
                <button type="button" class="danger" aria-label="Confirmer la suppression" onClick={async () => { await supprimerLigne(l.id); setASupprimer(''); await charger(); }}>OK ?</button>
              ) : (
                <button type="button" aria-label={`Retirer ${l.exercice.nom}`} onClick={() => setASupprimer(l.id)}><Icone nom="fermer" taille={18} /></button>
              )}
            </span>
          </div>
        ))}
      </div>
      <button type="button" class="btn lime" onClick={() => setAjout(true)}>+ Ajouter un exercice</button>

      {edite && <EditionLigne ligne={edite} onClose={async () => { setEdite(null); await charger(); }} />}
      {ajout && (
        <ChoixExercice
          titre="Ajouter un exercice"
          exclure={lignes.map((l) => l.exercice.id)}
          onClose={() => setAjout(false)}
          onChoisir={async (e) => {
            const r = await lireReglages();
            await ajouterLigne(modeleId, e, r.reposSec);
            setAjout(false);
            await charger();
          }}
        />
      )}
    </main>
  );
}

function EditionLigne({ ligne, onClose }: { ligne: LigneAvecExercice; onClose: () => void }) {
  const [blocs, setBlocs] = useState<LigneModele['blocs']>(ligne.blocs.map((b) => ({ ...b })));
  const [repos, setRepos] = useState(ligne.reposSec);
  const [superset, setSuperset] = useState<string>(ligne.superset ?? '');
  const [consigne, setConsigne] = useState(ligne.consigne);
  const [choix, setChoix] = useState(false);
  const [blocActif, setBlocActif] = useState(0);

  const majBloc = (champ: 'series' | 'repsMin' | 'repsMax', v: number) =>
    setBlocs((anciens) => {
      const suivant = anciens.map((b) => ({ ...b }));
      const b = suivant[blocActif]!;
      b[champ] = v;
      if (champ === 'series' && b.lourde && v <= b.lourde.series) b.series = b.lourde.series + 1;
      if (champ === 'repsMin' && b.repsMax < v) b.repsMax = v;
      if (champ === 'repsMax' && b.repsMin > v) b.repsMin = v;
      return suivant;
    });

  async function enregistrer() {
    const cardio = ligne.unite === 'cardio';
    await majLigne(ligne.id, { blocs, reposSec: cardio ? 0 : repos, reposLabel: cardio ? '—' : libelleRepos(repos), superset: superset || undefined, consigne });
    onClose();
  }

  if (choix) {
    return (
      <ChoixExercice
        titre="Changer l’exercice"
        muscle={ligne.exercice.muscleCible}
        exclure={[ligne.exercice.id]}
        onClose={() => setChoix(false)}
        onChoisir={async (e) => {
          await changerExercice(ligne.id, e);
          onClose();
        }}
      />
    );
  }

  const b = blocs[blocActif]!;
  return (
    <Feuille titre={ligne.exercice.nom} onClose={onClose}>
      <button type="button" class="btn fantome" onClick={() => setChoix(true)}>Changer l’exercice</button>
      {blocs.length > 1 && <div class="segment" role="tablist">
        {blocs.map((_, i) => (
          <button key={i} type="button" role="tab" aria-selected={blocActif === i} class={blocActif === i ? 'on' : ''} onClick={() => setBlocActif(i)}>Bloc {i + 1}</button>
        ))}
      </div>}
      {blocs.length > 1 && <p class="aide">Chaque bloc correspond à une période du programme (voir l’onglet Programme). Les semaines de décharge gardent la moitié des séries.</p>}
      {b.lourde && (
        <p class="aide">
          Série lourde en tête : {b.lourde.series}×{b.lourde.repsMin}-{b.lourde.repsMax}, puis les autres séries à -{Math.round((1 - (b.allegement ?? 0.9)) * 100)} %. Les réglages ci-dessous concernent les séries allégées.{' '}
          <button type="button" class="lien sombre" onClick={() => setBlocs((a) => a.map((x, i) => (i === blocActif ? { series: x.series, repsMin: x.repsMin, repsMax: x.repsMax } : x)))}>Retirer la série lourde</button>
        </p>
      )}
      <Stepper compact label={b.lourde ? 'Séries (lourde comprise)' : 'Séries'} valeur={b.series} pas={1} min={1} max={10} onChange={(v) => majBloc('series', v)} />
      <Stepper compact label={ligne.unite === 'reps' ? 'Reps mini' : 'Durée mini'} unite={ligne.unite === 'cardio' ? 'min' : ligne.unite === 'secondes' ? 's' : undefined} valeur={b.repsMin} pas={ligne.unite === 'secondes' ? 5 : 1} min={1} max={300} onChange={(v) => majBloc('repsMin', v)} />
      <Stepper compact label={ligne.unite === 'reps' ? 'Reps maxi' : 'Durée maxi'} unite={ligne.unite === 'cardio' ? 'min' : ligne.unite === 'secondes' ? 's' : undefined} valeur={b.repsMax} pas={ligne.unite === 'secondes' ? 5 : 1} min={1} max={300} onChange={(v) => majBloc('repsMax', v)} />
      {ligne.unite !== 'cardio' && <Stepper compact label="Repos" unite={libelleRepos(repos)} valeur={repos} pas={15} min={15} max={600} onChange={setRepos} />}
      <div class="kicker petit-titre">Superset (enchaîné sans repos avec la même lettre)</div>
      <Puces options={['A', 'B', 'C', 'D'] as const} valeur={superset as 'A' | 'B' | 'C' | 'D' | ''} onChange={setSuperset} />
      <div class="kicker petit-titre">Consignes</div>
      <textarea class="recherche zone" rows={4} value={consigne} onInput={(e) => setConsigne((e.currentTarget as HTMLTextAreaElement).value)} />
      <button type="button" class="btn lime" onClick={enregistrer}>Enregistrer</button>
    </Feuille>
  );
}
