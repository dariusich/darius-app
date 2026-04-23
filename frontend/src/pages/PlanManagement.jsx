import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { format } from "date-fns";
import { ro } from "date-fns/locale";
import {
  Upload,
  Trash2,
  Eye,
  Pencil,
  FileText,
  CheckCircle2,
  Circle,
  RefreshCw,
  Loader2,
  Shield,
  FileSpreadsheet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const fmtDt = (iso) => {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "dd MMM yyyy · HH:mm", { locale: ro });
  } catch {
    return iso;
  }
};

const fmtBytes = (b) => {
  if (!b) return "—";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(2)} MB`;
};

export default function PlanManagement({ password }) {
  const headers = { "X-Admin-Password": password };
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyCourse, setBusyCourse] = useState(null);
  const fileInputs = useRef({});

  const load = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/admin/plan/templates`, { headers });
      setList(res.data);
    } catch {
      toast.error("Eroare la încărcare");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpload = async (course, file) => {
    if (!file) return;
    if (!/\.(xlsx|xlsm)$/i.test(file.name)) {
      toast.error("Acceptăm doar .xlsx sau .xlsm");
      return;
    }
    setBusyCourse(course);
    try {
      const fd = new FormData();
      fd.append("course", course);
      fd.append("file", file);
      await axios.post(`${API}/admin/plan/templates`, fd, {
        headers: { ...headers, "Content-Type": "multipart/form-data" },
      });
      toast.success(`Plan încărcat pentru ${course}`);
      await load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Eroare la upload");
    } finally {
      setBusyCourse(null);
    }
  };

  const handleDelete = async (course) => {
    if (!window.confirm(`Ștergi planul încărcat pentru „${course}"?`)) return;
    setBusyCourse(course);
    try {
      await axios.delete(`${API}/admin/plan/templates/${encodeURIComponent(course)}`, { headers });
      toast.success("Plan șters");
      await load();
    } catch (err) {
      toast.error(err.response?.data?.detail || "Eroare la ștergere");
    } finally {
      setBusyCourse(null);
    }
  };

  const handleDownload = async (course) => {
    setBusyCourse(course);
    try {
      const res = await axios.get(`${API}/admin/plan/templates/${encodeURIComponent(course)}/download`, {
        headers,
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `template_${course.replace(/[^\w]+/g, "_")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error("Eroare la descărcare");
    } finally {
      setBusyCourse(null);
    }
  };

  const total = list.length;
  const withPlan = list.filter((c) => c.source).length;
  const uploadedCount = list.filter((c) => c.source === "uploaded").length;

  return (
    <div data-testid="plan-management" className="animate-fade-up">
      {/* Top summary */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h3 className="font-heading text-xl sm:text-2xl font-semibold text-brand-text">
            Management <span className="italic text-brand-primary">planuri</span>
          </h3>
          <p className="mt-1 text-sm text-brand-muted max-w-xl leading-relaxed">
            Încarcă un fișier <span className="font-mono text-[13px]">.xlsx</span>/<span className="font-mono text-[13px]">.xlsm</span> pentru fiecare curs. Planul va fi folosit la generator și la butonul <span className="font-semibold text-brand-text">Plan</span> din istoric.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={load}
          disabled={loading}
          className="h-9 gap-2 border-brand-border hover:border-brand-primary hover:text-brand-primary hover:bg-brand-soft text-xs tracking-[0.14em] uppercase font-semibold shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} strokeWidth={1.75} />
          <span className="hidden sm:inline">Reîncarcă</span>
        </Button>
      </div>

      {/* Mini stats */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="rounded-xl bg-white border border-brand-border p-4">
          <p className="text-[9px] tracking-[0.24em] uppercase text-brand-muted font-semibold">Total cursuri</p>
          <p className="mt-1 font-heading text-2xl font-bold text-brand-text">{total}</p>
        </div>
        <div className="rounded-xl bg-white border border-brand-border p-4">
          <p className="text-[9px] tracking-[0.24em] uppercase text-brand-muted font-semibold">Cu plan</p>
          <p className="mt-1 font-heading text-2xl font-bold text-brand-primary">{withPlan}/{total}</p>
        </div>
        <div className="rounded-xl bg-white border border-brand-border p-4">
          <p className="text-[9px] tracking-[0.24em] uppercase text-brand-muted font-semibold">Încărcate</p>
          <p className="mt-1 font-heading text-2xl font-bold text-brand-text">{uploadedCount}</p>
        </div>
      </div>

      {/* How-to callout */}
      <div className="rounded-xl border border-brand-border bg-brand-soft/40 p-4 sm:p-5 mb-6 text-sm leading-relaxed" data-testid="placeholder-help">
        <div className="flex gap-3 items-start">
          <Shield className="h-4 w-4 text-brand-primary shrink-0 mt-0.5" strokeWidth={1.75} />
          <div className="min-w-0">
            <p className="text-brand-text">
              În Excel-ul încărcat, scrie oriunde dorești în loc de valori concrete aceste etichete — le înlocuim automat:
            </p>
            <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 text-[13px] font-mono text-brand-primary">
              <span>{'{{DATA_INCEPUT}}'}</span>
              <span>{'{{DATA_FINAL}}'}</span>
              <span>{'{{CURS}}'}</span>
              <span>{'{{DURATA_ZILE}}'}</span>
              <span>{'{{LOCATIE}}'}</span>
              <span>{'{{ADRESA}}'}</span>
              <span>{'{{DATA_AZI}}'}</span>
            </div>
            <p className="mt-2 text-brand-muted text-[13px]">
              Formatul paginii (portret, bold, culori, grosime font) rămâne exact cum este în fișierul tău.
            </p>
          </div>
        </div>
      </div>

      {/* List */}
      <div className="rounded-2xl bg-white border border-brand-border overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-brand-muted text-sm">
            <Loader2 className="inline-block h-5 w-5 animate-spin mr-2" />
            Se încarcă…
          </div>
        ) : (
          <ul className="divide-y divide-brand-border">
            {list.map((t) => {
              const isUploaded = t.source === "uploaded";
              const isBuiltin = t.source === "builtin";
              const hasPlan = Boolean(t.source);
              return (
                <li
                  key={t.course}
                  data-testid={`plan-row-${t.course}`}
                  className="px-4 sm:px-5 py-4 flex flex-wrap items-center gap-x-4 gap-y-3 hover:bg-brand-soft/30 transition-colors"
                >
                  <div className="shrink-0">
                    {hasPlan ? (
                      <CheckCircle2 className="h-5 w-5 text-brand-primary" strokeWidth={1.75} />
                    ) : (
                      <Circle className="h-5 w-5 text-brand-border" strokeWidth={1.5} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-brand-text truncate">{t.course}</p>
                    <p className="mt-0.5 text-[12px] text-brand-muted flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span>{t.duration_days} zile</span>
                      <span className="text-brand-border">·</span>
                      {isUploaded && (
                        <>
                          <span className="inline-flex items-center gap-1 text-brand-primary font-semibold">
                            <FileSpreadsheet className="h-3 w-3" strokeWidth={2} /> Plan încărcat
                          </span>
                          <span className="text-brand-border">·</span>
                          <span className="truncate">{t.filename}</span>
                          <span className="text-brand-border">·</span>
                          <span>{fmtBytes(t.size)}</span>
                          <span className="text-brand-border">·</span>
                          <span className="whitespace-nowrap">{fmtDt(t.uploaded_at)}</span>
                        </>
                      )}
                      {isBuiltin && (
                        <span className="inline-flex items-center gap-1 text-brand-text font-medium">
                          <FileText className="h-3 w-3" strokeWidth={2} /> Plan integrat (din template-ul original)
                        </span>
                      )}
                      {!hasPlan && <span className="italic">Niciun plan — încarcă unul</span>}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                    <input
                      type="file"
                      accept=".xlsx,.xlsm"
                      className="hidden"
                      ref={(el) => (fileInputs.current[t.course] = el)}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        handleUpload(t.course, f);
                        e.target.value = "";
                      }}
                      data-testid={`upload-input-${t.course}`}
                    />

                    {/* 1. ÎNCARCĂ — only when no template exists yet */}
                    <Button
                      data-testid={`upload-btn-${t.course}`}
                      variant="outline"
                      size="sm"
                      disabled={busyCourse === t.course || hasPlan}
                      onClick={() => fileInputs.current[t.course]?.click()}
                      className="h-9 gap-1.5 border-brand-border hover:border-brand-primary hover:text-brand-primary hover:bg-brand-soft text-[11px] tracking-[0.14em] uppercase font-semibold disabled:opacity-40"
                      title={hasPlan ? "Există deja un plan. Folosește MODIFICĂ pentru a-l înlocui." : "Încarcă template"}
                    >
                      {busyCourse === t.course ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                      Încarcă
                    </Button>

                    {/* 2. MODIFICĂ — replace existing template */}
                    <Button
                      data-testid={`modify-btn-${t.course}`}
                      variant="outline"
                      size="sm"
                      disabled={busyCourse === t.course || !hasPlan}
                      onClick={() => fileInputs.current[t.course]?.click()}
                      className="h-9 gap-1.5 border-brand-border hover:border-brand-primary hover:text-brand-primary hover:bg-brand-soft text-[11px] tracking-[0.14em] uppercase font-semibold disabled:opacity-40"
                      title={hasPlan ? "Înlocuiește template-ul curent cu un alt fișier" : "Nu există un template de modificat"}
                    >
                      {busyCourse === t.course ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                      )}
                      Modifică
                    </Button>

                    {/* 3. VEZI TEMPLATE — download the current template */}
                    <Button
                      data-testid={`view-template-${t.course}`}
                      variant="outline"
                      size="sm"
                      disabled={busyCourse === t.course || !hasPlan}
                      onClick={() => handleDownload(t.course)}
                      className="h-9 gap-1.5 border-brand-border hover:border-brand-primary hover:text-brand-primary hover:bg-brand-soft text-[11px] tracking-[0.14em] uppercase font-semibold disabled:opacity-40"
                      title={hasPlan ? "Descarcă template-ul curent pentru a-l vedea" : "Nu există un template"}
                    >
                      <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Vezi template
                    </Button>

                    {/* Delete — only for uploaded templates */}
                    {isUploaded && (
                      <Button
                        data-testid={`delete-template-${t.course}`}
                        variant="ghost"
                        size="sm"
                        disabled={busyCourse === t.course}
                        onClick={() => handleDelete(t.course)}
                        className="h-9 w-9 p-0 text-brand-muted hover:text-red-600 hover:bg-red-50"
                        title="Șterge (revii la plan integrat dacă există)"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
