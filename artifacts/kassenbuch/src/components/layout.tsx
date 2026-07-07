import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LayoutDashboard, Receipt, BarChart3, Tags, BookOpenText, BookMarked, ClipboardList, BookText, CloudDownload, CreditCard, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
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
    <div className="flex min-h-screen w-full bg-background">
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
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Header */}
        <header className="h-14 border-b border-border bg-background flex items-center px-4 md:hidden shrink-0">
          <div className="flex items-center gap-2">
            <BookOpenText className="h-5 w-5 text-primary" />
            <h1 className="font-semibold text-lg">Kassenbuch</h1>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-4 md:p-8">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 border-t border-border bg-background flex items-center justify-around px-2 z-50">
        {navigation.map((item) => {
          const isActive = location === item.href;
          return (
            <Link key={item.name} href={item.href}>
              <div
                className={cn(
                  "flex flex-col items-center justify-center w-16 h-full gap-1 transition-colors",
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
