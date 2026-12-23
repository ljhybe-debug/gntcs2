import json
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from disease_mapper import generate_pedigree_data

SESSIONS_DIR = Path("./sessions")

app = FastAPI(title="Pedigree Data Provider API")

# 프론트엔드(Next.js 등)와의 데이터 통신을 위한 CORS 허용 설정
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 실제 서비스 환경에서는 특정 도메인(예: http://localhost:3000)으로 제한 가능
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 클라이언트 입력 데이터 구조 정의
class DialogueRequest(BaseModel):
    dialogue: str
    sibling_count: int = 0
    interview: dict | None = None

class SessionSave(BaseModel):
    messages: list
    flow: dict
    sibling_count: int = 0
    dataset: list = []
    title: str = ""

@app.get("/")
def read_root():
    return {"status": "online", "message": "Pedigree Mapping API Server is running."}

@app.post("/api/pedigree")
def create_pedigree(req: DialogueRequest):
    try:
        # disease_mapper.py의 핵심 함수 호출
        dataset = generate_pedigree_data(
            patient_dialogue=req.dialogue,
            sibling_count=req.sibling_count,
            interview=req.interview,
        )
        return {
            "status": "success",
            "count": len(dataset),
            "dataset": dataset
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

def _session_path(session_id: str) -> Path:
    name = Path(session_id).name
    if not name or name != session_id or ".." in name:
        raise HTTPException(status_code=400, detail="invalid session id")
    if not name.endswith(".json"):
        name = f"{name}.json"
    return SESSIONS_DIR / name

def _clean_title(title: str) -> str:
    cleaned = " ".join((title or "").split())
    if not cleaned:
        raise HTTPException(status_code=400, detail="저장 제목을 입력해 주세요.")
    if len(cleaned) > 80:
        raise HTTPException(status_code=400, detail="저장 제목은 80자까지 입력할 수 있습니다.")
    return cleaned

@app.post("/api/session")
def save_session(body: SessionSave):
    title = _clean_title(body.title)
    SESSIONS_DIR.mkdir(exist_ok=True)
    session_id = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    payload = body.model_dump()
    payload["title"] = title
    payload["id"] = session_id
    payload["saved_at"] = datetime.now().isoformat(timespec="seconds")
    (SESSIONS_DIR / f"{session_id}.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return {
        "status": "success",
        "id": session_id,
        "saved_at": payload["saved_at"],
        "title": title,
    }

@app.get("/api/session")
def list_sessions():
    if not SESSIONS_DIR.exists():
        return {"status": "success", "sessions": []}
    sessions = []
    for path in sorted(SESSIONS_DIR.glob("*.json"), reverse=True):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        sessions.append({
            "id": data.get("id", path.stem),
            "saved_at": data.get("saved_at"),
            "title": data.get("title") or "",
        })
    return {"status": "success", "sessions": sessions[:20]}

@app.get("/api/session/{session_id}")
def load_session(session_id: str):
    path = _session_path(session_id if session_id.endswith(".json") else f"{session_id}.json")
    if not path.exists():
        raise HTTPException(status_code=404, detail="saved session not found")
    return json.loads(path.read_text(encoding="utf-8"))

@app.delete("/api/session/{session_id}")
def delete_session(session_id: str):
    path = _session_path(session_id if session_id.endswith(".json") else f"{session_id}.json")
    if not path.exists():
        raise HTTPException(status_code=404, detail="saved session not found")
    path.unlink()
    return {"status": "success", "id": path.stem}