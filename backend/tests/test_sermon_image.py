"""Tests for sermon-image upload feature (iteration 2)."""
import io
import os
import struct
import zlib
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://ministry-tracker-14.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_EMAIL = "pastor@example.com"
DEMO_PASSWORD = "sermon123"


def _png_bytes(size_bytes=200):
    """Create a small but valid PNG (1x1) then pad after IEND if size_bytes requested."""
    sig = b"\x89PNG\r\n\x1a\n"
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    ihdr = chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
    raw = b"\x00\xff\xff\xff"
    idat = chunk(b"IDAT", zlib.compress(raw))
    iend = chunk(b"IEND", b"")
    data = sig + ihdr + idat + iend
    if size_bytes > len(data):
        data += b"\x00" * (size_bytes - len(data))
    return data


@pytest.fixture(scope="module")
def token():
    r = requests.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASSWORD}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="module")
def second_user_token():
    """Register a second user for per-user isolation testing."""
    email = "TEST_other_user@example.com"
    payload = {"email": email, "password": "secret123", "name": "Other"}
    r = requests.post(f"{API}/auth/register", json=payload, timeout=30)
    if r.status_code == 400:
        r = requests.post(f"{API}/auth/login", json={"email": email, "password": "secret123"}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["token"]


# ---------- Upload endpoint ----------
class TestUploadSermonImage:
    def test_upload_image_success(self, auth_headers):
        png = _png_bytes()
        files = {"file": ("test.png", png, "image/png")}
        r = requests.post(f"{API}/uploads/sermon-image", files=files, headers=auth_headers, timeout=60)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "path" in data and isinstance(data["path"], str) and data["path"]
        assert "size" in data
        # store path for later tests via module-level attribute
        TestUploadSermonImage.uploaded_path = data["path"]
        TestUploadSermonImage.uploaded_bytes = png

    def test_upload_without_auth_returns_401(self):
        png = _png_bytes()
        files = {"file": ("test.png", png, "image/png")}
        r = requests.post(f"{API}/uploads/sermon-image", files=files, timeout=30)
        assert r.status_code == 401

    def test_upload_non_image_returns_400(self, auth_headers):
        files = {"file": ("test.txt", b"hello world", "text/plain")}
        r = requests.post(f"{API}/uploads/sermon-image", files=files, headers=auth_headers, timeout=30)
        assert r.status_code == 400
        assert "image" in r.text.lower()

    def test_upload_oversize_returns_400(self, auth_headers):
        big = b"\x89PNG\r\n\x1a\n" + b"\x00" * (5 * 1024 * 1024 + 1024)
        files = {"file": ("big.png", big, "image/png")}
        r = requests.post(f"{API}/uploads/sermon-image", files=files, headers=auth_headers, timeout=60)
        assert r.status_code == 400
        assert "5" in r.text or "MB" in r.text.lower() or "small" in r.text.lower()


# ---------- File download endpoint ----------
class TestFileDownload:
    def test_download_with_query_token(self, token):
        path = getattr(TestUploadSermonImage, "uploaded_path", None)
        assert path, "Previous upload test must have run"
        r = requests.get(f"{API}/files/{path}", params={"auth": token}, timeout=30)
        assert r.status_code == 200, r.text
        assert r.headers.get("Content-Type", "").startswith("image/")
        assert len(r.content) > 0

    def test_download_with_bearer_header(self, auth_headers):
        path = getattr(TestUploadSermonImage, "uploaded_path", None)
        assert path
        r = requests.get(f"{API}/files/{path}", headers=auth_headers, timeout=30)
        assert r.status_code == 200
        assert r.headers.get("Content-Type", "").startswith("image/")

    def test_download_no_auth_returns_401(self):
        path = getattr(TestUploadSermonImage, "uploaded_path", None)
        assert path
        r = requests.get(f"{API}/files/{path}", timeout=30)
        assert r.status_code == 401

    def test_download_other_user_returns_404(self, second_user_token):
        path = getattr(TestUploadSermonImage, "uploaded_path", None)
        assert path
        r = requests.get(f"{API}/files/{path}", params={"auth": second_user_token}, timeout=30)
        assert r.status_code == 404


# ---------- Sermon model with image_path ----------
class TestSermonImagePath:
    created_id = None

    def test_create_sermon_with_image_path(self, auth_headers):
        path = getattr(TestUploadSermonImage, "uploaded_path", None)
        assert path
        payload = {
            "title": "TEST_Sermon_With_Image",
            "church": "TEST_Church",
            "city": "Springfield",
            "state": "IL",
            "date": "2025-01-15",
            "scripture": "John 1:1",
            "series": "",
            "attendance": 50,
            "notes": "",
            "image_path": path,
        }
        r = requests.post(f"{API}/sermons", json=payload, headers=auth_headers, timeout=30)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["image_path"] == path
        assert data["title"] == "TEST_Sermon_With_Image"
        TestSermonImagePath.created_id = data["id"]

    def test_get_sermon_returns_image_path(self, auth_headers):
        sid = TestSermonImagePath.created_id
        assert sid
        r = requests.get(f"{API}/sermons/{sid}", headers=auth_headers, timeout=30)
        assert r.status_code == 200
        assert r.json()["image_path"] == getattr(TestUploadSermonImage, "uploaded_path")

    def test_list_sermons_includes_image_path(self, auth_headers):
        r = requests.get(f"{API}/sermons", headers=auth_headers, timeout=30)
        assert r.status_code == 200
        found = next((s for s in r.json() if s["id"] == TestSermonImagePath.created_id), None)
        assert found is not None
        assert found["image_path"] == getattr(TestUploadSermonImage, "uploaded_path")

    def test_update_sermon_clear_image_path(self, auth_headers):
        sid = TestSermonImagePath.created_id
        assert sid
        payload = {
            "title": "TEST_Sermon_With_Image",
            "church": "TEST_Church",
            "city": "Springfield",
            "state": "IL",
            "date": "2025-01-15",
            "scripture": "John 1:1",
            "series": "",
            "attendance": 50,
            "notes": "",
            "image_path": "",
        }
        r = requests.put(f"{API}/sermons/{sid}", json=payload, headers=auth_headers, timeout=30)
        assert r.status_code == 200
        assert r.json()["image_path"] == ""
        # Verify persistence
        g = requests.get(f"{API}/sermons/{sid}", headers=auth_headers, timeout=30)
        assert g.json()["image_path"] == ""

    def test_cleanup_delete(self, auth_headers):
        sid = TestSermonImagePath.created_id
        if sid:
            requests.delete(f"{API}/sermons/{sid}", headers=auth_headers, timeout=30)
