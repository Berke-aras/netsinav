import { html, useState, useRef, useEffect } from './vendor/preact-htm.js';
import { grayFrom, readSheet } from './omr.js';
import { totalQ, OPTS } from './core.js';

async function draw(doc, n, canvas) {
  const page = await doc.getPage(n);
  try {
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 1800 / Math.max(base.width, base.height),
      rotation: (page.rotate + (base.width > base.height ? 90 : 0)) % 360 });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  } finally { page.cleanup(); }
}

export function inspect(r, exam, students) {
  if (!r.ok) return {
    manual:true, no:'', raw:'', marks:' '.repeat(totalQ(exam)), booklet:exam.booklets > 1 ? '' : 'A',
    suspect:[], warnings:[r.reason || 'Form okunamadı', 'Formu kontrol edip cevapları elle girin.'], approved:false
  };
  if (r.qr && r.qr.examId !== exam.id) return { error: 'Başka sınava ait form (#' + r.qr.examId + ')' };
  const student = r.qr?.studentId ? students.find(s => s.id === r.qr.studentId) : students.find(s => s.no === r.no);
  const warnings = [];
  if (!r.qr) warnings.push('Sınav kodu okunamadı');
  if (r.lowContrast) warnings.push('Gölge veya düşük kontrast var');
  const mismatch = student && student.no !== r.no;
  if (mismatch) warnings.push('QR kodu ' + student.name + ' (' + student.no + '), işaretli numara ' + (r.no || 'okunamadı'));
  if (r.unclearNo) warnings.push('Numarada boş, silik veya çift işaret var');
  if (!student) warnings.push('Öğrenciyi seçin');
  if (student?.grade && exam.grade && String(student.grade) !== String(exam.grade)) warnings.push('Sınıf bilgisi farklı');
  const checkStudent = warnings.length > 0 && (!student || mismatch || r.unclearNo ||
    (student.grade && exam.grade && String(student.grade) !== String(exam.grade)));
  if (r.unclearBooklet) warnings.push('Kitapçığı seçin');
  if (r.weak) warnings.push('Silik işaretler (' + r.faint.join(', ') + ')');
  if (r.marks.includes('*')) warnings.push('Çift işaret (' + [...r.marks].flatMap((m,i) => m === '*' ? [i+1] : []).join(', ') + ')');
  if (!r.marks.trim()) warnings.push('Tüm cevaplar boş');
  return { checkStudent, checkBooklet:r.unclearBooklet, emptySheet:!r.marks.trim() && !r.weak, no: mismatch || r.unclearNo ? '' : student?.no || '', raw: r.no, suspect: [...(r.faint || []), ...[...r.marks].flatMap((m,i) => m === '*' ? [i+1] : [])], marks: r.marks, booklet: r.unclearBooklet ? '' : r.booklet,
    warnings, approved: !warnings.length };
}

function Preview({ doc, n }) {
  const ref = useRef();
  const [failed, fail] = useState(false);
  useEffect(() => { draw(doc, n, ref.current).catch(() => fail(true)); }, []);
  return failed ? html`<p>Önizleme açılamadı. PDF’deki sayfayı kontrol edin.</p>`
    : html`<canvas ref=${ref} style="width:100%;height:auto" aria-label=${'Sayfa ' + n}/>`;
}

export function FormBoard({ rows, selected, select, state, issue, remove, students, doc, children }) {
  const [zoom, enlarge] = useState(false);
  const list = useRef();
  const r = rows.find(x => x.n === selected);
  const names = new Map(students.map(x => [x.no,x.name]));
  useEffect(() => {
    const el = list.current?.querySelector('[aria-current=true]');
    if (el) list.current.scrollTop = el.offsetTop - list.current.clientHeight / 2 + el.offsetHeight / 2;

    enlarge(false);
  }, [selected]);
  return html`<div class="form-board">
    <div class="form-list" ref=${list} aria-label="Form listesi">
      ${rows.map(x => {
        const status = state(x), check = status === 'check', skipped = status === 'skip';
        const action = skipped ? 'Geri al' : status === 'saved' ? 'Kaydı sil' : 'Listeden çıkar';
        return html`<div class="form-line" key=${x.n} aria-current=${String(x.n === selected)}>
          <button class="form-pick" data-form=${x.n} onClick=${() => select(x.n)}>
            <strong>#${x.n}</strong><span class=${'form-tag '+status}>${check ? 'İNCELENECEK' : skipped ? 'ÇIKARILDI' : 'OKUNDU'}</span>
            <small>${names.get(x.no) || x.no || x.raw || x.fileName || 'Form'}${check ? ' · '+issue(x) : status === 'saved' ? ' · Kaydedildi' : status === 'pending' ? ' · Gönderim bekliyor' : ''}</small>
          </button>
          ${status !== 'pending' && (status !== 'saved' || x.scanRef) && html`<button class="form-remove" title=${action} aria-label=${action+' #'+x.n} onClick=${() => remove(x)}>
            ${skipped ? '↶' : html`<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>`}
          </button>`}
        </div>`;
      })}
    </div>
    ${!r ? html`<p>Görüntülemek için listeden bir form seçin.</p>` : html`<div class="form-detail">
      <div class="row"><strong class="grow">${doc ? 'Sayfa' : 'Form'} ${r.n} · ${r.fileName || names.get(r.no) || r.raw || 'Önizleme'}</strong>
        <button onClick=${() => enlarge(!zoom)}>${zoom ? 'Sığdır' : 'Büyüt'}</button>
        ${doc && html`<button onClick=${() => select(0)}>Kapat</button>`}
      </div>
      <div class="form-columns" key=${r.n}>
        <div class="form-image"><div style=${zoom ? 'width:220%' : ''}>${doc ? html`<${Preview} doc=${doc} n=${r.n}/>` : html`<img src=${r.preview} alt="Okunan form"/>`}</div></div>
        ${r.error ? html`<b class="bad">${r.error} · Kaydedilemez.</b>` : r.saved || r.pending || r.ignore ? html`<div class="stack">
          <b>${r.ignore ? 'Listeden çıkarıldı' : r.saved ? 'Kaydedildi' : 'Gönderim bekliyor'}</b>
          <div>${r.no} · ${names.get(r.no)} · ${r.booklet} kitapçığı</div>
          <div class="form-marks">${[...r.marks].map((v,i) => html`<span>${i+1}. <b>${v===' '?'–':v}</b></span>`)}</div>
        </div>` : children}
      </div>
    </div>`}
  </div>`;
}

// The original values stay in the open tab. Only aggregate differences leave the review UI.
export function trackForm(row, channel, duplicate = false) {
  const attempt = Array.from(crypto.getRandomValues(new Uint8Array(16)),x => x.toString(16).padStart(2,'0')).join('');
  return { ...row, original:{ attempt, channel, duplicate, issue:!row.approved || duplicate,
    no:row.no, booklet:row.booklet, marks:row.marks || '', revision:0 } };
}
export function scanStat(row) {
  const o = row.original;
  if (!o) return;
  const different = [...(row.marks || '')].filter((v,i) => o.marks[i] !== v).length;
  const suspect = new Set(row.suspect || []);
  const manual = row.manual || row.emptySheet;
  return { attempt:o.attempt, channel:o.channel, revision:++o.revision, issue:+o.issue,
    unreadable:+!!row.manual, wrong_exam:+!!row.error, duplicate:+o.duplicate,
    identity_issue:+!!row.checkStudent, booklet_issue:+!!row.checkBooklet,
    suspicious:suspect.size, confirmed:[...suspect].filter(n => row.resolved?.[n]).length,
    changed:manual ? 0 : different, entered:manual ? different : 0,
    identity_edit:+!!(row.no && row.no !== o.no), booklet_edit:+!!(row.booklet && row.booklet !== o.booklet),
    removed:+!!row.ignore };
}
export function useScanStats(api, examId) {
  const state = useRef({ pending:new Map() }).current;
  const send = async () => {
    clearTimeout(state.timer);
    if (state.busy || !state.pending.size) return;
    state.busy = true;
    try {
      while (state.pending.size) {
        const batch = Array.from(state.pending.values()).slice(0,100);
        await api('/exams/'+examId+'/scan-stats',batch);
        for (const x of batch) if (state.pending.get(x.attempt) === x) state.pending.delete(x.attempt);
      }
    } catch {
      // Never interrupt scanning. Retry on reconnect or the next edit.
      if (!state.closed) state.timer = setTimeout(send,15000);
    } finally { state.busy = false; }
  };
  useEffect(() => {
    addEventListener('online',send); addEventListener('pagehide',send);
    return () => {
      state.closed = true; removeEventListener('online',send); removeEventListener('pagehide',send); send();
    };
  },[]);
  return row => {
    const x = scanStat(row);
    if (!x) return;
    state.pending.set(x.attempt,x);
    if (state.pending.size >= 100) send();
    else if (!state.busy) { clearTimeout(state.timer); state.timer = setTimeout(send,300); }
  };
}

export function PdfBatch({ exam, api, loadPdfjs, reload }) {
  const log = useScanStats(api,exam.id);
  const task = useRef(), stop = useRef(false), doc = useRef();
  const [rows, setRows] = useState([]), [students, roster] = useState([]), [existing, taken] = useState(new Set());
  const [busy, work] = useState(''), [message, note] = useState(''), [name, title] = useState('');
  const [open, edit] = useState(0), [filter, show] = useState('all'), [progress, count] = useState(0);
  useEffect(() => () => { stop.current = true; task.current?.destroy().catch(() => {}); }, []);
  const path = '/exams/' + exam.id;
  const names = new Map(students.map(s => [s.no, s]));
  const freq = new Map();
  for (const r of rows) if (r.no && !r.ignore && !r.saved) freq.set(r.no, (freq.get(r.no) || 0) + 1);
  const issue = r => r.error || r.conflict || (existing.has(r.no) ? 'Zaten kayıtlı' :
    freq.get(r.no) > 1 ? 'Aynı öğrenci birden fazla sayfada' :
    r.manual && !r.no ? 'Form okunamadı · Elle girin' :
    !r.no ? 'Öğrenciyi seçin' : !r.booklet ? 'Kitapçığı seçin' :
    !r.marks.trim() ? 'Cevap bulunamadı' : !r.approved ? (r.suspect?.length ? r.suspect.filter(n => !r.resolved?.[n]).length + ' soru · Onay bekliyor' : 'Kontrol gerekli') : '');
  const state = r => r.saved ? 'saved' : r.ignore ? 'skip' : issue(r) ? 'check' : 'ready';
  const ready = rows.filter(r => state(r) === 'ready');
  const checks = rows.filter(r => state(r) === 'check').length;
  const unsaved = ready.length + checks;
  useEffect(() => {
    if (!unsaved) return;
    const onLeave = e => { e.preventDefault(); e.returnValue = ''; };
    addEventListener('beforeunload', onLeave);
    return () => removeEventListener('beforeunload', onLeave);
  }, [unsaved]);
  const patch = (r, changes) => {
    log({ ...r,...changes });
    setRows(list => list.map(x => x.n === r.n ? { ...x,...changes } : x));
  };

  async function start(e) {
    const file = e.target.files[0]; e.target.value = '';
    if (!file || busy || (rows.some(r => !r.saved && !r.ignore) && !confirm('Kaydedilmeyen sayfalar kaldırılıp yeni PDF açılsın mı?'))) return;
    work('PDF açılıyor…'); note(''); edit(0); setRows([]); show('all'); count(0); title(file.name);
    stop.current = false;
    try {
      await task.current?.destroy();
      const [lib, list, answers] = await Promise.all([loadPdfjs(), api('/students'), api(path + '/answers')]);
      if (!list.length) throw Error('Önce Öğrenciler bölümünden öğrenci listenizi ekleyin.');
      roster(list); taken(new Set(answers.map(a => a.student_no)));
      const data = new Uint8Array(await file.arrayBuffer());
      if (stop.current) return;
      const job = task.current = lib.getDocument({ data, isEvalSupported: false });
      const pdf = doc.current = await job.promise;
      const canvas = document.createElement('canvas'), result = [];
      for (let n = 1; n <= pdf.numPages && !stop.current; n++) {
        work('Okunuyor · ' + n + ' / ' + pdf.numPages);
        try {
          await draw(pdf, n, canvas);
          result.push({ n, ...inspect(readSheet(grayFrom(canvas), exam), exam, list) });
        } catch { result.push({ n, ...inspect({ ok:false, reason:'Sayfa işlenemedi' }, exam, list) }); }
        count(n / pdf.numPages);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      canvas.width = canvas.height = 0;

      const seen = new Set(answers.map(a => a.student_no)), duplicates = new Set();
      for (const x of result) {
        if (seen.has(x.no)) duplicates.add(x.no);
        seen.add(x.no);
      }
      const tracked = result.map(x => trackForm(x,'pdf',!!x.no && duplicates.has(x.no)));
      tracked.forEach(log);
      setRows(tracked);
      const first = result.find(x => !x.approved || duplicates.has(x.no));
      edit(first?.n || result[0]?.n || 0);
      if (stop.current) note('Durduruldu. ' + result.length + ' / ' + pdf.numPages + ' sayfa incelendi.');
    } catch (err) {
      await task.current?.destroy().catch(() => {});
      task.current = null;
      note(err.name === 'PasswordException' ? 'Şifresiz bir PDF seçin.' :
        err.name === 'InvalidPDFException' ? 'PDF açılamadı. Dosyayı kontrol edin.' : err.message || 'PDF okuyucu yüklenemedi. Bağlantıyı kontrol edin.');
    } finally { work(''); }
  }

  async function save() {
    if (!ready.length || busy) return;
    work('Kaydediliyor…'); note(''); edit(0);
    try {
      const batch = ready.map(r => ({ no:r.no, student_id:names.get(r.no).id, booklet:r.booklet, marks:r.marks, stat:scanStat(r) }));
      const result = await api(path + '/scan-answers', batch);
      const skipped = new Map(result.skipped.map(x => [x.no, x.reason]));
      for (const no of result.rejected) skipped.set(no, 'Okuma hakkı doldu');
      if (result.saved + skipped.size !== batch.length) throw Error('Kayıt sayısını Okunan formlar bölümünden doğrulayın.');
      const submitted = new Set(ready);
      const refs = new Map(result.receipts.map(x => [x.no,x.scanRef]));
      const nextRows = rows.map(r => !submitted.has(r) ? r : skipped.has(r.no) ?
        { ...r, conflict: skipped.get(r.no) } : { ...r, saved:true, scanRef:refs.get(r.no), student_id:names.get(r.no).id });
      const nextTaken = new Set([...existing, ...ready.filter(r => !skipped.has(r.no)).map(r => r.no)]);
      setRows(nextRows);
      taken(nextTaken);
      const remChecks = nextRows.filter(r => !r.saved && !r.ignore && !r.error).length;
      const warnRem = remChecks ? ` Dikkat: ${remChecks} form hâlâ "Kontrol gerekli" durumunda ve kaydedilmedi!` : '';
      note(result.saved + ' form kaydedildi. ' + result.errors.join(' ') + warnRem); show(remChecks ? 'check' : 'all'); reload();
    } catch (err) { note(err.message + ' Kayıtları kontrol edip tekrar deneyin.'); }
    finally { work(''); }
  }


  const visible = rows.filter(r => open === r.n || filter === 'all' || state(r) === filter);
  const current = rows.find(r => r.n === open);
  async function remove(r) {
    if (busy) return;
    if (r.saved) {
      if (!confirm(r.no + ' numaralı öğrencinin kaydedilen cevapları silinsin mi?')) return;
      work('Kayıt siliniyor…');
      try {
        const { scanRef, student_id, no, booklet, marks } = r;
        await api(path + '/undo-scan', { scanRef, student_id, no, booklet, marks });
        taken(prev => { const next = new Set(prev); next.delete(no); return next; });
        patch(r,{ saved:false, ignore:true, scanRef:null });
        note('Kayıt silindi. Çıkarılanlar listesinden formu geri alıp yeniden kaydedebilirsiniz.'); reload();
      } catch (err) { note(err.message); return; }
      finally { work(''); }
    } else {
      patch(r,{ ignore:!r.ignore });
      note(r.ignore ? 'Form listeye geri alındı.' : 'Form çıkarıldı. Çıkarılanlar filtresinden geri alabilirsiniz.');
    }
    if (open === r.n) edit(0);
  }
  const approveRow = () => {
    patch(current,{ approved:true });
    edit(rows.find(x => x.n !== open && state(x) === 'check' && (filter === 'all' || filter === 'check'))?.n || 0);
  };
  return html`<section class="card stack">
    <h2 style="margin:0">PDF ile toplu okuma</h2>
    <div>Bu sınavın NetSınav optiklerini tek PDF olarak tarayın. Her sayfada bir form ve dört siyah köşe tam görünsün. 300 dpi önerilir.</div>
    <div class="row"><label class="btn primary">${rows.length ? 'Yeni PDF seç' : 'PDF seç'}<input type="file" hidden accept="application/pdf,.pdf" disabled=${!!busy} onChange=${start}/></label>
      <span style="overflow-wrap:anywhere">${name}</span></div>
    <div class="small mute">PDF cihazınızda kalır. Kaydedilen cevaplar ile okuma ve düzeltme sayıları sunucuya gönderilir. Mevcut kayıtlar korunur.</div>
    ${busy && html`<div class="row" role="status">${busy}${busy.startsWith('Okunuyor') && html`<progress value=${progress} max="1"/><button onClick=${() => stop.current = true}>Durdur</button>`}</div>`}
    ${rows.length > 0 && !busy && html`<div class="small mute">Hazır formları topluca kaydedin. “Kontrol gerekli” listesinde yalnızca sorunlu sayfalar görünür. Silik veya çift işaretli sorularda doğru seçeneği, boş ya da çift işaret durumunu belirtin. Tekrarlanan sayfaları çöp kutusuyla çıkarın. Sayfadan ayrılırsanız kaydedilmemiş düzeltmeler kaybolur.</div>`}
    ${message && html`<div class="card hint" role="status">${message}</div>`}
    ${rows.length > 0 && html`<div class="row">
      <select aria-label="Sayfaları filtrele" value=${filter} onChange=${e => { show(e.target.value); edit(0); }}>
        <option value="all">Tümü (${rows.length})</option><option value="check">Kontrol gerekli (${checks})</option>
        <option value="ready">Hazır (${ready.length})</option><option value="saved">Kaydedilenler (${rows.filter(r => r.saved).length})</option>
        <option value="skip">Çıkarılanlar (${rows.filter(r => r.ignore).length})</option></select>
      <span class="grow">${ready.length} hazır · ${checks} kontrol gerekli</span>
      <button class="btn primary" disabled=${!!busy || !ready.length} onClick=${save}>Hazır olan ${ready.length} formu kaydet</button>
      <a href=${'#/sinav/' + exam.id + '/cevap'}>Okunan formlar</a></div>
      ${filter === 'check' && !checks && html`<p role="status">Kontrol bekleyen sayfa kalmadı.</p>`}
      ${!busy && visible.length > 0 && html`<${FormBoard} rows=${visible} selected=${open} select=${edit} state=${state}
        issue=${issue} remove=${remove} students=${students} doc=${doc.current}>
        ${current && !current.error && html`<${ReviewFields} r=${current} students=${students} exam=${exam} patch=${patch}
          problem=${issue({ ...current, approved:true })} approve=${approveRow}/>`}
      </${FormBoard}>`}
    `}
  </section>`;
}


export function ReviewFields({ r, students, exam, patch, problem, approve, label = 'Kontrol ettim' }) {
  const [expanded, expand] = useState(false);
  const opts = OPTS.slice(0, exam.options || 5);
  const student = students.find(x => x.no === r.no);
  const suspect = r.suspect || [];
  const pending = suspect.filter(n => !r.resolved?.[n]);
  const full = r.manual || r.emptySheet || r.legacy;
  const all = full || expanded;
  const numbers = all ? Array.from({ length:r.marks.length }, (_,i) => i + 1) : suspect;
  const edit = changes => patch(r, { ...changes, approved:false, blanksConfirmed:false });
  const update = (n, value) => {
    const marks = r.marks.slice(0,n-1) + value + r.marks.slice(n);
    edit({ marks, resolved:{ ...r.resolved, [n]:true } });
  };
  const remaining = r.marks.split(' ').length - 1;
  const confirmBlanks = !!(full && remaining && r.marks.trim());
  const questionLabels = exam.sections.flatMap(section => Array.from({ length:section.count }, (_,i) => section.name + ' · ' + (i+1)));
  const format = value => value === ' ' ? 'Boş' : value === '*' ? 'Çift işaret' : value;
  const block = problem || (pending.length ? pending.length + ' soru seçim bekliyor' :
    confirmBlanks && !r.blanksConfirmed ? 'Kalan boşları doğrulayın' : '');
  return html`<div class="stack">
    ${r.warnings.length > 0 && html`<b>${r.warnings.join(' · ')}</b>`}
    ${all || r.checkStudent || !student || r.conflict || problem === 'Zaten kayıtlı' || problem?.startsWith('Aynı öğrenci') ? html`<label>Öğrenci · Okunan numara ${r.raw || 'yok'}
      <select aria-label="Öğrenci" value=${r.no} onChange=${e => edit({ no:e.target.value, conflict:'' })}>
        <option value="">Seçin</option>${students.map(s => html`<option value=${s.no}>${s.no} · ${s.name}</option>`)}
      </select></label>` : html`<b>${student.no} · ${student.name}</b>`}
    ${exam.booklets > 1 && (all || r.checkBooklet || !r.booklet ? html`<label>Kitapçık
      <select aria-label="Kitapçık" value=${r.booklet} onChange=${e => edit({ booklet:e.target.value })}>
        <option value="">Seçin</option><option value="A">A</option><option value="B">B</option>
      </select></label>` : html`<span>${r.booklet} kitapçığı</span>`)}
    ${full && html`<div class="small">Cevapları formdaki sırayla girin. Öğrencinin boş bıraktığı soruları en altta topluca onaylayabilirsiniz.</div>`}
    ${!full && html`<div class="row">
      <span class="grow small">${suspect.length ? (suspect.length - pending.length) + '/' + suspect.length + ' soru kontrol edildi' : 'Cevaplarda şüpheli işaret yok.'}</span>
      <button onClick=${() => expand(!expanded)}>${expanded ? 'Yalnızca sorunlu alanlar' : 'Tüm alanları göster'}</button>
    </div>`}
    ${numbers.length > 0 && html`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:10px">
      ${numbers.map(n => {
        const value = r.marks[n-1], unresolved = pending.includes(n);
        return html`<label key=${n} style=${unresolved ? 'border-left:3px solid var(--warn);padding-left:8px' : ''}>
          ${n}. soru ${exam.sections.length > 1 && html`<div class="small mute">${questionLabels[n-1]}</div>`} ${unresolved && html`<span class="small">· Okunan ${format(value)}</span>`}
          <select aria-label=${n+'. soru'} value=${unresolved ? '?' : value} onChange=${e => update(n,e.target.value)}>
            ${unresolved && html`<option value="?" disabled>Seçin</option>`}
            ${[...(' '+opts+'*')].map(v => html`<option value=${v}>${format(v)}</option>`)}
          </select>
        </label>`;
      })}
    </div>`}
    ${confirmBlanks && html`<label class="chk"><input type="checkbox" checked=${!!r.blanksConfirmed}
      onChange=${e => patch(r,{ blanksConfirmed:e.target.checked, approved:false })}/>Kalan ${remaining} soruyu boş olarak onaylıyorum.</label>`}
    ${block && html`<b role="status" style="color:var(--bad)">${block}</b>`}
    <button class="btn primary" disabled=${!!block || r.ignore} onClick=${approve}>${label}</button>
  </div>`;
}
