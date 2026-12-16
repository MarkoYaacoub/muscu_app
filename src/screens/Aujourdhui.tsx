export function Aujourdhui({ versTests }: { versTests: () => void }) {
  const jour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' });
  return (
    <section>
      <div class="pad">
        <div class="kicker">{jour}</div>
        <h1 class="titre">Muscu</h1>
      </div>
      <div class="carte sombre">
        <div class="kicker light">Jalon 0 · squelette</div>
        <h2>L’app est installée</h2>
        <p>
          La séance du jour arrive au jalon 1. Pour l’instant, la page de tests vérifie sur ton iPhone l’écran
          allumé, le chrono, l’alerte et le stockage.
        </p>
        <button type="button" class="btn lime" onClick={versTests}>
          Ouvrir les tests iPhone
        </button>
      </div>
    </section>
  );
}
