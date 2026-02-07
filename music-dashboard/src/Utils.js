export function toNumber(x) {
  if (x === null || x === undefined) return 0;
  const n = Number(String(x).replace(/[$,]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export function distinctAccounts(rows) {
  const set = new Set();
  for (const r of rows) set.add(String(r.LAST_FM_ACCOUNT ?? "").trim());
  return Array.from(set).filter(Boolean).sort();
}

export function filterByAccount(rows, account) {
  if (!account) return rows;
  return rows.filter(r => String(r.LAST_FM_ACCOUNT ?? "").trim() === account);
}

export function buildDashboard(rows) {
  const totalStreams = rows.reduce((acc, r) => acc + toNumber(r.PLAY_COUNT), 0);

  const totalCpmSum = rows.reduce((acc, r) => acc + toNumber(r.CPM), 0);

  const estimatedEarnings = rows.reduce(
    (acc, r) => acc + toNumber(r.PLAY_COUNT) * toNumber(r.CPM),
    0
  );

  const byArtist = groupSum(rows, "ARTIST", r => toNumber(r.PLAY_COUNT));

  const byStore = groupSum(rows, "STORE", r => toNumber(r.PLAY_COUNT));

  return { totalStreams, totalCpmSum, estimatedEarnings, byArtist, byStore };
}

function groupSum(rows, key, valueFn) {
  const map = new Map();
  for (const r of rows) {
    const name = String(r[key] ?? "Unknown").trim() || "Unknown";
    const v = valueFn(r);
    map.set(name, (map.get(name) ?? 0) + v);
  }
  return Array.from(map.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);
}

export function fmtInt(n) {
  return Math.round(n).toLocaleString();
}

export function fmtMoney(n) {
  return n.toLocaleString(undefined, { style: "currency", currency: "USD" });
}
