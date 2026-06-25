"""
엑셀 임포터 — 파싱 · 검증 · 덮어쓰기 적재 (상세설계서 5장).

사용:
  python importer.py --file "비용 처리_202601.xlsx" --uploader admin@example.com

출력: JSON (stdout). 성공 시 status=ok, 검증 실패 시 status=rejected.
종료코드: 0=성공, 2=검증실패, 3=파일/시스템오류
DB 접속: 환경변수 DATABASE_URL (예: postgresql://user:pw@host:5432/db)
"""
import argparse
import json
import os
import sys

# Windows 기본 콘솔이 cp949여도 JSON(UTF-8)을 안전하게 출력하도록 강제
try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:  # noqa: BLE001
    pass

from openpyxl import load_workbook  # noqa: E402

from validators import (
    HEADER_MAP,
    REQUIRED_HEADERS,
    clean_text,
    is_blank_row,
    parse_cost,
    parse_year_month,
)


def find_header(ws):
    """헤더 행을 탐색해 (헤더행번호, {내부키: 열인덱스}) 반환. '월'과 '비용' 포함 행 기준."""
    for row in ws.iter_rows(min_row=1, max_row=20):
        labels = {clean_text(c.value): c.column for c in row if c.value is not None}
        if "월" in labels and "비용" in labels:
            missing = [h for h in REQUIRED_HEADERS if h not in labels]
            if missing:
                raise ValueError(f"필수 헤더 누락: {', '.join(missing)}")
            col_map = {HEADER_MAP[name]: idx for name, idx in labels.items() if name in HEADER_MAP}
            return row[0].row, col_map
    raise ValueError("헤더 행(월·비용 포함)을 찾을 수 없음")


def parse_and_validate(path):
    """엑셀 파싱 → (rows, errors). rows: 검증 통과한 dict 목록."""
    wb = load_workbook(path, data_only=True, read_only=True)
    ws = wb.active
    header_row, col = find_header(ws)

    rows, errors = [], []
    for r in ws.iter_rows(min_row=header_row + 1):
        values = {c.column: c.value for c in r}
        cells = [values.get(col[k]) for k in ("ym", "vendor", "work_desc", "country", "channel", "cost")]
        if is_blank_row(cells):
            continue
        excel_row = r[0].row

        try:
            year, month = parse_year_month(values.get(col["ym"]))
        except ValueError as e:
            errors.append({"row": excel_row, "field": "월", "value": str(values.get(col["ym"])), "reason": str(e)})
            continue

        vendor = clean_text(values.get(col["vendor"]))
        country = clean_text(values.get(col["country"]))
        channel = clean_text(values.get(col["channel"]))
        work_desc = clean_text(values.get(col.get("work_desc"))) if "work_desc" in col else ""

        # (필드라벨, 원본셀값, 사유) 형태로 오류 수집
        row_errs = []
        if not vendor:
            row_errs.append(("업체", values.get(col["vendor"]), "필수값 누락"))
        if not country:
            row_errs.append(("국가별", values.get(col["country"]), "필수값 누락"))
        if not channel:
            row_errs.append(("판매채널", values.get(col["channel"]), "필수값 누락"))
        try:
            cost = parse_cost(values.get(col["cost"]))
        except ValueError as e:
            row_errs.append(("비용", values.get(col["cost"]), str(e)))
            cost = None

        if row_errs:
            for field, raw, reason in row_errs:
                errors.append({"row": excel_row, "field": field,
                               "value": str(raw), "reason": reason})
            continue

        rows.append({"year": year, "month": month, "vendor": vendor,
                     "work_desc": work_desc, "country": country,
                     "channel": channel, "cost": cost})

    wb.close()
    return rows, errors


def _group_by_period(rows):
    groups = {}
    for row in rows:
        groups.setdefault((row["year"], row["month"]), []).append(row)
    return groups


def _driver():
    """DB_DRIVER 우선, 없으면 DATABASE_URL로 추론."""
    drv = (os.environ.get("DB_DRIVER") or "").lower()
    if drv in ("postgres", "sqlite"):
        return drv
    url = os.environ.get("DATABASE_URL", "")
    return "postgres" if url.startswith("postgres") else "sqlite"


def _load_sqlite(groups, file_name, uploaded_by):
    import sqlite3

    db_path = os.environ.get("SQLITE_PATH")
    if not db_path:
        raise RuntimeError("환경변수 SQLITE_PATH 미설정")
    os.makedirs(os.path.dirname(db_path), exist_ok=True)

    schema = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                          "db", "schema.sqlite.sql")

    conn = sqlite3.connect(db_path)
    try:
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("PRAGMA foreign_keys = ON")
        if os.path.isfile(schema):
            with open(schema, encoding="utf-8") as f:
                conn.executescript(f.read())
        cur = conn.cursor()
        for (year, month), items in groups.items():
            cur.execute("DELETE FROM upload_batch WHERE year=? AND month=?", (year, month))
            cur.execute(
                "INSERT INTO upload_batch (file_name, year, month, row_count, uploaded_by) "
                "VALUES (?,?,?,?,?)",
                (file_name, year, month, len(items), uploaded_by),
            )
            batch_id = cur.lastrowid
            cur.executemany(
                "INSERT INTO cost_entry "
                "(year, month, vendor, work_desc, country, channel, cost, upload_id) "
                "VALUES (?,?,?,?,?,?,?,?)",
                [(it["year"], it["month"], it["vendor"], it["work_desc"],
                  it["country"], it["channel"], it["cost"], batch_id) for it in items],
            )
        conn.commit()
    finally:
        conn.close()


def _load_postgres(groups, file_name, uploaded_by):
    import psycopg2

    db_url = os.environ.get("DATABASE_URL")
    if not db_url:
        raise RuntimeError("환경변수 DATABASE_URL 미설정")

    conn = psycopg2.connect(db_url)
    try:
        with conn:
            with conn.cursor() as cur:
                for (year, month), items in groups.items():
                    cur.execute("DELETE FROM upload_batch WHERE year=%s AND month=%s", (year, month))
                    cur.execute(
                        "INSERT INTO upload_batch (file_name, year, month, row_count, uploaded_by) "
                        "VALUES (%s,%s,%s,%s,%s) RETURNING id",
                        (file_name, year, month, len(items), uploaded_by),
                    )
                    batch_id = cur.fetchone()[0]
                    cur.executemany(
                        "INSERT INTO cost_entry "
                        "(year, month, vendor, work_desc, country, channel, cost, upload_id) "
                        "VALUES (%(year)s,%(month)s,%(vendor)s,%(work_desc)s,%(country)s,%(channel)s,%(cost)s,%(bid)s)",
                        [{**it, "bid": batch_id} for it in items],
                    )
    finally:
        conn.close()


def load_to_db(rows, file_name, uploaded_by):
    """(year,month)별 덮어쓰기 트랜잭션 적재. 적재 요약 dict 반환."""
    groups = _group_by_period(rows)
    if _driver() == "postgres":
        _load_postgres(groups, file_name, uploaded_by)
    else:
        _load_sqlite(groups, file_name, uploaded_by)
    return {
        "periods": [{"year": y, "month": m} for (y, m) in sorted(groups.keys())],
        "inserted": len(rows),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--file", required=True, help="적재할 엑셀 경로(ASCII 임시 경로 가능)")
    ap.add_argument("--filename", help="DB에 기록할 표시용 원본 파일명")
    ap.add_argument("--uploader", required=True)
    ap.add_argument("--validate-only", action="store_true", help="적재 없이 검증만")
    args = ap.parse_args()

    display_name = args.filename or os.path.basename(args.file)

    if not os.path.isfile(args.file):
        print(json.dumps({"status": "error", "message": f"파일 없음: {args.file}"}, ensure_ascii=False))
        sys.exit(3)

    try:
        rows, errors = parse_and_validate(args.file)
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"status": "error", "message": str(e)}, ensure_ascii=False))
        sys.exit(3)

    # 검증 실패 → 파일 전체 적재 중단(all-or-nothing)
    if errors:
        print(json.dumps({"status": "rejected", "errors": errors}, ensure_ascii=False))
        sys.exit(2)

    if not rows:
        print(json.dumps({"status": "rejected",
                          "errors": [{"row": 0, "field": "-", "value": "-", "reason": "유효한 데이터 행 없음"}]},
                         ensure_ascii=False))
        sys.exit(2)

    if args.validate_only:
        print(json.dumps({"status": "ok", "validatedRows": len(rows)}, ensure_ascii=False))
        sys.exit(0)

    try:
        summary = load_to_db(rows, display_name, args.uploader)
    except Exception as e:  # noqa: BLE001
        print(json.dumps({"status": "error", "message": str(e)}, ensure_ascii=False))
        sys.exit(3)

    print(json.dumps({"status": "ok", "fileName": display_name, **summary},
                     ensure_ascii=False))
    sys.exit(0)


if __name__ == "__main__":
    main()
