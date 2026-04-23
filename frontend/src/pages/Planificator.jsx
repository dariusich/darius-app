import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { format } from "date-fns";
import { ro } from "date-fns/locale";
import {
  CalendarDays,
  ChevronDown,
  GraduationCap,
  MapPin,
  Send,
  Sparkles,
  CheckCircle2,
  Loader2,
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

const HERO_IMAGE =
  "https://images.pexels.com/photos/16120490/pexels-photo-16120490.jpeg?auto=compress&cs=tinysrgb&w=1400";

const addDays = (date, days) => {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
};

const fmt = (d) => format(d, "dd MMMM yyyy", { locale: ro });
const fmtIso = (d) => format(d, "yyyy-MM-dd");

export default function Planificator() {
  const [courses, setCourses] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [startDate, setStartDate] = useState(null);
  const [courseName, setCourseName] = useState("");
  const [locationName, setLocationName] = useState("");
  const [dateOpen, setDateOpen] = useState(false);

  useEffect(() => {
    Promise.all([axios.get(`${API}/courses`), axios.get(`${API}/locations`)])
      .then(([c, l]) => {
        setCourses(c.data);
        setLocations(l.data);
      })
      .catch((err) => {
        console.error(err);
        toast.error("Eroare la încărcarea datelor");
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.name === courseName) || null,
    [courses, courseName]
  );
  const selectedLocation = useMemo(
    () => locations.find((l) => l.name === locationName) || null,
    [locations, locationName]
  );

  const endDate = useMemo(() => {
    if (!startDate || !selectedCourse) return null;
    return addDays(startDate, selectedCourse.duration_days);
  }, [startDate, selectedCourse]);

  const allFilled = Boolean(startDate && selectedCourse && selectedLocation);

  const handleReset = () => {
    setStartDate(null);
    setCourseName("");
    setLocationName("");
  };

  const handleSubmit = async () => {
    if (!allFilled) return;
    setSubmitting(true);
    try {
      await axios.post(`${API}/submissions`, {
        start_date: fmtIso(startDate),
        course: selectedCourse.name,
        location: selectedLocation.name,
      });
      toast.success("Planificare trimisă cu succes!", {
        description: `${selectedCourse.name} · ${selectedLocation.name}`,
        icon: <CheckCircle2 className="h-4 w-4" />,
      });
      handleReset();
    } catch (err) {
      console.error(err);
      toast.error("Eroare la trimitere", {
        description: err.response?.data?.detail || "Încearcă din nou.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      data-testid="planificator-page"
      className="min-h-screen w-full bg-brand-bg text-brand-text font-body"
    >
      <div className="flex min-h-screen flex-col lg:flex-row">
        {/* LEFT — Hero image */}
        <aside
          data-testid="hero-image"
          className="relative lg:w-[40%] h-64 sm:h-80 lg:h-auto overflow-hidden bg-[#2a0a0d]"
        >
          <img
            src={HERO_IMAGE}
            alt="Reflexovital Academy"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#2a0a0d]/20 via-[#2a0a0d]/10 to-[#9B111E]/70" />
          <div className="grain" />

          <div className="relative z-10 flex h-full flex-col justify-between p-8 sm:p-12 lg:p-14 text-white">
            <div className="flex items-center gap-2.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-white/95" />
              <span className="text-[11px] tracking-[0.32em] uppercase font-semibold">
                Reflexovital · Academie
              </span>
            </div>

            <div className="hidden lg:block animate-fade-up">
              <p className="text-[11px] tracking-[0.28em] uppercase text-white/80 mb-4">
                Administrare cursuri
              </p>
              <h2 className="font-heading text-4xl xl:text-5xl leading-[1.05] font-semibold max-w-md">
                Planifică-ți <em className="font-medium">cursul.</em>
                <br />
                Totul, dintr-o privire.
              </h2>
              <div className="mt-8 h-px w-16 bg-white/60" />
              <p className="mt-4 text-sm text-white/80 max-w-sm leading-relaxed">
                Un singur pas pentru fiecare curs: datele, locația și planul de pregătire — pregătite instant pentru echipa ta.
              </p>
            </div>
          </div>
        </aside>

        {/* RIGHT — Form */}
        <section className="flex-1 flex items-start lg:items-center justify-center px-6 py-12 sm:px-10 sm:py-16 lg:p-14">
          <div className="w-full max-w-xl">
            {/* Header */}
            <div className="mb-9 animate-fade-up">
              <div
                className="inline-flex items-center gap-2 rounded-full border border-brand-border bg-white px-3 py-1.5 text-[10px] tracking-[0.24em] uppercase font-bold text-brand-primary"
                data-testid="brand-badge"
              >
                <Sparkles className="h-3 w-3" strokeWidth={1.75} />
                Planificator
              </div>
              <h1 className="mt-4 font-heading text-3xl sm:text-4xl font-bold tracking-tight leading-[1.05] text-brand-text">
                Planificator Cursuri
                <span className="block text-brand-primary italic font-semibold">Reflexovital</span>
              </h1>
            </div>

            <p className="text-brand-muted max-w-md text-[15px] leading-relaxed mb-8 animate-fade-up">
              Completează câmpurile de mai jos. Intervalul se calculează automat, iar la final apasă <span className="font-semibold text-brand-text">Trimite</span> pentru a salva planificarea.
            </p>

            {/* Form */}
            <div className="space-y-6 animate-fade-up" style={{ animationDelay: "120ms" }}>
              {/* Data start */}
              <div>
                <label className="text-[11px] tracking-[0.22em] uppercase font-bold text-brand-muted mb-2.5 block">
                  Data de început
                </label>
                <Popover open={dateOpen} onOpenChange={setDateOpen}>
                  <PopoverTrigger asChild>
                    <button
                      data-testid="start-date-picker"
                      className="group w-full h-14 rounded-xl border border-brand-border bg-white px-4 text-left flex items-center justify-between transition-all duration-300 hover:border-brand-primary hover:bg-brand-soft/60 focus-brand"
                    >
                      <span className="flex items-center gap-3">
                        <CalendarDays className="h-[18px] w-[18px] text-brand-primary" strokeWidth={1.5} />
                        <span className={startDate ? "text-brand-text font-medium" : "text-brand-muted"}>
                          {startDate ? fmt(startDate) : "Alege o dată"}
                        </span>
                      </span>
                      <ChevronDown className="h-4 w-4 text-brand-muted transition-transform group-data-[state=open]:rotate-180" strokeWidth={1.5} />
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
                <label className="text-[11px] tracking-[0.22em] uppercase font-bold text-brand-muted mb-2.5 block">
                  Tipul cursului
                </label>
                <Select value={courseName} onValueChange={setCourseName} disabled={loading}>
                  <SelectTrigger
                    data-testid="course-select"
                    className="h-14 rounded-xl border-brand-border bg-white px-4 text-left hover:border-brand-primary hover:bg-brand-soft/60 transition-all duration-300 focus-brand [&>span]:text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GraduationCap className="h-[18px] w-[18px] text-brand-primary shrink-0" strokeWidth={1.5} />
                      <SelectValue placeholder={loading ? "Se încarcă..." : "Selectează cursul"} />
                    </div>
                  </SelectTrigger>
                  <SelectContent className="max-h-80">
                    {courses.map((c) => (
                      <SelectItem
                        key={c.name}
                        value={c.name}
                        data-testid={`course-option-${c.name}`}
                        className="py-2.5 cursor-pointer focus:bg-brand-soft focus:text-brand-primary data-[state=checked]:text-brand-primary"
                      >
                        <div className="flex w-full items-center justify-between gap-6">
                          <span>{c.name}</span>
                          <span className="text-xs text-brand-muted font-medium whitespace-nowrap">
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
                <label className="text-[11px] tracking-[0.22em] uppercase font-bold text-brand-muted mb-2.5 block">
                  Locație
                </label>
                <Select value={locationName} onValueChange={setLocationName} disabled={loading}>
                  <SelectTrigger
                    data-testid="location-select"
                    className="h-14 rounded-xl border-brand-border bg-white px-4 text-left hover:border-brand-primary hover:bg-brand-soft/60 transition-all duration-300 focus-brand [&>span]:text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <MapPin className="h-[18px] w-[18px] text-brand-primary shrink-0" strokeWidth={1.5} />
                      <SelectValue placeholder={loading ? "Se încarcă..." : "Selectează locația"} />
                    </div>
                  </SelectTrigger>
                  <SelectContent className="max-h-80">
                    {locations.map((loc) => (
                      <SelectItem
                        key={loc.name}
                        value={loc.name}
                        data-testid={`location-option-${loc.name}`}
                        className="py-2.5 cursor-pointer focus:bg-brand-soft focus:text-brand-primary data-[state=checked]:text-brand-primary"
                      >
                        {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Adresă completă */}
                {selectedLocation && (
                  <div
                    data-testid="location-address"
                    className="mt-3 rounded-lg bg-white border border-brand-border p-3.5 flex gap-3 animate-fade-up"
                  >
                    <div className="shrink-0 w-8 h-8 rounded-full bg-brand-soft flex items-center justify-center">
                      <MapPin className="h-4 w-4 text-brand-primary" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] tracking-[0.24em] uppercase text-brand-muted mb-0.5 font-semibold">
                        Adresă completă
                      </p>
                      <p className="text-sm text-brand-text leading-snug">
                        {selectedLocation.address}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Rezultat interval */}
              <div>
                <label className="text-[11px] tracking-[0.22em] uppercase font-bold text-brand-muted mb-2.5 block">
                  Perioada cursului
                </label>
                <div
                  data-testid="result-interval-display"
                  className="relative overflow-hidden rounded-xl border border-brand-border bg-brand-soft/40 p-5 sm:p-6 border-l-4 border-l-brand-primary"
                >
                  {startDate && selectedCourse ? (
                    <>
                      <div className="flex items-start justify-between gap-4 flex-wrap">
                        <div>
                          <p className="text-[10px] tracking-[0.28em] uppercase text-brand-muted mb-1">
                            Început
                          </p>
                          <p className="font-heading text-xl sm:text-2xl text-brand-text font-semibold leading-tight">
                            {fmt(startDate)}
                          </p>
                        </div>
                        <div className="flex items-center self-center">
                          <span className="hidden sm:block h-px w-8 bg-brand-primary/60" />
                          <span className="px-2 text-brand-primary text-lg">→</span>
                          <span className="hidden sm:block h-px w-8 bg-brand-primary/60" />
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] tracking-[0.28em] uppercase text-brand-muted mb-1">
                            Finalizare
                          </p>
                          <p className="font-heading text-xl sm:text-2xl text-brand-primary font-semibold leading-tight">
                            {fmt(endDate)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 pt-4 border-t border-brand-border/70 flex flex-wrap items-center justify-between gap-3 text-sm">
                        <span className="text-brand-muted truncate">
                          Curs: <span className="text-brand-text font-medium">{selectedCourse.name}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-brand-border px-3 py-1 text-xs font-semibold text-brand-primary">
                          {selectedCourse.duration_days} zile
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="text-brand-muted text-[15px] leading-relaxed">
                      {!startDate
                        ? "Introduceți data de început"
                        : !selectedCourse
                        ? "Curs neselectat"
                        : "—"}
                    </p>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="pt-3 flex items-center gap-3 flex-wrap">
                <Button
                  data-testid="submit-button"
                  onClick={handleSubmit}
                  disabled={!allFilled || submitting}
                  className="h-12 px-7 rounded-full bg-brand-primary hover:bg-brand-primaryHover text-white font-semibold tracking-wide shadow-[0_10px_30px_-10px_rgba(155,17,30,0.55)] transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed gap-2"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Se trimite...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" strokeWidth={2} />
                      Trimite
                    </>
                  )}
                </Button>

                {(startDate || courseName || locationName) && (
                  <Button
                    data-testid="reset-button"
                    variant="ghost"
                    onClick={handleReset}
                    disabled={submitting}
                    className="text-brand-muted hover:text-brand-primary hover:bg-brand-soft text-xs tracking-[0.18em] uppercase font-semibold h-10 px-3"
                  >
                    Resetează
                  </Button>
                )}
              </div>
            </div>

            {/* Footer */}
            <p className="mt-14 text-[11px] tracking-[0.24em] uppercase text-brand-muted/70">
              © Reflexovital · Academie de formare profesională
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
