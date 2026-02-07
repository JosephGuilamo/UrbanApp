import { useState } from "react";
import { login } from "./Api";

export default function Auth({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setErr("");
    setLoading(true);

    try {
      const data = await login(username, password);
      onLogin(data);
    } catch (e2) {
      console.error(e2);
      setErr(e2.message ?? "Login error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.title}>Sign in</div>
        <div style={styles.sub}>Use your credentials to access the dashboard</div>

        <form onSubmit={handleSubmit} style={{ marginTop: 16 }}>
          <label style={styles.label}>Username</label>
          <input
            style={styles.input}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="tidaljunior-005"
            autoFocus
          />

          <label style={{ ...styles.label, marginTop: 12 }}>Password</label>
          <input
            style={styles.input}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••"
            type="password"
          />

          {err && <div style={styles.error}>{err}</div>}

          <button style={styles.btn} disabled={loading}>
            {loading ? "Signing in..." : "Login"}
          </button>
        </form>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    background: "#f3f6fb",
    padding: 16,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    background: "white",
    border: "1px solid #e6eaf2",
    borderRadius: 16,
    boxShadow: "0 12px 28px rgba(15,23,42,0.10)",
    padding: 18,
  },
  title: { fontSize: 22, fontWeight: 900, color: "#0f172a" },
  sub: { marginTop: 6, fontSize: 13, color: "#64748b" },
  label: { display: "block", fontSize: 12, color: "#64748b", fontWeight: 700 },
  input: {
    width: "100%",
    height: 42,
    marginTop: 6,
    padding: "0 12px",
    borderRadius: 12,
    border: "1px solid #e6eaf2",
    outline: "none",
    fontSize: 14,
  },
  btn: {
    marginTop: 16,
    width: "100%",
    height: 42,
    borderRadius: 12,
    border: "1px solid rgba(37,99,235,0.25)",
    background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
    color: "white",
    fontWeight: 900,
    cursor: "pointer",
  },
  error: {
    marginTop: 12,
    padding: "10px 12px",
    borderRadius: 12,
    background: "#fee2e2",
    border: "1px solid #fecaca",
    color: "#7f1d1d",
    fontSize: 13,
  },
};
