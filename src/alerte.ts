// Bip de fin de repos. Le signal principal est visuel : sur iOS il n'y a pas de vibration web,
// et le son Web Audio peut rester muet après un retour d'arrière-plan (bug signalé sur iOS 26).

let contexte: AudioContext | null = null;

/** À appeler dans un tap : iOS n'autorise le son qu'après une action de l'utilisateur. */
export function debloquerAudio(): string {
  const AC: typeof AudioContext | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return 'non_supporte';
  contexte ??= new AC();
  void contexte.resume();
  return contexte.state;
}

/** Joue un bip court ; renvoie l'état du contexte audio pour le rapport de test. */
export function bip(dureeMs = 220, frequence = 880): string {
  if (!contexte) return 'bloque';
  const oscillateur = contexte.createOscillator();
  const gain = contexte.createGain();
  gain.gain.value = 0.2;
  oscillateur.frequency.value = frequence;
  oscillateur.connect(gain).connect(contexte.destination);
  oscillateur.start();
  oscillateur.stop(contexte.currentTime + dureeMs / 1000);
  return contexte.state;
}
