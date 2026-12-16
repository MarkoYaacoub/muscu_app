import { render } from 'preact';
import { App } from './App';
import { demarrerPwa } from './pwa';
import { bloquerZoom } from './zoom';
import './styles.css';

demarrerPwa();
bloquerZoom();
render(<App />, document.getElementById('app')!);
