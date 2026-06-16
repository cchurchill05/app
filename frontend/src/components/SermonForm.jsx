import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon } from "lucide-react";
import { format, parse } from "date-fns";
import { api, formatApiErrorDetail } from "@/lib/api";
import { toast } from "sonner";
import SermonImageUpload from "@/components/SermonImageUpload";

const US_STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"];

const empty = {
  title: "",
  church: "",
  city: "",
  state: "",
  date: format(new Date(), "yyyy-MM-dd"),
  scripture: "",
  series: "",
  attendance: 0,
  notes: "",
  image_path: "",
};

export default function SermonForm({ open, onOpenChange, sermon, onSaved }) {
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setForm(sermon ? { ...empty, ...sermon } : empty);
      setError("");
    }
  }, [open, sermon]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const payload = { ...form, attendance: parseInt(form.attendance || 0, 10) || 0 };
      if (sermon?.id) {
        await api.put(`/sermons/${sermon.id}`, payload);
        toast.success("Sermon updated");
      } else {
        await api.post("/sermons", payload);
        toast.success("Sermon added");
      }
      onSaved?.();
      onOpenChange(false);
    } catch (err) {
      setError(formatApiErrorDetail(err.response?.data?.detail) || err.message);
    } finally {
      setSaving(false);
    }
  };

  const parsedDate = form.date ? parse(form.date, "yyyy-MM-dd", new Date()) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl rounded-sm card-flat border-border" data-testid="sermon-form-dialog">
        <DialogHeader>
          <DialogTitle className="font-serif text-3xl font-medium">
            {sermon ? "Edit sermon" : "New sermon"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-2">
          <div className="md:col-span-2 space-y-1.5">
            <Label className="text-xs tracking-[0.18em] uppercase text-muted-foreground">Sermon Graphic</Label>
            <SermonImageUpload
              value={form.image_path}
              onChange={(p) => set("image_path", p)}
            />
          </div>
          <div className="md:col-span-2 space-y-1.5">
            <Label className="text-xs tracking-[0.18em] uppercase text-muted-foreground">Sermon Title</Label>
            <Input
              required
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              className="rounded-sm h-11"
              data-testid="sermon-title-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs tracking-[0.18em] uppercase text-muted-foreground">Church</Label>
            <Input
              required
              value={form.church}
              onChange={(e) => set("church", e.target.value)}
              className="rounded-sm h-11"
              data-testid="sermon-church-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs tracking-[0.18em] uppercase text-muted-foreground">City</Label>
            <Input
              required
              value={form.city}
              onChange={(e) => set("city", e.target.value)}
              className="rounded-sm h-11"
              data-testid="sermon-city-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs tracking-[0.18em] uppercase text-muted-foreground">State</Label>
            <Input
              required
              list="us-states"
              value={form.state}
              onChange={(e) => set("state", e.target.value.toUpperCase())}
              className="rounded-sm h-11 uppercase"
              maxLength={20}
              data-testid="sermon-state-input"
            />
            <datalist id="us-states">
              {US_STATES.map((s) => <option key={s} value={s} />)}
            </datalist>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs tracking-[0.18em] uppercase text-muted-foreground">Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  type="button"
                  className="w-full justify-start text-left font-normal rounded-sm h-11"
                  data-testid="sermon-date-trigger"
                >
                  <CalendarIcon className="mr-2 h-4 w-4" strokeWidth={1.5} />
                  {parsedDate ? format(parsedDate, "MMMM d, yyyy") : "Pick a date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0 rounded-sm" align="start">
                <Calendar
                  mode="single"
                  selected={parsedDate || undefined}
                  onSelect={(d) => d && set("date", format(d, "yyyy-MM-dd"))}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs tracking-[0.18em] uppercase text-muted-foreground">Scripture</Label>
            <Input
              value={form.scripture || ""}
              onChange={(e) => set("scripture", e.target.value)}
              placeholder="e.g. John 3:16"
              className="rounded-sm h-11"
              data-testid="sermon-scripture-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs tracking-[0.18em] uppercase text-muted-foreground">Series</Label>
            <Input
              value={form.series || ""}
              onChange={(e) => set("series", e.target.value)}
              placeholder="e.g. Sermon on the Mount"
              className="rounded-sm h-11"
              data-testid="sermon-series-input"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs tracking-[0.18em] uppercase text-muted-foreground">Attendance</Label>
            <Input
              type="number"
              min="0"
              value={form.attendance ?? 0}
              onChange={(e) => set("attendance", e.target.value)}
              className="rounded-sm h-11"
              data-testid="sermon-attendance-input"
            />
          </div>
          <div className="md:col-span-2 space-y-1.5">
            <Label className="text-xs tracking-[0.18em] uppercase text-muted-foreground">Notes / Summary</Label>
            <Textarea
              value={form.notes || ""}
              onChange={(e) => set("notes", e.target.value)}
              rows={4}
              className="rounded-sm"
              data-testid="sermon-notes-input"
            />
          </div>
          {error ? (
            <div className="md:col-span-2 text-sm text-destructive" data-testid="sermon-form-error">{error}</div>
          ) : null}
          <DialogFooter className="md:col-span-2 mt-2">
            <Button
              variant="ghost"
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-sm"
              data-testid="sermon-form-cancel"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="rounded-sm"
              data-testid="sermon-form-submit"
            >
              {saving ? "Saving…" : sermon ? "Save changes" : "Add sermon"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
