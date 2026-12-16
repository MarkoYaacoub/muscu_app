import { ajusterRepos, arreterRepos, useRepos } from '../repos';
import { formater } from '../timer';

/** Chrono de repos (US11, US13, US14), sur une ligne : la saisie de la série reste visible. */
export function CarteRepos() {
  const { repos, restant, termine, progression } = useRepos();
  if (!repos) return null;
  return (
    <div class={`carte sombre repos ${termine ? 'alerte' : ''}`} role="timer" aria-live={termine ? 'assertive' : 'off'}>
      <div class="repos-ligne">
        <div class="repos-temps">
          <span class="kicker light">{repos.type === 'cardio' ? (termine ? 'Cardio terminé' : 'Cardio') : termine ? 'Repos terminé' : 'Repos'}</span>
          <strong class={termine ? 'fini' : ''}>{termine ? 'GO' : formater(restant)}</strong>
        </div>
        {!termine && <button type="button" class="mini" onClick={() => ajusterRepos(repos.type === 'cardio' ? -60 : -15)}>{repos.type === 'cardio' ? '−1′' : '−15'}</button>}
        {!termine && <button type="button" class="mini" onClick={() => ajusterRepos(repos.type === 'cardio' ? 60 : 15)}>{repos.type === 'cardio' ? '+1′' : '+15'}</button>}
        <button type="button" class="mini plein" onClick={arreterRepos}>{termine ? 'OK' : 'Passer'}</button>
      </div>
      <div class="jauge" aria-hidden="true"><span style={{ width: `${progression * 100}%` }} /></div>
    </div>
  );
}

/** Rappel compact du chrono, sur la liste de la séance et l'accueil. */
export function PastilleRepos({ onClick }: { onClick?: () => void }) {
  const { repos, restant, termine } = useRepos();
  if (!repos) return null;
  return (
    <button type="button" class={`pastille ${termine ? 'alerte' : ''}`} onClick={onClick ?? arreterRepos}>
      <span class="kicker">{repos.type === 'cardio' ? 'Cardio' : termine ? 'Repos terminé' : 'Repos'}</span>
      <strong>{termine ? 'GO' : formater(restant)}</strong>
    </button>
  );
}
