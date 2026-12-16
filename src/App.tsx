import { useState } from 'preact/hooks';
import { Dock, type Onglet } from './components/Dock';
import { Aujourdhui } from './screens/Aujourdhui';
import { Bientot } from './screens/Bientot';
import { Reglages } from './screens/Reglages';

export function App() {
  const [onglet, setOnglet] = useState<Onglet>('aujourdhui');
  return (
    <div class="app">
      <main>
        {onglet === 'aujourdhui' && <Aujourdhui versTests={() => setOnglet('reglages')} />}
        {onglet === 'programme' && <Bientot titre="Programme" jalon={5} />}
        {onglet === 'progression' && <Bientot titre="Progression" jalon={4} />}
        {onglet === 'reglages' && <Reglages />}
      </main>
      <Dock actif={onglet} onChange={setOnglet} />
    </div>
  );
}
