import { useEffect, useState } from 'preact/hooks';
import { PastilleRepos } from '../components/Repos';
import { enrichirExercices } from '../catalogue';
import { useNav } from '../nav';
import { infoSemaine, semaineCourante } from '../planning';
import { ensureBonus } from '../bonus';
import { chargerProgramme, demarrerSeance, seancesDeSemaine, trouverSeance, type ProgrammeCharge } from '../repo';
import { ensureSeed } from '../seed';
import type { Reglages, SeanceRealisee } from '../types';
import { db, ecrireReglages, lireReglages } from '../db';

export type StatutSeance = 'a_faire' | 'en_cours' | 'faite' | 'sautee';

export function statutDe(faites: SeanceRealisee[], modeleId: string): StatutSeance {
  const s = faites.filter((x) => x.seanceModeleId === modeleId && !x.bonus);
  if (s.some((x) => x.statut === 'en_cours')) return 'en_cours';
  if (s.some((x) => x.statut === 'terminee')) return 'faite';
  if (s.some((x) => x.statut === 'sautee')) return 'sautee';
  return 'a_faire';
}

export const LIBELLE_STATUT: Record<StatutSeance, string> = { a_faire: 'À faire', en_cours: 'En cours', faite: 'Faite', sautee: 'Passée' };

function joursDepuis(date?: string): number | undefined {
  if (!date) return undefined;
  return Math.floor((Date.now() - new Date(`${date}T12:00:00`).getTime()) / 86_400_000);
}

export function Aujourdhui() {
  const nav = useNav();
  const [charge, setCharge] = useState<ProgrammeCharge | null>(null);
  const [faites, setFaites] = useState<SeanceRealisee[]>([]);
  const [reglages, setReglages] = useState<Reglages>();
  const [nbTerminees, setNbTerminees] = useState(0);
  const [nbSeances, setNbSeances] = useState(-1);
  const [erreur, setErreur] = useState('');
  const semaine = charge ? semaineCourante(charge.programme.dateDebut, new Date(), charge.programme.nbSemaines) : 1;

  useEffect(() => {
    void (async () => {
      try {
        await ensureSeed();
        await ensureBonus();
        await enrichirExercices();
        const c = (await chargerProgramme()) ?? null;
        setCharge(c);
        setReglages(await lireReglages());
        const toutes = await db.seancesRealisees.toArray();
        setNbTerminees(toutes.filter((s) => s.statut === 'terminee').length);
        setNbSeances(toutes.length);
        if (c) setFaites(await seancesDeSemaine(c.programme.id, semaineCourante(c.programme.dateDebut, new Date(), c.programme.nbSemaines)));
      } catch (e) {
        setErreur(String(e));
      }
    })();
  }, []);

  const jour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' });
  if (erreur) return <div class="carte"><div class="kicker">Erreur</div><p>{erreur}</p></div>;
  if (!charge) return <div class="pad"><div class="kicker">{jour}</div><h1 class="titre">1more</h1></div>;

  const info = infoSemaine(semaine, charge.programme);
  const enCours = charge.seances.find((s) => statutDe(faites, s.modele.id) === 'en_cours');
  // Séances bonus de la semaine, de la plus ancienne à la plus récente. Une bonus commencée passe devant tant qu'elle n'est pas finie.
  const bonusSemaine = faites.filter((s) => s.bonus && s.statut !== 'sautee').sort((a, b) => a.debutMs - b.debutMs);
  const bonusEnCours = bonusSemaine.filter((s) => s.statut === 'en_cours').at(-1);
  const nomBonus = (s: SeanceRealisee) => trouverSeance(charge, s.seanceModeleId)?.modele.nom ?? 'Séance';
  const prochaine = enCours ?? charge.seances.find((s) => statutDe(faites, s.modele.id) === 'a_faire');
  const jours = joursDepuis(reglages?.derniereSauvegarde);
  const rappel = reglages?.rappelSauvegarde && nbTerminees > 0 && (jours === undefined || jours >= 7);

  async function lancer(modeleId: string) {
    const seance = await demarrerSeance(charge!.programme.id, modeleId, semaine);
    nav.ouvrir({ type: 'seance', id: seance.id });
  }

  return (
    <section>
      <div class="haut">
        <div class="kicker">{jour}</div>
        <PastilleRepos />
      </div>
      <div class="pad">
        <h1 class="titre">{bonusEnCours ? nomBonus(bonusEnCours) : prochaine ? prochaine.modele.nom : 'Semaine finie'}</h1>
      </div>

      <div class="carte sombre">
        <div class="entete">
          <div class="kicker light">Semaine {info.semaine} · {info.nomBloc}</div>
          <span class={`badge ${info.decharge ? 'ko' : 'neutre'}`}>{info.decharge ? 'Décharge' : `Bloc ${info.bloc + 1}`}</span>
        </div>
        {bonusEnCours ? (
          <>
            <h2>Séance bonus en cours</h2>
            <p>Elle s’ajoute à ta semaine{prochaine ? `. Ensuite : ${prochaine.modele.nom}` : ''}.</p>
            <button type="button" class="btn lime" onClick={() => nav.ouvrir({ type: 'seance', id: bonusEnCours.id })}>Reprendre la séance</button>
          </>
        ) : prochaine ? (
          <>
            <h2>{prochaine.lignes.length} exercices</h2>
            <p>Vise RIR {info.rirComposes} sur les gros exercices, RIR {info.rirIso} sur l’isolation. {info.objectif}.</p>
            <button type="button" class="btn lime" onClick={() => lancer(prochaine.modele.id)}>
              {enCours ? 'Reprendre la séance' : 'Commencer la séance'}
            </button>
          </>
        ) : (
          <>
            <h2>Semaine bouclée</h2>
            <p>Repos jusqu’à la semaine prochaine, ou une séance bonus si tu en veux plus.</p>
          </>
        )}
        {!bonusEnCours && <button type="button" class="btn fantome" onClick={() => nav.ouvrir({ type: 'bonus' })}>Faire une séance bonus</button>}
      </div>

      {nbSeances === 0 && reglages && !reglages.bienvenueVue && !charge.programme.importe && (
        <div class="carte bienvenue">
          <div class="kicker">Bienvenue</div>
          <h2>Ton programme</h2>
          <p>L’app démarre avec un programme Upper/Lower de 12 semaines, 4 séances par semaine. Tu as ton propre programme en Excel ? Importe-le.</p>
          <button type="button" class="btn" onClick={async () => { setReglages(await ecrireReglages({ bienvenueVue: true })); nav.onglet('programme'); }}>Importer mon programme</button>
          <button type="button" class="btn fantome" onClick={async () => setReglages(await ecrireReglages({ bienvenueVue: true }))}>Garder celui-ci</button>
        </div>
      )}

      {rappel && (
        <button type="button" class="carte avertissement bloc" onClick={() => nav.onglet('reglages')}>
          <div class="kicker">Sauvegarde</div>
          <p>{jours === undefined ? 'Tu n’as jamais sauvegardé tes données.' : `Dernière sauvegarde il y a ${jours} jours.`} Une copie hors de l’iPhone te protège si l’app est supprimée. Toucher pour sauvegarder.</p>
        </button>
      )}

      <div class="carte">
        <div class="kicker">Cette semaine · touche pour voir</div>
        <div class="semaine">
          {charge.seances.map((s) => {
            const st = statutDe(faites, s.modele.id);
            return (
              <button key={s.modele.id} type="button" class="ligne-seance" onClick={() => nav.ouvrir({ type: 'apercu', modeleId: s.modele.id })}>
                <span>
                  <strong>{s.modele.nom}</strong>
                  <small>{s.lignes.length} exercices</small>
                </span>
                <span class={`badge ${st === 'faite' ? 'ok' : st === 'sautee' ? 'ko' : 'neutre'}`}>{LIBELLE_STATUT[st]}</span>
              </button>
            );
          })}
          {bonusSemaine.map((s) => (
            <button key={s.id} type="button" class="ligne-seance" onClick={() => nav.ouvrir(s.statut === 'terminee' ? { type: 'historique', seanceId: s.id } : { type: 'seance', id: s.id })}>
              <span>
                <strong>{nomBonus(s)}</strong>
                <small>Bonus · {new Date(`${s.date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long' })}</small>
              </span>
              <span class={`badge ${s.statut === 'terminee' ? 'ok' : 'neutre'}`}>{s.statut === 'terminee' ? 'Faite' : 'En cours'}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
