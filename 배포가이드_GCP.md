# GCP 배포 가이드 (Cloud Run + Cloud SQL)

> 프로젝트: `imga-cost-dash-heyshyun` · 리전: `asia-northeast3`(서울)
> 이 문서는 실제 값이 채워진 명령 모음입니다. 위에서부터 순서대로 실행하세요.
> `★` 표시는 **본인 값으로 바꿔야 하는 부분**입니다.

---

## 0. 한 번만: 변수 정리 (참고용)

| 항목 | 값 |
|---|---|
| 프로젝트 ID | `imga-cost-dash-heyshyun` |
| 리전 | `asia-northeast3` |
| Cloud SQL 인스턴스 | `imga-db` |
| 인스턴스 연결이름 | `imga-cost-dash-heyshyun:asia-northeast3:imga-db` |
| DB 이름 | `dashboard` |
| 이미지 경로 | `asia-northeast3-docker.pkg.dev/imga-cost-dash-heyshyun/app/dashboard` |
| ★ 회사 도메인 | (예: `tisquare.com`) |
| ★ 관리자 이메일 | (예: `admin@tisquare.com`) |

---

## 1. 기능(API) 켜기  ※ 이미 했으면 건너뛰기

```
gcloud services enable run.googleapis.com
gcloud services enable sqladmin.googleapis.com
gcloud services enable artifactregistry.googleapis.com
gcloud services enable cloudbuild.googleapis.com
gcloud services enable secretmanager.googleapis.com
```

---

## 2. Cloud SQL (PostgreSQL) 생성

```
gcloud sql instances create imga-db --database-version=POSTGRES_16 --tier=db-f1-micro --region=asia-northeast3 --storage-size=10GB
```
☞ 2~5분 걸립니다.

```
gcloud sql users set-password postgres --instance=imga-db --password=★DB비밀번호
gcloud sql databases create dashboard --instance=imga-db
```
> ★DB비밀번호: 영문·숫자 위주로(특수문자 `@ : / ?` 는 연결문자열을 깨뜨릴 수 있으니 피하기).

---

## 3. 비밀값을 Secret Manager에 저장

Node·Python 모두 `DATABASE_URL`(연결 문자열) 하나만 읽으므로, **연결 문자열 통째로** 비밀로 저장합니다.

연결 문자열 형식 (★DB비밀번호만 교체):
```
postgresql://postgres:★DB비밀번호@/dashboard?host=/cloudsql/imga-cost-dash-heyshyun:asia-northeast3:imga-db
```

저장 (Windows 터미널에서 `★` 부분만 바꿔 한 줄씩):
```
echo postgresql://postgres:★DB비밀번호@/dashboard?host=/cloudsql/imga-cost-dash-heyshyun:asia-northeast3:imga-db| gcloud secrets create database-url --data-file=-
echo ★OAuth클라이언트시크릿| gcloud secrets create oauth-secret --data-file=-
echo ★랜덤한긴문자열아무거나| gcloud secrets create session-secret --data-file=-
```
> OAuth 시크릿은 4단계(아래)에서 발급받은 값입니다. 먼저 4단계를 끝내고 와서 채워도 됩니다.

---

## 4. 구글 로그인(OAuth) 자격증명  ※ 웹 콘솔에서

1. https://console.cloud.google.com/apis/credentials/consent
   - User Type **Internal(내부)** → 회사 Workspace 도메인 계정만 로그인 가능
   - (개인 Gmail 프로젝트라 Internal이 안 보이면 External + 테스트 사용자로 대체 — 배포 후 안내)
2. https://console.cloud.google.com/apis/credentials → **사용자 인증 정보 만들기 → OAuth 클라이언트 ID**
   - 유형: **웹 애플리케이션**
   - 승인된 리디렉션 URI: 일단 `http://localhost:8080/auth/google/callback` (배포 후 7단계에서 진짜 주소 추가)
   - 발급된 **클라이언트 ID**(7단계에서 사용)와 **클라이언트 시크릿**(3단계 `oauth-secret`) 메모

---

## 5. 컨테이너 빌드 & 업로드

```
gcloud artifacts repositories create app --repository-format=docker --location=asia-northeast3
```
(저장소는 한 번만 생성)

프로젝트 루트(`dashboard/`, Dockerfile 있는 곳)에서:
```
gcloud builds submit --tag asia-northeast3-docker.pkg.dev/imga-cost-dash-heyshyun/app/dashboard
```
☞ 처음엔 3~6분. 끝에 `SUCCESS` 나오면 OK.

---

## 6. DB 스키마(테이블) 적용  ※ 최초 1회

Cloud SQL Postgres에는 테이블이 아직 없으므로 `db/schema.sql`을 한 번 넣어줍니다.
가장 쉬운 방법 — Cloud SQL Studio(웹):
1. https://console.cloud.google.com/sql/instances/imga-db/studio
2. DB `dashboard`, 사용자 `postgres`, 비밀번호로 로그인
3. `db/schema.sql` 내용 전체를 붙여넣고 실행(RUN)

(또는 터미널: `gcloud sql connect imga-db --user=postgres --database=dashboard` 후 SQL 붙여넣기)

---

## 7. Cloud Run 배포

★ 3곳(클라이언트ID, 도메인, 관리자이메일)을 본인 값으로 바꿔 **한 줄로** 실행:
```
gcloud run deploy dashboard --image asia-northeast3-docker.pkg.dev/imga-cost-dash-heyshyun/app/dashboard --region asia-northeast3 --allow-unauthenticated --add-cloudsql-instances imga-cost-dash-heyshyun:asia-northeast3:imga-db --set-env-vars NODE_ENV=production,ALLOWED_DOMAIN=★회사도메인.com,ADMIN_EMAILS=★admin@회사도메인.com,GOOGLE_CLIENT_ID=★클라이언트ID --set-secrets DATABASE_URL=database-url:latest,GOOGLE_CLIENT_SECRET=oauth-secret:latest,SESSION_SECRET=session-secret:latest
```

배포 끝에 `Service URL: https://dashboard-xxxx.run.app` 가 나옵니다. 그 주소로:
- **콜백 URL 추가**: GOOGLE_CALLBACK_URL 환경변수도 같이 넣어야 OAuth가 정확한 주소로 돌아옵니다. 주소 확인 후 한 번 더:
```
gcloud run services update dashboard --region asia-northeast3 --update-env-vars GOOGLE_CALLBACK_URL=https://dashboard-xxxx.run.app/auth/google/callback
```
- 4단계 OAuth 자격증명의 **승인된 리디렉션 URI**에
  `https://dashboard-xxxx.run.app/auth/google/callback` 추가 저장

---

## 8. 접속 확인

`https://dashboard-xxxx.run.app` → 회사 구글 계정 로그인 → 대시보드 표시 ✅
(관리자 계정은 우상단 "엑셀 업로드" 보임 / 일반 계정은 안 보임)

---

## ⚠️ 운영 체크리스트
- `DEV_FAKE_AUTH` 는 배포 명령에 **넣지 않음** → 자동으로 꺼짐(로그인 우회 방지). 절대 켜지 말 것.
- 첫 데이터는 로그인 후 실제 `YYYY.MM` 엑셀을 업로드하면 채워집니다. (로컬의 더미 데이터는 포함 안 됨)
- 비용: Cloud SQL `db-f1-micro` 가 월 과금의 대부분(약 $8~10). 안 쓰면 `gcloud sql instances delete imga-db` 로 정리 가능.
