import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, BookOpen, Building2, MapPin, Users } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from "recharts";
import SermonForm from "@/components/SermonForm";
import { buildImageUrl } from "@/components/SermonImageUpload";
import { format, parse } from "date-fns";

function Stat({ label, value, icon: Icon, testId }) {
  return (
    <Card className="card-flat border-border rounded-sm bg-card p-6 transition-all duration-200 hover:-translate-y-px" data-testid={testId}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[10px] tracking-[0.3em] uppercase text-muted-foreground">{label}</div>
          <div className="font-serif text-5xl mt-3 leading-none">{value}</div>
        </div>
        <Icon className="h-5 w-5 text-primary mt-1" strokeWidth={1.5} />
      </div>
    </Card>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [open, setOpen] = useState(false);

  const load = async () => {
    const [s, r] = await Promise.all([
      api.get("/sermons/stats"),
      api.get("/sermons", { params: { } }),
    ]);
    setStats(s.data);
    setRecent(r.data.slice(0, 5));
  };

  useEffect(() => { load(); }, []);

  const monthData = (stats?.by_month || []).map((m) => ({
    month: format(parse(m.month + "-01", "yyyy-MM-dd", new Date()), "MMM yy"),
    count: m.count,
  }));

  return (
    <div className="space-y-12">
      <SermonForm open={open} onOpenChange={setOpen} onSaved={load} />

      <section className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 animate-fade-up">
        <div>
          <div className="text-[10px] tracking-[0.4em] uppercase text-muted-foreground">
            {format(new Date(), "EEEE · MMMM d, yyyy")}
          </div>
          <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl tracking-tight leading-none mt-3">
            Good day{user?.name ? `, ${user.name.split(" ")[0]}` : ""}.
          </h1>
          <p className="text-muted-foreground mt-3 max-w-lg">
            A faithful record of every pulpit, every town, every passage.
          </p>
        </div>
        <Button
          size="lg"
          className="rounded-sm h-11 px-6"
          onClick={() => setOpen(true)}
          data-testid="dashboard-add-sermon"
        >
          <Plus className="h-4 w-4 mr-2" strokeWidth={2} />
          Log a sermon
        </Button>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-up" style={{ animationDelay: "60ms" }}>
        <Stat label="Sermons" value={stats?.total ?? "—"} icon={BookOpen} testId="stat-total" />
        <Stat label="Churches" value={stats?.unique_churches ?? "—"} icon={Building2} testId="stat-churches" />
        <Stat label="States" value={stats?.unique_states ?? "—"} icon={MapPin} testId="stat-states" />
        <Stat label="Heard by" value={stats?.total_attendance?.toLocaleString() ?? "—"} icon={Users} testId="stat-attendance" />
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-up" style={{ animationDelay: "120ms" }}>
        <Card className="card-flat border-border rounded-sm bg-card p-8 lg:col-span-2" data-testid="chart-by-month">
          <div className="flex items-baseline justify-between mb-6">
            <div>
              <div className="text-[10px] tracking-[0.3em] uppercase text-muted-foreground">Cadence</div>
              <h3 className="font-serif text-2xl mt-1">Sermons by month</h3>
            </div>
          </div>
          {monthData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-muted-foreground text-sm">
              No sermons logged yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="2 4" vertical={false} />
                  <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip
                    cursor={{ fill: "hsl(var(--muted))" }}
                    contentStyle={{ background: "hsl(var(--background))", border: "1px solid hsl(var(--border))", borderRadius: 2, fontSize: 12 }}
                  />
                  <Bar dataKey="count" fill="hsl(var(--primary))" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="card-flat border-border rounded-sm bg-card p-8" data-testid="top-churches-card">
          <div className="text-[10px] tracking-[0.3em] uppercase text-muted-foreground">Pulpits</div>
          <h3 className="font-serif text-2xl mt-1 mb-6">Top churches</h3>
          {(stats?.top_churches || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No data yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {stats.top_churches.map((c, i) => (
                <li key={c.name} className="flex items-center justify-between py-3" data-testid={`top-church-row-${i}`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs text-muted-foreground w-6">{String(i + 1).padStart(2, "0")}</span>
                    <span className="truncate">{c.name}</span>
                  </div>
                  <span className="font-mono text-sm text-accent">{c.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-up" style={{ animationDelay: "180ms" }}>
        <Card className="card-flat border-border rounded-sm bg-card p-8 lg:col-span-2" data-testid="recent-sermons-card">
          <div className="flex items-baseline justify-between mb-6">
            <div>
              <div className="text-[10px] tracking-[0.3em] uppercase text-muted-foreground">Recent</div>
              <h3 className="font-serif text-2xl mt-1">Latest entries</h3>
            </div>
            <Link to="/sermons" className="text-sm text-primary underline-offset-4 hover:underline" data-testid="view-all-link">
              View all →
            </Link>
          </div>
          {recent.length === 0 ? (
            <div className="text-sm text-muted-foreground">No sermons yet. Log your first one above.</div>
          ) : (
            <ul className="divide-y divide-border">
              {recent.map((s) => (
                <li key={s.id} className="py-4 flex items-start justify-between gap-6" data-testid={`recent-sermon-${s.id}`}>
                  <div className="flex items-start gap-4 min-w-0">
                    {s.image_path ? (
                      <img
                        src={buildImageUrl(s.image_path)}
                        alt=""
                        className="w-14 h-14 object-cover rounded-sm border border-border flex-shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-sm border border-border bg-muted/40 flex items-center justify-center flex-shrink-0">
                        <span className="font-serif text-2xl text-muted-foreground/40">
                          {(s.title || "?").trim().charAt(0).toUpperCase()}
                        </span>
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-serif text-xl leading-tight">{s.title}</div>
                      <div className="text-sm text-muted-foreground mt-1">
                        {s.church} · {s.city}, {s.state}
                      </div>
                      {s.scripture ? (
                        <div className="text-xs font-mono text-accent mt-1.5">{s.scripture}</div>
                      ) : null}
                    </div>
                  </div>
                  <div className="text-xs tracking-[0.2em] uppercase text-muted-foreground whitespace-nowrap pt-1">
                    {format(parse(s.date, "yyyy-MM-dd", new Date()), "MMM d, yyyy")}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="card-flat border-border rounded-sm bg-card p-8" data-testid="by-state-card">
          <div className="text-[10px] tracking-[0.3em] uppercase text-muted-foreground">Geography</div>
          <h3 className="font-serif text-2xl mt-1 mb-6">By state</h3>
          {(stats?.by_state || []).length === 0 ? (
            <p className="text-sm text-muted-foreground">No data yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {stats.by_state.slice(0, 10).map((s) => {
                const max = stats.by_state[0].count;
                const pct = (s.count / max) * 100;
                return (
                  <li key={s.name} className="text-sm" data-testid={`by-state-${s.name}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-medium">{s.name}</span>
                      <span className="font-mono text-xs text-muted-foreground">{s.count}</span>
                    </div>
                    <div className="h-1 bg-muted rounded-sm overflow-hidden">
                      <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </section>
    </div>
  );
}
