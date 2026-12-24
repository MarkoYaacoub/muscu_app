import { Marque, Nom } from '../components/Logo';
import { useEffect, useState } from 'preact/hooks';
import { Interrupteur, Puces } from '../components/Feuille';
import { Stepper } from '../components/Stepper';
import { ecrireReglages, lireReglages, REGLAGES_PAR_DEFAUT } from '../db';
import { libelleRepos } from '../edition';
import { genererExcel } from '../exportExcel';
import { dateIso } from '../planning';
import { EVENEMENT_PWA, etatPwa, installerMiseAJour } from '../pwa';
import { creerSauvegarde, lireSauvegarde, nomFichier, partagerFichier, restaurer, type FichierSauvegarde } from '../sauvegarde';
import type { Reglages as TReglages } from '../types';
import { Diagnostic } from './Diagnostic';

const BASES = ['Toutes séances', 'Dernière séance'] as const;
const PAS = ['0,5', '1', '1,25', '2', '2,5', '5'] as const;

export function Reglages() {
  const [r, setR] = useState<TReglages>(REGLAGES_PAR_DEFAUT);
  const [pwa, setPwa] = useState({ ...etatPwa });
  const [message, setMessage] = useState('');
  const [aRestaurer, setARestaurer] = useState<FichierSauvegarde | null>(null);
  const [diagnostic, setDiagnostic] = useState(false);

  useEffect(() => {
    void lireReglages().then(setR);
    const f = () => setPwa({ ...etatPwa });
    window.addEventListener(EVENEMENT_PWA, f);
    return () => window.removeEventListener(EVENEMENT_PWA, f);
  }, []);

  const maj = async (m: Partial<Omit<TReglages, 'id'>>) => setR(await ecrireReglages(m));

  async function sauvegarder() {
    const f = await creerSauvegarde(undefined, __APP_VERSION__);
    const blob = new Blob([JSON.stringify(f)], { type: 'application/json' });
    const resultat = await partagerFichier(blob, nomFichier('1more sauvegarde', 'json'));
    if (resultat === 'annule') return;
    await maj({ derniereSauvegarde: dateIso(new Date()) });
    setMessage(`Sauvegarde créée : ${f.tables.seancesRealisees.length} séances, ${f.tables.seriesRealisees.length} séries. Range le fichier dans Fichiers ou iCloud Drive.`);
  }

  async function choisirFichier(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const fichier = input.files?.[0];
    input.value = '';
    if (!fichier) return;
    try {
      setARestaurer(lireSauvegarde(await fichier.text()));
      setMessage('');
    } catch (err) {
      setMessage((err as Error).message);
    }
  }

  async function confirmerRestauration() {
    if (!aRestaurer) return;
    try {
      const res = await restaurer(aRestaurer);
      setARestaurer(null);
      setR(await lireReglages());
      setMessage(`Données restaurées : ${res.seances} séances, ${res.series} séries.`);
    } catch (err) {
      setMessage(`Restauration impossible, rien n’a été modifié : ${String(err)}`);
    }
  }

  async function exporter() {
    setMessage('Préparation du fichier Excel…');
    try {
      const f = await genererExcel();
      if (!f) return setMessage('Aucun programme à exporter.');
      const res = await partagerFichier(f.blob, f.nom);
      setMessage(res === 'annule' ? '' : `Fichier prêt : ${f.nom}`);
    } catch (err) {
      setMessage(`Export impossible : ${String(err)}`);
    }
  }

  const derniere = r.derniereSauvegarde ? new Date(`${r.derniereSauvegarde}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : 'jamais';

  return (
    <section>
      <div class="pad">
        <div class="kicker">1more v{__APP_VERSION__}</div>
        <h1 class="titre">Réglages</h1>
      </div>

      {(pwa.miseAJourPrete || pwa.nouvelleVersion) && (
        <div class="carte avertissement">
          <div class="kicker">Nouvelle version téléchargée</div>
          <p>Elle s’affichera au prochain lancement de l’app. Tu peux aussi relancer maintenant (pas pendant une séance).</p>
          <button type="button" class="btn" onClick={installerMiseAJour}>Relancer sur la nouvelle version</button>
        </div>
      )}

      <div class="carte">
        <div class="kicker">Séance</div>
        <Interrupteur label="Chrono automatique" detail="Démarre à chaque série validée, avec le repos prévu par le programme" actif={r.chronoAuto} onChange={(v) => maj({ chronoAuto: v })} />
        <Interrupteur label="Bip de fin de repos" detail="En plus du flash orange. Garde la sonnerie de l’iPhone activée" actif={r.bip} onChange={(v) => maj({ bip: v })} />
        <Stepper compact label="Repos par défaut" unite={libelleRepos(r.reposSec)} valeur={r.reposSec} pas={15} min={15} max={600} onChange={(v) => maj({ reposSec: v })} />
        <p class="aide">Utilisé pour les exercices ajoutés au programme. Le repos de chaque exercice se règle dans Programme.</p>
        <div class="kicker petit-titre">Pas de charge (boutons + et −)</div>
        <Puces options={PAS} valeur={String(r.pasCharge).replace('.', ',') as (typeof PAS)[number]} onChange={(v) => v && maj({ pasCharge: Number(v.replace(',', '.')) })} />
        <div class="kicker petit-titre">Objectifs calculés sur ta meilleure perf</div>
        <Puces options={BASES} valeur={r.baseObjectif === 'derniere' ? 'Dernière séance' : 'Toutes séances'} onChange={(v) => v && maj({ baseObjectif: v === 'Dernière séance' ? 'derniere' : 'record' })} />
      </div>

      <div class="carte">
        <div class="kicker">Sauvegarde · dernière : {derniere}</div>
        <p>Tes données ne quittent jamais l’iPhone. Une sauvegarde régulière dans Fichiers ou iCloud Drive te protège si l’app est supprimée.</p>
        <button type="button" class="btn lime" onClick={sauvegarder}>Sauvegarder mes données</button>
        <label class="btn fantome fichier">
          Restaurer une sauvegarde
          <input type="file" accept="application/json,.json" onChange={choisirFichier} />
        </label>
        {aRestaurer && (
          <div class="confirmation">
            <p>
              Sauvegarde du {new Date(aRestaurer.date).toLocaleDateString('fr-FR')} : {aRestaurer.tables.seancesRealisees.length} séances, {aRestaurer.tables.seriesRealisees.length} séries.
              Elle remplacera toutes les données actuelles.
            </p>
            <button type="button" class="btn orange" onClick={confirmerRestauration}>Remplacer mes données</button>
            <button type="button" class="btn fantome" onClick={() => setARestaurer(null)}>Annuler</button>
          </div>
        )}
        <Interrupteur label="Rappel chaque semaine" detail="Un rappel sur l’accueil si la dernière sauvegarde a plus de 7 jours" actif={r.rappelSauvegarde} onChange={(v) => maj({ rappelSauvegarde: v })} />
      </div>

      <div class="carte">
        <div class="kicker">Export Excel</div>
        <p>Le programme en cours : une ligne par série, un récap par exercice et une vue par semaine.</p>
        <button type="button" class="btn fantome" onClick={exporter}>Exporter en Excel</button>
      </div>

      {message && <div class="bandeau">{message}</div>}

      <div class="carte sombre a-propos">
        <div class="logo-ligne">
          <Marque taille={56} />
          <Nom hauteur={22} />
        </div>
        <p>Une rep de plus, chaque séance.</p>
      </div>

      <div class="carte">
        <div class="kicker">À propos</div>
        <div class="lignes">
          <div class="ligne"><span>Version</span><span>{__APP_VERSION__} · {__BUILD_DATE__}</span></div>
          <div class="ligne"><span>Hors ligne</span><span>{pwa.horsLignePret ? 'prêt' : 'en préparation'}</span></div>
        </div>
        <p class="aide">Catalogue : données MIT (exercises-dataset). Images : free-exercise-db, domaine public.</p>
        <button type="button" class="btn fantome" onClick={() => setDiagnostic(!diagnostic)}>{diagnostic ? 'Masquer les tests iPhone' : 'Tests iPhone'}</button>
      </div>
      {diagnostic && <Diagnostic />}
    </section>
  );
}
