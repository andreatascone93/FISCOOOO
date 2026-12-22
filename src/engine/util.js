/** Arrotonda ai centesimi senza gli errori tipici dei decimali binari. */
export function euro(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function somma(lista, f = (x) => x) {
  return lista.reduce((t, x) => t + f(x), 0);
}

export function annoDi(dataIso) {
  return Number(dataIso.slice(0, 4));
}

export function meseDi(dataIso) {
  return Number(dataIso.slice(5, 7));
}

function iso(d) {
  return d.toISOString().slice(0, 10);
}

/** Data ISO da anno, mese (1-12) e giorno, limitando il giorno alla fine del mese. */
export function data(anno, mese, giorno) {
  const ultimo = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
  return iso(new Date(Date.UTC(anno, mese - 1, Math.min(giorno, ultimo))));
}

/** Se la scadenza cade di sabato o domenica slitta al lunedì. Le festività non sono considerate. */
export function primoFeriale(dataIso) {
  const d = new Date(`${dataIso}T00:00:00Z`);
  const g = d.getUTCDay();
  if (g === 6) d.setUTCDate(d.getUTCDate() + 2);
  if (g === 0) d.setUTCDate(d.getUTCDate() + 1);
  return iso(d);
}

export function giorniTra(da, a) {
  return Math.round((new Date(`${a}T00:00:00Z`) - new Date(`${da}T00:00:00Z`)) / 86400000);
}
