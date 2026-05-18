function norm(s) {
  return String(s ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(query) {
  return norm(query)
    .split(" ")
    .map((t) => t.trim())
    .filter(Boolean);
}

function haystackFromFields(fields) {
  return norm(fields.filter(Boolean).join(" "));
}

function scoreMatch(hay, qTokens) {
  if (!qTokens.length) return 0;
  // must include all tokens (any position) – "any word" search
  for (const t of qTokens) {
    if (!hay.includes(t)) return -1;
  }

  // ranking: exact prefix > word-start > contains
  const first = qTokens[0];
  let score = 0;
  if (hay.startsWith(first)) score += 80;
  if (hay.includes(` ${first}`)) score += 40;

  // bonus: more tokens matched earlier
  for (const t of qTokens) {
    if (hay.startsWith(t)) score += 15;
    if (hay.includes(` ${t}`)) score += 8;
    score += Math.max(0, 12 - t.length);
  }
  return score;
}

/**
 * Filter + rank a list using token-based "includes" matching.
 * @template T
 * @param {T[]} items
 * @param {string} query
 * @param {(item:T)=>string[]} getFields
 * @param {{limit?:number}} [opts]
 * @returns {T[]}
 */
export function filterAndRank(items, query, getFields, opts = {}) {
  const qTokens = tokens(query);
  const limit = Number(opts.limit ?? 0) || 0;
  if (!qTokens.length) return limit ? items.slice(0, limit) : items;

  const scored = [];
  for (const it of items) {
    const hay = haystackFromFields(getFields(it));
    const sc = scoreMatch(hay, qTokens);
    if (sc >= 0) scored.push({ it, sc });
  }
  scored.sort((a, b) => b.sc - a.sc);
  const out = scored.map((x) => x.it);
  return limit ? out.slice(0, limit) : out;
}

