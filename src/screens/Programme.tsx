import { useEffect, useState } from 'preact/hooks';
import { Feuille } from '../components/Feuille';
import { CONSIGNE_IA } from '../consigneIA';
import { Icone } from '../components/Icone';
import { db } from '../db';
import { changerSemaineActuelle, nouveauCycle } from '../edition';
import { genererExcel } from '../exportExcel';
import { appliquerImport, genererModele, lireFichierExcel, preparerImport } from '../importer';
import type { ProgrammeImporte, Rapprochement } from '../importProgramme';
import { useNav, remonter } from '../nav';
import { infoSemaine, resumeBlocs, semaineCourante } from '../planning';
import { chargerProgramme, type ProgrammeCharge } from '../repo';
import { partagerFichier } from '../sauvegarde';
import type { SeanceRealisee } from '../types';

export function Programme() {
  const nav = useNav();
  const [charge, setCharge] = useState<ProgrammeCharge>();
  const [realisees, setRealisees] = useState<SeanceRealisee[]>([]);
  const [message, setMessage] = useState('');
  const [messageImport, setMessageImport] = useState('');
  const [cycle, setCycle] = useState<'' | 'choix'>('');
  const [aImporter, setAImporter] = useState<{ p: ProgrammeImporte; r: Rapprochement[][] } | null>(null);
  const [importEnCours, setImportEnCours] = useState(false);
  const [consigne, setConsigne] = useState<'' | 'copiee' | 'manuelle'>('');

  async function charger() {
    const c = await chargerProgramme();
    setCharge(c);
    if (c) setRealisees((await db.seancesRealisees.toArray()).filter((s) => s.programmeId === c.programme.id));
  }
  useEffect(() => {
    void charger();
  }, []);

  if (!charge) return <section />;
  const p = charge.programme;
  const semaine = semaineCourante(p.dateDebut, new Date(), p.nbSemaines);
  const faitesSemaine = (n: number) => realisees.filter((s) => s.semaine === n && s.statut === 'terminee' && !s.bonus).length;
  const total = realisees.filter((s) => s.statut === 'terminee').length;

  async function exporter() {
    setMessage('Préparation du fichier…');
    try {
      const f = await genererExcel(p.id);
      if (!f) return setMessage('Aucun programme à exporter.');
      const r = await partagerFichier(f.blob, f.nom);
      setMessage(r === 'annule' ? '' : `Fichier prêt : ${f.nom}`);
    } catch (e) {
      setMessage(`Export impossible : ${String(e)}`);
    }
  }

  async function choisirFichier(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const fichier = input.files?.[0];
    input.value = '';
    if (!fichier) return;
    setMessage('Lecture du fichier…');
    try {
      const p = await lireFichierExcel(fichier);
      setAImporter({ p, r: await preparerImport(p) });
      setMessage('');
    } catch (err) {
      setMessage(`Import impossible : ${(err as Error).message}`);
    }
  }

  async function confirmerImport() {
    if (!aImporter) return;
    setImportEnCours(true);
    try {
      const nouveau = await appliquerImport(aImporter.p, aImporter.r);
      setAImporter(null);
      await charger();
      setMessageImport(`« ${nouveau.nom} » est ton programme. Règle ci-dessous la semaine où tu en es si besoin.`);
      remonter();
    } catch (err) {
      setMessage(`Import impossible, rien n’a changé : ${String(err)}`);
    } finally {
      setImportEnCours(false);
    }
  }

  async function telechargerModele() {
    try {
      const f = await genererModele(charge!);
      await partagerFichier(f.blob, f.nom);
    } catch (err) {
      setMessage(`Modèle indisponible : ${(err as Error).message}`);
    }
  }

  async function copierConsigne() {
    try {
      await navigator.clipboard.writeText(CONSIGNE_IA);
      setConsigne('copiee');
    } catch {
      setConsigne('manuelle'); // presse-papiers refusé : on affiche le texte à copier à la main
    }
  }

  async function semaineActuelle(n: number) {
    await changerSemaineActuelle(p, Math.min(p.nbSemaines, Math.max(1, n)));
    await charger();
  }

  async function demarrerCycle(copie: boolean) {
    await nouveauCycle(p, copie);
    setCycle('');
    setMessage(copie ? 'Nouveau cycle lancé avec les mêmes séances. Ton historique est conservé.' : 'Nouveau cycle vierge lancé : ajoute tes exercices dans chaque séance.');
    await charger();
  }

  return (
    <section>
      <div class="pad">
        <div class="kicker">Programme · {total} séance{total > 1 ? 's' : ''} faite{total > 1 ? 's' : ''}</div>
        <h1 class="titre petit">{p.nom}</h1>
      </div>

      {messageImport && <div class="bandeau">{messageImport}</div>}

      <div class="carte sombre">
        <div class="entete">
          <div class="kicker light">Semaine actuelle</div>
          <span class="badge neutre">{infoSemaine(semaine, p).nomBloc}</span>
        </div>
        <div class="semaine-actuelle">
          <button type="button" aria-label="Semaine précédente" onClick={() => semaineActuelle(semaine - 1)} disabled={semaine <= 1}><Icone nom="moins" taille={24} epaisseur={3} /></button>
          <strong>S{semaine}<small> / {p.nbSemaines}</small></strong>
          <button type="button" aria-label="Semaine suivante" onClick={() => semaineActuelle(semaine + 1)} disabled={semaine >= p.nbSemaines}><Icone nom="plus" taille={24} epaisseur={3} /></button>
        </div>
        <p>Tu avais déjà commencé ce programme avant l’app ? Règle ici la semaine où tu en es : les séries et les reps suivent.</p>
      </div>

      <div class="carte">
        <div class="kicker">Les {p.nbSemaines} semaines</div>
        <div class="grille-semaines">
          {Array.from({ length: p.nbSemaines }, (_, i) => {
            const n = i + 1;
            const info = infoSemaine(n, p);
            const nb = faitesSemaine(n);
            return (
              <div key={n} class={`case ${n === semaine ? 'actuelle' : ''} ${info.decharge ? 'decharge' : ''} ${n < semaine ? 'passee' : ''}`}>
                <span>S{n}</span>
                <span class="points" role="img" aria-label={`${nb} séance${nb > 1 ? "s" : ""} faite${nb > 1 ? "s" : ""}`}>
                  {Array.from({ length: Math.min(7, charge.seances.length) }, (_, k) => <i key={k} class={k < nb ? 'on' : ''} />)}
                </span>
              </div>
            );
          })}
        </div>
        <div class="legende-blocs">
          {resumeBlocs(p, p.nbSemaines).map((b) => <span key={b.semaines}>{b.semaines} {b.nom}</span>)}
          {Array.from({ length: p.nbSemaines }, (_, i) => infoSemaine(i + 1, p)).some((x) => x.decharge) && <span class="d">Décharge</span>}
        </div>
      </div>

      <div class="carte">
        <div class="kicker">Séances · touche pour modifier</div>
        <div class="semaine">
          {charge.seances.map((s) => (
            <button key={s.modele.id} type="button" class="ligne-seance" onClick={() => nav.ouvrir({ type: 'editeur', modeleId: s.modele.id })}>
              <span>
                <strong>{s.modele.nom}</strong>
                <small>{s.lignes.map((l) => l.exercice.nom).slice(0, 3).join(', ')}{s.lignes.length > 3 ? '…' : ''}</small>
              </span>
              <span class="badge neutre">{s.lignes.length} exos</span>
            </button>
          ))}
        </div>
      </div>

      <div class="carte">
        <div class="kicker">Export Excel</div>
        <p>Toutes tes séries (date, exercice, charge, reps, RIR), un récap par exercice et une vue semaine par semaine comme ton tableur.</p>
        <button type="button" class="btn lime" onClick={exporter}>Exporter en Excel</button>
        {message && <p class="message">{message}</p>}
      </div>

      <div class="carte">
        <div class="kicker">Importer un programme Excel</div>
        <p>Un onglet par séance, avec les colonnes Exercice, Bloc 1 (ex. 3×8-12), Repos et Consignes, et un onglet Planning facultatif. Le modèle est ton programme actuel dans ce format : modifie-le, puis importe-le.</p>
        <label class="btn lime fichier">
          Choisir un fichier Excel
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={choisirFichier} />
        </label>
        <button type="button" class="btn fantome" onClick={telechargerModele}>Télécharger le modèle</button>
        <p>Ton programme est dans un autre format, une photo ou un PDF ? Copie la consigne, colle-la dans ChatGPT, Claude ou autre avec ton programme : l’IA te rend un fichier Excel prêt à importer ici.</p>
        <button type="button" class="btn fantome" onClick={copierConsigne}>{consigne === 'copiee' ? 'Consigne copiée ✓' : 'Copier la consigne pour une IA'}</button>
        {consigne === 'manuelle' && (
          <>
            <p class="message">Copie automatique impossible : sélectionne le texte ci-dessous et copie-le.</p>
            <textarea class="consigne-ia" readOnly rows={10} value={CONSIGNE_IA} onFocus={(e) => (e.currentTarget as HTMLTextAreaElement).select()} />
          </>
        )}
      </div>

      <div class="carte">
        <div class="kicker">Fin de programme</div>
        <p>Démarre un nouveau cycle quand tu as fini les {p.nbSemaines} semaines. Tes performances restent attachées à chaque exercice, d’un programme à l’autre.</p>
        {cycle === 'choix' ? (
          <>
            <button type="button" class="btn" onClick={() => demarrerCycle(true)}>Copier ce programme</button>
            <button type="button" class="btn fantome" onClick={() => demarrerCycle(false)}>Programme vierge</button>
            <button type="button" class="btn fantome" onClick={() => setCycle('')}>Annuler</button>
          </>
        ) : (
          <button type="button" class="btn fantome" onClick={() => setCycle('choix')}>Nouveau cycle</button>
        )}
      </div>
      {aImporter && <ApercuImport {...aImporter} enCours={importEnCours} onConfirmer={confirmerImport} onClose={() => setAImporter(null)} />}
    </section>
  );
}

function ApercuImport({ p, r, enCours, onConfirmer, onClose }: { p: ProgrammeImporte; r: Rapprochement[][]; enCours: boolean; onConfirmer: () => void; onClose: () => void }) {
  const tous = r.flat();
  const unique = new Map(tous.map((x) => [x.exercice.id, x]));
  const compte = (statut: Rapprochement['statut']) => [...unique.values()].filter((x) => x.statut === statut).length;
  const nbBlocs = Math.max(...p.planning.map((s) => s.bloc)) + 1;
  return (
    <Feuille titre="Importer ce programme ?" onClose={onClose}>
      <div class="carte sombre">
        <div class="kicker light">{p.nom}</div>
        <div class="stats">
          <div><strong>{p.planning.length}</strong><span>semaines</span></div>
          <div><strong>{p.seances.length}</strong><span>séances / sem.</span></div>
          <div><strong>{nbBlocs}</strong><span>bloc{nbBlocs > 1 ? 's' : ''}</span></div>
        </div>
        {!p.planningFourni && <p>Pas d’onglet Planning : 4 semaines par bloc, la 4e en décharge.</p>}
      </div>
      <div class="carte">
        <div class="kicker">Séances</div>
        <ul class="series">
          {p.seances.map((s) => (
            <li key={s.nom}>
              <span><strong>{s.nom}</strong> · {s.lignes.length} exercices<br /><small class="gris">{s.lignes.slice(0, 3).map((l) => l.nom).join(', ')}{s.lignes.length > 3 ? '…' : ''}</small></span>
            </li>
          ))}
        </ul>
      </div>
      <div class="carte">
        <div class="kicker">Exercices</div>
        <div class="lignes">
          <div class="ligne"><span>Déjà dans l’app, historique repris</span><span>{compte('connu')}</span></div>
          <div class="ligne"><span>Reconnus : démo et muscles</span><span>{compte('catalogue')}</span></div>
          <div class="ligne"><span>Nouveaux, sans démo</span><span>{compte('nouveau')}</span></div>
        </div>
      </div>
      {p.avertissements.length > 0 && (
        <div class="carte avertissement">
          <div class="kicker">À vérifier</div>
          <ul class="avertissements">{p.avertissements.map((a) => <li key={a}>{a}</li>)}</ul>
        </div>
      )}
      <p class="aide">Ton programme actuel est archivé et ton historique reste. Tu commences en semaine 1 : règle la semaine où tu en es ensuite.</p>
      <button type="button" class="btn lime" disabled={enCours} onClick={onConfirmer}>{enCours ? 'Import…' : 'Importer et remplacer'}</button>
      <button type="button" class="btn fantome" onClick={onClose}>Annuler</button>
    </Feuille>
  );
}
