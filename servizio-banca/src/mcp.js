// Il connettore che l'app interroga: un solo strumento, in sola lettura.

import { leggiStato } from './banca.js';

const STRUMENTO = {
  name: 'movimenti',
  title: 'Movimenti delle banche collegate',
  description: "I movimenti già letti dalle banche collegate a FISCOOOO. Non interroga la banca: restituisce l'ultima lettura.",
  inputSchema: { type: 'object', properties: { dal: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Solo i movimenti da questa data (AAAA-MM-GG).' } }, additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

export function rapporto(stato, origine, dal = '') {
  return {
    versione: 1,
    indirizzo: origine,
    conti: stato.collegamenti.flatMap((c) => c.conti.map((k) => ({
      id: k.chiave, banca: c.banca, nome: k.nome, valuta: k.valuta, scade: c.scade, aggiornato: k.ultimo || null, errore: k.errore || null,
      movimenti: (k.movimenti || []).filter((m) => m.data >= dal),
      attesa: k.attesa || [],
    }))),
  };
}

export const mcp = {
  async fetch(richiesta, env) {
    if (richiesta.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    const m = await richiesta.json().catch(() => null);
    const rispondi = (corpo) => Response.json({ jsonrpc: '2.0', id: m && m.id !== undefined ? m.id : null, ...corpo }, { headers: { 'Cache-Control': 'no-store' } });
    if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.method !== 'string') return rispondi({ error: { code: -32600, message: 'Richiesta non valida' } });
    if (m.id === undefined) return new Response(null, { status: 202 });
    if (m.method === 'initialize') {
      const chiesta = m.params && m.params.protocolVersion;
      const note = ['2025-03-26', '2025-06-18', '2025-11-25'];
      return rispondi({ result: { protocolVersion: note.includes(chiesta) ? chiesta : '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'FISCOOOO banca', version: '0.1.0' } } });
    }
    if (m.method === 'ping') return rispondi({ result: {} });
    if (m.method === 'tools/list') return rispondi({ result: { tools: [STRUMENTO] } });
    if (m.method === 'tools/call') {
      if (!m.params || m.params.name !== STRUMENTO.name) return rispondi({ error: { code: -32602, message: 'Strumento sconosciuto' } });
      const dal = m.params.arguments && m.params.arguments.dal;
      if (dal !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(dal)) return rispondi({ error: { code: -32602, message: 'dal: serve una data AAAA-MM-GG' } });
      const dati = rapporto(await leggiStato(env), new URL(richiesta.url).origin, dal);
      return rispondi({ result: { content: [{ type: 'text', text: JSON.stringify(dati) }], structuredContent: dati } });
    }
    return rispondi({ error: { code: -32601, message: 'Metodo sconosciuto' } });
  },
};
