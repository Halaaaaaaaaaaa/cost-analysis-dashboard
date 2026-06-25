# 임가공 비용 대시보드 — Node(API/서빙) + Python(엑셀 임포터) 단일 컨테이너
# Cloud Run 배포용. Node가 업로드 시 Python 임포터를 자식 프로세스로 실행하므로
# 한 이미지에 두 런타임을 함께 담는다.
FROM node:24-slim

# --- Python 3 런타임 + pip (임포터 실행용) ---
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-pip \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 1) Node 의존성 먼저 설치 (레이어 캐시 활용)
COPY api/package*.json ./api/
RUN cd api && npm install --omit=dev

# 2) Python 의존성 설치 (openpyxl, psycopg2-binary)
COPY importer/requirements.txt ./importer/
RUN pip3 install --no-cache-dir --break-system-packages -r importer/requirements.txt

# 3) 앱 소스 전체 복사 (.dockerignore 로 node_modules/data/.env 등 제외)
COPY . .

# 운영 기본값. PYTHON_BIN: Debian slim 은 'python' 이 없고 'python3' 이므로 명시.
ENV NODE_ENV=production \
    PYTHON_BIN=python3 \
    PORT=8080

EXPOSE 8080

# Node 앱 기준 디렉터리(api/)에서 서버 실행. config.rootDir = /app 로 해석됨.
WORKDIR /app/api
CMD ["node", "src/server.js"]
