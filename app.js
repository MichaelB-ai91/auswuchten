// Oberfläche der Web-App. Gerechnet wird ausschließlich in rechnen.js.
import {
  TROMMELGROESSEN, VARIANTEN, MIN_GEWICHT, MAX_GEWICHT,
  benoetigteAnzahl, berechne,
} from "./rechnen.js";

const SPEICHER = "messertrommel-sitzung-v1";
const $ = (id) => document.getElementById(id);

const leereSitzung = () => ({
  groesse: null,
  variante: "Voller Satz",
  gewichte: {},
  ergebnis: null,
  veraltet: false,
  aktuell: 1,
});

let sitzung = laden();
let wahl = { groesse: sitzung.groesse, variante: sitzung.variante };

function laden() {
  try {
    const s = JSON.parse(localStorage.getItem(SPEICHER));
    if (s && TROMMELGROESSEN.includes(s.groesse) && VARIANTEN[s.variante]) {
      return { ...leereSitzung(), ...s };
    }
  } catch { /* beschädigter oder gesperrter Speicher: neu beginnen */ }
  return leereSitzung();
}

function speichern() {
  try {
    localStorage.setItem(SPEICHER, JSON.stringify(sitzung));
  } catch { /* z. B. privater Modus: App läuft ohne Speichern weiter */ }
}

const anzahl = () => benoetigteAnzahl(sitzung.groesse, sitzung.variante);
const erfasst = () => Object.keys(sitzung.gewichte).length;
const zahl = (wert, stellen = 1) =>
  wert.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen });

function zeige(ansicht) {
  for (const name of ["start", "eingabe", "ergebnis"]) {
    $(`ansicht-${name}`).hidden = name !== ansicht;
  }
  $("kopf-info").textContent = ansicht === "start"
    ? "Auswuchtung"
    : `${sitzung.groesse} Messer · ${sitzung.variante}`;
  window.scrollTo(0, 0);
}

function frage(text) {
  const dialog = $("frage");
  $("frage-text").textContent = text;
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((fertig) => {
    dialog.addEventListener("close", () => fertig(dialog.returnValue === "ja"), { once: true });
  });
}

// ---- Start ----------------------------------------------------------------

function auswahlKnopf(text, gewaehlt, beiKlick) {
  const knopf = document.createElement("button");
  knopf.type = "button";
  knopf.textContent = text;
  knopf.classList.toggle("gewaehlt", gewaehlt);
  knopf.setAttribute("aria-pressed", gewaehlt);
  knopf.addEventListener("click", beiKlick);
  return knopf;
}

function zeichneStart() {
  $("groessen").replaceChildren(...TROMMELGROESSEN.map((g) =>
    auswahlKnopf(g, g === wahl.groesse, () => { wahl.groesse = g; zeichneStart(); })));
  $("varianten").replaceChildren(...Object.keys(VARIANTEN).map((v) =>
    auswahlKnopf(v, v === wahl.variante, () => { wahl.variante = v; zeichneStart(); })));
  $("bedarf").textContent = wahl.groesse
    ? `→ ${benoetigteAnzahl(wahl.groesse, wahl.variante)} Messer werden benötigt.`
    : "";
  $("start-weiter").disabled = !wahl.groesse;
}

$("start-weiter").addEventListener("click", async () => {
  const geaendert = wahl.groesse !== sitzung.groesse || wahl.variante !== sitzung.variante;
  if (geaendert) {
    if (erfasst() && !(await frage("Eine andere Trommel löscht alle erfassten Gewichte. Fortfahren?"))) return;
    sitzung = { ...leereSitzung(), ...wahl };
    speichern();
  }
  oeffneEingabe();
});

// ---- Gewichtseingabe ------------------------------------------------------

function oeffneEingabe() {
  zeige("eingabe");
  zeichneEingabe();
}

function zeichneEingabe() {
  const n = anzahl();
  const nr = sitzung.aktuell;
  const fertig = erfasst();

  $("fortschritt-balken").style.width = `${(fertig / n) * 100}%`;
  $("fortschritt-text").textContent = `${fertig} von ${n} Messern erfasst`;
  $("messer-titel").textContent = `Messer ${nr} von ${n}`;
  $("gewicht").value = sitzung.gewichte[nr] ?? "";
  $("fehler").textContent = "";
  $("zurueck").disabled = nr === 1;

  $("veraltet").hidden = !sitzung.veraltet;
  $("berechnen").disabled = fertig < n;
  $("berechnen").textContent = fertig < n ? `Noch ${n - fertig} Messer wiegen` : "Auswuchten berechnen";
  $("zum-ergebnis").hidden = !sitzung.ergebnis;

  zeichneStatistik();
  zeichneRaster(n, nr);
}

// Die Kacheln werden nur bei anderer Anzahl neu erzeugt: Ein Neuaufbau beim
// Verlassen des Eingabefelds würde sonst den gerade getippten Klick verschlucken.
function zeichneRaster(n, nr) {
  const raster = $("messer-raster");
  if (raster.children.length !== n) {
    raster.replaceChildren(...Array.from({ length: n }, (_, i) => {
      const knopf = document.createElement("button");
      knopf.type = "button";
      const kopf = document.createElement("small");
      kopf.textContent = `Nr. ${i + 1}`;
      knopf.append(kopf, document.createElement("span"));
      knopf.addEventListener("click", () => {
        if (!uebernehmen()) return;
        springe(i + 1);
        $("eingabe-form").scrollIntoView();
        $("gewicht").focus({ preventScroll: true });
      });
      return knopf;
    }));
  }
  [...raster.children].forEach((knopf, i) => {
    knopf.classList.toggle("aktuell", i + 1 === nr);
    knopf.lastChild.textContent = sitzung.gewichte[i + 1] ?? "–";
  });
}

function zeichneStatistik() {
  const liste = Object.entries(sitzung.gewichte).map(([nr, g]) => ({ nr, g }));
  const summe = liste.reduce((s, m) => s + m.g, 0);
  const leicht = liste.reduce((a, b) => (b.g < a.g ? b : a), liste[0]);
  const schwer = liste.reduce((a, b) => (b.g > a.g ? b : a), liste[0]);
  const werte = liste.length
    ? [
      ["Gesamtgewicht", `${zahl(summe, 0)} g`],
      ["Durchschnitt", `${zahl(summe / liste.length)} g`],
      ["Leichtestes Messer", `Nr. ${leicht.nr}: ${leicht.g} g`],
      ["Schwerstes Messer", `Nr. ${schwer.nr}: ${schwer.g} g`],
      ["Gewichtsdifferenz", `${schwer.g - leicht.g} g`],
    ]
    : [];
  $("statistik").replaceChildren(...werte.map(([name, wert]) => {
    const block = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = name;
    const dd = document.createElement("dd");
    dd.textContent = wert;
    block.append(dt, dd);
    return block;
  }));
}

/** Übernimmt das Eingabefeld. false = ungültig, Messer nicht verlassen. */
function uebernehmen() {
  const text = $("gewicht").value.trim();
  if (text === "") return true;
  const gewicht = Number(text);
  if (!/^\d+$/.test(text) || gewicht < MIN_GEWICHT || gewicht > MAX_GEWICHT) {
    $("fehler").textContent = `Bitte ein Gewicht von ${MIN_GEWICHT} bis ${MAX_GEWICHT} g eingeben.`;
    return false;
  }
  if (sitzung.gewichte[sitzung.aktuell] !== gewicht) {
    sitzung.gewichte[sitzung.aktuell] = gewicht;
    if (sitzung.ergebnis) sitzung.veraltet = true;
    speichern();
  }
  return true;
}

function springe(nr) {
  sitzung.aktuell = Math.min(Math.max(nr, 1), anzahl());
  speichern();
  zeichneEingabe();
}

$("gewicht").addEventListener("input", () => {
  $("gewicht").value = $("gewicht").value.replace(/\D/g, "");
});
// Knöpfe nehmen dem Feld nicht den Fokus, damit die Zahlentastatur offen bleibt.
for (const id of ["weiter", "zurueck"]) {
  $(id).addEventListener("pointerdown", (e) => e.preventDefault());
}
$("eingabe-form").addEventListener("submit", (e) => {
  e.preventDefault();
  if (uebernehmen()) springe(sitzung.aktuell + 1);
});
$("zurueck").addEventListener("click", () => {
  if (uebernehmen()) springe(sitzung.aktuell - 1);
});
// Auch ohne "Weiter" nichts verlieren (Tastatur schließen, App wechseln).
$("gewicht").addEventListener("change", () => {
  if (!uebernehmen()) return;
  // Erst nach dem laufenden Antippen neu zeichnen: Erscheint z. B. die
  // Warnzeile sofort, rutscht der angetippte Knopf unter dem Finger weg.
  const nr = sitzung.aktuell;
  setTimeout(() => {
    if (sitzung.aktuell === nr) zeichneEingabe();
  }, 300);
});

$("berechnen").addEventListener("click", async () => {
  if (!uebernehmen()) return;
  if (!(await frage("Soll die Auswuchtung jetzt berechnet werden?"))) return;
  const messer = Object.entries(sitzung.gewichte)
    .map(([nummer, gewicht]) => ({ nummer: Number(nummer), gewicht }))
    .sort((a, b) => a.nummer - b.nummer);
  sitzung.ergebnis = berechne(messer, sitzung.groesse, sitzung.variante);
  sitzung.veraltet = false;
  speichern();
  oeffneErgebnis();
});

$("zum-ergebnis").addEventListener("click", () => {
  if (uebernehmen()) oeffneErgebnis();
});
$("trommel-aendern").addEventListener("click", () => {
  if (!uebernehmen()) return;
  wahl = { groesse: sitzung.groesse, variante: sitzung.variante };
  zeichneStart();
  zeige("start");
});
$("zuruecksetzen").addEventListener("click", async () => {
  if (!(await frage("Möchten Sie wirklich alle eingegebenen Messergewichte löschen?"))) return;
  sitzung = { ...leereSitzung(), groesse: sitzung.groesse, variante: sitzung.variante };
  speichern();
  oeffneEingabe();
});

// ---- Ergebnis -------------------------------------------------------------

function element(name, text, klasse) {
  const e = document.createElement(name);
  if (text !== undefined) e.textContent = text;
  if (klasse) e.className = klasse;
  return e;
}

function oeffneErgebnis() {
  const { reihen, schlechteste } = sitzung.ergebnis;
  const worst = reihen[schlechteste - 1];
  $("veraltet-ergebnis").hidden = !sitzung.veraltet;
  $("gesamt").replaceChildren(
    element("strong", `Auswuchtqualität: ${worst.guete}`),
    element("div", `Schlechteste Reihe ${worst.reihe}: ≈ ${zahl(worst.fehlgewicht)} g fehlen (${zahl(worst.prozent, 2)} %)`),
  );

  $("reiter-einbau").replaceChildren(...reihen.map((r) => {
    const tabelle = element("table");
    const titel = element("caption", `Reihe ${r.reihe}`);
    titel.append(element("small",
      `≈ ${zahl(r.fehlgewicht)} g fehlen · ${zahl(r.prozent, 2)} % · ${r.guete} · ${zahl(r.unwuchtGmm)} g·mm`));
    const kopf = tabelle.createTHead().insertRow();
    for (const spalte of ["Position", "Messer-Nr.", "Gewicht"]) kopf.append(element("th", spalte));
    const rumpf = tabelle.createTBody();
    for (const p of r.plaetze) {
      const zeile = rumpf.insertRow();
      for (const wert of [p.position, p.nummer, `${p.gewicht} g`]) zeile.insertCell().textContent = wert;
    }
    tabelle.prepend(titel);
    return tabelle;
  }));

  const alle = reihen.flatMap((r) => r.plaetze.map((p) => p.gewicht));
  const min = Math.min(...alle);
  const spanne = Math.max(...alle) - min;
  const klasse = (g) => {
    const anteil = spanne ? (g - min) / spanne : 0.5;
    return anteil < 1 / 3 ? "leicht" : anteil < 2 / 3 ? "mittel" : "schwer";
  };
  const spalten = element("div", undefined, "spalten");
  for (const r of reihen) {
    const spalte = element("div", undefined, "spalte");
    const kopf = element("div", undefined, "spalten-kopf");
    kopf.append(
      element("b", `Reihe ${r.reihe}`),
      element("strong", `≈ ${zahl(r.fehlgewicht)} g fehlen`),
      element("div", `${zahl(r.prozent, 2)} %`),
      // Weiche Trennstellen (­): saubere Silbentrennung in der schmalen Spalte.
      element("div", `(${r.guete.replace("Nachbesserung", "Nach­besse­rung")})`),
    );
    spalte.append(kopf, ...r.plaetze.map((p) => element("div", p.gewicht, `messer ${klasse(p.gewicht)}`)));
    spalten.append(spalte);
  }
  $("reiter-grafik").replaceChildren(spalten, element("p", "Grün = leicht, Gelb = mittel, Rot = schwer", "leise"));

  waehleReiter("einbau");
  zeige("ergebnis");
}

function waehleReiter(name) {
  for (const knopf of document.querySelectorAll("[data-reiter]")) {
    const aktiv = knopf.dataset.reiter === name;
    knopf.classList.toggle("gewaehlt", aktiv);
    knopf.setAttribute("aria-pressed", aktiv);
    $(`reiter-${knopf.dataset.reiter}`).hidden = !aktiv;
  }
}
for (const knopf of document.querySelectorAll("[data-reiter]")) {
  knopf.addEventListener("click", () => waehleReiter(knopf.dataset.reiter));
}
$("zur-eingabe").addEventListener("click", oeffneEingabe);

// ---- Kontakt --------------------------------------------------------------

$("kontakt-knopf").addEventListener("click", () => $("kontakt").showModal());

// ---- Start der App --------------------------------------------------------

zeichneStart();
if (sitzung.groesse) oeffneEingabe();
else zeige("start");

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
