import { useEffect, useMemo, useState } from 'preact/hooks';
import { bip } from './alerte';
import { Dock, type Onglet } from './components/Dock';
import { lireReglages } from './db';
import { NavContexte, remonter, type Navigation, type Vue } from './nav';
import { marquerSignale, reposActuel } from './repos';
import { Apercu } from './screens/Apercu';
import { Aujourdhui } from './screens/Aujourdhui';
import { Bonus } from './screens/Bonus';
import { Editeur } from './screens/Editeur';
import { ExerciceDetail } from './screens/ExerciceDetail';
import { Fiche } from './screens/Fiche';
import { Programme } from './screens/Programme';
import { Progression } from './screens/Progression';
import { Reglages } from './screens/Reglages';
import { Seance } from './screens/Seance';
import { SeanceDetail } from './screens/SeanceDetail';

/** Signale la fin du repos une seule fois, quel que soit l'écran ouvert (flash + bip). */
function useSignalRepos() {
  useEffect(() => {
    const verifier = async () => {
      const r = reposActuel();
      if (!r || r.signale || Date.now() < r.finMs) return;
      marquerSignale();
      // Signalé plus de 20 s après la fin : l'app était en arrière-plan, on ne bipe pas à retardement.
      if (Date.now() - r.finMs > 20_000) return;
      if ((await lireReglages()).bip) bip(260, 880);
      (navigator as Navigator & { vibrate?: (p: number[]) => boolean }).vibrate?.([200, 100, 200]);
    };
    const id = setInterval(verifier, 250);
    document.addEventListener('visibilitychange', verifier);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', verifier);
    };
  }, []);
}

/** iOS décale parfois la page entière (clavier, retour dans l'app) : elle doit toujours rester calée en haut. */
function useCalerPage() {
  useEffect(() => {
    const caler = () => {
      if (window.scrollY !== 0 || (window.visualViewport?.offsetTop ?? 0) !== 0) window.scrollTo(0, 0);
    };
    const apres = () => setTimeout(caler, 100);
    document.addEventListener('visibilitychange', apres);
    document.addEventListener('focusout', apres);
    window.addEventListener('pageshow', apres);
    return () => {
      document.removeEventListener('visibilitychange', apres);
      document.removeEventListener('focusout', apres);
      window.removeEventListener('pageshow', apres);
    };
  }, []);
}

function rendre(v: Vue) {
  switch (v.type) {
    case 'seance':
      return <Seance key={`${v.id}-${v.fin ? 1 : 0}`} seanceId={v.id} fin={v.fin} />;
    case 'fiche':
      return <Fiche key={`${v.seanceId}-${v.ligneId}`} seanceId={v.seanceId} ligneId={v.ligneId} />;
    case 'apercu':
      return <Apercu modeleId={v.modeleId} />;
    case 'exercice':
      return <ExerciceDetail key={v.exerciceId} exerciceId={v.exerciceId} />;
    case 'historique':
      return <SeanceDetail key={v.seanceId} seanceId={v.seanceId} />;
    case 'editeur':
      return <Editeur modeleId={v.modeleId} />;
    case 'bonus':
      return <Bonus />;
  }
}

export function App() {
  const [onglet, setOnglet] = useState<Onglet>('aujourdhui');
  const [pile, setPile] = useState<Vue[]>([]);
  useSignalRepos();
  useCalerPage();

  const nav = useMemo<Navigation>(
    () => ({
      ouvrir: (v) => setPile((p) => [...p, v]),
      remplacer: (v) => setPile((p) => [...p.slice(0, -1), v]),
      fermer: () => setPile((p) => p.slice(0, -1)),
      accueil: () => {
        setPile([]);
        setOnglet('aujourdhui');
      },
      onglet: (o) => {
        setPile([]);
        setOnglet(o);
      },
    }),
    [],
  );

  const haut = pile.at(-1);
  useEffect(() => void remonter(), [haut, onglet]);

  return (
    <NavContexte.Provider value={nav}>
      <div class="app">
        {haut ? (
          rendre(haut)
        ) : (
          <>
            <main>
              {onglet === 'aujourdhui' && <Aujourdhui />}
              {onglet === 'programme' && <Programme />}
              {onglet === 'progression' && <Progression />}
              {onglet === 'reglages' && <Reglages />}
            </main>
            <Dock actif={onglet} onChange={setOnglet} />
          </>
        )}
      </div>
    </NavContexte.Provider>
  );
}
