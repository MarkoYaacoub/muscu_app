// Export Excel de fin de programme (US27, US29) : une ligne par série, un récap, une vue par semaine.
import type { Row, Sheet } from 'write-excel-file/browser';
import { db, type MuscuDB } from './db';
import { resumeBlocs, rirDeRpe, texteBloc } from './planning';
import { chargerProgramme, type ProgrammeCharge } from './repo';
import { e1rmSerie, parSeance, records } from './stats';
import type { Exercice, SeanceRealisee, SerieRealisee } from './types';

export interface DonneesExport {
  charge: ProgrammeCharge;
  seances: SeanceRealisee[];
  series: SerieRealisee[];
  exercices: Map<string, Exercice>;
}

const titre = (v: string) => ({ value: v, fontWeight: 'bold' as const, backgroundColor: '#ECE8DF' });
const nombre = (v: number | null | undefined, format = '0.##') => (v === null || v === undefined ? null : { value: Math.round(v * 100) / 100, type: Number, format });
const date = (iso: string) => ({ value: new Date(`${iso}T12:00:00`), type: Date, format: 'dd/mm/yyyy' });

/** « 85 × 8/8/7 · 80 × 10 » : les séries regroupées par charge, dans l'ordre. */
export function resumeSeries(series: SerieRealisee[]): string {
  const morceaux: { charge: number; reps: number[] }[] = [];
  for (const s of [...series].sort((a, b) => a.horodatage - b.horodatage)) {
    const dernier = morceaux.at(-1);
    if (dernier && dernier.charge === s.charge) dernier.reps.push(s.reps);
    else morceaux.push({ charge: s.charge, reps: [s.reps] });
  }
  return morceaux.map((m) => `${String(m.charge).replace('.', ',')} × ${m.reps.join('/')}`).join(' · ');
}

export function construireClasseur(d: DonneesExport): Sheet<Blob>[] {
  const { charge, exercices } = d;
  const nbSemaines = charge.programme.nbSemaines;
  const modeles = new Map([...charge.seances, ...charge.bonus].map((s) => [s.modele.id, s.modele.nom]));
  const nomSeance = (s: SeanceRealisee) => `${modeles.get(s.seanceModeleId) ?? ''}${s.bonus ? ' (bonus)' : ''}`;
  const seances = new Map(d.seances.map((s) => [s.id, s]));
  const nomEx = (id?: string) => (id ? (exercices.get(id)?.nom ?? id) : '');
  const series = d.series.filter((s) => seances.has(s.seanceRealiseeId)).sort((a, b) => a.horodatage - b.horodatage);
  const estCardio = (id: string) => exercices.get(id)?.muscleCible === 'Cardio';

  // 1. Une ligne par série.
  const lignesSeries: Row[] = [
    ['Date', 'Semaine', 'Séance', 'Exercice', 'Exercice prévu', 'Muscle', 'Série', 'Charge (kg)', 'Reps', 'RIR', '1RM estimé (kg)', 'Cardio (min)', 'Appareil', 'Effort cardio (/10)'].map(titre),
    ...series.map((s): Row => {
      const seance = seances.get(s.seanceRealiseeId)!;
      const cardio = estCardio(s.exerciceId);
      return [
        date(seance.date),
        nombre(seance.semaine, '0'),
        nomSeance(seance),
        nomEx(s.exerciceId),
        s.exercicePrevuId ? nomEx(s.exercicePrevuId) : '',
        exercices.get(s.exerciceId)?.muscleCible ?? '',
        nombre(s.numero, '0'),
        cardio ? null : nombre(s.charge),
        cardio ? null : nombre(s.reps, '0'),
        cardio ? null : nombre(rirDeRpe(s.rpe)),
        cardio ? null : nombre(e1rmSerie(s), '0.0'),
        cardio ? nombre(s.reps, '0') : null,
        s.appareil ?? null,
        cardio ? nombre(s.rpe) : null,
      ];
    }),
  ];

  // 2. Récap par exercice.
  const parEx = new Map<string, SerieRealisee[]>();
  for (const s of series) parEx.set(s.exerciceId, [...(parEx.get(s.exerciceId) ?? []), s]);
  const recap: Row[] = [
    ['Exercice', 'Muscle', 'Séances', 'Séries', 'Charge max (kg)', 'Reps à la charge max', 'Date charge max', 'Volume total (kg)', '1RM estimé début', '1RM estimé fin', 'Progression 1RM (%)', 'Cardio total (min)'].map(titre),
  ];
  for (const [id, liste] of [...parEx].sort((a, b) => nomEx(a[0]).localeCompare(nomEx(b[0])))) {
    const points = parSeance(liste, seances);
    const r = records(points);
    const debut = points[0]!.e1rmMax;
    const fin = points.at(-1)!.e1rmMax;
    if (estCardio(id)) {
      recap.push([nomEx(id), 'Cardio', nombre(points.length, '0'), nombre(liste.length, '0'), null, null, null, null, null, null, null, nombre(liste.reduce((t, s) => t + s.reps, 0), '0')]);
      continue;
    }
    recap.push([
      nomEx(id),
      exercices.get(id)?.muscleCible ?? '',
      nombre(points.length, '0'),
      nombre(liste.length, '0'),
      nombre(r.charge?.valeur),
      nombre(r.charge?.reps, '0'),
      r.charge ? date(r.charge.date) : null,
      nombre(liste.reduce((t, s) => t + s.charge * s.reps, 0), '0'),
      nombre(debut, '0.0'),
      nombre(fin, '0.0'),
      points.length > 1 && debut > 0 ? nombre((fin / debut - 1) * 100, '0.0') : null,
      null,
    ]);
  }

  // 3. Vue par semaine, comme le tableur du programme : « charge × reps/reps/reps ».
  const entete = ['Exercice', ...Array.from({ length: nbSemaines }, (_, i) => `S${i + 1}`)];
  const parSemaine: Row[] = [];
  const enBonus = (s: SerieRealisee) => !!seances.get(s.seanceRealiseeId)?.bonus;
  const blocs: { nom: string; modeleId?: string; lignes: ProgrammeCharge['seances'][number]['lignes'] }[] = charge.seances.map((s) => ({ nom: s.modele.nom, modeleId: s.modele.id, lignes: s.lignes }));
  if (series.some(enBonus)) blocs.push({ nom: 'Séances bonus', lignes: [] });
  for (const bloc of blocs) {
    parSemaine.push([titre(bloc.nom), ...entete.slice(1).map(() => null)]);
    parSemaine.push(entete.map(titre));
    const ids = new Set<string>();
    for (const l of bloc.lignes) ids.add(l.exercice.id), ids.add(l.exerciceBase.id);
    const faitsIci = series.filter((s) => (bloc.modeleId ? !enBonus(s) && seances.get(s.seanceRealiseeId)?.seanceModeleId === bloc.modeleId : enBonus(s)));
    for (const id of new Set([...ids, ...faitsIci.map((s) => s.exerciceId)])) {
      const desEx = faitsIci.filter((s) => s.exerciceId === id);
      if (desEx.length === 0 && !bloc.lignes.some((l) => l.exercice.id === id)) continue;
      parSemaine.push([
        nomEx(id),
        ...Array.from({ length: nbSemaines }, (_, i) => {
          const semaine = desEx.filter((s) => seances.get(s.seanceRealiseeId)?.semaine === i + 1);
          if (!semaine.length) return null;
          return estCardio(id) ? semaine.map((s) => `${s.reps} min${s.appareil ? ` ${s.appareil.toLowerCase()}` : ''}`).join(' · ') : resumeSeries(semaine);
        }),
      ]);
    }
    parSemaine.push([]);
  }

  // 4. Séances.
  const lignesSeances: Row[] = [
    ['Date', 'Semaine', 'Séance', 'Statut', 'Durée (min)', 'Séries', 'Volume (kg)'].map(titre),
    ...[...d.seances]
      .sort((a, b) => a.debutMs - b.debutMs)
      .map((s): Row => {
        const ser = series.filter((x) => x.seanceRealiseeId === s.id);
        return [
          date(s.date),
          nombre(s.semaine, '0'),
          nomSeance(s),
          s.statut === 'terminee' ? 'Terminée' : s.statut === 'sautee' ? 'Passée' : 'En cours',
          nombre(s.dureeSec ? s.dureeSec / 60 : null, '0'),
          nombre(ser.length, '0'),
          nombre(ser.reduce((t, x) => t + x.charge * x.reps, 0), '0'),
        ];
      }),
  ];

  // 5. Le programme lui-même.
  const nbBlocs = Math.max(1, ...charge.seances.flatMap((s) => s.lignes.map((l) => l.blocs.length)));
  const blocsEntete = resumeBlocs(charge.programme, nbSemaines).slice(0, nbBlocs).map((b, i) => `Bloc ${i + 1} (${b.semaines})`);
  while (blocsEntete.length < nbBlocs) blocsEntete.push(`Bloc ${blocsEntete.length + 1}`);
  const programme: Row[] = [['Séance', 'Exercice', ...blocsEntete, 'Repos', 'Consignes'].map(titre)];
  for (const bloc of charge.seances) {
    for (const l of bloc.lignes) {
      const b = (i: number) => texteBloc(l.blocs[Math.min(i, l.blocs.length - 1)]!, l);
      programme.push([bloc.modele.nom, l.exercice.nom, ...Array.from({ length: nbBlocs }, (_, i) => b(i)), l.reposLabel, l.consigne]);
    }
  }

  const largeurs = (...w: number[]) => w.map((width) => ({ width }));
  return [
    { sheet: 'Séries', data: lignesSeries, columns: largeurs(11, 8, 10, 34, 28, 12, 6, 11, 6, 6, 14, 12, 16, 16), stickyRowsCount: 1 },
    { sheet: 'Récap', data: recap, columns: largeurs(34, 12, 9, 8, 14, 10, 14, 15, 14, 13, 16, 16), stickyRowsCount: 1 },
    { sheet: 'Par semaine', data: parSemaine, columns: largeurs(34, ...Array.from({ length: nbSemaines }, () => 16)), stickyColumnsCount: 1 },
    { sheet: 'Séances', data: lignesSeances, columns: largeurs(11, 8, 12, 10, 11, 8, 12), stickyRowsCount: 1 },
    { sheet: 'Programme', data: programme, columns: largeurs(10, 34, ...Array.from({ length: nbBlocs }, () => 16), 10, 80) },
  ];
}

export async function donneesExport(programmeId?: string, base: MuscuDB = db): Promise<DonneesExport | undefined> {
  const charge = await chargerProgramme(base, programmeId);
  if (!charge) return undefined;
  const seances = (await base.seancesRealisees.toArray()).filter((s) => s.programmeId === charge.programme.id);
  const ids = new Set(seances.map((s) => s.id));
  const series = (await base.seriesRealisees.toArray()).filter((s) => ids.has(s.seanceRealiseeId));
  const exercices = new Map((await base.exercices.toArray()).map((e) => [e.id, e]));
  return { charge, seances, series, exercices };
}

export async function genererExcel(programmeId?: string): Promise<{ blob: Blob; nom: string } | undefined> {
  const d = await donneesExport(programmeId);
  if (!d) return undefined;
  let ecrire: typeof import('write-excel-file/browser').default;
  try {
    ecrire = (await import('write-excel-file/browser')).default;
  } catch {
    throw new Error('une nouvelle version de l’app vient de s’installer : ferme l’app, rouvre-la et relance l’export');
  }
  const blob = await ecrire(construireClasseur(d), { fontFamily: 'Arial', fontSize: 11 }).toBlob();
  const nom = `1more ${d.charge.programme.nom.replace(/[^\p{L}\p{N} ._-]/gu, '-')} ${new Date().toISOString().slice(0, 10)}.xlsx`;
  return { blob, nom };
}
