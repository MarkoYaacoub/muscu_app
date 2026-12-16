export function Bientot({ titre, jalon }: { titre: string; jalon: number }) {
  return (
    <section>
      <div class="pad">
        <div class="kicker">Bientôt</div>
        <h1 class="titre">{titre}</h1>
      </div>
      <div class="carte">
        <div class="kicker">À venir</div>
        <h2>Jalon {jalon}</h2>
        <p>Cet écran est livré au jalon {jalon} du développement.</p>
      </div>
    </section>
  );
}
