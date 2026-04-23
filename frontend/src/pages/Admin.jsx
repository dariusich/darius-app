import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { format } from "date-fns";
import { ro } from "date-fns/locale";
import {
  ArrowLeft,
  Download,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Inbox,
  Printer,
  FileDown,
  Settings2,
  ListChecks,
  PanelLeftOpen,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import PlanGenerator from "@/pages/PlanGenerator";
import PlanManagement from "@/pages/PlanManagement";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const STORAGE_KEY = "reflexo_admin_pwd";
const TAB_KEY = "reflexo_admin_tab";

const fmtDate = (isoStr) => {
  if (!isoStr) return "—";
  try {
    return format(new Date(isoStr), "dd MMM yyyy", { locale: ro });
  } catch {
    return isoStr;
  }
};
const fmtDateTime = (isoStr) => {
  if (!isoStr) return "—";
  try {
    return format(new Date(isoStr), "dd.MM.yyyy · HH:mm", { locale: ro });
  } catch {
    return isoStr;
  }
};

function Login({ onSuccess }) {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password) return;
    setLoading(true);
    try {
      await axios.post(`${API}/admin/login`, { password });
      sessionStorage.setItem(STORAGE_KEY, password);
      onSuccess(password);
      toast.success("Autentificare reușită");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Parolă incorectă");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-brand-bg text-brand-text font-body flex items-center justify-center px-6">
      <div className="w-full max-w-md">
        <button
          onClick={() => navigate("/")}
          className="mb-8 inline-flex items-center gap-2 text-xs tracking-[0.18em] uppercase font-semibold text-brand-muted hover:text-brand-primary transition-colors"
          data-testid="back-to-home-link"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          Înapoi la site
        </button>

        <div className="rounded-2xl bg-white border border-brand-border p-8 sm:p-10 shadow-[0_12px_40px_rgba(155,17,30,0.07)]">
          <div className="w-12 h-12 rounded-full bg-brand-soft flex items-center justify-center mb-5">
            <ShieldCheck className="h-5 w-5 text-brand-primary" strokeWidth={1.5} />
          </div>
          <h1 className="font-heading text-3xl font-bold text-brand-text leading-tight">
            Panou <span className="text-brand-primary italic font-semibold">Administrare</span>
          </h1>
          <p className="mt-2 text-sm text-brand-muted leading-relaxed">
            Zonă privată — vizualizează planificările trimise și descarcă Excel-ul.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label className="text-[11px] tracking-[0.22em] uppercase font-bold text-brand-muted mb-2.5 block">
                Parolă admin
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-brand-primary" strokeWidth={1.75} />
                <Input
                  data-testid="admin-password-input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoFocus
                  className="h-14 pl-11 rounded-xl border-brand-border bg-white focus-brand text-base"
                />
              </div>
            </div>
            <Button
              type="submit"
              data-testid="admin-login-button"
              disabled={loading || !password}
              className="w-full h-12 rounded-full bg-brand-primary hover:bg-brand-primaryHover text-white font-semibold tracking-wide shadow-[0_10px_30px_-10px_rgba(155,17,30,0.55)] transition-all duration-300 disabled:opacity-40"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Autentificare"}
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}

function SubmissionsList({ password, onAuthError }) {
  const headers = { "X-Admin-Password": password };
  const [submissions, setSubmissions] = useState([]);
  const [plannedCourses, setPlannedCourses] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [planBusyId, setPlanBusyId] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [subs, plans] = await Promise.all([
        axios.get(`${API}/admin/submissions`, { headers }),
        axios.get(`${API}/admin/plan/courses`, { headers }),
      ]);
      setSubmissions(subs.data);
      setPlannedCourses(new Set(plans.data.map((c) => c.name)));
    } catch (err) {
      if (err.response?.status === 401) {
        toast.error("Sesiune expirată");
        onAuthError?.();
      } else {
        toast.error("Eroare la încărcare");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await axios.get(`${API}/admin/submissions/export`, { headers, responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `planificari_reflexovital_${format(new Date(), "dd.MM.yyyy")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Excel descărcat");
    } catch {
      toast.error("Eroare la descărcare");
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Ștergi această planificare?")) return;
    try {
      await axios.delete(`${API}/admin/submissions/${id}`, { headers });
      setSubmissions((s) => s.filter((x) => x.id !== id));
      toast.success("Planificare ștearsă");
    } catch {
      toast.error("Eroare la ștergere");
    }
  };

  const planPayload = (s) => ({
    start_date: format(new Date(s.start_date), "yyyy-MM-dd"),
    course: s.course,
    location: s.location,
  });

  const handlePlanPreview = async (s) => {
    setPlanBusyId(s.id);
    try {
      const res = await axios.post(`${API}/admin/plan/preview`, planPayload(s), {
        headers,
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      const win = window.open(url, "_blank");
      if (!win) {
        toast.info("Permite pop-up-urile pentru a deschide planul");
      }
      setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Eroare la generarea planului");
    } finally {
      setPlanBusyId(null);
    }
  };

  const handlePlanDownload = async (s) => {
    setPlanBusyId(s.id);
    try {
      const res = await axios.post(`${API}/admin/plan/download`, planPayload(s), {
        headers,
        responseType: "blob",
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement("a");
      a.href = url;
      const slug = (x) => x.replace(/[^a-zA-Z0-9]+/g, "_");
      a.download = `plan_${slug(s.course)}_${slug(s.location)}_${format(new Date(s.start_date), "dd.MM.yyyy")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Plan Excel descărcat");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Eroare la descărcare");
    } finally {
      setPlanBusyId(null);
    }
  };

  const grouped = submissions.reduce((acc, s) => {
    (acc[s.location] = acc[s.location] || []).push(s);
    return acc;
  }, {});
  const locationNames = Object.keys(grouped).sort((a, b) => a.localeCompare(b, "ro"));

  return (
    <div className="animate-fade-up">
      <div className="flex items-start justify-between gap-4 mb-6 flex-wrap">
        <div>
          <h3 className="font-heading text-xl sm:text-2xl font-semibold text-brand-text">
            Istoric <span className="italic text-brand-primary">trimiteri</span>
          </h3>
          <p className="mt-1 text-sm text-brand-muted">Planificările completate de utilizatori, grupate pe locații.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={load}
            disabled={loading}
            className="h-9 gap-2 border-brand-border hover:border-brand-primary hover:text-brand-primary hover:bg-brand-soft text-xs tracking-[0.14em] uppercase font-semibold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} strokeWidth={1.75} />
            <span className="hidden sm:inline">Reîncarcă</span>
          </Button>
          <Button
            data-testid="export-button"
            onClick={handleExport}
            disabled={exporting || submissions.length === 0}
            className="h-9 gap-2 rounded-full bg-brand-primary hover:bg-brand-primaryHover text-white text-xs tracking-[0.14em] uppercase font-semibold px-5 shadow-[0_10px_30px_-10px_rgba(155,17,30,0.55)] disabled:opacity-40"
          >
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" strokeWidth={2} />}
            Export Excel
          </Button>
        </div>
      </div>

      <div className="mb-8 grid grid-cols-2 sm:grid-cols-3 gap-4" data-testid="admin-stats">
        <div className="rounded-xl bg-white border border-brand-border p-5">
          <p className="text-[10px] tracking-[0.24em] uppercase text-brand-muted font-semibold">Total planificări</p>
          <p className="mt-1.5 font-heading text-3xl font-bold text-brand-text">{submissions.length}</p>
        </div>
        <div className="rounded-xl bg-white border border-brand-border p-5">
          <p className="text-[10px] tracking-[0.24em] uppercase text-brand-muted font-semibold">Locații active</p>
          <p className="mt-1.5 font-heading text-3xl font-bold text-brand-primary">{locationNames.length}</p>
        </div>
        <div className="rounded-xl bg-white border border-brand-border p-5 col-span-2 sm:col-span-1">
          <p className="text-[10px] tracking-[0.24em] uppercase text-brand-muted font-semibold">Ultima trimitere</p>
          <p className="mt-1.5 text-sm font-semibold text-brand-text">
            {submissions.length > 0 ? fmtDateTime(submissions[0].submitted_at) : "—"}
          </p>
        </div>
      </div>

      {!loading && submissions.length === 0 && (
        <div data-testid="empty-state" className="rounded-2xl bg-white border border-brand-border p-14 text-center">
          <Inbox className="mx-auto h-10 w-10 text-brand-muted mb-4" strokeWidth={1.25} />
          <p className="font-heading text-xl text-brand-text font-semibold">Nicio planificare încă</p>
          <p className="mt-1.5 text-sm text-brand-muted">Planificările trimise de utilizatori vor apărea aici.</p>
        </div>
      )}

      {loading && (
        <div className="py-16 text-center text-brand-muted text-sm">
          <Loader2 className="inline-block h-5 w-5 animate-spin mr-2" /> Se încarcă planificările...
        </div>
      )}

      {!loading && locationNames.map((loc) => (
        <section key={loc} className="mb-10" data-testid={`location-group-${loc}`}>
          <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-brand-border">
            <div className="flex items-center gap-3 min-w-0">
              <div className="shrink-0 w-8 h-8 rounded-full bg-brand-soft flex items-center justify-center">
                <MapPin className="h-4 w-4 text-brand-primary" strokeWidth={1.75} />
              </div>
              <h2 className="font-heading text-xl sm:text-2xl font-bold text-brand-text truncate">{loc}</h2>
            </div>
            <span className="shrink-0 inline-flex items-center rounded-full bg-brand-soft text-brand-primary border border-brand-border px-3 py-1 text-xs font-bold">
              {grouped[loc].length} planificare{grouped[loc].length !== 1 ? "i" : ""}
            </span>
          </div>

          <div className="rounded-xl bg-white border border-brand-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-brand-soft/60 text-[10px] tracking-[0.18em] uppercase text-brand-muted">
                  <tr>
                    <th className="text-left py-3 px-4 font-bold">Început</th>
                    <th className="text-left py-3 px-4 font-bold">Finalizare</th>
                    <th className="text-left py-3 px-4 font-bold">Curs</th>
                    <th className="text-left py-3 px-4 font-bold hidden md:table-cell">Zile</th>
                    <th className="text-left py-3 px-4 font-bold hidden lg:table-cell">Trimis</th>
                    <th className="text-right py-3 px-4 font-bold">&nbsp;</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-border">
                  {grouped[loc].map((s) => {
                    const hasPlanForRow = plannedCourses.has(s.course);
                    return (
                      <tr key={s.id} className="hover:bg-brand-soft/30 transition-colors">
                        <td className="py-3 px-4 font-medium text-brand-text whitespace-nowrap">{fmtDate(s.start_date)}</td>
                        <td className="py-3 px-4 font-medium text-brand-primary whitespace-nowrap">{fmtDate(s.end_date)}</td>
                        <td className="py-3 px-4 text-brand-text">{s.course}</td>
                        <td className="py-3 px-4 text-brand-muted hidden md:table-cell">{s.duration_days}</td>
                        <td className="py-3 px-4 text-brand-muted text-xs hidden lg:table-cell whitespace-nowrap">
                          {fmtDateTime(s.submitted_at)}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {hasPlanForRow ? (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button
                                    data-testid={`plan-menu-${s.id}`}
                                    disabled={planBusyId === s.id}
                                    size="sm"
                                    variant="outline"
                                    className="h-8 gap-1.5 rounded-full border-brand-primary text-brand-primary hover:bg-brand-primary hover:text-white text-[10px] tracking-[0.14em] uppercase font-bold px-3"
                                  >
                                    {planBusyId === s.id ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <FileDown className="h-3 w-3" strokeWidth={2} />
                                    )}
                                    Plan
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48">
                                  <DropdownMenuItem
                                    data-testid={`plan-open-${s.id}`}
                                    onClick={() => handlePlanPreview(s)}
                                    className="cursor-pointer"
                                  >
                                    <Printer className="h-3.5 w-3.5 mr-2" strokeWidth={1.75} />
                                    Deschide & Printează
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    data-testid={`plan-xlsx-${s.id}`}
                                    onClick={() => handlePlanDownload(s)}
                                    className="cursor-pointer"
                                  >
                                    <FileDown className="h-3.5 w-3.5 mr-2" strokeWidth={1.75} />
                                    Salvează Excel
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            ) : (
                              <span
                                className="text-[10px] tracking-[0.14em] uppercase text-brand-muted italic px-2"
                                title="Nu există plan de pregătire pentru acest curs — încarcă unul din Management planuri"
                              >
                                fără plan
                              </span>
                            )}
                            <button
                              data-testid={`delete-submission-${s.id}`}
                              onClick={() => handleDelete(s.id)}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-full text-brand-muted hover:bg-red-50 hover:text-red-600 transition-colors"
                              title="Șterge"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

function Dashboard({ password, onLogout }) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(() => sessionStorage.getItem(TAB_KEY) || "submissions");

  const changeTab = (v) => {
    setActiveTab(v);
    sessionStorage.setItem(TAB_KEY, v);
  };

  return (
    <main className="min-h-screen w-full bg-brand-bg text-brand-text font-body">
      <header className="sticky top-0 z-20 bg-white/80 backdrop-blur-md border-b border-brand-border">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => navigate("/")}
              className="shrink-0 w-9 h-9 rounded-full border border-brand-border flex items-center justify-center hover:bg-brand-soft hover:border-brand-primary hover:text-brand-primary transition-all"
              title="Înapoi la site"
              data-testid="back-to-home-button"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <div className="min-w-0">
              <p className="text-[10px] tracking-[0.24em] uppercase text-brand-muted font-semibold">Reflexovital</p>
              <h1 className="font-heading text-lg sm:text-xl text-brand-text font-bold truncate">
                Panou <span className="text-brand-primary italic">Administrare</span>
              </h1>
            </div>
          </div>
          <button
            data-testid="logout-button"
            onClick={onLogout}
            className="h-10 w-10 rounded-full border border-brand-border flex items-center justify-center hover:bg-brand-soft hover:border-brand-primary hover:text-brand-primary transition-all"
            title="Ieși"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10">
        <Tabs value={activeTab} onValueChange={changeTab} className="w-full" data-testid="admin-tabs">
          <TabsList className="bg-white border border-brand-border rounded-full p-1 h-auto gap-1 mb-8 inline-flex">
            <TabsTrigger
              value="submissions"
              data-testid="tab-submissions"
              className="rounded-full px-4 sm:px-5 py-2 text-[11px] sm:text-xs tracking-[0.14em] uppercase font-bold data-[state=active]:bg-brand-primary data-[state=active]:text-white data-[state=inactive]:text-brand-muted data-[state=inactive]:hover:text-brand-primary transition-all gap-2"
            >
              <ListChecks className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Istoric trimiteri</span>
            </TabsTrigger>
            <TabsTrigger
              value="generator"
              data-testid="tab-generator"
              className="rounded-full px-4 sm:px-5 py-2 text-[11px] sm:text-xs tracking-[0.14em] uppercase font-bold data-[state=active]:bg-brand-primary data-[state=active]:text-white data-[state=inactive]:text-brand-muted data-[state=inactive]:hover:text-brand-primary transition-all gap-2"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Generator plan</span>
            </TabsTrigger>
            <TabsTrigger
              value="templates"
              data-testid="tab-templates"
              className="rounded-full px-4 sm:px-5 py-2 text-[11px] sm:text-xs tracking-[0.14em] uppercase font-bold data-[state=active]:bg-brand-primary data-[state=active]:text-white data-[state=inactive]:text-brand-muted data-[state=inactive]:hover:text-brand-primary transition-all gap-2"
            >
              <Settings2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Management planuri</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="generator" className="mt-0">
            <PlanGenerator password={password} />
          </TabsContent>
          <TabsContent value="submissions" className="mt-0">
            <SubmissionsList password={password} onAuthError={onLogout} />
          </TabsContent>
          <TabsContent value="templates" className="mt-0">
            <PlanManagement password={password} />
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}

export default function Admin() {
  const [password, setPassword] = useState(() => sessionStorage.getItem(STORAGE_KEY) || "");

  const handleLogout = () => {
    sessionStorage.removeItem(STORAGE_KEY);
    setPassword("");
    toast("Ai ieșit din cont");
  };

  if (!password) {
    return <Login onSuccess={setPassword} />;
  }
  return <Dashboard password={password} onLogout={handleLogout} />;
}
