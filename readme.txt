================================================================================
pedigree-project 구동 방법 (Windows / PowerShell)
================================================================================

구성
  - 백엔드: FastAPI (main.py) + ChromaDB + Ollama (qwen2.5:7b)
  - 프론트엔드: Next.js (frontend/)
  - 가계도: pedigreejs + d3 v4 (브라우저 CDN)

주소
  - 프론트엔드: http://localhost:3000
  - 백엔드 API:  http://127.0.0.1:8000
  - 가계도 API:  POST http://127.0.0.1:8000/api/pedigree


--------------------------------------------------------------------------------
1. 사전 준비
--------------------------------------------------------------------------------

1) Python 3.10 이상 (실제 인터프리터)
   PowerShell에서 아래가 "Python 3.x.x" 처럼 버전을 출력해야 합니다.
     python --version

   "Python" 한 줄만 나오고 실패하면 Windows Store 스텁입니다.
   설정 > 앱 > 고급 앱 설정 > 앱 실행 별칭 에서 python.exe / python3.exe 를 끄고,
   실제 python.exe 전체 경로를 사용하세요. 예:
     C:\Users\<사용자>\AppData\Local\Python\bin\python.exe

2) Node.js (npm 포함)
     node -v
     npm -v

3) Ollama 설치 후 모델 준비
     ollama pull qwen2.5:7b
     ollama serve
   (Ollama 앱을 실행 중이면 serve 는 생략 가능)


--------------------------------------------------------------------------------
2. 최초 1회: 백엔드 가상환경
--------------------------------------------------------------------------------

  cd C:\gntcs2

  python -m venv venv

  (python 이 스텁이면)
  & "C:\Users\<사용자>\AppData\Local\Python\bin\python.exe" -m venv venv

  Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
  .\venv\Scripts\Activate.ps1

  python -m pip install -U pip
  python -m pip install -r requirements.txt

프롬프트 앞에 (venv) 가 보이면 활성화된 상태입니다.

cmd.exe 를 쓰는 경우:
  venv\Scripts\activate.bat


--------------------------------------------------------------------------------
3. 최초 1회: 프론트엔드 패키지
--------------------------------------------------------------------------------

  cd C:\gntcs2\frontend
  npm install

'next' 은(는) 내부 또는 외부 명령... 오류는 npm install 을 안 한 상태입니다.
반드시 frontend 폴더에서 npm install 한 뒤 npm run dev 를 실행하세요.


--------------------------------------------------------------------------------
4. 매번 실행 (터미널 2개)
--------------------------------------------------------------------------------

[터미널 A] Ollama 가 켜져 있는지 확인한 뒤 FastAPI 실행

  cd C:\gntcs2
  Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
  .\venv\Scripts\Activate.ps1
  uvicorn main:app --reload

  확인: 브라우저에서 http://127.0.0.1:8000  → status: online

[터미널 B] Next.js 실행

  cd C:\gntcs2\frontend
  npm run dev

  확인: 브라우저에서 http://localhost:3000

사용
  1. 환자 대화 입력
  2. 형제자매 수 입력
  3. 가계도 생성 버튼 클릭
  백엔드가 Ollama 로 가족/질환을 추출하고 ChromaDB 로 질환 색을 매핑한 뒤
  오른쪽 캔버스에 가계도를 그립니다.


--------------------------------------------------------------------------------
5. 다른 프로젝트에서 같은 환경 재사용
--------------------------------------------------------------------------------

백엔드 템플릿
  - python -m venv venv
  - .\venv\Scripts\Activate.ps1   (PowerShell)
  - pip install -r requirements.txt
  - uvicorn <모듈>:app --reload

프론트엔드 템플릿
  - cd <프론트폴더>
  - npm install
  - npm run dev     (스크립트가 next 를 호출하므로 node_modules 가 있어야 함)

Windows 에서 자주 쓰는 규칙
  - python 은 Store 별칭이 아닌지 먼저 확인
  - 가상환경 활성화는 Activate.ps1 (PowerShell) / activate.bat (cmd)
  - Next.js 는 프로젝트 루트가 아니라 package.json 이 있는 폴더에서 실행
  - FastAPI + Next.js 는 CORS 와 API 주소(127.0.0.1:8000)를 맞출 것


--------------------------------------------------------------------------------
6. 문제 해결
--------------------------------------------------------------------------------

A. python -m venv venv 가 "Python" 만 출력하고 실패
   Windows Store python.exe 스텁입니다. 앱 실행 별칭을 끄거나 실제 python.exe
   전체 경로로 venv 를 만드세요.

B. .\venv\Scripts\activate 를 찾을 수 없음
   venv 폴더가 아직 없거나, PowerShell 에서는 Activate.ps1 을 써야 합니다.

C. 'next' 은(는) 내부 또는 외부 명령...
   C:\gntcs2\frontend 에서 npm install 후 다시 npm run dev

D. 가계도에 아무것도 안 보임
   - 백엔드(uvicorn)와 Ollama 가 모두 떠 있는지 확인
   - http://127.0.0.1:8000 이 열리는지 확인
   - 브라우저 개발자도구(F12) Network 에서 POST /api/pedigree 가 200 인지 확인
   - 버튼 클릭 전에는 빈 안내 문구만 나옵니다. 생성이 성공해야 캔버스가 렌더됩니다.

E. POST /api/pedigree 가 500
   Ollama 미실행, 모델 미설치(qwen2.5:7b), 또는 가상환경에 ollama/chromadb 미설치


--------------------------------------------------------------------------------
7. 주요 파일
--------------------------------------------------------------------------------

  main.py                          FastAPI 서버, POST /api/pedigree
  disease_mapper.py                ChromaDB 질환 매핑 + Ollama JSON 추출
  chroma_disease_db/               질환 벡터 DB (자동 생성)
  requirements.txt                 백엔드 패키지 목록
  frontend/src/app/page.tsx        입력 폼 + API 호출
  frontend/src/components/PedigreeCanvas.tsx   가계도 렌더링
================================================================================
