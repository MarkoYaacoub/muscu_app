import { render } from 'preact';
import { App } from './App';
import { demarrerPwa } from './pwa';
import { bloquerZoom } from './zoom';
import './styles.css';

demarrerPwa();
bloquerZoom();
render(<App />, document.getElementById('app')!);

// Écran de démarrage (dans index.html) : on le laisse au moins 0,7 s, puis il s'efface.
const splash = document.getElementById('splash');
if (splash) {
  const reste = Math.max(0, 700 - performance.now());
  setTimeout(() => {
    splash.classList.add('parti');
    setTimeout(() => splash.remove(), 400);
  }, reste);
}
