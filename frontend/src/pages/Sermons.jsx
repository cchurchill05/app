import { useEffect, useMemo, useState } from "react";
import { api, API, getToken } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Plus, Search, CalendarIcon, Download, Printer, Pencil, Trash2, X } from "lucide-react";
import SermonForm from "@/components/SermonForm";
import { buildImageUrl } from "@/components/SermonImageUpload";
import { format, parse } from "date-fns";
import { toast } from "sonner";

export default function Sermons() {
  const [sermons, setSermons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [openForm, setOpenForm] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const load = async () => {
    setLoading(true);
    const params = {};
    if (q) params.q = q;
    if (from) params.from = format(from, "yyyy-MM-dd");
    if (to) params.to = format(to, "yyyy-MM-dd");
    try {
      const { data } = await api.get("/sermons", { params });
      setSermons(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => { load(); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line
  }, [q, from, to]);

  const handleEdit = (s) => { setEditing(s); setOpenForm(true); };
  const handleAdd = () => { setEditing(null); setOpenForm(true); };

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await api.delete(`/sermons/${deletingId}`);
      toast.success("Sermon deleted");
      setDeletingId(null);
      load();
    } catch (e) {
      toast.error("Failed to delete");
    }
  };

  const exportCsv = async () => {
    try {
      const res = await fetch(`${API}/sermons/export`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "sermons.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Export failed");
    }
  };

  const printPdf = () => window.print();

  const groups = useMemo(() => {
    const m = new Map();
    for (const s of sermons) {
      const year = (s.date || "").slice(0, 4) || "Undated";
      if (!m.has(year)) m.set(year, []);
      m.get(year).push(s);
    }
    return Array.from(m.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [sermons]);

  const hasFilters = q || from || to;

  return (
    <div className="space-y-10">
      <SermonForm open={openForm} onOpenChange={setOpenForm} sermon={editing} onSaved={load} />

      <AlertDialog open={!!deletingId} onOpenChange={(o) => !o && setDeletingId(null)}>
        <AlertDialogContent className="rounded-sm card-flat border-border" data-testid="delete-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif text-2xl">Delete this sermon?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the entry from your record.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-sm" data-testid="delete-cancel">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="rounded-sm bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="delete-confirm"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <section className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 no-print animate-fade-up">
        <div>
          <div className="text-[10px] tracking-[0.4em] uppercase text-muted-foreground">Record</div>
          <h1 className="font-serif text-4xl sm:text-5xl tracking-tight leading-none mt-3">Sermons</h1>
          <p className="text-muted-foreground mt-3">{sermons.length} entries{hasFilters ? " matching filters" : ""}.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={exportCsv} className="rounded-sm h-10" data-testid="export-csv-button">
            <Download className="h-4 w-4 mr-2" strokeWidth={1.5} />
            CSV
          </Button>
          <Button variant="outline" onClick={printPdf} className="rounded-sm h-10" data-testid="export-pdf-button">
            <Printer className="h-4 w-4 mr-2" strokeWidth={1.5} />
            Print / PDF
          </Button>
          <Button onClick={handleAdd} className="rounded-sm h-10" data-testid="add-sermon-button">
            <Plus className="h-4 w-4 mr-2" />
            New sermon
          </Button>
        </div>
      </section>

      <Card className="card-flat border-border rounded-sm bg-card p-4 no-print animate-fade-up" style={{ animationDelay: "80ms" }}>
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" strokeWidth={1.5} />
            <Input
              placeholder="Search title, church, city, scripture, notes…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="rounded-sm h-10 pl-9 bg-transparent"
              data-testid="search-input"
            />
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="rounded-sm h-10 justify-start" data-testid="filter-from-date">
                <CalendarIcon className="h-4 w-4 mr-2" strokeWidth={1.5} />
                {from ? format(from, "MMM d, yyyy") : "From date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0 rounded-sm" align="start">
              <Calendar mode="single" selected={from} onSelect={setFrom} initialFocus />
            </PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className="rounded-sm h-10 justify-start" data-testid="filter-to-date">
                <CalendarIcon className="h-4 w-4 mr-2" strokeWidth={1.5} />
                {to ? format(to, "MMM d, yyyy") : "To date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0 rounded-sm" align="start">
              <Calendar mode="single" selected={to} onSelect={setTo} initialFocus />
            </PopoverContent>
          </Popover>
          {hasFilters ? (
            <Button
              variant="ghost"
              onClick={() => { setQ(""); setFrom(null); setTo(null); }}
              className="rounded-sm h-10"
              data-testid="clear-filters"
            >
              <X className="h-4 w-4 mr-1.5" />
              Clear
            </Button>
          ) : null}
        </div>
      </Card>

      <section className="animate-fade-up" style={{ animationDelay: "120ms" }}>
        {loading ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : sermons.length === 0 ? (
          <Card className="card-flat border-border rounded-sm bg-card p-16 text-center" data-testid="empty-state">
            <h3 className="font-serif text-3xl mb-3">An empty page.</h3>
            <p className="text-muted-foreground max-w-md mx-auto">
              {hasFilters
                ? "No sermons match those filters yet."
                : "Begin by logging the first sermon you preached."}
            </p>
            {!hasFilters && (
              <Button onClick={handleAdd} className="rounded-sm mt-6" data-testid="empty-add-button">
                <Plus className="h-4 w-4 mr-2" />
                Log a sermon
              </Button>
            )}
          </Card>
        ) : (
          <div className="space-y-12">
            {groups.map(([year, items]) => (
              <div key={year} data-testid={`year-group-${year}`}>
                <div className="flex items-baseline gap-4 mb-4 border-b border-border pb-3">
                  <h2 className="font-serif text-3xl">{year}</h2>
                  <span className="text-xs tracking-[0.2em] uppercase text-muted-foreground">
                    {items.length} {items.length === 1 ? "sermon" : "sermons"}
                  </span>
                </div>
                <ul className="divide-y divide-border">
                  {items.map((s) => (
                    <li
                      key={s.id}
                      className="group py-5 grid grid-cols-12 gap-4 items-start"
                      data-testid={`sermon-row-${s.id}`}
                    >
                      <div className="col-span-12 sm:col-span-2 text-xs tracking-[0.2em] uppercase text-muted-foreground pt-1">
                        {format(parse(s.date, "yyyy-MM-dd", new Date()), "MMM d")}
                      </div>
                      <div className="col-span-12 sm:col-span-7 flex gap-4">
                        {s.image_path ? (
                          <img
                            src={buildImageUrl(s.image_path)}
                            alt=""
                            className="w-20 h-20 object-cover rounded-sm border border-border flex-shrink-0"
                            data-testid={`sermon-thumb-${s.id}`}
                          />
                        ) : (
                          <div className="w-20 h-20 rounded-sm border border-border bg-muted/40 flex items-center justify-center flex-shrink-0">
                            <span className="font-serif text-3xl text-muted-foreground/40">
                              {(s.title || "?").trim().charAt(0).toUpperCase()}
                            </span>
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-serif text-2xl leading-tight">{s.title}</div>
                          <div className="text-sm text-muted-foreground mt-1.5">
                            {s.church} · {s.city}, {s.state}
                          </div>
                          <div className="flex flex-wrap gap-3 mt-2 text-xs">
                            {s.scripture ? (
                              <span className="font-mono text-accent">{s.scripture}</span>
                            ) : null}
                            {s.series ? (
                              <span className="text-muted-foreground">Series: {s.series}</span>
                            ) : null}
                            {s.attendance ? (
                              <span className="text-muted-foreground">{s.attendance} attended</span>
                            ) : null}
                          </div>
                          {s.notes ? (
                            <p className="text-sm text-foreground/80 mt-2 line-clamp-2 max-w-2xl">{s.notes}</p>
                          ) : null}
                        </div>
                      </div>
                      <div className="col-span-12 sm:col-span-3 flex sm:justify-end gap-1 no-print opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-sm"
                          onClick={() => handleEdit(s)}
                          data-testid={`edit-sermon-${s.id}`}
                        >
                          <Pencil className="h-4 w-4 mr-1.5" strokeWidth={1.5} />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="rounded-sm text-destructive hover:text-destructive"
                          onClick={() => setDeletingId(s.id)}
                          data-testid={`delete-sermon-${s.id}`}
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
