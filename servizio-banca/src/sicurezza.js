// Parola d'ordine, sessione della pagina e cifratura della chiave della banca.

const testo = new TextEncoder();
const DURATA = 12 * 3600;
export const LUNGHEZZA_MINIMA = 14;

const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const daB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function deriva(env, uso, algoritmo, usi) {
  const base = await crypto.subtle.importKey('raw', testo.encode(env.PAROLA), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: testo.encode('fiscoooo-banca'), info: testo.encode(uso) }, base, algoritmo, false, usi);
}
const chiaveFirma = (env) => deriva(env, 'sessione', { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign', 'verify']);
const chiaveCifra = (env) => deriva(env, 'chiave-banca', { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']);

export function parolaValida(env) {
  return typeof env.PAROLA === 'string' && env.PAROLA.length >= LUNGHEZZA_MINIMA;
}

/** Confronto a tempo costante, con un freno: dopo dieci errori si aspetta un quarto d'ora. */
export async function controllaParola(env, scritta) {
  const tentativi = (await env.BANCA.get('tentativi', 'json')) || 0;
  if (tentativi >= 10) return 'fermo';
  const firma = await chiaveFirma(env);
  const giusta = await crypto.subtle.sign('HMAC', firma, testo.encode(env.PAROLA));
  if (await crypto.subtle.verify('HMAC', firma, giusta, testo.encode(String(scritta)))) return 'giusta';
  await env.BANCA.put('tentativi', JSON.stringify(tentativi + 1), { expirationTtl: 900 });
  return 'sbagliata';
}

export async function biscotto(env) {
  const fine = String(Math.floor(Date.now() / 1000) + DURATA);
  const firma = b64(await crypto.subtle.sign('HMAC', await chiaveFirma(env), testo.encode(fine)));
  return `__Host-banca=${fine}.${firma}; Path=/; Max-Age=${DURATA}; HttpOnly; Secure; SameSite=Lax`;
}

export async function eEntrato(richiesta, env) {
  const trovato = (richiesta.headers.get('Cookie') || '').match(/(?:^|;\s*)__Host-banca=(\d+)\.([\w-]+)/);
  if (!trovato || Number(trovato[1]) * 1000 < Date.now()) return false;
  try {
    return await crypto.subtle.verify('HMAC', await chiaveFirma(env), daB64(trovato[2]), testo.encode(trovato[1]));
  } catch (errore) {
    return false;
  }
}

export async function cifra(env, chiaro) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const dati = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chiaveCifra(env), testo.encode(chiaro));
  return { iv: b64(iv), dati: b64(dati) };
}

export async function decifra(env, { iv, dati }) {
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: daB64(iv) }, await chiaveCifra(env), daB64(dati)));
}

export { b64, daB64 };
