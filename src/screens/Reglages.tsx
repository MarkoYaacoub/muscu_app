import { useEffect, useRef, useState } from 'preact/hooks';
import { bip, debloquerAudio } from '../alerte';
import { db, ecrireReglages, lireReglages, REGLAGES_PAR_DEFAUT } from '../db';
import {
  demanderStockagePersistant,
  formaterOctets,
  lireEnvironnement,
  lireStockage,
  type Environnement,
  type Stockage,
} from '../diagnostics';
import { EVENEMENT_PWA, etatPwa } from '../pwa';
import { ajuster, demarrer, estTermine, formater, restantSec, type Chrono } from '../timer';
import { creerWakeLock, type WakeStatut } from '../wakelock';

type Verdict = 'ok' | 'ko' | undefined;

interface Resultats {
  ecran?: Verdict;
  chrono?: Verdict;
  alerte?: Verdict;
  base?: string;
  persistant?: string;
  bipEtat?: string;
  wake?: WakeStatut;
}

const LIBELLE_VERDICT: Record<string, string> = { ok: 'Ça marche', ko: 'Ça ne marche pas' };
const LIBELLE_WAKE: Record<WakeStatut, string> = {
  inactif: 'Inactif',
  actif: 'Actif',
  relache: 'Relâché par iOS',
  non_supporte: 'Non supporté',
  refuse: 'Refusé',
};

function heure() {
  return new Date().toLocaleTimeString('fr-FR');
}

function Verdicts({ valeur, onChange }: { valeur: Verdict; onChange: (v: Verdict) => void }) {
  return (
    <div class="rang">
      <button type="button" class={`btn ${valeur === 'ok' ? 'lime' : 'fantome'}`} onClick={() => onChange('ok')}>
        Ça marche
      </button>
      <button type="button" class={`btn ${valeur === 'ko' ? 'orange' : 'fantome'}`} onClick={() => onChange('ko')}>
        Ça ne marche pas
      </button>
    </div>
  );
}

function Badge({ ok, texte }: { ok?: boolean; texte: string }) {
  const classe = ok === undefined ? 'neutre' : ok ? 'ok' : 'ko';
  return <span class={`badge ${classe}`}>{texte}</span>;
}

// ---------- 1 · Écran allumé ----------
function TestEcran({ resultats, maj }: { resultats: Resultats; maj: (r: Partial<Resultats>) => void }) {
  const [statut, setStatut] = useState<WakeStatut>('inactif');
  const [debut, setDebut] = useState<number | null>(null);
  const [maintenant, setMaintenant] = useState(Date.now());
  const wl = useRef<ReturnType<typeof creerWakeLock> | undefined>(undefined);
  wl.current ??= creerWakeLock((s) => {
    setStatut(s);
    maj({ wake: s });
    if (s === 'actif') setDebut((d) => d ?? Date.now());
    if (s === 'inactif') setDebut(null);
  });

  useEffect(() => {
    const id = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => {
      clearInterval(id);
      wl.current?.detruire();
    };
  }, []);

  const actif = statut === 'actif';
  return (
    <div class="carte">
      <div class="entete">
        <div class="kicker">Test 1 · écran allumé</div>
        <Badge ok={actif ? true : statut === 'inactif' ? undefined : false} texte={LIBELLE_WAKE[statut]} />
      </div>
      <h2>L’écran reste allumé</h2>
      <p>
        Active le verrou, puis laisse l’iPhone deux minutes sans le toucher. L’écran ne doit ni s’éteindre ni se
        verrouiller.
      </p>
      {actif && debut && <div class="lignes"><div class="ligne"><span>Actif depuis</span><span>{formater((maintenant - debut) / 1000)}</span></div></div>}
      <button type="button" class={`btn ${actif ? 'fantome' : ''}`} onClick={() => (actif ? wl.current?.arreter() : wl.current?.demarrer())}>
        {actif ? 'Relâcher le verrou' : 'Garder l’écran allumé'}
      </button>
      <Verdicts valeur={resultats.ecran} onChange={(v) => maj({ ecran: v })} />
    </div>
  );
}

// ---------- 2 · Chrono de repos ----------
function TestChrono({
  resultats,
  maj,
  bipActif,
  reposSec,
}: {
  resultats: Resultats;
  maj: (r: Partial<Resultats>) => void;
  bipActif: boolean;
  reposSec: number;
}) {
  const [chrono, setChrono] = useState<Chrono | null>(null);
  const [maintenant, setMaintenant] = useState(Date.now());
  const [journal, setJournal] = useState<string[]>([]);
  const chronoRef = useRef<Chrono | null>(null);
  const finiRef = useRef(false);

  const noter = (texte: string) => setJournal((j) => [`${heure()} · ${texte}`, ...j].slice(0, 6));

  useEffect(() => {
    const id = setInterval(() => setMaintenant(Date.now()), 250);
    const retour = () => {
      setMaintenant(Date.now());
      if (document.visibilityState === 'visible' && chronoRef.current && !finiRef.current) {
        noter(`Retour dans l’app, il reste ${restantSec(chronoRef.current, Date.now())} s`);
      }
    };
    document.addEventListener('visibilitychange', retour);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', retour);
    };
  }, []);

  const fini = chrono !== null && estTermine(chrono, maintenant);
  const restant = chrono ? restantSec(chrono, maintenant) : reposSec;

  useEffect(() => {
    if (fini && chrono && !finiRef.current) {
      finiRef.current = true;
      const retard = (Date.now() - chrono.finMs) / 1000;
      noter(`Repos terminé, détecté avec ${retard.toFixed(1)} s de retard`);
      if (bipActif) maj({ bipEtat: bip() });
    }
  }, [fini]);

  function lancer() {
    const c = demarrer(Date.now(), reposSec);
    chronoRef.current = c;
    finiRef.current = false;
    setChrono(c);
    noter(`Chrono lancé (${reposSec} s)`);
  }

  function changer(delta: number) {
    if (!chrono) return;
    const c = ajuster(chrono, delta, Date.now());
    chronoRef.current = c;
    finiRef.current = false;
    setChrono(c);
    noter(`${delta > 0 ? '+' : ''}${delta} s`);
  }

  return (
    <div class={`carte sombre ${fini ? 'alerte' : ''}`}>
      <div class="entete">
        <div class="kicker">Test 2 · chrono de repos</div>
        <Badge texte={fini ? 'Terminé' : chrono ? 'En cours' : 'Prêt'} />
      </div>
      <div class={`chrono ${fini ? 'fini' : ''}`}>{formater(restant)}</div>
      <p>
        Lance le chrono, verrouille l’iPhone vingt secondes, puis déverrouille : le temps restant doit être juste.
      </p>
      <div class="rang">
        <button type="button" class="btn lime" onClick={lancer}>
          Lancer {reposSec} s
        </button>
      </div>
      <div class="rang">
        <button type="button" class="btn fantome" disabled={!chrono} onClick={() => changer(-15)}>
          −15 s
        </button>
        <button type="button" class="btn fantome" disabled={!chrono} onClick={() => changer(15)}>
          +15 s
        </button>
      </div>
      <ul class="journal">{journal.map((l) => <li key={l}>{l}</li>)}</ul>
      <Verdicts valeur={resultats.chrono} onChange={(v) => maj({ chrono: v })} />
    </div>
  );
}

// ---------- 3 · Alerte de fin de repos ----------
function TestAlerte({
  resultats,
  maj,
  bipActif,
  setBipActif,
  env,
}: {
  resultats: Resultats;
  maj: (r: Partial<Resultats>) => void;
  bipActif: boolean;
  setBipActif: (b: boolean) => void;
  env: Environnement;
}) {
  const [flash, setFlash] = useState(false);

  function essayer() {
    const etat = debloquerAudio();
    const joue = bip();
    maj({ bipEtat: `${etat} / ${joue}` });
    setFlash(true);
    setTimeout(() => setFlash(false), 700);
  }

  return (
    <div class={`carte ${flash ? 'alerte' : ''}`}>
      <div class="entete">
        <div class="kicker">Test 3 · alerte</div>
        <Badge texte={env.vibration ? 'Vibration web : oui' : 'Vibration web : non'} />
      </div>
      <h2>Flash et bip</h2>
      <p>
        Le signal principal est visuel : la carte passe à l’orange. Le bip est un bonus, car le son web peut rester
        muet après un retour d’arrière-plan. Vérifie que tu entends le bip, sonnerie activée.
      </p>
      {resultats.bipEtat && <div class="lignes"><div class="ligne"><span>État audio</span><span>{resultats.bipEtat}</span></div></div>}
      <button type="button" class="btn lime" onClick={essayer}>
        Tester le flash et le bip
      </button>
      <button type="button" class="btn fantome" onClick={() => setBipActif(!bipActif)}>
        Bip à la fin du chrono : {bipActif ? 'oui' : 'non'}
      </button>
      <Verdicts valeur={resultats.alerte} onChange={(v) => maj({ alerte: v })} />
    </div>
  );
}

// ---------- 4 · Stockage et installation ----------
function TestStockage({
  env,
  resultats,
  maj,
}: {
  env: Environnement;
  resultats: Resultats;
  maj: (r: Partial<Resultats>) => void;
}) {
  const [stockage, setStockage] = useState<Stockage>({});

  useEffect(() => {
    void lireStockage().then(setStockage);
  }, []);

  async function persister() {
    const r = await demanderStockagePersistant();
    maj({ persistant: r === undefined ? 'non disponible' : r ? 'accordé' : 'refusé' });
    setStockage(await lireStockage());
  }

  async function tester() {
    try {
      await ecrireReglages({ reposSec: REGLAGES_PAR_DEFAUT.reposSec });
      const lu = await lireReglages();
      const exercices = await db.exercices.count();
      maj({ base: `OK · repos ${lu.reposSec} s, ${exercices} exercice(s)` });
    } catch (e) {
      maj({ base: `Échec · ${String(e)}` });
    }
  }

  return (
    <div class="carte">
      <div class="entete">
        <div class="kicker">Test 4 · installation et stockage</div>
        <Badge ok={env.standalone} texte={env.standalone ? 'Installée' : 'Dans Safari'} />
      </div>
      <h2>Les données restent</h2>
      <p>
        Une app ouverte depuis l’écran d’accueil garde ses données au-delà de sept jours. Dans Safari, iOS peut les
        effacer.
      </p>
      <div class="lignes">
        <div class="ligne"><span>iOS</span><span>{env.versionIos ?? (env.ios ? 'inconnu' : 'pas un iPhone')}</span></div>
        <div class="ligne"><span>Wake Lock</span><span>{env.wakeLockApi ? 'disponible' : 'absent'}</span></div>
        <div class="ligne"><span>Service worker</span><span>{env.serviceWorker ? 'disponible' : 'absent'}</span></div>
        <div class="ligne"><span>Stockage persistant</span><span>{stockage.persistant === undefined ? 'non disponible' : stockage.persistant ? 'oui' : 'non'}</span></div>
        <div class="ligne"><span>Espace utilisé</span><span>{formaterOctets(stockage.usageOctets)}</span></div>
        {resultats.base && <div class="ligne"><span>Base locale</span><span>{resultats.base}</span></div>}
      </div>
      <button type="button" class="btn lime" onClick={tester}>Tester la base locale</button>
      <button type="button" class="btn fantome" onClick={persister}>Demander le stockage persistant</button>
    </div>
  );
}

// ---------- Rapport ----------
function Rapport({ env, resultats }: { env: Environnement; resultats: Resultats }) {
  const [copie, setCopie] = useState('');
  const verdict = (v: Verdict) => (v ? LIBELLE_VERDICT[v] : 'pas testé');
  const texte = [
    `Muscu v${__APP_VERSION__} · build ${__BUILD_DATE__}`,
    `iOS ${env.versionIos ?? '?'} · installée : ${env.standalone ? 'oui' : 'non'}`,
    `Écran allumé : API ${env.wakeLockApi ? 'oui' : 'non'}, état ${resultats.wake ? LIBELLE_WAKE[resultats.wake] : '—'}, ${verdict(resultats.ecran)}`,
    `Chrono de repos : ${verdict(resultats.chrono)}`,
    `Alerte : audio ${resultats.bipEtat ?? '—'}, ${verdict(resultats.alerte)}`,
    `Base locale : ${resultats.base ?? 'pas testée'}`,
    `Stockage persistant : ${resultats.persistant ?? 'pas demandé'}`,
  ].join('\n');

  async function copier() {
    try {
      await navigator.clipboard.writeText(texte);
      setCopie('Copié');
    } catch {
      setCopie('Copie impossible : fais une capture d’écran');
    }
  }

  return (
    <div class="carte">
      <div class="kicker">Rapport de test</div>
      <h2>À me renvoyer</h2>
      <pre class="rapport">{texte}</pre>
      <button type="button" class="btn" onClick={copier}>{copie || 'Copier le rapport'}</button>
    </div>
  );
}

// ---------- Écran ----------
export function Reglages() {
  const [resultats, setResultats] = useState<Resultats>({});
  const [bipActif, setBipActif] = useState(true);
  const [pwa, setPwa] = useState({ ...etatPwa });
  const [env] = useState(lireEnvironnement);

  const maj = (r: Partial<Resultats>) => setResultats((anciens) => ({ ...anciens, ...r }));

  useEffect(() => {
    const f = () => setPwa({ ...etatPwa });
    window.addEventListener(EVENEMENT_PWA, f);
    return () => window.removeEventListener(EVENEMENT_PWA, f);
  }, []);

  return (
    <section>
      <div class="pad">
        <div class="kicker">Réglages</div>
        <h1 class="titre">Tests iPhone</h1>
      </div>
      <div class="carte sombre">
        <div class="entete">
          <div class="kicker">Version</div>
          <Badge ok={pwa.horsLignePret || undefined} texte={pwa.horsLignePret ? 'Hors ligne prêt' : 'Hors ligne : en préparation'} />
        </div>
        <h2>v{__APP_VERSION__}</h2>
        <p>Build du {__BUILD_DATE__}.</p>
        {pwa.miseAJourPrete && <div class="bandeau">Mise à jour téléchargée : elle s’applique au prochain lancement.</div>}
      </div>
      <TestEcran resultats={resultats} maj={maj} />
      <TestChrono resultats={resultats} maj={maj} bipActif={bipActif} reposSec={REGLAGES_PAR_DEFAUT.reposSec} />
      <TestAlerte resultats={resultats} maj={maj} bipActif={bipActif} setBipActif={setBipActif} env={env} />
      <TestStockage env={env} resultats={resultats} maj={maj} />
      <Rapport env={env} resultats={resultats} />
    </section>
  );
}
