from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import io
import csv
import uuid
import logging
import bcrypt
import jwt
import requests
from datetime import datetime, timezone, timedelta
from typing import List, Optional

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, Query, UploadFile, File, Header
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict


# ---------- DB ----------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# ---------- App ----------
app = FastAPI(title="Sermon Tracker API")
api_router = APIRouter(prefix="/api")

JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = 60 * 24 * 7  # one week


# ---------- Models ----------
class UserPublic(BaseModel):
    id: str
    email: EmailStr
    name: str
    created_at: datetime


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=1, max_length=80)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class AuthResponse(BaseModel):
    user: UserPublic
    token: str


class SermonBase(BaseModel):
    model_config = ConfigDict(extra="ignore")
    title: str = Field(min_length=1, max_length=200)
    church: str = Field(min_length=1, max_length=200)
    city: str = Field(min_length=1, max_length=100)
    state: str = Field(min_length=1, max_length=80)
    date: str  # ISO date YYYY-MM-DD
    scripture: Optional[str] = ""
    series: Optional[str] = ""
    attendance: Optional[int] = 0
    notes: Optional[str] = ""
    image_path: Optional[str] = ""


class SermonCreate(SermonBase):
    pass


class SermonUpdate(SermonBase):
    pass


class Sermon(SermonBase):
    id: str
    user_id: str
    created_at: datetime
    updated_at: datetime


# ---------- Auth helpers ----------
def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_MINUTES),
        "type": "access",
    }
    return jwt.encode(payload, os.environ["JWT_SECRET"], algorithm=JWT_ALGORITHM)


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user.pop("password_hash", None)
        user.pop("_id", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


def user_to_public(u: dict) -> UserPublic:
    created = u.get("created_at")
    if isinstance(created, str):
        created = datetime.fromisoformat(created)
    return UserPublic(id=u["id"], email=u["email"], name=u.get("name", ""), created_at=created)


def set_auth_cookie(response: Response, token: str):
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=ACCESS_TOKEN_MINUTES * 60,
        path="/",
    )


# ---------- Object Storage ----------
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"
APP_NAME = "pulpit-log"
_storage_key: Optional[str] = None


def init_storage() -> Optional[str]:
    global _storage_key
    if _storage_key:
        return _storage_key
    emergent_key = os.environ.get("EMERGENT_LLM_KEY")
    if not emergent_key:
        return None
    try:
        resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": emergent_key}, timeout=30)
        resp.raise_for_status()
        _storage_key = resp.json()["storage_key"]
        return _storage_key
    except Exception as e:
        logging.error(f"Storage init failed: {e}")
        return None


def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    if not key:
        raise HTTPException(status_code=503, detail="Storage unavailable")
    resp = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data, timeout=120,
    )
    if resp.status_code == 403:
        # refresh and retry once
        global _storage_key
        _storage_key = None
        key = init_storage()
        if not key:
            raise HTTPException(status_code=503, detail="Storage unavailable")
        resp = requests.put(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": key, "Content-Type": content_type},
            data=data, timeout=120,
        )
    resp.raise_for_status()
    return resp.json()


def get_object(path: str) -> tuple[bytes, str]:
    key = init_storage()
    if not key:
        raise HTTPException(status_code=503, detail="Storage unavailable")
    resp = requests.get(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key}, timeout=60,
    )
    if resp.status_code == 403:
        global _storage_key
        _storage_key = None
        key = init_storage()
        if not key:
            raise HTTPException(status_code=503, detail="Storage unavailable")
        resp = requests.get(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": key}, timeout=60,
        )
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"}
EXT_MAP = {"image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB


# ---------- Auth endpoints ----------
@api_router.post("/auth/register", response_model=AuthResponse)
async def register(payload: RegisterIn, response: Response):
    email = payload.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    doc = {
        "id": user_id,
        "email": email,
        "name": payload.name.strip(),
        "password_hash": hash_password(payload.password),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    token = create_access_token(user_id, email)
    set_auth_cookie(response, token)
    return AuthResponse(user=user_to_public(doc), token=token)


@api_router.post("/auth/login", response_model=AuthResponse)
async def login(payload: LoginIn, response: Response):
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"], email)
    set_auth_cookie(response, token)
    return AuthResponse(user=user_to_public(user), token=token)


@api_router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}


@api_router.get("/auth/me", response_model=UserPublic)
async def me(user: dict = Depends(get_current_user)):
    return user_to_public(user)


# ---------- File endpoints ----------
async def get_user_from_token_str(token: str) -> dict:
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        user.pop("password_hash", None)
        user.pop("_id", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


@api_router.post("/uploads/sermon-image")
async def upload_sermon_image(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Only JPG, PNG, GIF or WebP images are allowed")
    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Image must be 5 MB or smaller")
    ext = EXT_MAP.get(file.content_type, "bin")
    path = f"{APP_NAME}/sermons/{user['id']}/{uuid.uuid4()}.{ext}"
    result = put_object(path, data, file.content_type)
    canonical_path = result.get("path", path)
    await db.files.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "storage_path": canonical_path,
        "original_filename": file.filename,
        "content_type": file.content_type,
        "size": result.get("size", len(data)),
        "is_deleted": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"path": canonical_path, "size": result.get("size", len(data))}


@api_router.get("/files/{path:path}")
async def download_file(
    path: str,
    authorization: Optional[str] = Header(None),
    auth: Optional[str] = Query(None),
):
    token = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
    elif auth:
        token = auth
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    user = await get_user_from_token_str(token)
    record = await db.files.find_one({"storage_path": path, "is_deleted": False})
    if not record or record.get("user_id") != user["id"]:
        raise HTTPException(status_code=404, detail="File not found")
    data, content_type = get_object(path)
    return Response(content=data, media_type=record.get("content_type", content_type))


# ---------- Sermon endpoints ----------
def sermon_doc_to_model(doc: dict) -> Sermon:
    doc = {**doc}
    doc.pop("_id", None)
    for k in ("created_at", "updated_at"):
        if isinstance(doc.get(k), str):
            doc[k] = datetime.fromisoformat(doc[k])
    return Sermon(**doc)


@api_router.post("/sermons", response_model=Sermon)
async def create_sermon(payload: SermonCreate, user: dict = Depends(get_current_user)):
    now = datetime.now(timezone.utc)
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        **payload.model_dump(),
        "created_at": now.isoformat(),
        "updated_at": now.isoformat(),
    }
    await db.sermons.insert_one(doc)
    return sermon_doc_to_model(doc)


@api_router.get("/sermons", response_model=List[Sermon])
async def list_sermons(
    user: dict = Depends(get_current_user),
    q: Optional[str] = None,
    church: Optional[str] = None,
    state: Optional[str] = None,
    series: Optional[str] = None,
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
):
    query: dict = {"user_id": user["id"]}
    if church:
        query["church"] = church
    if state:
        query["state"] = state
    if series:
        query["series"] = series
    if from_date or to_date:
        date_q: dict = {}
        if from_date:
            date_q["$gte"] = from_date
        if to_date:
            date_q["$lte"] = to_date
        query["date"] = date_q
    if q:
        regex = {"$regex": q, "$options": "i"}
        query["$or"] = [
            {"title": regex},
            {"church": regex},
            {"city": regex},
            {"state": regex},
            {"scripture": regex},
            {"series": regex},
            {"notes": regex},
        ]
    cursor = db.sermons.find(query, {"_id": 0}).sort("date", -1)
    docs = await cursor.to_list(2000)
    return [sermon_doc_to_model(d) for d in docs]


@api_router.get("/sermons/stats")
async def sermons_stats(user: dict = Depends(get_current_user)):
    cursor = db.sermons.find({"user_id": user["id"]}, {"_id": 0})
    sermons = await cursor.to_list(5000)
    total = len(sermons)
    churches = {}
    states = {}
    cities = set()
    by_month: dict = {}
    total_attendance = 0
    for s in sermons:
        churches[s["church"]] = churches.get(s["church"], 0) + 1
        states[s["state"]] = states.get(s["state"], 0) + 1
        cities.add(f"{s['city']}, {s['state']}")
        total_attendance += int(s.get("attendance") or 0)
        date_str = s.get("date", "")
        if len(date_str) >= 7:
            month_key = date_str[:7]
            by_month[month_key] = by_month.get(month_key, 0) + 1

    top_churches = sorted(
        [{"name": k, "count": v} for k, v in churches.items()],
        key=lambda x: x["count"], reverse=True
    )[:5]
    top_states = sorted(
        [{"name": k, "count": v} for k, v in states.items()],
        key=lambda x: x["count"], reverse=True
    )
    by_month_list = sorted(
        [{"month": k, "count": v} for k, v in by_month.items()],
        key=lambda x: x["month"]
    )
    return {
        "total": total,
        "unique_churches": len(churches),
        "unique_states": len(states),
        "unique_cities": len(cities),
        "total_attendance": total_attendance,
        "top_churches": top_churches,
        "by_state": top_states,
        "by_month": by_month_list,
    }


@api_router.get("/sermons/export")
async def export_sermons(user: dict = Depends(get_current_user)):
    cursor = db.sermons.find({"user_id": user["id"]}, {"_id": 0}).sort("date", -1)
    docs = await cursor.to_list(5000)
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Date", "Title", "Church", "City", "State", "Scripture", "Series", "Attendance", "Notes"])
    for d in docs:
        writer.writerow([
            d.get("date", ""), d.get("title", ""), d.get("church", ""),
            d.get("city", ""), d.get("state", ""), d.get("scripture", ""),
            d.get("series", ""), d.get("attendance", 0), d.get("notes", ""),
        ])
    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=sermons.csv"},
    )


@api_router.get("/sermons/{sermon_id}", response_model=Sermon)
async def get_sermon(sermon_id: str, user: dict = Depends(get_current_user)):
    doc = await db.sermons.find_one({"id": sermon_id, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Sermon not found")
    return sermon_doc_to_model(doc)


@api_router.put("/sermons/{sermon_id}", response_model=Sermon)
async def update_sermon(sermon_id: str, payload: SermonUpdate, user: dict = Depends(get_current_user)):
    existing = await db.sermons.find_one({"id": sermon_id, "user_id": user["id"]})
    if not existing:
        raise HTTPException(status_code=404, detail="Sermon not found")
    update = payload.model_dump()
    update["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.sermons.update_one({"id": sermon_id}, {"$set": update})
    doc = await db.sermons.find_one({"id": sermon_id}, {"_id": 0})
    return sermon_doc_to_model(doc)


@api_router.delete("/sermons/{sermon_id}")
async def delete_sermon(sermon_id: str, user: dict = Depends(get_current_user)):
    res = await db.sermons.delete_one({"id": sermon_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Sermon not found")
    return {"ok": True}


@api_router.get("/")
async def root():
    return {"ok": True, "service": "sermon-tracker"}


# ---------- Startup ----------
@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.sermons.create_index([("user_id", 1), ("date", -1)])
    await db.files.create_index([("user_id", 1), ("storage_path", 1)])
    # Init object storage (best effort, logs on failure)
    init_storage()
    # Seed admin / demo user
    admin_email = os.environ.get("ADMIN_EMAIL", "pastor@example.com").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "sermon123")
    existing = await db.users.find_one({"email": admin_email})
    if existing is None:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "name": "Pastor",
            "password_hash": hash_password(admin_password),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one(
            {"email": admin_email},
            {"$set": {"password_hash": hash_password(admin_password)}},
        )


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)
