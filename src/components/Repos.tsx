import { ajusterRepos, arreterRepos, useRepos } from '../repos';
import { formater } from '../timer';

/** Grande carte du chrono de repos (US11, US13, US14). */
export function CarteRepos() {
  const { repos, restant, termine, progression } = useRepos();
  if (!repos) return null;
  return (
    <div class={`carte sombre repos ${termine ? 'alerte' : ''}`} role="timer" aria-live={termine ? 'assertive' : 'off'}>
      <div class="entete">
        <div class="kicker light">{termine ? 'Repos terminé' : `Repos · ${repos.libelle}`}</div>
        <button type="button" class="lien" onClick={arreterRepos}>{termine ? 'OK' : 'Passer'}</button>
      </div>
      <div class={`chrono ${termine ? 'fini' : ''}`}>{termine ? 'GO' : formater(restant)}</div>
      <div class="jauge" aria-hidden="true"><span style={{ width: `${progression * 100}%` }} /></div>
      {!termine && (
        <div class="rang">
          <button type="button" class="btn fantome" onClick={() => ajusterRepos(-15)}>−15 s</button>
          <button type="button" class="btn fantome" onClick={() => ajusterRepos(15)}>+15 s</button>
        </div>
      )}
    </div>
  );
}

/** Rappel compact du chrono, sur la liste de la séance et l'accueil. */
export function PastilleRepos({ onClick }: { onClick?: () => void }) {
  const { repos, restant, termine } = useRepos();
  if (!repos) return null;
  return (
    <button type="button" class={`pastille ${termine ? 'alerte' : ''}`} onClick={onClick ?? arreterRepos}>
      <span class="kicker">{termine ? 'Repos terminé' : 'Repos'}</span>
      <strong>{termine ? 'GO' : formater(restant)}</strong>
    </button>
  );
}
