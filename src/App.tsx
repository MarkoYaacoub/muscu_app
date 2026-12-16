import { useState } from 'preact/hooks';
import { Dock, type Onglet } from './components/Dock';
import { Apercu } from './screens/Apercu';
import { Aujourdhui } from './screens/Aujourdhui';
import { Bientot } from './screens/Bientot';
import { Reglages } from './screens/Reglages';
import { Seance } from './screens/Seance';

export function App() {
  const [onglet, setOnglet] = useState<Onglet>('aujourdhui');
  const [seanceOuverte, setSeanceOuverte] = useState<string | null>(null);
  const [apercu, setApercu] = useState<string | null>(null);

  if (seanceOuverte) {
    return (
      <div class="app">
        <Seance seanceId={seanceOuverte} onClose={() => setSeanceOuverte(null)} />
      </div>
    );
  }

  if (apercu) {
    return (
      <div class="app">
        <Apercu modeleId={apercu} onClose={() => setApercu(null)} onStart={(id) => { setApercu(null); setSeanceOuverte(id); }} />
      </div>
    );
  }

  return (
    <div class="app">
      <main>
        {onglet === 'aujourdhui' && <Aujourdhui ouvrir={setSeanceOuverte} apercu={setApercu} />}
        {onglet === 'programme' && <Bientot titre="Programme" jalon={5} />}
        {onglet === 'progression' && <Bientot titre="Progression" jalon={4} />}
        {onglet === 'reglages' && <Reglages />}
      </main>
      <Dock actif={onglet} onChange={setOnglet} />
    </div>
  );
}
