"""Backend API tests for Planificator Cursuri Reflexovital."""
import os
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://workbook-web-1.preview.emergentagent.com").rstrip("/")

EXPECTED_COURSES = {
    "Coafor": 167,
    "Cosmetician": 167,
    "Cosmetician - infrumusetare Gene si Sprancene": 13,
    "Cosmetician - Realizarea epilarii": 41,
    "Cosmetician - Tratamente Cosmetice": 92,
    "Extensii Gene": 7,
    "Formator": 31,
    "Frizer": 83,
    "Instructor": 31,
    "Machior Calificare": 125,
    "Machior Initiere": 34,
    "Masaj Reflexogen": 48,
    "Masaj Terapeutic": 90,
    "Maseur Calificare": 195,
    "Maseur Intretinere si relaxare": 55,
    "Operator - Aparatura remodelare corporala": 55,
    "Operator - Epilare definitiva": 31,
    "Stilist protezist de unghii - calificare": 125,
    "Stilist protezist de unghii - initiere": 27,
}


@pytest.fixture
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def test_root(api):
    r = api.get(f"{BASE_URL}/api/")
    assert r.status_code == 200
    assert "message" in r.json()


def test_courses_count_and_schema(api):
    r = api.get(f"{BASE_URL}/api/courses")
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)
    assert len(data) == 19
    for c in data:
        assert set(c.keys()) == {"name", "duration_days"}
        assert isinstance(c["name"], str)
        assert isinstance(c["duration_days"], int)


def test_courses_alphabetical_sorted(api):
    data = api.get(f"{BASE_URL}/api/courses").json()
    names = [c["name"] for c in data]
    assert names == sorted(names, key=lambda s: s.lower())


def test_courses_durations_match_excel(api):
    data = api.get(f"{BASE_URL}/api/courses").json()
    got = {c["name"]: c["duration_days"] for c in data}
    assert got == EXPECTED_COURSES
