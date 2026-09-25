import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useGetAuthStatus, getGetAuthStatusQueryKey, useLogin, useLogout } from "@workspace/api-client-react";
import { BookOpenText, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { Layout } from "@/components/layout";

// Pages
import Dashboard from "@/pages/dashboard";
import Buchungen from "@/pages/buchungen";
import Statistik from "@/pages/statistik";
import Kategorien from "@/pages/kategorien";
import Buchungskonten from "@/pages/buchungskonten";
import Auswertung from "@/pages/auswertung";
import Buchungstexte from "@/pages/buchungstexte";
import DropboxImport from "@/pages/dropbox-import";
import SumupImport from "@/pages/sumup-import";
import Einstellungen from "@/pages/einstellungen";
import Login from "@/pages/login";

const queryClient = new QueryClient();

function Router({ onLogout, loggingOut }: { onLogout: () => void; loggingOut: boolean }) {
  return (
    <Layout onLogout={onLogout} loggingOut={loggingOut}>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/buchungen" component={Buchungen} />
        <Route path="/statistik" component={Statistik} />
        <Route path="/kategorien" component={Kategorien} />
        <Route path="/buchungskonten" component={Buchungskonten} />
        <Route path="/auswertung" component={Auswertung} />
        <Route path="/buchungstexte" component={Buchungstexte} />
        <Route path="/dropbox-import" component={DropboxImport} />
        <Route path="/sumup-import" component={SumupImport} />
        <Route path="/einstellungen" component={Einstellungen} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function AuthGate() {
  const [session, setSession] = useState<boolean | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const status = useGetAuthStatus({ query: { queryKey: getGetAuthStatusQueryKey(), enabled: session === null, retry: false, refetchOnWindowFocus: true } });
  const login = useLogin();
  const logout = useLogout();
  const authenticated = session === true || (session === null && status.data?.authenticated === true);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    const checkSession = async () => {
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}api/auth/status`, { cache: "no-store" });
        if (!response.ok) throw new Error("Sitzung nicht prüfbar");
        const result: { authenticated: boolean } = await response.json();
        if (!result.authenticated && active) {
          queryClient.clear();
          setSession(false);
        }
      } catch {
        if (active) {
          queryClient.clear();
          setSession(null);
        }
      }
    };
    const interval = window.setInterval(() => { void checkSession(); }, 60_000);
    const onFocus = () => { void checkSession(); };
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [authenticated]);

  const handleLogin = async (password: string) => {
    setLoginError(null);
    try {
      const result = await login.mutateAsync({ data: { password } });
      if (!result.authenticated) throw new Error("not-authenticated");
      queryClient.clear();
      setSession(true);
    } catch (error) {
      const statusCode = (error as { status?: number; response?: { status?: number } })?.response?.status
        ?? (error as { status?: number })?.status;
      setLoginError(statusCode === 401 ? "Das Passwort ist nicht richtig. Bitte versuchen Sie es erneut." : "Die Anmeldung ist gerade nicht möglich. Bitte versuchen Sie es erneut.");
    }
  };

  const handleLogout = async () => {
    setLogoutError(null);
    try {
      await logout.mutateAsync();
      setSession(false);
      queryClient.clear();
    } catch {
      setLogoutError("Abmelden fehlgeschlagen. Bitte versuchen Sie es erneut.");
    }
  };

  if (session === null && status.isPending) {
    return <div className="min-h-[100dvh] bg-background flex items-center justify-center p-6" role="status" aria-label="Sitzung wird geprüft">
      <div className="w-full max-w-sm space-y-6 animate-pulse">
        <div className="flex items-center gap-3 text-primary"><BookOpenText className="h-8 w-8" /><span className="text-xl font-semibold">Kassenbuch</span></div>
        <div className="h-7 w-2/3 rounded bg-muted" /><div className="h-12 rounded bg-muted" /><div className="h-12 rounded bg-muted/70" />
        <p className="text-sm text-muted-foreground">Sitzung wird geprüft…</p>
      </div>
    </div>;
  }
  if (session === null && status.isError) {
    return <div className="min-h-[100dvh] bg-background flex items-center justify-center p-6">
      <div role="alert" className="max-w-sm w-full rounded-2xl bg-card border border-border p-8 shadow-sm">
        <BookOpenText className="w-8 h-8 text-primary mb-8" />
        <h1 className="text-2xl font-semibold">Verbindung unterbrochen</h1>
        <p className="mt-3 mb-6 text-muted-foreground text-sm leading-relaxed">Ihre Sitzung konnte nicht überprüft werden. Es wurden keine privaten Daten geladen.</p>
        <Button data-testid="button-retry-session" onClick={() => status.refetch()} className="w-full h-11"><RotateCcw className="w-4 h-4 mr-2" /> Erneut versuchen</Button>
      </div>
    </div>;
  }
  if (session === false || (session === null && !status.data?.authenticated)) {
    return <Login onLogin={handleLogin} pending={login.isPending} error={loginError} />;
  }
  return <>
    {logoutError && <div role="alert" data-testid="status-logout-error" className="fixed top-3 right-3 z-[100] rounded-lg bg-card border border-destructive/40 p-4 text-sm shadow-lg">{logoutError}</div>}
    <Router onLogout={handleLogout} loggingOut={logout.isPending} />
  </>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthGate />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
