"""테스트용 샘플 엑셀 생성기 (YYYY.MM 형식).

실행: python make_sample.py
생성: 비용처리_샘플_202601.xlsx, 비용처리_샘플_202602.xlsx
"""
from openpyxl import Workbook

HEADERS = ["월", "업체", "작업내용", "국가별", "판매채널", "비용"]

DATA = {
    "2026.01": [
        ("용마로지스", "유럽 거래처 라벨링", "글로벌", "유럽 거래처", 24716430),
        ("용마로지스", "중동 아마존 바코드 라벨링", "글로벌", "중동 아마존", 170300),
        ("민영코스메틱", "본품화 작업", "국내", "올리브영", 908450),
        ("용마로지스", "미국 아마존 검수", "미국", "미국 아마존", 4433465),
    ],
    "2026.02": [
        ("용마로지스", "유럽 아마존 입고작업", "글로벌", "유럽 아마존", 10992425),
        ("민영코스메틱", "재고 전환작업", "기타", "기타", 7792620),
        ("용마로지스", "큐텐 출고 라벨링", "일본", "큐텐", 8120000),
        ("다온테크", "구매팀 임가공", "국내", "아지트", 5335000),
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
