// Dove vive il registro.
//
// Dentro Claude i dati stanno nell'archivio privato della persona che guarda la pagina
// (nessun altro li legge, nemmeno chi condivide la pagina). Fuori da Claude restano nel browser.
// In nessun caso finiscono nel codice: il repository non contiene dati di nessuno.

const ELENCHI = ['fatture', 'versamenti', 'ricorrenti', 'conti'];
const RACCOLTE = [...ELENCHI, 'profili', 'movimenti', 'varie'];
const CHIAVE_BROWSER = 'fiscoooo.registro.v1';

export function registroVuoto() {
  return { profili: {}, fatture: [], versamenti: [], ricorrenti: [], conti: [], movimenti: [], impostazioni: {} };
}

/** Un registro letto da un file: tiene solo ciò che si conosce, nella forma attesa. */
export function registroDaTesto(testo) {
  const letto = JSON.parse(testo);
  const dati = letto && letto.registro ? letto.registro : letto;
  if (!dati || typeof dati !== 'object' || Array.isArray(dati)) throw new Error('Il file non contiene un registro.');
  const r = registroVuoto();
  for (const nome of [...ELENCHI, 'movimenti']) {
    if (Array.isArray(dati[nome])) r[nome] = dati[nome].filter((x) => x && typeof x === 'object' && x.id).map((x) => ({ ...x, id: String(x.id) }));
  }
  if (dati.profili && typeof dati.profili === 'object') {
    for (const [anno, p] of Object.entries(dati.profili)) if (/^\d{4}$/.test(anno) && p && typeof p === 'object') r.profili[anno] = p;
  }
  if (dati.impostazioni && typeof dati.impostazioni === 'object') r.impostazioni = dati.impostazioni;
  return r;
}

export function registroInTesto(registro) {
  return JSON.stringify({ app: 'FISCOOOO', versione: 1, registro }, null, 2);
}

function pulito(oggetto) {
  return JSON.parse(JSON.stringify(oggetto));
}

function meseDi(movimento) {
  return movimento.data.slice(0, 7);
}

function entro(promessa, ms) {
  return Promise.race([promessa, new Promise((fatto) => { setTimeout(() => fatto(null), ms); })]);
}

function pausa(ms) {
  return new Promise((fatto) => { setTimeout(fatto, ms); });
}

function spiega(errore) {
  const codice = errore && errore.code;
  if (codice === 'quota_exceeded') return "L'archivio è pieno: per scrivere ancora bisogna cancellare qualcosa.";
  if (codice === 'revoked' || codice === 'not_granted') return "L'archivio non è più raggiungibile da questa pagina. Ricaricala.";
  if (codice === 'invalid_argument') return "L'archivio ha rifiutato la scrittura.";
  return "Non sono riuscito a scrivere nell'archivio. Riprova tra poco.";
}

/** Le operazioni sul registro, uguali ovunque stiano i dati. `scrivi` porta un cambiamento nel deposito. */
function archivioSu(registro, stato, scrivi, alCambio) {
  const applica = async (cambi) => {
    alCambio();
    try {
      await Promise.all(cambi.map(scrivi));
    } catch (errore) {
      stato.errore = spiega(errore);
      alCambio();
      throw errore;
    }
  };
  const archivio = {
    registro,
    stato,
    salva(nome, elemento) {
      const i = registro[nome].findIndex((x) => x.id === elemento.id);
      registro[nome] = i >= 0 ? registro[nome].map((x) => (x.id === elemento.id ? elemento : x)) : [...registro[nome], elemento];
      return applica([{ tipo: 'elenco', nome, id: elemento.id }]);
    },
    elimina(nome, id) {
      registro[nome] = registro[nome].filter((x) => x.id !== id);
      return applica([{ tipo: 'elenco', nome, id }]);
    },
    salvaMovimenti(righe) {
      const mesi = new Set(righe.map(meseDi));
      const nuovi = new Map(righe.map((m) => [m.id, m]));
      for (const m of registro.movimenti) if (nuovi.has(m.id)) mesi.add(meseDi(m));
      registro.movimenti = [...registro.movimenti.filter((m) => !nuovi.has(m.id)), ...righe];
      return applica([...mesi].map((mese) => ({ tipo: 'mese', mese })));
    },
    eliminaMovimenti(ids) {
      const via = new Set(ids);
      const mesi = new Set(registro.movimenti.filter((m) => via.has(m.id)).map(meseDi));
      registro.movimenti = registro.movimenti.filter((m) => !via.has(m.id));
      return applica([...mesi].map((mese) => ({ tipo: 'mese', mese })));
    },
    salvaProfilo(anno, profilo) {
      registro.profili = { ...registro.profili, [anno]: profilo };
      return applica([{ tipo: 'profilo', anno: String(anno) }]);
    },
    eliminaProfilo(anno) {
      const { [anno]: tolto, ...resto } = registro.profili;
      registro.profili = resto;
      return applica([{ tipo: 'profilo', anno: String(anno) }]);
    },
    salvaImpostazioni(impostazioni) {
      registro.impostazioni = impostazioni;
      return applica([{ tipo: 'impostazioni' }]);
    },
    /** Tutti i cambiamenti necessari a scrivere per intero il registro dato. */
    cambiDi(r) {
      return [
        ...ELENCHI.flatMap((nome) => r[nome].map((x) => ({ tipo: 'elenco', nome, id: x.id }))),
        ...[...new Set(r.movimenti.map(meseDi))].map((mese) => ({ tipo: 'mese', mese })),
        ...Object.keys(r.profili).map((anno) => ({ tipo: 'profilo', anno })),
        { tipo: 'impostazioni' },
      ];
    },
    /** Sostituisce l'intero registro: prima toglie ciò che c'è, poi scrive il nuovo, un po' alla volta. */
    async sostituisci(nuovo, progresso = () => {}) {
      const vecchi = archivio.cambiDi(registro);
      Object.assign(registro, registroVuoto(), pulito(nuovo));
      const nuovi = archivio.cambiDi(registro);
      const chiave = (c) => `${c.tipo}|${c.nome || ''}|${c.id || c.mese || c.anno || ''}`;
      const tutti = [...new Map([...vecchi, ...nuovi].map((c) => [chiave(c), c])).values()];
      alCambio();
      let fatti = 0;
      try {
        for (let i = 0; i < tutti.length; i += 4) {
          await Promise.all(tutti.slice(i, i + 4).map(scrivi));
          fatti = Math.min(tutti.length, i + 4);
          progresso(fatti, tutti.length);
        }
      } catch (errore) {
        stato.errore = spiega(errore);
        alCambio();
        throw errore;
      }
      alCambio();
    },
  };
  return archivio;
}

/** Archivio nel browser: tutto il registro in una sola voce della memoria locale. */
function archivioBrowser(alCambio, motivo) {
  let registro = registroVuoto();
  let leggibile = true;
  try {
    const salvato = globalThis.localStorage.getItem(CHIAVE_BROWSER);
    if (salvato) registro = registroDaTesto(salvato);
  } catch (errore) {
    leggibile = false;
  }
  const stato = { tipo: 'browser', motivo, pronto: true, confermato: true, errore: leggibile ? null : 'Questo browser non lascia salvare: i dati durano finché la pagina resta aperta.' };
  const scrivi = async () => {
    try {
      globalThis.localStorage.setItem(CHIAVE_BROWSER, registroInTesto(registro));
    } catch (errore) {
      stato.errore = 'Questo browser non lascia salvare: i dati durano finché la pagina resta aperta.';
    }
  };
  return archivioSu(registro, stato, scrivi, alCambio);
}

/** Archivio privato dentro Claude: un documento per voce, così due dispositivi non si pestano i piedi. */
function archivioPrivato(db, uid, alCambio) {
  const registro = registroVuoto();
  const stato = { tipo: 'privato', pronto: false, confermato: false, errore: null };
  const radice = db.doc(`data/users/${uid}/registro`);
  const raccolta = (nome) => radice.collection(nome);
  const code = new Map();

  const conRitento = async (azione) => {
    try {
      return await azione();
    } catch (errore) {
      if (errore && (errore.code === 'unavailable' || errore.code === 'resource_exhausted')) {
        await pausa(errore.code === 'unavailable' ? 600 + Math.random() * 600 : 2200);
        return azione();
      }
      throw errore;
    }
  };
  // Una scrittura alla volta per documento.
  const inCoda = (ref, azione) => {
    const poi = (code.get(ref.path) || Promise.resolve()).catch(() => {}).then(() => conRitento(azione));
    code.set(ref.path, poi);
    return poi;
  };
  const metti = (ref, dati) => inCoda(ref, () => (dati ? ref.set(pulito(dati)) : ref.delete()));

  const scrivi = (c) => {
    if (c.tipo === 'elenco') {
      const { id, ...corpo } = registro[c.nome].find((x) => x.id === c.id) || {};
      return metti(raccolta(c.nome).doc(c.id), id ? corpo : null);
    }
    if (c.tipo === 'mese') {
      const righe = registro.movimenti.filter((m) => meseDi(m) === c.mese);
      return metti(raccolta('movimenti').doc(c.mese), righe.length ? { righe } : null);
    }
    if (c.tipo === 'profilo') return metti(raccolta('profili').doc(c.anno), registro.profili[c.anno] || null);
    return metti(raccolta('varie').doc('impostazioni'), registro.impostazioni || {});
  };

  const lettori = {
    profili: (docs) => { registro.profili = Object.fromEntries(docs.map((d) => [d.id, d.data()])); },
    movimenti: (docs) => { registro.movimenti = docs.flatMap((d) => (d.data().righe || []).map((m) => ({ ...m }))); },
    varie: (docs) => { registro.impostazioni = { ...(docs.find((d) => d.id === 'impostazioni')?.data() || {}) }; },
  };
  for (const nome of ELENCHI) lettori[nome] = (docs) => { registro[nome] = docs.map((d) => ({ ...d.data(), id: d.id })); };

  const viste = new Set();
  const confermate = new Set();
  const orologio = setTimeout(() => {
    if (!stato.confermato) { stato.lento = true; stato.pronto = true; alCambio(); }
  }, 10000);
  for (const nome of RACCOLTE) {
    raccolta(nome).onSnapshot((istantanea) => {
      lettori[nome](istantanea.docs);
      viste.add(nome);
      if (!istantanea.metadata.fromCache) confermate.add(nome);
      stato.pronto = stato.pronto || viste.size === RACCOLTE.length;
      if (confermate.size === RACCOLTE.length && !stato.confermato) {
        stato.confermato = true;
        stato.lento = false;
        clearTimeout(orologio);
      }
      alCambio();
    }, (errore) => {
      clearTimeout(orologio);
      stato.pronto = true;
      stato.errore = spiega(errore);
      alCambio();
    });
  }
  return archivioSu(registro, stato, scrivi, alCambio);
}

/** Archivio che non salva niente: serve per i dati d'esempio. */
export function archivioEffimero(registro, alCambio) {
  const stato = { tipo: 'esempio', pronto: true, confermato: true, errore: null };
  return archivioSu({ ...registroVuoto(), ...pulito(registro) }, stato, async () => {}, alCambio);
}

/**
 * Apre l'archivio giusto per il posto in cui gira la pagina.
 * @param {() => void} alCambio chiamata ogni volta che il registro o lo stato dell'archivio cambiano
 */
export async function apriArchivio(alCambio) {
  const claude = globalThis.claude;
  if (!claude || typeof claude.use !== 'function') return archivioBrowser(alCambio, 'fuori');
  try {
    const pezzi = await entro(Promise.all([claude.use('db'), claude.use('user')]), 15000);
    const [db, utente] = pezzi || [];
    const uid = db && utente ? await utente.id() : null;
    if (db && uid) return archivioPrivato(db, uid, alCambio);
  } catch (errore) {
    // si ripiega sul browser, dicendolo
  }
  return archivioBrowser(alCambio, 'irraggiungibile');
}
