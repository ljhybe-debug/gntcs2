from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from disease_mapper import generate_pedigree_data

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