import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LayoutDashboard, Receipt, BarChart3, Tags, BookOpenText, BookMarked, ClipboardList, BookText, CloudDownload, CreditCard, Settings, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

interface LayoutProps {
  children: ReactNode;
  onLogout: () => void;
  loggingOut: boolean;
}

export function Layout({ children, onLogout, loggingOut }: LayoutProps) {
  const [location] = useLocation();

  const navigation = [
    { name: "Dashboard", href: "/", icon: LayoutDashboard },
    { name: "Buchungen", href: "/buchungen", icon: Receipt },
    { name: "Statistik", href: "/statistik", icon: BarChart3 },
    { name: "Kategorien", href: "/kategorien", icon: Tags },
    { name: "Buchungskonten", href: "/buchungskonten", icon: BookMarked },
    { name: "Auswertung", href: "/auswertung", icon: ClipboardList },
    { name: "Buchungstexte", href: "/buchungstexte", icon: BookText },
    { name: "Dropbox Import", href: "/dropbox-import", icon: CloudDownload },
    { name: "SumUp Import", href: "/sumup-import", icon: CreditCard },
    { name: "Einstellungen", href: "/einstellungen", icon: Settings },
  ];

  return (
    <div className="flex min-h-[100dvh] w-full bg-background">
      <aside className="w-64 border-r border-border bg-sidebar shrink-0 hidden md:flex flex-col">
        <div className="p-6 flex items-center gap-3">
          <div className="bg-primary/10 text-primary p-2 rounded-lg">
            <BookOpenText className="h-6 w-6" />
          </div>
          <h1 className="font-semibold text-xl tracking-tight text-sidebar-foreground">Kassenbuch</h1>
        </div>
        
        <nav className="flex-1 px-4 space-y-1">
          {navigation.map((item) => {
            const isActive = location === item.href;
            return (
              <Link key={item.name} href={item.href} className="block">
                <div
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-md transition-colors text-sm font-medium",
                    isActive
                      ? "bg-sidebar-primary text-sidebar-primary-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  )}
                >
                  <item.icon className={cn("h-4 w-4", isActive ? "text-sidebar-primary-foreground" : "text-sidebar-foreground/70")} />
                  {item.name}
                </div>
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-border">
          <button type="button" data-testid="button-logout-desktop" onClick={onLogout} disabled={loggingOut} className="w-full min-h-11 flex items-center gap-3 px-3 rounded-md text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">
            <LogOut className="h-4 w-4" aria-hidden="true" /> {loggingOut ? "Abmelden…" : "Abmelden"}
          </button>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Header */}
        <header className="h-14 border-b border-border bg-background flex items-center justify-between px-4 md:hidden shrink-0">
          <div className="flex items-center gap-2">
            <BookOpenText className="h-5 w-5 text-primary" />
            <h1 className="font-semibold text-lg">Kassenbuch</h1>
          </div>
          <button type="button" data-testid="button-logout-mobile" aria-label="Abmelden" title="Abmelden" onClick={onLogout} disabled={loggingOut} className="h-11 w-11 grid place-items-center rounded-md text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50">
            <LogOut className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-auto p-4 pb-24 md:p-8">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav aria-label="Hauptnavigation" className="md:hidden fixed bottom-0 left-0 right-0 h-[calc(4rem+env(safe-area-inset-bottom))] border-t border-border bg-background flex items-center gap-1 overflow-x-auto px-2 pb-[env(safe-area-inset-bottom)] z-50">
        {navigation.map((item) => {
          const isActive = location === item.href;
          return (
            <Link key={item.name} href={item.href} aria-current={isActive ? "page" : undefined} className="shrink-0">
              <div
                className={cn(
                  "flex flex-col items-center justify-center w-[76px] h-14 gap-1 rounded-md transition-colors",
                  isActive ? "text-primary" : "text-muted-foreground"
                )}
              >
                <item.icon className="h-5 w-5" />
                <span className="text-[10px] font-medium">{item.name}</span>
              </div>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
