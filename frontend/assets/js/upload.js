(() => {
  const drop = document.getElementById('drop');
  const input = document.getElementById('fileInput');
  const fileinfo = document.getElementById('fileinfo');
  const submitBtn = document.getElementById('submitBtn');
  const result = document.getElementById('result');
  let file = null;

  drop.addEventListener('click', () => input.click());
  ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => {
    e.preventDefault(); drop.classList.add('drag');
  }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => {
    e.preventDefault(); drop.classList.remove('drag');
  }));
  drop.addEventListener('drop', (e) => { if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); });
  input.addEventListener('change', () => { if (input.files[0]) setFile(input.files[0]); });

  function setFile(f) {
    if (!f.name.toLowerCase().endsWith('.xlsx')) { alert('.xlsx 파일만 업로드 가능합니다.'); return; }
    file = f;
    fileinfo.textContent = `선택됨: ${f.name} (${(f.size / 1024).toFixed(0)} KB)`;
    submitBtn.disabled = false;
    result.innerHTML = '';
  }

  document.getElementById('uploadForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!file) return;
    submitBtn.disabled = true; submitBtn.textContent = '업로드 중...';
    result.innerHTML = '';

    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await fetch('/api/uploads', { method: 'POST', body: fd, credentials: 'same-origin' });
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        const periods = (data.periods || []).map((p) => `${p.year}.${String(p.month).padStart(2, '0')}`).join(', ');
        result.innerHTML = `<div class="ok"><b>✅ 적재 완료</b><br>파일: ${data.fileName}<br>대상 연·월: ${periods}<br>적재 건수: ${data.inserted}건</div>`;
      } else if (res.status === 422 && data.status === 'rejected') {
        let rows = (data.errors || []).map((er) =>
          `<tr><td>${er.row}</td><td>${er.field}</td><td>${er.value}</td><td>${er.reason}</td></tr>`).join('');
        result.innerHTML = `<div class="err"><b>⚠ 검증 실패 — 적재되지 않았습니다.</b> 오류를 수정 후 다시 업로드하세요.</div>
          <table><thead><tr><th>행</th><th>필드</th><th>값</th><th>사유</th></tr></thead><tbody>${rows}</tbody></table>`;
      } else {
        const msg = (data.error && data.error.message) || data.message || '업로드 실패';
        result.innerHTML = `<div class="err"><b>오류:</b> ${msg}</div>`;
      }
    } catch (err) {
      result.innerHTML = `<div class="err"><b>오류:</b> ${err.message}</div>`;
    } finally {
      submitBtn.disabled = false; submitBtn.textContent = '업로드';
    }
  });
})();
