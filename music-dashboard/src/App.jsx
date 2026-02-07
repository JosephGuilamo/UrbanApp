import { useState } from "react";
import Auth from "./Auth";
import Dashboard from "./Dashboard";

export default function App() {
  const [session, setSession] = useState(() => {
    const raw = localStorage.getItem("session");
    return raw ? JSON.parse(raw) : null;
  });

  function handleLogin(data) {
    localStorage.setItem("session", JSON.stringify(data));
    setSession(data);
  }

  function logout() {
    localStorage.removeItem("session");
    setSession(null);
  }

  if (!session?.token) {
    return <Auth onLogin={handleLogin} />;
  }

  return <Dashboard session={session} onLogout={logout} />;
}
