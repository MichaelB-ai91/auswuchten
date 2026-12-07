// Auswuchtberechnung der Web-App: Übertragung von
// src/messertrommel/core/{angles,balancing}.py nach JavaScript.
// Erklärung des Verfahrens: siehe balancing.py. Wer dort Werte oder
// Verfahren ändert, muss diese Datei mit ändern (Test: web/test).

export const TROMMELGROESSEN = [40, 48, 56, 64];
export const REIHEN = 4;
// Je Reihe: 1 = jedes Loch bestückt, 2 = jedes zweite.
export const VARIANTEN = {
  "Halber Satz": [2, 2, 2, 2],
  "3/4 Satz": [1, 2, 2, 1],
  "Voller Satz": [1, 1, 1, 1],
};
export const RADIUS_MM = 335;
export const MIN_GEWICHT = 1;
export const MAX_GEWICHT = 2000;
const ITERATIONEN_JE_MESSER = 200;
const START_TEMPERATUR_FAKTOR = 1.0;
const END_TEMPERATUR_FAKTOR = 0.001;

export function positionenJeReihe(groesse, variante) {
  const voll = groesse / REIHEN;
  return VARIANTEN[variante].map((schritt) => {
    const positionen = [];
    for (let p = 1; p <= voll; p += schritt) positionen.push(p);
    return positionen;
  });
}

export function benoetigteAnzahl(groesse, variante) {
  return positionenJeReihe(groesse, variante).reduce((s, p) => s + p.length, 0);
}

function unwucht(anordnung, winkel) {
  let x = 0;
  let y = 0;
  for (let i = 0; i < anordnung.length; i++) {
    const rad = (winkel[i] * Math.PI) / 180;
    x += anordnung[i].gewicht * Math.cos(rad);
    y += anordnung[i].gewicht * Math.sin(rad);
  }
  return Math.hypot(x, y);
}

export function aufReihenVerteilen(messer, kapazitaeten) {
  const sortiert = [...messer].sort((a, b) => b.gewicht - a.gewicht);
  const reihen = kapazitaeten.map(() => []);
  const summen = kapazitaeten.map(() => 0);
  for (const m of sortiert) {
    let ziel = -1;
    for (let i = 0; i < reihen.length; i++) {
      if (reihen[i].length >= kapazitaeten[i]) continue;
      if (ziel < 0) { ziel = i; continue; }
      const a = reihen[i].length / kapazitaeten[i];
      const b = reihen[ziel].length / kapazitaeten[ziel];
      if (a < b || (a === b && summen[i] < summen[ziel])) ziel = i;
    }
    reihen[ziel].push(m);
    summen[ziel] += m.gewicht;
  }
  return reihen;
}

export function startloesung(messer) {
  const sortiert = [...messer].sort((a, b) => b.gewicht - a.gewicht);
  const folge = [];
  const teile = (lo, hi) => {
    if (lo > hi) return;
    const mitte = Math.floor((lo + hi) / 2);
    folge.push(mitte);
    teile(lo, mitte - 1);
    teile(mitte + 1, hi);
  };
  teile(0, messer.length - 1);
  const anordnung = new Array(messer.length);
  folge.forEach((position, i) => { anordnung[position] = sortiert[i]; });
  return anordnung;
}

function lokaleSuche(start, winkel, iterationen, tStart, tEnde, zufall) {
  const n = start.length;
  const aktuell = [...start];
  let energie = unwucht(aktuell, winkel);
  let beste = [...aktuell];
  let besteEnergie = energie;
  if (n < 2 || iterationen <= 0) return beste;

  const kuehlfaktor = Math.pow(tEnde / tStart, 1 / iterationen);
  let temperatur = tStart;
  for (let k = 0; k < iterationen; k++) {
    const i = Math.floor(zufall() * n);
    let j = Math.floor(zufall() * (n - 1));
    if (j >= i) j++;
    [aktuell[i], aktuell[j]] = [aktuell[j], aktuell[i]];
    const neu = unwucht(aktuell, winkel);
    const delta = neu - energie;
    if (delta <= 0 || zufall() < Math.exp(-delta / Math.max(temperatur, 1e-12))) {
      energie = neu;
      if (energie < besteEnergie) {
        besteEnergie = energie;
        beste = [...aktuell];
      }
    } else {
      [aktuell[i], aktuell[j]] = [aktuell[j], aktuell[i]];
    }
    temperatur *= kuehlfaktor;
  }
  return beste;
}

export function bewerte(prozent) {
  if (prozent <= 1) return "Sehr gut";
  if (prozent <= 3) return "Gut";
  if (prozent <= 6) return "Befriedigend";
  return "Nachbesserung empfohlen";
}

/**
 * messer: [{nummer, gewicht}], genau so viele wie die Bestückung braucht.
 * Rückgabe: {reihen: [{reihe, plaetze, unwuchtGmm, prozent, guete, fehlgewicht}],
 *            schlechteste}
 */
export function berechne(messer, groesse, variante, { zufall = Math.random, iterationen } = {}) {
  const positionen = positionenJeReihe(groesse, variante);
  const kapazitaeten = positionen.map((p) => p.length);
  const erwartet = kapazitaeten.reduce((s, k) => s + k, 0);
  if (messer.length !== erwartet) {
    throw new Error(`Es werden ${erwartet} Messer benötigt, erfasst sind ${messer.length}.`);
  }
  const lochAbstand = 360 / (groesse / REIHEN);

  const reihen = aufReihenVerteilen(messer, kapazitaeten).map((gruppe, index) => {
    const winkel = positionen[index].map((p) => (p - 1) * lochAbstand);
    const summe = gruppe.reduce((s, m) => s + m.gewicht, 0);
    const schnitt = summe / gruppe.length;
    const beste = lokaleSuche(
      startloesung(gruppe),
      winkel,
      iterationen ?? ITERATIONEN_JE_MESSER * gruppe.length,
      schnitt * START_TEMPERATUR_FAKTOR,
      schnitt * END_TEMPERATUR_FAKTOR,
      zufall,
    );
    const betrag = unwucht(beste, winkel);
    const prozent = (betrag / summe) * 100;
    return {
      reihe: index + 1,
      plaetze: beste.map((m, i) => ({
        position: positionen[index][i],
        nummer: m.nummer,
        gewicht: m.gewicht,
      })),
      unwuchtGmm: betrag * RADIUS_MM,
      prozent,
      guete: bewerte(prozent),
      // Gewicht am Montageradius, das die Restunwucht ausgleichen würde.
      fehlgewicht: betrag,
    };
  });

  const schlechteste = reihen.reduce((a, b) => (b.prozent > a.prozent ? b : a));
  return { reihen, schlechteste: schlechteste.reihe };
}
