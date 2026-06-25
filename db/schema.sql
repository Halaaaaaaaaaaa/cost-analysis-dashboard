-- 임가공 비용 분석 대시보드 — DB 스키마 (PostgreSQL)
-- 상세설계서 4.5 / 5 기준

-- 1) 업로드 이력 / 덮어쓰기 단위 -------------------------------------------
CREATE TABLE IF NOT EXISTS upload_batch (
    id          BIGSERIAL    PRIMARY KEY,
    file_name   VARCHAR(255) NOT NULL,
    year        SMALLINT     NOT NULL,
    month       SMALLINT     NOT NULL CHECK (month BETWEEN 1 AND 12),
    row_count   INT          NOT NULL DEFAULT 0,
    uploaded_by VARCHAR(255) NOT NULL,
    uploaded_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (year, month)
);

COMMENT ON TABLE  upload_batch             IS '엑셀 업로드 1건(연·월 단위)의 이력. 같은 연·월 재업로드 시 덮어쓰기의 기준 단위';
COMMENT ON COLUMN upload_batch.id          IS '배치 PK (자동 증가)';
COMMENT ON COLUMN upload_batch.file_name   IS '업로드된 원본 엑셀 파일명';
COMMENT ON COLUMN upload_batch.year        IS '대상 연도 (예: 2026)';
COMMENT ON COLUMN upload_batch.month       IS '대상 월 (1~12)';
COMMENT ON COLUMN upload_batch.row_count   IS '이 배치로 적재된 cost_entry 행 수';
COMMENT ON COLUMN upload_batch.uploaded_by IS '업로드한 사용자 이메일';
COMMENT ON COLUMN upload_batch.uploaded_at IS '업로드 시각 (서버 기준)';

-- 2) 비용 명세(팩트 테이블) ------------------------------------------------
CREATE TABLE IF NOT EXISTS cost_entry (
    id          BIGSERIAL    PRIMARY KEY,
    year        SMALLINT     NOT NULL,
    month       SMALLINT     NOT NULL CHECK (month BETWEEN 1 AND 12),
    vendor      VARCHAR(100) NOT NULL,
    work_desc   VARCHAR(255),
    country     VARCHAR(50)  NOT NULL,
    channel     VARCHAR(100) NOT NULL,
    cost        BIGINT       NOT NULL DEFAULT 0,
    upload_id   BIGINT       NOT NULL REFERENCES upload_batch(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

COMMENT ON TABLE  cost_entry            IS '비용 명세 팩트 테이블. 한 행 = 한 건의 임가공 비용 항목';
COMMENT ON COLUMN cost_entry.id         IS '명세 PK (자동 증가)';
COMMENT ON COLUMN cost_entry.year       IS '대상 연도 (예: 2026)';
COMMENT ON COLUMN cost_entry.month      IS '대상 월 (1~12)';
COMMENT ON COLUMN cost_entry.vendor     IS '업체 (임가공 수행 업체명)';
COMMENT ON COLUMN cost_entry.work_desc  IS '작업내용 (선택, NULL 허용)';
COMMENT ON COLUMN cost_entry.country    IS '국가별 구분';
COMMENT ON COLUMN cost_entry.channel    IS '판매채널(거래처)';
COMMENT ON COLUMN cost_entry.cost       IS '비용 금액 (원 단위 정수)';
COMMENT ON COLUMN cost_entry.upload_id  IS '소속 업로드 배치 FK. 배치 삭제 시 함께 삭제(CASCADE)';
COMMENT ON COLUMN cost_entry.created_at IS '행 생성 시각';

CREATE INDEX IF NOT EXISTS idx_cost_period  ON cost_entry (year, month);
CREATE INDEX IF NOT EXISTS idx_cost_vendor  ON cost_entry (year, month, vendor);
CREATE INDEX IF NOT EXISTS idx_cost_country ON cost_entry (year, month, country);
CREATE INDEX IF NOT EXISTS idx_cost_channel ON cost_entry (year, month, channel);

COMMENT ON INDEX idx_cost_period  IS '연·월 기간 필터/집계용';
COMMENT ON INDEX idx_cost_vendor  IS '연·월 + 업체 집계용';
COMMENT ON INDEX idx_cost_country IS '연·월 + 국가 집계용';
COMMENT ON INDEX idx_cost_channel IS '연·월 + 판매채널 집계용';

-- 3) 부문별 비고(※ 주석) ---------------------------------------------------
CREATE TABLE IF NOT EXISTS dimension_note (
    id        BIGSERIAL    PRIMARY KEY,
    dim_type  VARCHAR(20)  NOT NULL,
    dim_name  VARCHAR(100) NOT NULL,
    note      TEXT,
    UNIQUE (dim_type, dim_name)
);

COMMENT ON TABLE  dimension_note          IS '부문(업체/국가/채널)별 비고 메모. 대시보드에 ※ 주석으로 표시';
COMMENT ON COLUMN dimension_note.id       IS '비고 PK (자동 증가)';
COMMENT ON COLUMN dimension_note.dim_type IS '부문 종류: ''vendor'' | ''country'' | ''channel''';
COMMENT ON COLUMN dimension_note.dim_name IS '부문 값 이름 (예: 특정 업체명/국가명/채널명)';
COMMENT ON COLUMN dimension_note.note     IS '해당 부문에 대한 비고 내용';

-- 4) 권한(선택) ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS app_user (
    email VARCHAR(255) PRIMARY KEY,
    role  VARCHAR(10)  NOT NULL DEFAULT 'viewer'
);

COMMENT ON TABLE  app_user       IS '앱 사용자 권한 (선택적). 미등록 시 환경변수 ADMIN_EMAILS/ALLOWED_DOMAIN 정책을 따름';
COMMENT ON COLUMN app_user.email IS '사용자 이메일 (PK)';
COMMENT ON COLUMN app_user.role  IS '권한: ''admin''(수정 가능) | ''viewer''(읽기 전용). 기본 viewer';
