// Liste d'exercices pour remplacer ou ajouter (US15, US23) : tes exercices d'abord, puis le catalogue.
import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { chargerCatalogue, MATERIELS, MUSCLES, urlImage, versExercice, type EntreeCatalogue } from '../catalogue';
import { db } from '../db';
import { nouvelId } from '../repo';
import type { Exercice } from '../types';
import { Feuille, Puces } from './Feuille';

interface Props {
  titre: string;
  muscle?: string;
  exclure?: string[];
  entete?: ComponentChildren;
  onChoisir: (e: Exercice) => void;
  onClose: () => void;
}

const sansAccents = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function ChoixExercice({ titre, muscle, exclure = [], entete, onChoisir, onClose }: Props) {
  const [catalogue, setCatalogue] = useState<EntreeCatalogue[]>([]);
  const [miens, setMiens] = useState<Exercice[]>([]);
  const [faits, setFaits] = useState<Set<string>>(new Set());
  const [erreur, setErreur] = useState('');
  const [texte, setTexte] = useState('');
  const [filtreMuscle, setFiltreMuscle] = useState<string>(muscle ?? '');
  const [materiel, setMateriel] = useState<string>('');
  const [limite, setLimite] = useState(40);
  const [creation, setCreation] = useState(false);

  useEffect(() => {
    chargerCatalogue().then(setCatalogue, () => setErreur('Catalogue indisponible : ouvre l’app une fois avec du réseau.'));
    void (async () => {
      const [ex, series] = await Promise.all([db.exercices.toArray(), db.seriesRealisees.toArray()]);
      setMiens(ex);
      setFaits(new Set(series.map((s) => s.exerciceId)));
    })();
  }, []);

  const filtre = (nom: string, m: string, mat: string) =>
    (!filtreMuscle || m === filtreMuscle) && (!materiel || mat === materiel) && (!texte || sansAccents(nom).includes(sansAccents(texte)));

  const tiens = useMemo(
    () =>
      miens
        .filter((e) => !exclure.includes(e.id) && filtre(e.nom, e.muscleCible, e.materiel))
        .sort((a, b) => Number(faits.has(b.id)) - Number(faits.has(a.id)) || a.nom.localeCompare(b.nom)),
    [miens, faits, texte, filtreMuscle, materiel],
  );
  const dejaLa = new Set(miens.map((e) => e.id));
  const autres = useMemo(
    () => catalogue.filter((c) => !dejaLa.has(`cat-${c.id}`) && filtre(c.nom, c.muscle, c.materiel)).sort((a, b) => Number(!!b.image) - Number(!!a.image) || a.nom.localeCompare(b.nom)),
    [catalogue, miens, texte, filtreMuscle, materiel],
  );

  if (creation) {
    return <Creation onClose={() => setCreation(false)} muscle={filtreMuscle || muscle || 'Pecs'} nom={texte} onCree={onChoisir} />;
  }

  return (
    <Feuille titre={titre} onClose={onClose}>
      {entete}
      <input class="recherche" type="search" placeholder="Rechercher un exercice" value={texte} onInput={(e) => setTexte((e.currentTarget as HTMLInputElement).value)} />
      <div class="kicker petit-titre">Muscle</div>
      <Puces options={MUSCLES} valeur={filtreMuscle} onChange={setFiltreMuscle} />
      <div class="kicker petit-titre">Matériel</div>
      <Puces options={MATERIELS} valeur={materiel} onChange={setMateriel} />

      {tiens.length > 0 && <div class="kicker petit-titre">Tes exercices</div>}
      <div class="choix">
        {tiens.map((e) => (
          <Ligne key={e.id} nom={e.nom} detail={`${e.materiel || 'Matériel libre'} · ${e.muscleCible}`} image={e.visuel} badge={faits.has(e.id) ? 'Déjà fait' : undefined} onClick={() => onChoisir(e)} />
        ))}
      </div>

      <div class="kicker petit-titre">Catalogue {autres.length > 0 ? `(${autres.length})` : ''}</div>
      {erreur && <p class="vide">{erreur}</p>}
      <div class="choix">
        {autres.slice(0, limite).map((c) => (
          <Ligne key={c.id} nom={c.nom} detail={`${c.materiel} · ${c.muscle}`} image={c.image} onClick={() => onChoisir(versExercice(c))} />
        ))}
      </div>
      {autres.length > limite && (
        <button type="button" class="btn fantome" onClick={() => setLimite(limite + 60)}>Afficher plus</button>
      )}
      {!erreur && catalogue.length > 0 && autres.length === 0 && tiens.length === 0 && <p class="vide">Aucun exercice ne correspond.</p>}
      <button type="button" class="btn fantome" onClick={() => setCreation(true)}>Créer mon exercice</button>
    </Feuille>
  );
}

function Ligne({ nom, detail, image, badge, onClick }: { nom: string; detail: string; image?: string; badge?: string; onClick: () => void }) {
  return (
    <button type="button" class="choix-ligne" onClick={onClick}>
      {image ? <img src={urlImage(image, 1)} alt="" loading="lazy" /> : <span class="vignette" aria-hidden="true" />}
      <span class="choix-texte">
        <strong>{nom}</strong>
        <small>{detail}</small>
      </span>
      {badge && <span class="badge neutre">{badge}</span>}
    </button>
  );
}

/** Exercice personnalisé (US23). */
function Creation({ muscle, nom: nomInitial, onCree, onClose }: { muscle: string; nom: string; onCree: (e: Exercice) => void; onClose: () => void }) {
  const [nom, setNom] = useState(nomInitial);
  const [m, setM] = useState(muscle);
  const [mat, setMat] = useState('');
  const valide = nom.trim().length >= 2;
  return (
    <Feuille titre="Nouvel exercice" onClose={onClose}>
      <div class="kicker petit-titre">Nom</div>
      <input class="recherche" value={nom} placeholder="Ex. : Rowing machine convergente" onInput={(e) => setNom((e.currentTarget as HTMLInputElement).value)} />
      <div class="kicker petit-titre">Muscle principal</div>
      <Puces options={MUSCLES} valeur={m} onChange={(v) => v && setM(v)} />
      <div class="kicker petit-titre">Matériel</div>
      <Puces options={MATERIELS} valeur={mat} onChange={setMat} />
      <button
        type="button"
        class="btn lime"
        disabled={!valide}
        onClick={() =>
          onCree({ id: `perso-${nouvelId()}`, nom: nom.trim(), muscleCible: m, musclesSecondaires: [], materiel: mat, etapes: [], source: 'perso' })
        }
      >
        Créer et choisir
      </button>
    </Feuille>
  );
}
