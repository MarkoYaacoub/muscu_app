import { useEffect, useState } from 'preact/hooks';
import { Icone } from '../components/Icone';
import { db } from '../db';
import { changerSemaineActuelle, nouveauCycle } from '../edition';
import { genererExcel } from '../exportExcel';
import { useNav } from '../nav';
import { infoSemaine, semaineCourante } from '../planning';
import { chargerProgramme, type ProgrammeCharge } from '../repo';
import { partagerFichier } from '../sauvegarde';
import type { SeanceRealisee } from '../types';

export function Programme() {
  const nav = useNav();
  const [charge, setCharge] = useState<ProgrammeCharge>();
  const [realisees, setRealisees] = useState<SeanceRealisee[]>([]);
  const [message, setMessage] = useState('');
  const [cycle, setCycle] = useState<'' | 'choix'>('');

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
  const semaine = semaineCourante(p.dateDebut, new Date());
  const faitesSemaine = (n: number) => realisees.filter((s) => s.semaine === n && s.statut === 'terminee').length;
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

      <div class="carte sombre">
        <div class="entete">
          <div class="kicker light">Semaine actuelle</div>
          <span class="badge neutre">{infoSemaine(semaine).nomBloc}</span>
        </div>
        <div class="semaine-actuelle">
          <button type="button" aria-label="Semaine précédente" onClick={() => semaineActuelle(semaine - 1)} disabled={semaine <= 1}><Icone nom="moins" taille={24} epaisseur={3} /></button>
          <strong>S{semaine}<small> / {p.nbSemaines}</small></strong>
          <button type="button" aria-label="Semaine suivante" onClick={() => semaineActuelle(semaine + 1)} disabled={semaine >= p.nbSemaines}><Icone nom="plus" taille={24} epaisseur={3} /></button>
        </div>
        <p>Tu avais déjà commencé ce programme avant l’app ? Règle ici la semaine où tu en es : les séries et les reps suivent.</p>
      </div>

      <div class="carte">
        <div class="kicker">Les 12 semaines</div>
        <div class="grille-semaines">
          {Array.from({ length: p.nbSemaines }, (_, i) => {
            const n = i + 1;
            const info = infoSemaine(n);
            const nb = faitesSemaine(n);
            return (
              <div key={n} class={`case ${n === semaine ? 'actuelle' : ''} ${info.decharge ? 'decharge' : ''} ${n < semaine ? 'passee' : ''}`}>
                <span>S{n}</span>
                <span class="points" role="img" aria-label={`${nb} séance${nb > 1 ? "s" : ""} faite${nb > 1 ? "s" : ""}`}>
                  {Array.from({ length: p.seancesParSemaine }, (_, k) => <i key={k} class={k < nb ? 'on' : ''} />)}
                </span>
              </div>
            );
          })}
        </div>
        <div class="legende-blocs">
          <span>S1-4 Fondations</span><span>S5-8 Volume</span><span>S9-12 Intensification</span><span class="d">Décharge</span>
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
        <p>Toutes tes séries (date, exercice, charge, reps, RPE), un récap par exercice et une vue semaine par semaine comme ton tableur.</p>
        <button type="button" class="btn lime" onClick={exporter}>Exporter en Excel</button>
        {message && <p class="message">{message}</p>}
      </div>

      <div class="carte">
        <div class="kicker">Fin de programme</div>
        <p>Démarre un nouveau cycle quand tu as fini les 12 semaines. Tes performances restent attachées à chaque exercice, d’un programme à l’autre.</p>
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
    </section>
  );
}
