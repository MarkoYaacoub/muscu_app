import { useState } from 'preact/hooks';
import { Dock, type Onglet } from './components/Dock';
import { Aujourdhui } from './screens/Aujourdhui';
import { Bientot } from './screens/Bientot';
import { Reglages } from './screens/Reglages';
import { Seance } from './screens/Seance';

export function App() {
  const [onglet, setOnglet] = useState<Onglet>('aujourdhui');
  const [seanceOuverte, setSeanceOuverte] = useState<string | null>(null);

  if (seanceOuverte) {
    return (
      <div class="app">
        <Seance seanceId={seanceOuverte} onClose={() => setSeanceOuverte(null)} />
      </div>
    );
  }

  return (
    <div class="app">
      <main>
        {onglet === 'aujourdhui' && <Aujourdhui ouvrir={setSeanceOuverte} />}
        {onglet === 'programme' && <Bientot titre="Programme" jalon={5} />}
        {onglet === 'progression' && <Bientot titre="Progression" jalon={4} />}
        {onglet === 'reglages' && <Reglages />}
      </main>
      <Dock actif={onglet} onChange={setOnglet} />
    </div>
  );
}
