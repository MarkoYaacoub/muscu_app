// Pas de zoom : l'app se comporte comme une app native, pas comme un site web.
// iOS ignore parfois « user-scalable=no » : on bloque aussi les gestes de pincement.
export function bloquerZoom() {
  const empecher = (e: Event) => e.preventDefault();
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, empecher, { passive: false });
  }
  // Deux doigts ou plus : pincement, jamais un défilement.
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) e.preventDefault();
    },
    { passive: false },
  );
  // Le double tap est bloqué en CSS (touch-action), sans gêner les appuis rapides sur + et −.
}
