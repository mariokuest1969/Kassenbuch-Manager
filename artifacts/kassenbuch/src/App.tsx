import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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

const queryClient = new QueryClient();

function Router() {
  return (
    <Layout>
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

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
