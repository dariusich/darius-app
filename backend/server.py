from fastapi import FastAPI, APIRouter, HTTPException, Header, Depends, UploadFile, File, Form
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
from datetime import datetime, date, timezone, timedelta
from pathlib import Path
import os
import io
import uuid
import logging
import re
import shutil

import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

from plan_generator import (
    courses_with_plan,
    get_plan_sheet_name,
    generate_plan_xlsx,
    generate_plan_pdf,
    has_plan,
    list_template_states,
    save_uploaded_template,
    delete_uploaded_template,
    uploaded_file_for,
    get_plan_source,
)


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', '')

app = FastAPI(title="Planificator Cursuri Reflexovital")
api_router = APIRouter(prefix="/api")


# ---------- Auth dependency ----------
async def require_admin(x_admin_password: Optional[str] = Header(default=None)):
    if not ADMIN_PASSWORD:
        raise HTTPException(status_code=500, detail="Admin password not configured")
    if x_admin_password != ADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="Parolă incorectă")
    return True


# ---------- Models ----------
class Course(BaseModel):
    name: str
    duration_days: int


class Location(BaseModel):
    name: str
    address: str


class SubmissionCreate(BaseModel):
    start_date: date
    course: str
    location: str


class Submission(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    start_date: date
    end_date: date
    course: str
    duration_days: int
    location: str
    location_address: str
    submitted_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class AdminLogin(BaseModel):
    password: str


class PlanRequest(BaseModel):
    start_date: date
    course: str
    location: str


# ---------- Static data (Excel "Darius App.xlsm") ----------
COURSES: List[Course] = [
    Course(name="Cosmetician", duration_days=167),
    Course(name="Cosmetician - infrumusetare Gene si Sprancene", duration_days=13),
    Course(name="Cosmetician - Realizarea epilarii", duration_days=41),
    Course(name="Cosmetician - Tratamente Cosmetice", duration_days=167),
    Course(name="Formator", duration_days=31),
    Course(name="Frizer", duration_days=83),
    Course(name="Instructor", duration_days=31),
    Course(name="Machior Calificare", duration_days=125),
    Course(name="Machior Initiere", duration_days=34),
    Course(name="Masaj Reflexogen", duration_days=48),
    Course(name="Masaj Terapeutic", duration_days=90),
    Course(name="Maseur Calificare", duration_days=195),
    Course(name="Maseur Intretinere si relaxare", duration_days=55),
    Course(name="Operator - Aparatura remodelare corporala", duration_days=55),
    Course(name="Operator - Epilare definitiva", duration_days=31),
    Course(name="Stilist protezist de unghii", duration_days=27),
]

LOCATIONS: List[Location] = [
    Location(name="Arad", address="în localitatea Arad, strada Miorița, nr. 5-25, bl. 250, sc. B, ap. 1"),
    Location(name="Bacău", address="în localitatea Bacău, strada Prieteniei nr. 4"),
    Location(name="Baia Mare", address="în localitatea Baia Mare, Strada Transilvaniei, Bloc 4 nr. 48"),
    Location(name="Botoșani", address="în localitatea Botoșani, Calea Naționala nr.127, Parter"),
    Location(name="Brașov", address="în localitatea Brașov, Str Codrul Cosminului nr 94, etaj 2"),
    Location(name="București", address="în localitatea București, strada. Bulevardul Libertății, nr. 22 (în incinta Beauty One), bloc 102, Sector 5"),
    Location(name="București - remodelare si cosmetica", address="în localitatea București, strada Oltului nr. 31-35"),
    Location(name="Cluj", address="în localitatea Cluj-Napoca, strada Alexandru Vlahuță 19"),
    Location(name="Constanța (cosmetica)", address="în localitatea Constanța, strada Miron Costin nr. 41"),
    Location(name="Constanța (masaj)", address="în localitatea Constanța, strada. Mihai Eminescu 25B"),
    Location(name="Craiova", address="în localitatea Craiova, Strada Brazda lui Novac 36 Etaj 3"),
    Location(name="Deva", address="în localitatea Deva, strada Ulpia Nr. 5"),
    Location(name="Iași", address="în localitatea Iași, strada Morilor Nr. 27"),
    Location(name="Mureș", address="în localitatea Târgu Mureș, strada Suceava, nr. 35"),
    Location(name="Piatra Neamț", address="în localitatea Piatra Neamț, strada Aleea Tiparului 11"),
    Location(name="Sibiu", address="în localitate Sibiu, Strada Oituz nr 25A, etaj 2"),
    Location(name="Slatina", address="în localitatea Slatina, strada Jianu Nr. 33"),
    Location(name="Târgu Jiu", address="în localitatea Târgu Jiu, Strada 23 August 55A Fusion Salon"),
    Location(name="Timișoara", address="în localitatea Timișoara, strada Patriarh Miron Cristea 13A"),
    Location(name="Vâlcea", address="în localitatea Ramnicu Valcea, strada George Cosbuc, Nr. 19"),
]


def _find_course(name: str) -> Optional[Course]:
    return next((c for c in COURSES if c.name == name), None)


def _find_location(name: str) -> Optional[Location]:
    return next((loc for loc in LOCATIONS if loc.name == name), None)


def _safe_sheet_name(name: str) -> str:
    # Excel sheet names: max 31 chars, can't contain : \ / ? * [ ]
    cleaned = re.sub(r'[:\\/\?\*\[\]]', '-', name).strip()
    return cleaned[:31] if cleaned else "Sheet"


# ---------- Public routes ----------
@api_router.get("/")
async def root():
    return {"message": "Planificator Cursuri Reflexovital API"}


@api_router.get("/download/desktop-app")
async def download_desktop_app():
    """Serve the portable Windows desktop application ZIP for download."""
    zip_path = Path(__file__).parent / "downloads" / "GeneratorPlanuri_Reflexovital.zip"
    if not zip_path.exists():
        raise HTTPException(status_code=404, detail="Aplicația desktop nu este disponibilă momentan")
    return StreamingResponse(
        io.BytesIO(zip_path.read_bytes()),
        media_type="application/zip",
        headers={
            "Content-Disposition": 'attachment; filename="GeneratorPlanuri_Reflexovital.zip"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        },
    )


@api_router.get("/courses", response_model=List[Course])
async def get_courses():
    return sorted(COURSES, key=lambda c: c.name.lower())


@api_router.get("/locations", response_model=List[Location])
async def get_locations():
    return sorted(LOCATIONS, key=lambda l: l.name.lower())


@api_router.post("/submissions", response_model=Submission)
async def create_submission(payload: SubmissionCreate):
    course = _find_course(payload.course)
    if not course:
        raise HTTPException(status_code=400, detail="Curs invalid")
    loc = _find_location(payload.location)
    if not loc:
        raise HTTPException(status_code=400, detail="Locație invalidă")

    end_date = payload.start_date + timedelta(days=course.duration_days)
    sub = Submission(
        start_date=payload.start_date,
        end_date=end_date,
        course=course.name,
        duration_days=course.duration_days,
        location=loc.name,
        location_address=loc.address,
    )
    doc = sub.model_dump()
    doc['start_date'] = doc['start_date'].isoformat()
    doc['end_date'] = doc['end_date'].isoformat()
    doc['submitted_at'] = doc['submitted_at'].isoformat()
    await db.submissions.insert_one(doc)
    return sub


# ---------- Admin routes ----------
@api_router.post("/admin/login")
async def admin_login(payload: AdminLogin):
    if not ADMIN_PASSWORD:
        raise HTTPException(status_code=500, detail="Admin password not configured")
    if payload.password != ADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="Parolă incorectă")
    return {"ok": True}


@api_router.get("/admin/submissions", response_model=List[Submission], dependencies=[Depends(require_admin)])
async def admin_list_submissions():
    docs = await db.submissions.find({}, {"_id": 0}).sort("submitted_at", -1).to_list(5000)
    for d in docs:
        if isinstance(d.get('start_date'), str):
            d['start_date'] = date.fromisoformat(d['start_date'])
        if isinstance(d.get('end_date'), str):
            d['end_date'] = date.fromisoformat(d['end_date'])
        if isinstance(d.get('submitted_at'), str):
            d['submitted_at'] = datetime.fromisoformat(d['submitted_at'])
    return docs


@api_router.delete("/admin/submissions/{submission_id}", dependencies=[Depends(require_admin)])
async def admin_delete_submission(submission_id: str):
    res = await db.submissions.delete_one({"id": submission_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Planificare inexistentă")
    return {"ok": True}


@api_router.get("/admin/submissions/export", dependencies=[Depends(require_admin)])
async def admin_export_submissions():
    """Excel with a 'Toate' overview sheet + one sheet per location."""
    docs = await db.submissions.find({}, {"_id": 0}).sort("submitted_at", -1).to_list(20000)

    # Normalise
    rows = []
    for d in docs:
        submitted_raw = d.get('submitted_at', '')
        if isinstance(submitted_raw, str):
            try:
                submitted_dt = datetime.fromisoformat(submitted_raw)
            except Exception:
                submitted_dt = None
        else:
            submitted_dt = submitted_raw if isinstance(submitted_raw, datetime) else None
        submitted_str = submitted_dt.strftime("%d.%m.%Y %H:%M") if submitted_dt else str(submitted_raw)

        start_raw = d.get('start_date', '')
        try:
            start_str = date.fromisoformat(start_raw).strftime("%d.%m.%Y") if isinstance(start_raw, str) else start_raw.strftime("%d.%m.%Y")
        except Exception:
            start_str = str(start_raw)
        end_raw = d.get('end_date', '')
        try:
            end_str = date.fromisoformat(end_raw).strftime("%d.%m.%Y") if isinstance(end_raw, str) else end_raw.strftime("%d.%m.%Y")
        except Exception:
            end_str = str(end_raw)

        rows.append({
            "submitted": submitted_str,
            "start": start_str,
            "end": end_str,
            "course": d.get('course', ''),
            "duration": d.get('duration_days', ''),
            "location": d.get('location', ''),
            "address": d.get('location_address', ''),
        })

    # Styles
    header_font = Font(bold=True, color="FFFFFF", size=11, name="Calibri")
    header_fill = PatternFill(start_color="9B111E", end_color="9B111E", fill_type="solid")
    header_align = Alignment(horizontal="left", vertical="center", wrap_text=True)
    thin = Side(border_style="thin", color="EAE0E1")
    border = Border(top=thin, bottom=thin, left=thin, right=thin)
    row_fill_alt = PatternFill(start_color="FCF9F9", end_color="FCF9F9", fill_type="solid")
    title_font = Font(bold=True, size=14, color="9B111E", name="Calibri")
    subtitle_font = Font(italic=True, size=10, color="6B5B5D", name="Calibri")

    wb = openpyxl.Workbook()

    def write_sheet(ws, title_text, subtitle_text, data_rows, headers, widths):
        ws.cell(row=1, column=1, value=title_text).font = title_font
        ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=len(headers))
        ws.cell(row=2, column=1, value=subtitle_text).font = subtitle_font
        ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=len(headers))
        ws.row_dimensions[1].height = 22
        ws.row_dimensions[2].height = 16

        header_row = 4
        for col_idx, h in enumerate(headers, start=1):
            c = ws.cell(row=header_row, column=col_idx, value=h)
            c.font = header_font
            c.fill = header_fill
            c.alignment = header_align
            c.border = border
        ws.row_dimensions[header_row].height = 26

        for i, r in enumerate(data_rows, start=header_row + 1):
            for col_idx, val in enumerate(r, start=1):
                c = ws.cell(row=i, column=col_idx, value=val)
                c.alignment = Alignment(vertical="center", wrap_text=(col_idx == len(headers)))
                c.border = border
                if i % 2 == 0:
                    c.fill = row_fill_alt
            ws.row_dimensions[i].height = 22

        for i, w in enumerate(widths, start=1):
            ws.column_dimensions[get_column_letter(i)].width = w
        ws.freeze_panes = ws.cell(row=header_row + 1, column=1)

    # Sheet 1 — Toate
    ws_all = wb.active
    ws_all.title = "Toate"
    headers_all = ["Data trimiterii", "Locație", "Data început", "Data finalizare", "Curs", "Durată (zile)", "Adresă completă"]
    widths_all = [20, 26, 14, 14, 42, 14, 65]
    data_all = [
        [r["submitted"], r["location"], r["start"], r["end"], r["course"], r["duration"], r["address"]]
        for r in rows
    ]
    total_count = len(rows)
    write_sheet(
        ws_all,
        f"Planificări Reflexovital · Toate locațiile",
        f"{total_count} planificare(e) · export {datetime.now().strftime('%d.%m.%Y %H:%M')}",
        data_all,
        headers_all,
        widths_all,
    )

    # Per-location sheets (sorted alphabetically, Romanian-friendly)
    locations_in_data = sorted({r["location"] for r in rows}, key=lambda s: s.lower())
    used_titles = {"Toate"}
    for loc_name in locations_in_data:
        loc_rows = [r for r in rows if r["location"] == loc_name]
        # Sort per location by start date ascending
        def _parse(d):
            try:
                return datetime.strptime(d, "%d.%m.%Y")
            except Exception:
                return datetime.min
        loc_rows.sort(key=lambda r: _parse(r["start"]))

        base_title = _safe_sheet_name(loc_name)
        title = base_title
        idx = 2
        while title in used_titles:
            suffix = f" ({idx})"
            title = _safe_sheet_name(base_title[:31 - len(suffix)] + suffix)
            idx += 1
        used_titles.add(title)

        ws_loc = wb.create_sheet(title=title)
        headers_loc = ["Data început", "Data finalizare", "Curs", "Durată (zile)", "Data trimiterii"]
        widths_loc = [14, 14, 46, 14, 20]
        data_loc = [
            [r["start"], r["end"], r["course"], r["duration"], r["submitted"]]
            for r in loc_rows
        ]
        address = loc_rows[0]["address"] if loc_rows else ""
        write_sheet(
            ws_loc,
            f"Locația: {loc_name}",
            f"{len(loc_rows)} planificare(e) · {address}",
            data_loc,
            headers_loc,
            widths_loc,
        )

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)

    fname = f"planificari_reflexovital_{datetime.now().strftime('%d.%m.%Y')}.xlsx"
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{fname}"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        },
    )


# ---------- Plan de pregătire (admin) ----------
@api_router.get("/admin/plan/courses", dependencies=[Depends(require_admin)])
async def admin_plan_courses():
    """Return all courses that have a plan available (built-in or uploaded)."""
    available = [c for c in COURSES if has_plan(c.name)]
    return [{"name": c.name, "duration_days": c.duration_days, "source": get_plan_source(c.name)} for c in available]


@api_router.get("/admin/plan/templates", dependencies=[Depends(require_admin)])
async def admin_plan_templates():
    """Return metadata for every course: plan source, filename, uploaded_at."""
    all_courses = [{"name": c.name, "duration_days": c.duration_days} for c in sorted(COURSES, key=lambda x: x.name.lower())]
    return list_template_states(all_courses)


@api_router.post("/admin/plan/templates", dependencies=[Depends(require_admin)])
async def admin_plan_template_upload(course: str = Form(...), file: UploadFile = File(...)):
    if not _find_course(course):
        raise HTTPException(status_code=400, detail="Curs invalid")
    data = await file.read()
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="Fișier gol")
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Fișierul depășește 10 MB")
    try:
        saved = save_uploaded_template(course, file.filename or "plan.xlsx", data)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"ok": True, "filename": saved.name, "size": saved.stat().st_size}


@api_router.delete("/admin/plan/templates/{course}", dependencies=[Depends(require_admin)])
async def admin_plan_template_delete(course: str):
    if not delete_uploaded_template(course):
        raise HTTPException(status_code=404, detail="Nu există template încărcat pentru acest curs")
    return {"ok": True}


@api_router.get("/admin/plan/templates/{course}/download", dependencies=[Depends(require_admin)])
async def admin_plan_template_download(course: str):
    # Uploaded template → download the exact uploaded file
    p = uploaded_file_for(course)
    if p:
        data = p.read_bytes()
        media = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" if p.suffix == ".xlsx" else "application/vnd.ms-excel.sheet.macroEnabled.12"
        return StreamingResponse(
            io.BytesIO(data),
            media_type=media,
            headers={
                "Content-Disposition": _safe_content_disposition("attachment", p.name),
                "Access-Control-Expose-Headers": "Content-Disposition",
            },
        )

    # Built-in template → extract the plan sheet from the original Darius App
    from plan_generator import BUILTIN_COURSE_SHEET_MAP, BUILTIN_TEMPLATE
    sheet_name = BUILTIN_COURSE_SHEET_MAP.get(course)
    if not sheet_name:
        raise HTTPException(status_code=404, detail="Nu există template pentru acest curs")

    import tempfile as _tf
    tmp = Path(_tf.mkdtemp(prefix="tpl_"))
    src_copy = tmp / "plan_template.xlsm"
    shutil.copy(BUILTIN_TEMPLATE, src_copy)
    try:
        wb = openpyxl.load_workbook(src_copy, data_only=False, keep_vba=False)
        # Keep the target plan sheet + reference sheets so formulas (=Calculator!B1, VLOOKUP) still resolve when opened
        for other in list(wb.sheetnames):
            if other in BUILTIN_COURSE_SHEET_MAP.values() and other != sheet_name:
                del wb[other]
        if sheet_name in wb.sheetnames:
            wb.active = wb.sheetnames.index(sheet_name)
        out_path = tmp / "template.xlsx"
        wb.save(out_path)
        data = out_path.read_bytes()
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    fname = f"template_{course.replace(' ', '_').replace('-', '_')}.xlsx"
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": _safe_content_disposition("attachment", fname),
            "Access-Control-Expose-Headers": "Content-Disposition",
        },
    )


def _build_plan_filename(course: str, location: str, start_date: date, ext: str) -> str:
    def slug(s: str) -> str:
        s = re.sub(r'[^\w\s-]', '', s, flags=re.UNICODE)
        s = re.sub(r'\s+', '_', s.strip())
        return s[:40]
    return f"plan_{slug(course)}_{slug(location)}_{start_date.strftime('%d.%m.%Y')}.{ext}"


def _safe_content_disposition(disposition: str, filename: str) -> str:
    ascii_fallback = filename.encode('ascii', errors='replace').decode('ascii').replace('?', '_')
    from urllib.parse import quote
    return f"{disposition}; filename=\"{ascii_fallback}\"; filename*=UTF-8''{quote(filename)}"


def _compute_plan_inputs(course_name: str, location_name: str, start_date: date):
    course = _find_course(course_name)
    if not course:
        raise HTTPException(status_code=400, detail="Curs invalid")
    loc = _find_location(location_name)
    if not loc:
        raise HTTPException(status_code=400, detail="Locație invalidă")
    if not has_plan(course_name):
        raise HTTPException(status_code=400, detail="Cursul selectat nu are plan de pregătire")
    end_date = start_date + timedelta(days=course.duration_days)
    return course, loc, end_date


@api_router.post("/admin/plan/download", dependencies=[Depends(require_admin)])
async def admin_plan_download(payload: PlanRequest):
    course, loc, end_date = _compute_plan_inputs(payload.course, payload.location, payload.start_date)
    try:
        data, tmpdir = generate_plan_xlsx(
            course.name, loc.name, loc.address,
            payload.start_date, end_date, course.duration_days,
        )
    except Exception as e:
        logger.exception("xlsx generation failed")
        raise HTTPException(status_code=500, detail=f"Eroare generare plan: {e}")
    try:
        fname = _build_plan_filename(course.name, loc.name, payload.start_date, "xlsx")
        return StreamingResponse(
            io.BytesIO(data),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={
                "Content-Disposition": _safe_content_disposition("attachment", fname),
                "Access-Control-Expose-Headers": "Content-Disposition",
            },
        )
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


@api_router.post("/admin/plan/preview", dependencies=[Depends(require_admin)])
async def admin_plan_preview(payload: PlanRequest):
    course, loc, end_date = _compute_plan_inputs(payload.course, payload.location, payload.start_date)
    try:
        data, tmpdir = generate_plan_pdf(
            course.name, loc.name, loc.address,
            payload.start_date, end_date, course.duration_days,
        )
    except Exception as e:
        logger.exception("pdf generation failed")
        raise HTTPException(status_code=500, detail=f"Eroare previzualizare: {e}")
    try:
        fname = _build_plan_filename(course.name, loc.name, payload.start_date, "pdf")
        return StreamingResponse(
            io.BytesIO(data),
            media_type="application/pdf",
            headers={
                "Content-Disposition": _safe_content_disposition("inline", fname),
                "Access-Control-Expose-Headers": "Content-Disposition",
            },
        )
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
