import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { format } from "date-fns";
import { ro } from "date-fns/locale";
import {
  CalendarDays,
  ChevronDown,
  GraduationCap,
  MapPin,
  FileDown,
  Printer,
  Loader2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const fmt = (d) => format(d, "dd MMMM yyyy", { locale: ro });
const fmtIso = (d) => format(d, "yyyy-MM-dd");

export default function PlanGenerator({ password }) {
  const headers = { "X-Admin-Password": password };

  const [courses, setCourses] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [startDate, setStartDate] = useState(null);
  const [courseName, setCourseName] = useState("");
  const [locationName, setLocationName] = useState("");
  const [dateOpen, setDateOpen] = useState(false);

  const [pdfUrl, setPdfUrl] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    Promise.all([
      axios.get(`${API}/admin/plan/courses`, { headers }),
      axios.get(`${API}/locations`),
    ])
      .then(([c, l]) => {
        setCourses(c.data);
        setLocations(l.data);
      })
      .catch(() => toast.error("Eroare la încărcarea datelor"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.name === courseName) || null,
    [courses, courseName]
  );
  const selectedLocation = useMemo(
    () => locations.find((l) => l.name === locationName) || null,
    [locations, locationName]
  );
  const endDate = useMemo(
    () => (startDate && selectedCourse ? addDays(startDate, selectedCourse.duration_days) : null),
    [startDate, selectedCourse]
  );
  const allFilled = Boolean(startDate && selectedCourse && selectedLocation);

  const payload = () => ({
    start_date: fmtIso(startDate),
    course: selectedCourse.name,
    location: selectedLocation.name,
  });

  const handlePreview = async () => {
    if (!allFilled) return;
    setGenerating(true);
    try {
      const res = await axios.post(`${API}/admin/plan/preview`, payload(), {
        headers,
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      // Open the PDF in a new tab — browser's native PDF viewer has built-in print button
      const win = window.open(url, "_blank");
      if (!win) {
        // Popup was blocked — fall back to inline modal
        setPdfUrl(url);
        toast.info("Permite pop-up-urile pentru a deschide în tab nou");
      } else {
        // Clean up the URL after a delay; the new tab keeps its own reference
        setTimeout(() => window.URL.revokeObjectURL(url), 60000);
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Eroare la generarea previzualizării");
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async () => {
    if (!allFilled) return;
    setDownloading(true);
    try {
      const res = await axios.post(`${API}/admin/plan/download`, payload(), {
        headers,
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      const slug = (s) => s.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
      const fname = `plan_${slug(selectedCourse.name)}_${slug(selectedLocation.name)}_${format(startDate, "dd.MM.yyyy")}.xlsx`;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Plan Excel descărcat");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Eroare la descărcare");
    } finally {
      setDownloading(false);
    }
  };

  const closePreview = () => {
    if (pdfUrl) window.URL.revokeObjectURL(pdfUrl);
    setPdfUrl(null);
  };

  return (
    <section data-testid="plan-generator" className="animate-fade-up">
      <div className="rounded-2xl bg-white border border-brand-border p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 mb-6 pb-5 border-b border-brand-border">
          <div>
            <h3 className="font-heading text-xl sm:text-2xl font-semibold text-brand-text leading-tight">
              Generator <span className="italic text-brand-primary">plan curs</span>
            </h3>
            <p className="mt-1.5 text-sm text-brand-muted max-w-md leading-relaxed">
              Alege data, cursul și locația — planul se completează automat pe baza template-ului corect.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Data start */}
          <div>
            <label className="text-[10px] tracking-[0.22em] uppercase font-bold text-brand-muted mb-2 block">
              Data început
            </label>
            <Popover open={dateOpen} onOpenChange={setDateOpen}>
              <PopoverTrigger asChild>
                <button
                  data-testid="plan-date-picker"
                  className="group w-full h-12 rounded-xl border border-brand-border bg-white px-3.5 text-left flex items-center justify-between transition-all duration-300 hover:border-brand-primary hover:bg-brand-soft/60 focus-brand text-sm"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <CalendarDays className="h-4 w-4 text-brand-primary shrink-0" strokeWidth={1.5} />
                    <span className={`truncate ${startDate ? "text-brand-text font-medium" : "text-brand-muted"}`}>
                      {startDate ? fmt(startDate) : "Alege data"}
                    </span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-brand-muted shrink-0" strokeWidth={1.5} />
                </button>
              </PopoverTrigger>
              <PopoverContent align="start" className="p-0 w-auto">
                <Calendar
                  mode="single"
                  selected={startDate}
                  onSelect={(d) => {
                    setStartDate(d);
                    setDateOpen(false);
                  }}
                  locale={ro}
                  weekStartsOn={1}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Curs */}
          <div>
            <label className="text-[10px] tracking-[0.22em] uppercase font-bold text-brand-muted mb-2 block">
              Curs
            </label>
            <Select value={courseName} onValueChange={setCourseName} disabled={loading}>
              <SelectTrigger
                data-testid="plan-course-select"
                className="h-12 rounded-xl border-brand-border bg-white px-3.5 text-left hover:border-brand-primary hover:bg-brand-soft/60 transition-all duration-300 focus-brand text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <GraduationCap className="h-4 w-4 text-brand-primary shrink-0" strokeWidth={1.5} />
                  <SelectValue placeholder={loading ? "Se încarcă..." : "Selectează cursul"} />
                </div>
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {courses.map((c) => (
                  <SelectItem
                    key={c.name}
                    value={c.name}
                    data-testid={`plan-course-option-${c.name}`}
                    className="py-2.5 cursor-pointer focus:bg-brand-soft focus:text-brand-primary data-[state=checked]:text-brand-primary"
                  >
                    <div className="flex w-full items-center justify-between gap-4">
                      <span className="text-sm">{c.name}</span>
                      <span className="text-[11px] text-brand-muted font-medium whitespace-nowrap">
                        {c.duration_days} zile
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Locație */}
          <div>
            <label className="text-[10px] tracking-[0.22em] uppercase font-bold text-brand-muted mb-2 block">
              Locație
            </label>
            <Select value={locationName} onValueChange={setLocationName} disabled={loading}>
              <SelectTrigger
                data-testid="plan-location-select"
                className="h-12 rounded-xl border-brand-border bg-white px-3.5 text-left hover:border-brand-primary hover:bg-brand-soft/60 transition-all duration-300 focus-brand text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MapPin className="h-4 w-4 text-brand-primary shrink-0" strokeWidth={1.5} />
                  <SelectValue placeholder={loading ? "Se încarcă..." : "Selectează locația"} />
                </div>
              </SelectTrigger>
              <SelectContent className="max-h-80">
                {locations.map((l) => (
                  <SelectItem
                    key={l.name}
                    value={l.name}
                    data-testid={`plan-location-option-${l.name}`}
                    className="py-2.5 cursor-pointer focus:bg-brand-soft focus:text-brand-primary data-[state=checked]:text-brand-primary"
                  >
                    {l.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Summary + actions */}
        {allFilled && (
          <div className="mt-6 rounded-xl bg-brand-soft/50 border border-brand-border border-l-4 border-l-brand-primary p-5">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
              <div>
                <span className="text-[10px] tracking-[0.22em] uppercase text-brand-muted font-semibold block mb-0.5">Perioada</span>
                <span className="font-heading text-brand-text font-semibold">
                  {fmt(startDate)} <span className="text-brand-primary mx-1.5">→</span> {fmt(endDate)}
                </span>
              </div>
              <div className="hidden sm:block w-px h-10 bg-brand-border" />
              <div>
                <span className="text-[10px] tracking-[0.22em] uppercase text-brand-muted font-semibold block mb-0.5">Adresă</span>
                <span className="text-brand-text text-[13px] leading-snug">{selectedLocation.address}</span>
              </div>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button
            data-testid="plan-preview-button"
            onClick={handlePreview}
            disabled={!allFilled || generating}
            variant="outline"
            className="h-11 rounded-full border-brand-primary text-brand-primary hover:bg-brand-primary hover:text-white transition-all duration-300 px-5 gap-2 text-xs tracking-[0.14em] uppercase font-bold disabled:opacity-40"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" strokeWidth={1.75} />}
            Deschide & Printează
          </Button>
          <Button
            data-testid="plan-download-button"
            onClick={handleDownload}
            disabled={!allFilled || downloading}
            className="h-11 rounded-full bg-brand-primary hover:bg-brand-primaryHover text-white px-5 gap-2 text-xs tracking-[0.14em] uppercase font-bold shadow-[0_10px_30px_-10px_rgba(155,17,30,0.55)] disabled:opacity-40"
          >
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" strokeWidth={1.75} />}
            Salvează Excel
          </Button>
          {!allFilled && (
            <p className="text-xs text-brand-muted">Completează toate cele 3 câmpuri pentru a activa butoanele</p>
          )}
        </div>
      </div>

      {/* PDF preview overlay */}
      {pdfUrl && (
        <div
          data-testid="plan-preview-modal"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={closePreview}
        >
          <div
            className="bg-white w-full max-w-5xl h-[92vh] rounded-2xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-brand-border bg-brand-soft/40">
              <div className="min-w-0">
                <p className="text-[10px] tracking-[0.24em] uppercase text-brand-muted font-semibold">Previzualizare plan</p>
                <p className="font-heading text-brand-text font-semibold truncate text-sm sm:text-base">
                  {selectedCourse?.name} · {selectedLocation?.name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  data-testid="plan-print-button"
                  onClick={() => {
                    const iframe = document.getElementById("plan-pdf-iframe");
                    if (iframe?.contentWindow) iframe.contentWindow.print();
                  }}
                  className="h-9 rounded-full bg-brand-primary hover:bg-brand-primaryHover text-white text-xs tracking-[0.14em] uppercase font-bold px-4 gap-1.5"
                >
                  <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Printează
                </Button>
                <button
                  data-testid="plan-close-preview"
                  onClick={closePreview}
                  className="w-9 h-9 rounded-full border border-brand-border flex items-center justify-center hover:bg-brand-soft hover:text-brand-primary hover:border-brand-primary transition-all"
                  title="Închide"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>
            </div>
            <iframe
              id="plan-pdf-iframe"
              src={pdfUrl}
              title="Plan preview"
              className="flex-1 w-full bg-[#525659]"
            />
          </div>
        </div>
      )}
    </section>
  );
}
