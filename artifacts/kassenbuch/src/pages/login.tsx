import { useState, type FormEvent } from "react";
import { BookOpenText, ArrowRight, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface LoginProps {
  onLogin: (password: string) => Promise<void>;
  pending: boolean;
  error: string | null;
}

export default function Login({ onLogin, pending, error }: LoginProps) {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password.trim() || pending) return;
    await onLogin(password);
    setPassword("");
  };

  return (
    <div className="min-h-[100dvh] bg-background text-foreground grid lg:grid-cols-[minmax(360px,46%)_1fr]">
      <section className="relative min-h-[36vh] lg:min-h-[100dvh] overflow-hidden bg-[#173b2d] text-[#f2eddb] flex flex-col justify-between p-7 sm:p-10 lg:p-14">
        <div className="absolute inset-0 opacity-30 pointer-events-none" style={{ backgroundImage: "radial-gradient(circle at 85% 25%, #7b9872 0, transparent 38%), linear-gradient(145deg, transparent 48%, #547c61 48%, #547c61 48.15%, transparent 48.15%)" }} />
        <div className="relative flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#e5e8d1]/15 border border-[#e5e8d1]/20 grid place-items-center"><BookOpenText className="w-5 h-5" /></div>
          <span className="text-lg font-semibold tracking-tight">Kassenbuch</span>
        </div>
        <div className="relative mt-16 lg:mt-0 max-w-lg">
          <div className="w-12 h-px bg-[#c8c89a] mb-7" />
          <p className="uppercase tracking-[0.22em] text-[11px] font-semibold text-[#c8d3b8] mb-5">Ihr privater Finanzraum</p>
          <h1 className="font-serif text-4xl sm:text-5xl lg:text-[clamp(3.5rem,5.5vw,6rem)] leading-[1.06] tracking-tight">Alles im Blick.<br /><em className="font-normal text-[#d1d9b9]">Nur für Sie.</em></h1>
          <p className="mt-7 text-[#d8e0ce]/80 max-w-sm text-sm sm:text-base leading-relaxed">Ihre Buchungen, Auswertungen und Verbindungen bleiben an einem geschützten Ort.</p>
        </div>
        <div className="relative hidden lg:flex gap-2 items-center text-xs text-[#cbd8c3]/70"><ShieldCheck className="w-4 h-4" /> Persönlicher Zugang · Geschützte Sitzung</div>
      </section>

      <main className="flex items-center justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="w-full max-w-[400px]">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/5 px-3 py-1.5 text-[11px] font-semibold tracking-wide uppercase text-primary mb-8">
            <LockKeyhole className="h-3.5 w-3.5" /> Geschützter Bereich
          </div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight">Willkommen zurück.</h2>
          <p className="text-muted-foreground mt-3 leading-relaxed">Geben Sie das gemeinsame Passwort ein, um Ihr Kassenbuch zu öffnen.</p>
          <form onSubmit={submit} className="mt-10 space-y-5">
            <div className="space-y-2">
              <label htmlFor="login-password" className="text-sm font-medium">Passwort</label>
              <div className="relative">
                <Input id="login-password" data-testid="input-login-password" type={visible ? "text" : "password"} autoComplete="current-password" required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Passwort eingeben" className="h-12 pr-12 bg-card border-border/80" />
                <button type="button" data-testid="button-toggle-password" aria-label={visible ? "Passwort verbergen" : "Passwort anzeigen"} onClick={() => setVisible(!visible)} className="absolute right-1 top-1 h-10 w-10 grid place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary">
                  {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            {error && <p role="alert" data-testid="status-login-error" className="rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
            <Button type="submit" data-testid="button-login" disabled={pending || !password.trim()} className="w-full h-12 justify-between px-5 text-sm">
              <span>{pending ? "Zugang wird geprüft…" : "Kassenbuch öffnen"}</span><ArrowRight className="h-4 w-4" />
            </Button>
          </form>
          <div className="mt-12 pt-6 border-t border-border text-xs text-muted-foreground leading-relaxed">Dieser Bereich ist privat. Bitte melden Sie sich nach der Nutzung wieder ab.</div>
        </div>
      </main>
    </div>
  );
}