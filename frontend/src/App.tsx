import { useState } from "react";
import AIAssistantWidget from "./components/AIAssistantWidget";
import IconRail, { type Tab } from "./components/IconRail";
import NotificationBell from "./components/NotificationBell";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import CommandCenterPage from "./pages/CommandCenterPage";
import DashboardPage from "./pages/DashboardPage";
import LoginPage from "./pages/LoginPage";

function Shell() {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<Tab>("map");

  if (!user) return <LoginPage />;

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 dark:bg-[#0a0e14] dark:text-slate-100">
      <IconRail tab={tab} onTabChange={setTab} />

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-shrink-0 items-center justify-between border-b border-slate-200 bg-white/80 px-4 py-2.5 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {tab === "map" ? "Command Center" : "Analytics Dashboard"}
          </div>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="flex items-center gap-2 border-l border-slate-200 pl-3 text-sm dark:border-slate-800">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {user.name.charAt(0)}
              </div>
              <div className="leading-tight">
                <div className="text-slate-700 dark:text-slate-200">{user.name}</div>
                <div className="text-[11px] uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  {user.role}
                </div>
              </div>
            </div>
            <button
              onClick={logout}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Log out
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1">
          {tab === "map" && <CommandCenterPage />}
          {tab === "dashboard" && <DashboardPage />}
        </div>
      </div>

      <AIAssistantWidget />
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
