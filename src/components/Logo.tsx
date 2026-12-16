// Logo 1more : la marque (+1 sur une barre chargée) et le nom, en tracés générés par scripts/logo.py.
import logo from '../data/logo.json';

/** La marque. Couleurs : `color` pour le 1 et la barre, `--logo-accent` pour le + et les disques. */
export function Marque({ taille = 48 }: { taille?: number }) {
  return <svg class="logo-marque" width={taille} height={taille} viewBox="0 0 100 100" aria-hidden="true" dangerouslySetInnerHTML={{ __html: logo.marque }} />;
}

/** Le nom « 1MORE », le 1 en couleur d'accent. */
export function Nom({ hauteur = 20 }: { hauteur?: number }) {
  const { largeur, hauteur: h, chemins } = logo.nom;
  return (
    <svg class="logo-nom" height={hauteur} width={(largeur / h) * hauteur} viewBox={`0 ${-h} ${largeur} ${h}`} role="img" aria-label="1more" dangerouslySetInnerHTML={{ __html: chemins }} />
  );
}
