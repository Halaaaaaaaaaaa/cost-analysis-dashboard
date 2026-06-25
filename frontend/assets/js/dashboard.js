/* 임가공 비용 분석 대시보드 — 동적 렌더링 (API 연동) */
(() => {
  const fmt = (v) => (v === 0 || v == null ? '-' : Math.round(v).toLocaleString());
  const colors = ['#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6',
    '#64748B', '#EF4444', '#06B6D4', '#AC92FA'];

  const state = {
    data: null,        // /api/dashboard 응답
    months: [],        // 정렬된 월 배열
    selMonth: 'all',   // 선택 월 ('all' | 숫자)
    view: 'vendor',    // 차트 부문
    dataDim: 'vendor', // 테이블 부문
  };
  let mainChart = null;
  let pieChart = null;

  const val = (row, m) => (row.monthly && row.monthly[m]) || 0;
  const sumMonths = (row, months) => months.reduce((s, m) => s + val(row, m), 0);

  // ---------- 부트스트랩 ----------
  async function init() {
    await loadUser();
    const periods = await fetchJSON('/api/periods');
    const years = [...new Set(periods.map((p) => p.year))].sort((a, b) => b - a);

    const app = document.getElementById('app');
    const empty = document.getElementById('emptyState');
    if (years.length === 0) {
      document.getElementById('content').innerHTML = '';
      empty.style.display = 'block';
      document.getElementById('yearSelect').style.display = 'none';
      return;
    }
    empty.style.display = 'none';

    const ysel = document.getElementById('yearSelect');
    ysel.innerHTML = years.map((y) => `<option value="${y}">${y}년</option>`).join('');
    ysel.value = years[0];
    ysel.addEventListener('change', () => loadYear(parseInt(ysel.value, 10)));

    await loadYear(years[0]);
  }

  async function loadUser() {
    try {
      const me = await fetchJSON('/api/me');
      document.getElementById('userInfo').innerHTML = `<b>${me.name}</b> (${me.role === 'admin' ? '관리자' : '뷰어'})`;
      if (me.role === 'admin') document.getElementById('uploadLink').style.display = 'inline-block';
    } catch (_) { /* ignore */ }
    document.getElementById('logoutBtn').addEventListener('click', () => {
      const f = document.createElement('form');
      f.method = 'POST'; f.action = '/auth/logout'; document.body.appendChild(f); f.submit();
    });
  }

  async function loadYear(year) {
    state.data = await fetchJSON(`/api/dashboard?year=${year}`);
    state.months = (state.data.months || []).slice().sort((a, b) => a - b);
    state.selMonth = state.months.length ? state.months[state.months.length - 1] : 'all';
    render();
  }

  // ---------- 렌더 ----------
  function render() {
    const content = document.getElementById('content');
    const tpl = document.getElementById('dashTemplate');
    content.innerHTML = '';
    content.appendChild(tpl.content.cloneNode(true));

    buildMonthSeg();
    bindSegEvents();

    updateKPIs(state.selMonth);
    drawTable(state.dataDim);
    if (typeof Chart !== 'undefined') {
      drawTrendChart(state.view);
      drawPieChart(state.selMonth);
    }
  }

  function buildMonthSeg() {
    const seg = document.getElementById('monthSeg');
    let html = `<button data-m="all"${state.selMonth === 'all' ? ' class="on"' : ''}>전체</button>`;
    html += state.months.map((m) =>
      `<button data-m="${m}"${state.selMonth === m ? ' class="on"' : ''}>${m}월</button>`).join('');
    seg.innerHTML = html;
  }

  function bindSegEvents() {
    document.getElementById('monthSeg').addEventListener('click', (e) => {
      if (e.target.tagName !== 'BUTTON') return;
      setOn('#monthSeg', e.target);
      state.selMonth = e.target.dataset.m === 'all' ? 'all' : parseInt(e.target.dataset.m, 10);
      updateKPIs(state.selMonth);
      drawPieChart(state.selMonth);
    });
    document.getElementById('viewSeg').addEventListener('click', (e) => {
      if (e.target.tagName !== 'BUTTON') return;
      setOn('#viewSeg', e.target);
      state.view = e.target.dataset.v;
      drawTrendChart(state.view);
      drawPieChart(state.selMonth);
    });
    document.getElementById('dataSeg').addEventListener('click', (e) => {
      if (e.target.tagName !== 'BUTTON') return;
      setOn('#dataSeg', e.target);
      state.dataDim = e.target.dataset.d;
      drawTable(state.dataDim);
    });
  }

  function setOn(sel, btn) {
    document.querySelectorAll(`${sel} button`).forEach((b) => b.classList.remove('on'));
    btn.classList.add('on');
  }

  // ---------- KPI ----------
  function updateKPIs(mCode) {
    const months = state.months;
    const isAll = mCode === 'all';
    const vendorRows = state.data.vendor.rows;

    let totCost = 0;
    vendorRows.forEach((r) => { totCost += isAll ? sumMonths(r, months) : val(r, mCode); });

    if (isAll) {
      document.getElementById('kpi1-title').innerText = `${state.data.year}년 총 임가공비`;
      document.getElementById('kpi1-val').innerHTML = totCost >= 1e8
        ? `${(totCost / 1e8).toFixed(2)}<span>억 원</span>`
        : `${fmt(totCost)}<span>원</span>`;
      document.getElementById('kpi1-sub').innerText = `${months[0]}월~${months[months.length - 1]}월 누적`;
    } else {
      document.getElementById('kpi1-title').innerText = `${mCode}월 총 임가공비`;
      document.getElementById('kpi1-val').innerHTML = `${fmt(totCost)}<span>원</span>`;
      const idx = months.indexOf(mCode);
      const prevM = idx > 0 ? months[idx - 1] : null;
      if (prevM != null) {
        let prevTot = 0;
        vendorRows.forEach((r) => { prevTot += val(r, prevM); });
        if (prevTot > 0) {
          const p = ((totCost - prevTot) / prevTot) * 100;
          document.getElementById('kpi1-sub').innerHTML =
            `${prevM}월 대비 <span class="${p >= 0 ? 'up' : 'down'}" style="font-weight:700">${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(1)}%</span>`;
        } else { document.getElementById('kpi1-sub').innerText = '-'; }
      } else { document.getElementById('kpi1-sub').innerText = '-'; }
    }

    const vMax = maxSector('vendor', mCode, totCost);
    document.getElementById('kpi2-val').innerText = vMax.name;
    document.getElementById('kpi2-sub').innerText = `${fmt(vMax.val)}원 (${vMax.share}%)`;

    const cMax = maxSector('country', mCode, totCost);
    document.getElementById('kpi3-val').innerText = cMax.name;
    document.getElementById('kpi3-sub').innerText = `${fmt(cMax.val)}원 (${cMax.share}%)`;

    const acList = state.data.account.rows.map((r) => ({
      name: r.name, val: isAll ? sumMonths(r, months) : val(r, mCode),
    })).sort((a, b) => b.val - a.val);

    let kpi4 = '';
    for (let i = 0; i < 3; i++) {
      if (i < acList.length && acList[i].val > 0) {
        const share = totCost > 0 ? (acList[i].val / totCost * 100).toFixed(1) : '0.0';
        kpi4 += `<div style="display:flex;justify-content:space-between;border-bottom:1px dashed var(--line);padding-bottom:1px;align-items:center;">
          <span style="font-weight:700;color:var(--primary);font-size:11.5px;">${i + 1}순위: <span style="font-weight:normal;color:var(--ink);">${acList[i].name}</span></span>
          <span style="color:var(--muted);font-size:11px;">(${share}%)</span></div>`;
      } else {
        kpi4 += `<div style="display:flex;justify-content:space-between;border-bottom:1px dashed var(--line);padding-bottom:1px;color:var(--muted)"><span>${i + 1}순위: -</span><span>-</span></div>`;
      }
    }
    document.getElementById('kpi4-list').innerHTML = kpi4;
    document.getElementById('pie-date-title').innerText = isAll ? '연간 전체' : `${mCode}월`;
  }

  function maxSector(dim, mCode, totCost) {
    const isAll = mCode === 'all';
    let name = '-'; let maxVal = 0;
    state.data[dim].rows.forEach((r) => {
      const v = isAll ? sumMonths(r, state.months) : val(r, mCode);
      if (v > maxVal) { maxVal = v; name = r.name; }
    });
    const share = totCost > 0 ? (maxVal / totCost * 100).toFixed(1) : '0.0';
    return { name, val: maxVal, share };
  }

  // ---------- 테이블 ----------
  function drawTable(dim) {
    const months = state.months;
    const data = state.data[dim];
    document.getElementById('tableNote').innerHTML = data.note ? `※ ${data.note}` : '';

    // 헤더 동적 생성
    const last = months[months.length - 1];
    const prev = months.length >= 2 ? months[months.length - 2] : null;
    const diffLabel = prev != null ? `${prev}→${last}월 증감액` : '증감액';
    const pctLabel = prev != null ? `${last}월 증감률` : '증감률';
    document.getElementById('tableHead').innerHTML =
      `<th>구분</th>${months.map((m) => `<th>${m}월</th>`).join('')}<th>총합계</th><th>비중</th><th>${diffLabel}</th><th>${pctLabel}</th>`;

    const grand = data.rows.reduce((s, r) => s + sumMonths(r, months), 0);
    const totals = {}; months.forEach((m) => { totals[m] = 0; });
    let tTot = 0;

    let html = '';
    data.rows.forEach((r) => {
      const rowTot = sumMonths(r, months);
      const lv = val(r, last); const pv = prev != null ? val(r, prev) : 0;
      const diff = prev != null ? lv - pv : 0;
      const pct = prev == null ? 0 : (pv === 0 ? (lv > 0 ? 100 : 0) : (diff / pv * 100));
      const diffText = prev == null ? '-' : (diff === 0 ? '-' : (diff > 0 ? `▲ ${fmt(diff)}` : `▼ ${fmt(Math.abs(diff))}`));
      const pctText = prev == null ? '-' : (diff === 0 ? '0.0%' : (diff > 0 ? `▲ ${pct.toFixed(1)}%` : `▼ ${pct.toFixed(1)}%`));
      const cls = diff > 0 ? 'up' : (diff < 0 ? 'down' : '');
      const share = grand > 0 ? (rowTot / grand * 100).toFixed(1) : '0.0';

      months.forEach((m) => { totals[m] += val(r, m); });
      tTot += rowTot;

      html += `<tr><td>${r.name}</td>${months.map((m) => `<td>${fmt(val(r, m))}</td>`).join('')}
        <td style="font-weight:bold">${fmt(rowTot)}</td>
        <td style="color:var(--muted)">${share}%</td>
        <td class="${cls}" style="font-weight:600">${diffText}</td>
        <td class="${cls}" style="font-weight:600">${pctText}</td></tr>`;
    });

    const tLast = totals[last] || 0; const tPrev = prev != null ? (totals[prev] || 0) : 0;
    const totDiff = prev != null ? tLast - tPrev : 0;
    const totPct = prev == null ? 0 : (tPrev === 0 ? 0 : (totDiff / tPrev * 100));
    const totCls = totDiff >= 0 ? 'up' : 'down';
    html += `<tr class="total-row"><td>총합계</td>${months.map((m) => `<td>${fmt(totals[m])}</td>`).join('')}
      <td>${fmt(tTot)}</td><td>100.0%</td>
      <td class="${totCls}">${prev == null ? '-' : `${totDiff >= 0 ? '▲' : '▼'} ${fmt(Math.abs(totDiff))}`}</td>
      <td class="${totCls}">${prev == null ? '-' : `${totDiff >= 0 ? '▲' : '▼'} ${Math.abs(totPct).toFixed(1)}%`}</td></tr>`;

    document.querySelector('#dataTable tbody').innerHTML = html;
  }

  // ---------- 차트 ----------
  function drawTrendChart(section) {
    if (typeof Chart === 'undefined') return;
    if (mainChart) mainChart.destroy();
    const months = state.months;
    const rows = state.data[section].rows;
    const target = section === 'account' ? rows.slice(0, 6) : rows;
    document.getElementById('trend-title').innerText =
      `월별 장기 추이 (${months[0]}월~${months[months.length - 1]}월)`;

    const datasets = target.map((r, i) => ({
      label: r.name,
      data: months.map((m) => val(r, m)),
      borderColor: colors[i % colors.length],
      backgroundColor: colors[i % colors.length],
      tension: 0.15, borderWidth: 2.5, pointRadius: 3,
    }));

    mainChart = new Chart(document.getElementById('mainChart').getContext('2d'), {
      type: 'line',
      data: { labels: months.map((m) => `${m}월`), datasets },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
        scales: { y: { grid: { color: '#ECEDF1' }, ticks: { callback: (v) => `${(v / 10000).toLocaleString()}만` } } },
      },
    });
  }

  function drawPieChart(mCode) {
    if (typeof Chart === 'undefined') return;
    if (pieChart) pieChart.destroy();
    const isAll = mCode === 'all';
    const rows = state.data[state.view].rows;
    const labels = []; const values = [];
    rows.forEach((r) => {
      const v = isAll ? sumMonths(r, state.months) : val(r, mCode);
      if (v > 0) { labels.push(r.name); values.push(v); }
    });

    pieChart = new Chart(document.getElementById('pieChart').getContext('2d'), {
      type: 'doughnut',
      data: { labels, datasets: [{ data: values, backgroundColor: colors.slice(0, labels.length) }] },
      options: {
        maintainAspectRatio: false,
        // 범례를 하단에 두어 도넛이 카드 중앙에 정렬되도록 함 (우측 치우침 방지)
        plugins: {
          legend: {
            display: labels.length > 0 && labels.length <= 12,
            position: 'bottom',
            labels: { boxWidth: 10, font: { size: 10 }, padding: 8 },
          },
        },
      },
    });
  }

  // ---------- 유틸 ----------
  async function fetchJSON(url, opts) {
    const res = await fetch(url, { credentials: 'same-origin', ...opts });
    if (res.status === 401) { window.location.href = '/login'; throw new Error('unauthenticated'); }
    if (!res.ok) throw new Error(`${url} → ${res.status}`);
    return res.json();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
