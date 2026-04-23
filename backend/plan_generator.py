"""Training plan generator.

Supports two types of templates:

1. **Built-in plans** (from the original Darius App.xlsm workbook) — use Excel
   formulas that read Calculator!B1, B2, B4. We just fill those cells.

2. **Uploaded plans** — the user uploads a standalone xlsx/xlsm and uses
   placeholders in any cell:
       {{DATA_INCEPUT}}   start date (dd.mm.yyyy)
       {{DATA_FINAL}}     end date (dd.mm.yyyy)
       {{CURS}}           course name
       {{DURATA_ZILE}}    duration in days
       {{LOCATIE}}        location short name
       {{ADRESA}}         full address
       {{DATA_AZI}}       today (dd.mm.yyyy)

Each course has at most one template. Uploaded templates override built-in ones."""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
import unicodedata
from datetime import date, datetime
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import openpyxl

TEMPLATE_DIR = Path(__file__).parent / "templates"
BUILTIN_TEMPLATE = TEMPLATE_DIR / "plan_template.xlsm"
UPLOAD_DIR = TEMPLATE_DIR / "plans"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# Built-in course -> sheet name (from original MapareCursuri)
BUILTIN_COURSE_SHEET_MAP: Dict[str, str] = {
    "Formator": "Formator_01",
    "Instructor": "Instructor_01",
    "Maseur Intretinere si relaxare": "Maseur_01",
    "Maseur Calificare": "Maseur_02",
    "Operator - Aparatura remodelare corporala": "Operator_01",
    "Operator - Epilare definitiva": "Operator_02",
}

ALLOWED_EXT = {".xlsx", ".xlsm"}

PLACEHOLDERS = {
    "{{DATA_INCEPUT}}", "{{DATA_FINAL}}", "{{CURS}}",
    "{{DURATA_ZILE}}", "{{LOCATIE}}", "{{ADRESA}}", "{{DATA_AZI}}",
}


def slugify(name: str) -> str:
    n = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    n = re.sub(r"[^a-zA-Z0-9]+", "_", n).strip("_").lower()
    return n or "plan"


def uploaded_file_for(course: str) -> Optional[Path]:
    slug = slugify(course)
    for ext in (".xlsx", ".xlsm"):
        p = UPLOAD_DIR / f"{slug}{ext}"
        if p.exists():
            return p
    return None


def has_plan(course: str) -> bool:
    return uploaded_file_for(course) is not None or course in BUILTIN_COURSE_SHEET_MAP


def get_plan_source(course: str) -> Optional[str]:
    if uploaded_file_for(course) is not None:
        return "uploaded"
    if course in BUILTIN_COURSE_SHEET_MAP:
        return "builtin"
    return None


def list_template_states(all_courses: List[dict]) -> List[dict]:
    """Return metadata for every course: has plan? source? uploaded_at?"""
    out = []
    for c in all_courses:
        name = c["name"]
        up = uploaded_file_for(name)
        if up:
            stat = up.stat()
            out.append({
                "course": name,
                "duration_days": c["duration_days"],
                "source": "uploaded",
                "filename": up.name,
                "uploaded_at": datetime.fromtimestamp(stat.st_mtime).isoformat(),
                "size": stat.st_size,
            })
        elif name in BUILTIN_COURSE_SHEET_MAP:
            out.append({
                "course": name,
                "duration_days": c["duration_days"],
                "source": "builtin",
                "filename": f"{BUILTIN_COURSE_SHEET_MAP[name]} (integrat)",
                "uploaded_at": None,
                "size": None,
            })
        else:
            out.append({
                "course": name,
                "duration_days": c["duration_days"],
                "source": None,
                "filename": None,
                "uploaded_at": None,
                "size": None,
            })
    return out


def save_uploaded_template(course: str, filename: str, data: bytes) -> Path:
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXT:
        raise ValueError("Format acceptat: .xlsx sau .xlsm")
    # Remove any existing template for this course before writing the new one
    for old in UPLOAD_DIR.glob(f"{slugify(course)}.*"):
        try:
            old.unlink()
        except OSError:
            pass
    dest = UPLOAD_DIR / f"{slugify(course)}{ext}"
    dest.write_bytes(data)
    # Validate it can be opened by openpyxl
    try:
        openpyxl.load_workbook(dest, data_only=False, keep_vba=(ext == ".xlsm"))
    except Exception as e:
        dest.unlink(missing_ok=True)
        raise ValueError(f"Fișierul Excel nu poate fi deschis: {e}")
    return dest


def delete_uploaded_template(course: str) -> bool:
    p = uploaded_file_for(course)
    if not p:
        return False
    p.unlink()
    return True


def _substitute_placeholders(wb, mapping: Dict[str, str]) -> None:
    """Replace each placeholder token with its value everywhere in the workbook.
    Preserves all formatting because we only change cell.value strings."""
    for ws in wb.worksheets:
        for row in ws.iter_rows():
            for cell in row:
                v = cell.value
                if not isinstance(v, str) or "{{" not in v:
                    continue
                new_v = v
                for k, repl in mapping.items():
                    if k in new_v:
                        new_v = new_v.replace(k, repl)
                if new_v != v:
                    cell.value = new_v


def _prepare_builtin_workbook(course: str, location: str, start_date: date, hide_helpers: bool) -> Path:
    sheet_name = BUILTIN_COURSE_SHEET_MAP[course]
    tmpdir = Path(tempfile.mkdtemp(prefix="plan_"))
    src_copy = tmpdir / "plan_template.xlsm"
    shutil.copy(BUILTIN_TEMPLATE, src_copy)

    wb = openpyxl.load_workbook(src_copy, data_only=False, keep_vba=False)

    calc = wb["Calculator"]
    calc["B1"] = start_date
    calc["B1"].number_format = "DD.MM.YYYY"
    calc["B2"] = course
    calc["B4"] = location

    if sheet_name in wb.sheetnames:
        plan_ws = wb[sheet_name]
        for row in plan_ws.iter_rows():
            for c in row:
                v = c.value
                if isinstance(v, str) and v.startswith("="):
                    ref_up = v.replace("$", "").upper()
                    if any(tok in ref_up for tok in ("CALCULATOR!B1", "C7+", "A6+", "D7+", "=C7", "=A6", "=D7")):
                        c.number_format = "DD.MM.YYYY"

    # Drop other plan sheets
    for other in list(wb.sheetnames):
        if other in BUILTIN_COURSE_SHEET_MAP.values() and other != sheet_name:
            del wb[other]

    if hide_helpers:
        for sn in wb.sheetnames:
            if sn != sheet_name:
                wb[sn].sheet_state = "hidden"

    if sheet_name in wb.sheetnames:
        wb.active = wb.sheetnames.index(sheet_name)

    out_xlsx = tmpdir / "plan.xlsx"
    wb.save(out_xlsx)
    return out_xlsx


def _prepare_uploaded_workbook(course: str, location: str, address: str, start_date: date, end_date: date, duration_days: int) -> Path:
    src = uploaded_file_for(course)
    if src is None:
        raise ValueError(f"Niciun plan încărcat pentru '{course}'")

    tmpdir = Path(tempfile.mkdtemp(prefix="plan_"))
    src_copy = tmpdir / src.name
    shutil.copy(src, src_copy)
    keep_vba = src.suffix.lower() == ".xlsm"
    wb = openpyxl.load_workbook(src_copy, data_only=False, keep_vba=keep_vba)

    mapping = {
        "{{DATA_INCEPUT}}": start_date.strftime("%d.%m.%Y"),
        "{{DATA_FINAL}}": end_date.strftime("%d.%m.%Y"),
        "{{CURS}}": course,
        "{{DURATA_ZILE}}": str(duration_days),
        "{{LOCATIE}}": location,
        "{{ADRESA}}": address,
        "{{DATA_AZI}}": date.today().strftime("%d.%m.%Y"),
    }
    _substitute_placeholders(wb, mapping)

    out_ext = ".xlsx"  # always output xlsx
    out_xlsx = tmpdir / f"plan{out_ext}"
    wb.save(out_xlsx)
    return out_xlsx


def _convert_to_pdf(xlsx_path: Path) -> Path:
    env = os.environ.copy()
    env["HOME"] = str(xlsx_path.parent)
    result = subprocess.run(
        [
            "libreoffice", "--headless",
            "--convert-to", "pdf",
            "--outdir", str(xlsx_path.parent),
            str(xlsx_path),
        ],
        env=env,
        capture_output=True,
        timeout=90,
    )
    if result.returncode != 0:
        raise RuntimeError(f"LibreOffice conversion failed: {result.stderr.decode(errors='ignore')}")
    pdf_path = xlsx_path.with_suffix(".pdf")
    if not pdf_path.exists():
        raise RuntimeError("PDF not produced")
    return pdf_path


def generate_plan_xlsx(
    course: str, location: str, address: str,
    start_date: date, end_date: date, duration_days: int,
) -> Tuple[bytes, Path]:
    source = get_plan_source(course)
    if source == "uploaded":
        out = _prepare_uploaded_workbook(course, location, address, start_date, end_date, duration_days)
    elif source == "builtin":
        out = _prepare_builtin_workbook(course, location, start_date, hide_helpers=False)
    else:
        raise ValueError(f"Niciun plan disponibil pentru '{course}'")
    return out.read_bytes(), out.parent


def generate_plan_pdf(
    course: str, location: str, address: str,
    start_date: date, end_date: date, duration_days: int,
) -> Tuple[bytes, Path]:
    source = get_plan_source(course)
    if source == "uploaded":
        out = _prepare_uploaded_workbook(course, location, address, start_date, end_date, duration_days)
    elif source == "builtin":
        out = _prepare_builtin_workbook(course, location, start_date, hide_helpers=True)
    else:
        raise ValueError(f"Niciun plan disponibil pentru '{course}'")
    pdf_path = _convert_to_pdf(out)
    return pdf_path.read_bytes(), out.parent


# Backwards-compat alias (used by courses endpoint)
def courses_with_plan() -> list[str]:
    return list(BUILTIN_COURSE_SHEET_MAP.keys())


def get_plan_sheet_name(course: str) -> Optional[str]:
    return BUILTIN_COURSE_SHEET_MAP.get(course)
