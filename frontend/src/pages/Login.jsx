import { useState } from "react";
import { Link, useNavigate, Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const AUTH_IMG =
  "https://images.unsplash.com/photo-1473177104440-ffee2f376098?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1ODR8MHwxfHNlYXJjaHwyfHxzdG9uZSUyMGNodXJjaCUyMGFyY2hpdGVjdHVyZSUyMGludGVyaW9yfGVufDB8fHx8MTc4MTYyNDA0N3ww&ixlib=rb-4.1.0&q=85";

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const res = await login(email.trim(), password);
    setLoading(false);
    if (res.ok) {
      toast.success("Welcome back");
      navigate("/");
    } else {
      setError(res.error);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      <div className="hidden lg:block relative overflow-hidden border-r border-border">
        <img src={AUTH_IMG} alt="Stone chapel interior" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-background/40 backdrop-blur-[2px]" />
        <div className="relative h-full flex flex-col justify-between p-12">
          <div className="text-[10px] tracking-[0.4em] uppercase text-foreground/80">Pulpit Log</div>
          <div>
            <h1 className="font-serif text-5xl xl:text-6xl text-foreground leading-[0.95] max-w-md">
              Every word you preached, a memory kept.
            </h1>
            <p className="text-sm text-foreground/70 mt-6 max-w-sm leading-relaxed">
              A quiet record of pulpits, towns and scripture &mdash; the route of a faithful life.
            </p>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center p-8 lg:p-16">
        <form onSubmit={onSubmit} className="w-full max-w-sm" data-testid="login-form">
          <div className="text-[10px] tracking-[0.4em] uppercase text-muted-foreground mb-3">
            sign in
          </div>
          <h2 className="font-serif text-4xl leading-tight">Return to your study.</h2>
          <p className="text-sm text-muted-foreground mt-3 mb-10">
            Welcome back. Enter your credentials to continue.
          </p>

          <div className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-xs tracking-[0.18em] uppercase text-muted-foreground">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="rounded-sm h-11 bg-transparent"
                data-testid="login-email-input"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-xs tracking-[0.18em] uppercase text-muted-foreground">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="rounded-sm h-11 bg-transparent"
                data-testid="login-password-input"
              />
            </div>
            {error ? (
              <div className="text-sm text-destructive" data-testid="login-error">{error}</div>
            ) : null}
            <Button
              type="submit"
              disabled={loading}
              className="w-full rounded-sm h-11 transition-colors duration-200"
              data-testid="login-submit-button"
            >
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </div>

          <div className="mt-8 text-sm text-muted-foreground">
            New here?{" "}
            <Link to="/register" className="text-primary underline-offset-4 hover:underline" data-testid="register-link">
              Create an account
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
