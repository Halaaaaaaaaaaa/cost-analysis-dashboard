# 임가공 비용 분석 대시보드

월별 임가공 비용 엑셀을 업로드해 누적 관리하고, 업체/국가/거래처별로 집계·시각화하는 사내 대시보드.

- 설계 문서: [`요구사항정의서.md`](./요구사항정의서.md), [`상세설계서.md`](./상세설계서.md)
- 스택: 프론트(HTML/CSS/JS + Chart.js) · API(Node.js/Express) · 임포터(Python) · DB(PostgreSQL)

## 구조
```
dashboard/
├─ frontend/        대시보드·로그인·업로드 화면 (정적)
├─ api/             Node.js Express (인증·집계 API·업로드 수신)
├─ importer/        Python 엑셀 파서·검증·적재
├─ db/schema.sql    DDL
├─ docker-compose.yml  개발용 PostgreSQL
└─ .env.example
```

## 로컬 실행 (개발) — DB 설치 불필요

서버/DB가 미확정이어도 **로컬은 SQLite(파일 DB) + 개발용 로그인**으로 추가 인프라 없이 실행됩니다.
(운영 전환 시 `DATABASE_URL`에 PostgreSQL을 지정하고 OAuth를 켜면 됩니다.)

### 1. 환경 변수
```bash
cp .env.example api/.env       # api/ 기준으로 .env 로드. DATABASE_URL 비우면 SQLite 자동
```
> 핵심 기본값: `DEV_FAKE_AUTH=true`(OAuth 생략), `DATABASE_URL` 비움(SQLite `data/dashboard.db`).

### 2. Python 임포터 의존성 (엑셀 파싱용)
```bash
cd importer
pip install -r requirements.txt
python make_sample.py          # 테스트용 샘플 엑셀 2개 생성(선택)
cd ..
```

### 3. API 서버
```bash
cd api
npm install
npm start                      # http://localhost:8080
```

### 4. 사용
1. `http://localhost:8080` → 로그인 화면
2. "개발용 로그인(DEV)" 클릭 → 관리자로 로그인 (`ADMIN_EMAILS`에 `DEV_FAKE_EMAIL` 포함 시 관리자)
3. 우상단 "엑셀 업로드" → 샘플 엑셀 업로드 → 대시보드 자동 반영

> **운영용 PostgreSQL로 테스트하려면**: `docker compose up -d` 후 `.env`의 `DATABASE_URL` 지정.

## 엑셀 형식
| 월 | 업체 | 작업내용 | 국가별 | 판매채널 | 비용 |
|----|------|---------|--------|---------|------|
| 2026.01 | 용마로지스 | ... | 글로벌 | 유럽 거래처 | 24716430 |

- '월'은 `YYYY.MM`. 동일 연·월 재업로드 시 **덮어쓰기**. 검증 오류 시 파일 전체 미적재.

## 운영 배포 (요약)
- DB: Cloud SQL(PostgreSQL) / 앱: Cloud Run(권장)
- `DEV_FAKE_AUTH` 제거, Google OAuth(`GOOGLE_CLIENT_ID/SECRET`) + `ALLOWED_DOMAIN` + `ADMIN_EMAILS` 설정
- 세션 스토어는 운영 시 `connect-pg-simple` 등 영속 스토어로 교체 권장
- 자세한 내용은 `상세설계서.md` 5·11장 참고
