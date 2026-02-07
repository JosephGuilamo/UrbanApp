import { useEffect, useMemo, useState } from "react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Tooltip,
  Legend,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import "./App.css";
import { fetchArtists } from "./Api";
import { distinctAccounts, filterByAccount, fmtInt, fmtMoney } from "./Utils";

export default function Dashboard({ session, onLogout }) {
  const isAdmin = String(session?.role || "").toLowerCase() === "admin";

  const [from, setFrom] = useState("2026-02-01");
  const [to, setTo] = useState("2026-02-28");
  const [selectedAccount, setSelectedAccount] = useState("");
  const [selectedArtist, setSelectedArtist] = useState("");

  const [allRows, setAllRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");

    try {
      const rows = await fetchArtists({
        token: session.token,
        from,
        to,
        artist: selectedArtist || undefined,
        user: isAdmin ? selectedAccount || undefined : undefined,
      });

      setAllRows(rows);

      if (isAdmin) {
        const accounts = distinctAccounts(rows);
        if (selectedAccount && !accounts.includes(selectedAccount)) {
          setSelectedAccount("");
        }
      }
    } catch (e) {
      setAllRows([]);
      setError(e?.message ?? "Error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!isAdmin && selectedAccount) setSelectedAccount("");
  }, [isAdmin]);

  const accounts = useMemo(() => distinctAccounts(allRows), [allRows]);

  const rows = useMemo(
    () => filterByAccount(allRows, selectedAccount),
    [allRows, selectedAccount]
  );

  const artistOptions = useMemo(() => {
    const set = new Set();
    for (const r of rows) {
      const a = (r?.ARTIST ?? r?.artist ?? "").toString().trim();
      if (a) set.add(a);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const metrics = useMemo(() => {
    let totalStreams = 0;
    let profitSum = 0;
    let profitCount = 0;

    const trackSet = new Set();

    for (const r of rows) {
      const pc = toNumber(r?.PLAY_COUNT ?? r?.play_count);
      totalStreams += pc;

      const p = toNumber(r?.GANANCIAS_ESTIMADAS ?? r?.ganancias_estimadas);
      if (Number.isFinite(p)) {
        profitSum += p;
        profitCount += 1;
      }

      const t = (r?.TRACK ?? r?.track ?? "").toString().trim();
      if (t) trackSet.add(t);
    }

    const avrProfit = profitCount ? profitSum / profitCount : 0;

    return {
      totalStreams,
      avrProfit,
      tracks: trackSet.size,
    };
  }, [rows]);

  const byStore = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      const k = (r?.STORE ?? r?.store ?? "Unknown").toString().trim() || "Unknown";
      const v = toNumber(r?.PLAY_COUNT ?? r?.play_count);
      map.set(k, (map.get(k) ?? 0) + v);
    }
    return toSeries(map, 12);
  }, [rows]);

  const byCountry = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      const k = (r?.COUNTRY_STORE ?? r?.country_store ?? "Unknown")
        .toString()
        .trim() || "Unknown";
      const v = toNumber(r?.PLAY_COUNT ?? r?.play_count);
      map.set(k, (map.get(k) ?? 0) + v);
    }
    return toSeries(map, 12);
  }, [rows]);

  const byArtist = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      const k = (r?.ARTIST ?? r?.artist ?? "Unknown").toString().trim() || "Unknown";
      const v = toNumber(r?.PLAY_COUNT ?? r?.play_count);
      map.set(k, (map.get(k) ?? 0) + v);
    }
    return toSeries(map, 12);
  }, [rows]);

  const MAX_TABLE_ROWS = 12;

  const tableRows = useMemo(() => {
    const map = new Map();
    for (const r of rows) {
      const a = (r?.ARTIST ?? r?.artist ?? "").toString().trim() || "Unknown";
      const t = (r?.TRACK ?? r?.track ?? "").toString().trim() || "Unknown";
      const key = `${a}|||${t}`;
      map.set(key, (map.get(key) ?? 0) + toNumber(r?.PLAY_COUNT ?? r?.play_count));
    }

    const list = Array.from(map.entries()).map(([k, value]) => {
      const [artist, track] = k.split("|||");
      return { artist, track, value };
    });

    list.sort((x, y) => y.value - x.value);
    return list.slice(0, MAX_TABLE_ROWS);
  }, [rows]);

  const tableTotal = useMemo(() => {
    let total = 0;
    for (const r of rows) total += toNumber(r?.PLAY_COUNT ?? r?.play_count);
    return total;
  }, [rows]);

  return (
    <div className="appShell">
      <header className="topNav">
        <div className="topNavInner">
          <div className="brand">
            <div className="logo">🎧</div>
            <div>
              <div className="brandTitle">Music Analytics</div>
              <div className="brandSub">
                {session.username} • {session.role}
                {session.account ? ` • ${session.account}` : ""}
              </div>
            </div>
          </div>

          <nav className="menu">
            <button className="menuItem active">Overview</button>
            <button className="menuItem">Accounts</button>
            <button className="menuItem">Reports</button>
            <button className="menuItem">Settings</button>
          </nav>

          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <div className="rightPill">
              <span className="dot" />
              <span>Connected</span>
            </div>

            <button
              onClick={onLogout}
              className="menuItem"
              style={{ border: "1px solid var(--border)", background: "white" }}
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="page">
        <div className="dashboardContainer">
          <section className="dashHeader">
            <div>
              <div className="dashTitle">Resumen</div>
              <div className="dashSubtitle">
                {isAdmin
                  ? "Admin: puedes filtrar por cuenta."
                  : "User: solo ves los datos de tu cuenta."}
              </div>
            </div>

            <div className="filters">
              <div className="field">
                <label>Fecha (desde)</label>
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </div>

              <div className="field">
                <label>Fecha (hasta)</label>
                <input
                  type="date"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </div>

              <div className="field">
                <label>Artist</label>
                <select
                  value={selectedArtist}
                  onChange={(e) => setSelectedArtist(e.target.value)}
                >
                  <option value="">All</option>
                  {artistOptions.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              {isAdmin ? (
                <div className="field">
                  <label>Cuenta</label>
                  <select
                    value={selectedAccount}
                    onChange={(e) => setSelectedAccount(e.target.value)}
                  >
                    <option value="">Todas</option>
                    {accounts.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="field">
                  <label>Cuenta</label>
                  <input value={session.account || session.username} disabled />
                </div>
              )}

              <button className="primaryBtn" onClick={load} disabled={loading}>
                {loading ? "Cargando..." : "Filtrar"}
              </button>
            </div>
          </section>

          {error && <div className="errorBox">{error}</div>}

          <section className="kpiGrid">
            <KpiCard
              title="Total Streaming"
              value={fmtInt(metrics.totalStreams)}
              subtitle={`Filas: ${rows.length}`}
              tone="primary"
            />
            <KpiCard
              title="AVR Profit"
              value={fmtMoney(metrics.avrProfit)}
              subtitle="Promedio de ganancias"
              tone="success"
            />
            <KpiCard
              title="TRACKS"
              value={fmtInt(metrics.tracks)}
              subtitle="Tracks únicos"
              tone="neutral"
            />
          </section>

          <section className="chartGrid">
            <ChartCard title="STORE">
              <Donut data={byStore} />
            </ChartCard>

            <ChartCard title="Countries">
              <Bars data={byCountry} xKey="name" yKey="value" />
            </ChartCard>

            <ChartCard title="Streaming por Artist">
              <Bars data={byArtist} xKey="name" yKey="value" />
            </ChartCard>

            <ChartCard title="Detalle (Artist / Track)">
              <DetailsTable rows={tableRows} total={tableTotal} />
            </ChartCard>
          </section>

          <section className="dashFooter">
            <span className="muted">
              Mostrando {rows.length} filas • rango {from} → {to}
              {selectedArtist ? ` • artist: ${selectedArtist}` : ""}
              {isAdmin && selectedAccount ? ` • cuenta: ${selectedAccount}` : ""}
            </span>
          </section>
        </div>
      </main>
    </div>
  );
}

function KpiCard({ title, value, subtitle, tone }) {
  return (
    <div className={`kpiCard ${tone}`}>
      <div className="kpiTitle">{title}</div>
      <div className="kpiValue">{value}</div>
      <div className="kpiSub">{subtitle}</div>
    </div>
  );
}

function ChartCard({ title, children }) {
  return (
    <div className="card">
      <div className="cardTitle">{title}</div>
      <div className="cardBody">{children}</div>
    </div>
  );
}

function Donut({ data }) {
  const COLORS = ["var(--chart-1)"];

  if (!data?.length) {
    return (
      <div className="muted" style={{ padding: 18 }}>
        No hay datos.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={320}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius={85}
          outerRadius={120}
          paddingAngle={2}
          stroke="#ffffff"
          strokeWidth={2}
        >
          {data.map((_, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip formatter={(v) => fmtInt(v)} />
        <Legend verticalAlign="bottom" height={56} />
      </PieChart>
    </ResponsiveContainer>
  );
}

function Bars({ data, xKey, yKey }) {
  if (!data?.length) {
    return (
      <div className="muted" style={{ padding: 18 }}>
        No hay datos.
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={320}>
      <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 28 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--grid)" />
        <XAxis
          dataKey={xKey}
          interval={0}
          angle={-10}
          textAnchor="end"
          height={60}
          tick={{ fill: "var(--muted)", fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          tickFormatter={(v) => fmtInt(v)}
          tick={{ fill: "var(--muted)", fontSize: 12 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip formatter={(v) => fmtInt(v)} />
        <Bar dataKey={yKey} fill="var(--chart-1)" radius={[8, 8, 4, 4]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function DetailsTable({ rows, total }) {
  return (
    <div className="tableScroll">
      <table className="dataTable">
        <thead>
          <tr>
            <th style={thStyle}>ARTIST</th>
            <th style={thStyle}>TRACK</th>
            <th style={{ ...thStyle, textAlign: "right" }}>Play total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.artist}-${r.track}-${i}`}>
              <td style={tdStyle}>{r.artist}</td>
              <td style={tdStyle}>{r.track}</td>
              <td style={{ ...tdStyle, textAlign: "right" }}>{fmtInt(r.value)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td style={{ ...tdStyle, fontWeight: 700 }} colSpan={2}>
              Total
            </td>
            <td style={{ ...tdStyle, textAlign: "right", fontWeight: 700 }}>
              {fmtInt(total)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

const thStyle = {
  padding: "10px 10px",
  borderBottom: "1px solid var(--border)",
  textAlign: "left",
  whiteSpace: "nowrap",
};

const tdStyle = {
  padding: "10px 10px",
  borderBottom: "1px solid var(--border)",
  whiteSpace: "nowrap",
};

function toNumber(v) {
  if (v === null || v === undefined) return 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = Number(String(v).replaceAll(",", "").trim());
  return Number.isFinite(n) ? n : 0;
}

function toSeries(map, limit = 10) {
  const arr = Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  arr.sort((a, b) => b.value - a.value);
  return arr.slice(0, limit);
}
