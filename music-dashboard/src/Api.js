const API_BASE = "http://localhost:5004";
export const ENDPOINT_ARTISTS = "/api/artists";

export async function login(username, password) {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Login failed (${res.status}): ${text}`);
  }

  return await res.json();
}

export async function fetchArtists({ token, from, to, artist, user } = {}) {
  const qs = new URLSearchParams();
  if (from) qs.set("from", from);
  if (to) qs.set("to", to);
  if (artist) qs.set("artist", artist);
  if (user) qs.set("user", user);

  const url = `${API_BASE}${ENDPOINT_ARTISTS}?${qs.toString()}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Artists failed (${res.status}): ${text}`);
  }

  return await res.json();
}
