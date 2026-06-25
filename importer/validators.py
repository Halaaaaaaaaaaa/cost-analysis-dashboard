"""엑셀 행 검증 / 정규화 유틸 (상세설계서 5.2 기준)."""
import re

YM_RE = re.compile(r"^\s*(\d{4})\.(\d{1,2})\s*$")   # YYYY.MM  (예: 2026.01)

# 엑셀 헤더명 → 내부 키 매핑
HEADER_MAP = {
    "월": "ym",
    "업체": "vendor",
    "작업내용": "work_desc",
    "국가별": "country",
    "판매채널": "channel",
    "비용": "cost",
}
REQUIRED_HEADERS = ["월", "업체", "국가별", "판매채널", "비용"]


def parse_year_month(value):
    """'2026.01' → (2026, 1). 형식 오류 시 ValueError."""
    if value is None:
        raise ValueError("월 값이 비어 있음")
    s = str(value).strip()
    m = YM_RE.match(s)
    if not m:
        raise ValueError(f"YYYY.MM 형식 아님: '{s}'")
    year, month = int(m.group(1)), int(m.group(2))
    if not (2000 <= year <= 2100):
        raise ValueError(f"연도 범위 오류: {year}")
    if not (1 <= month <= 12):
        raise ValueError(f"월 범위 오류: {month}")
    return year, month


def parse_cost(value):
    """비용 셀 → 정수(원). 콤마/공백/원 단위 제거. 음수·비숫자 시 ValueError."""
    if value is None or str(value).strip() == "":
        return 0
    s = str(value).strip().replace(",", "").replace("원", "").replace(" ", "")
    try:
        num = float(s)
    except ValueError:
        raise ValueError(f"숫자 아님: '{value}'")
    if num < 0:
        raise ValueError(f"음수 비용: {num}")
    return int(round(num))


def clean_text(value):
    return "" if value is None else str(value).strip()


def is_blank_row(cells):
    return all(c is None or str(c).strip() == "" for c in cells)
