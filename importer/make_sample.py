"""테스트용 샘플 엑셀 생성기 (YYYY.MM 형식).

실행: python make_sample.py
생성: 비용처리_샘플_202601.xlsx, 비용처리_샘플_202602.xlsx
"""
from openpyxl import Workbook

HEADERS = ["월", "업체", "작업내용", "국가별", "판매채널", "비용"]

DATA = {
    "2026.01": [
        ("업체A", "라벨링", "글로벌", "거래처1", 1200000),
        ("업체A", "바코드 라벨링", "글로벌", "거래처2", 350000),
        ("업체B", "본품화 작업", "국내", "거래처3", 980000),
        ("업체A", "검수", "미국", "거래처4", 2100000),
    ],
    "2026.02": [
        ("업체A", "입고작업", "글로벌", "거래처5", 1500000),
        ("업체B", "재고 전환작업", "기타", "기타", 720000),
        ("업체A", "출고 라벨링", "일본", "거래처6", 640000),
        ("업체C", "구매팀 임가공", "국내", "거래처7", 530000),
    ],
}


def build(period, rows, fname):
    wb = Workbook()
    ws = wb.active
    ws.append(HEADERS)
    for vendor, desc, country, channel, cost in rows:
        ws.append([period, vendor, desc, country, channel, cost])
    wb.save(fname)
    print(f"생성: {fname} ({len(rows)}행)")


if __name__ == "__main__":
    build("2026.01", DATA["2026.01"], "비용처리_샘플_202601.xlsx")
    build("2026.02", DATA["2026.02"], "비용처리_샘플_202602.xlsx")
