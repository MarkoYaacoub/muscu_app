import { render } from 'preact';
import { App } from './App';
import { demarrerPwa } from './pwa';
import './styles.css';

demarrerPwa();
render(<App />, document.getElementById('app')!);
