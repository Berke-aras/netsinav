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
  else if (!r.qr?.studentId) warnings.push('Öğrenci numarasını doğrulayın');
  if (student?.grade && exam.grade && String(student.grade) !== String(exam.grade)) warnings.push('Sınıf bilgisi farklı');
  const checkStudent = warnings.length > 0 && (!student || mismatch || r.unclearNo || !r.qr?.studentId ||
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

export function PdfBatch({ exam, api, loadPdfjs, reload }) {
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
    !r.marks.trim() ? 'Cevap bulunamadı' : !r.approved ? (r.suspect?.length ? r.suspect.length + ' şüpheli cevap' : 'Kontrol gerekli') : '');
  const state = r => r.saved ? 'saved' : r.ignore ? 'skip' : issue(r) ? 'check' : 'ready';
  const ready = rows.filter(r => state(r) === 'ready');
  const checks = rows.filter(r => state(r) === 'check').length;
  const patch = (r, changes) => setRows(list => list.map(x => x.n === r.n ? { ...x, ...changes } : x));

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
      setRows(result);
      const seen = new Set(answers.map(a => a.student_no));
      const attention = result.some(row => {
        if (!row.approved || seen.has(row.no)) return true;
        seen.add(row.no); return false;
      });
      if (attention) show('check');
      if (stop.current) note('Durduruldu. ' + result.length + ' / ' + pdf.numPages + ' sayfa incelendi.');
    } catch (err) {
      await task.current?.destroy().catch(() => {});
      task.current = null;
      note(err.name === 'PasswordException' ? 'Şifresiz bir PDF seçin.' :
        err.name === 'InvalidPDFException' ? 'PDF açılamadı. Dosyayı kontrol edin.' : err.message || 'PDF okuyucu yüklenemedi. Bağlantıyı kontrol edin.');
    } finally { work(''); }
  }

  async function save() {
    if (!ready.length || busy || open) return;
    work('Kaydediliyor…'); note(''); edit(0);
    try {
      const batch = ready.map(({ no, booklet, marks }) => ({ no, student_id: names.get(no).id, booklet, marks }));
      const result = await api(path + '/scan-answers', batch);
      const skipped = new Map(result.skipped.map(x => [x.no, x.reason]));
      for (const no of result.rejected) skipped.set(no, 'Okuma hakkı doldu');
      if (result.saved + skipped.size !== batch.length) throw Error('Kayıt sayısını Okunan formlar bölümünden doğrulayın.');
      const submitted = new Set(ready);
      setRows(rows.map(r => !submitted.has(r) ? r : skipped.has(r.no) ?
        { ...r, conflict: skipped.get(r.no) } : { ...r, saved: true }));
      taken(new Set([...existing, ...ready.filter(r => !skipped.has(r.no)).map(r => r.no)]));
      note(result.saved + ' form kaydedildi. ' + result.errors.join(' ')); show(checks || skipped.size ? 'check' : 'all'); reload();
    } catch (err) { note(err.message + ' Kayıtları kontrol edip tekrar deneyin.'); }
    finally { work(''); }
  }


  return html`<section class="card stack">
    <h2 style="margin:0">PDF ile toplu okuma</h2>
    <div>Bu sınavın NetSınav optiklerini tek PDF olarak tarayın. Her sayfada bir form ve dört siyah köşe tam görünsün. 300 dpi önerilir.</div>
    <div class="row"><label class="btn primary">${rows.length ? 'Yeni PDF seç' : 'PDF seç'}<input type="file" hidden accept="application/pdf,.pdf" disabled=${!!busy} onChange=${start}/></label>
      <span style="overflow-wrap:anywhere">${name}</span></div>
    <div class="small mute">PDF cihazınızda okunur. Yalnızca kaydettiğiniz cevaplar gönderilir. Mevcut kayıtlar korunur.</div>
    ${busy && html`<div class="row" role="status">${busy}${busy.startsWith('Okunuyor') && html`<progress value=${progress} max="1"/><button onClick=${() => stop.current = true}>Durdur</button>`}</div>`}
    ${rows.length > 0 && !busy && html`<div class="small mute">Hazır formları topluca kaydedin. “Kontrol gerekli” listesinde yalnızca sorunlu sayfalar görünür. Silik veya çift işaretli sorularda doğru seçeneği, boş ya da çift işaret durumunu belirtin. Tekrarlanan sayfalardan fazlasını “Atla” ile çıkarın. Sayfadan ayrılırsanız kaydedilmemiş düzeltmeler kaybolur.</div>`}
    ${message && html`<div class="card hint" role="status">${message}</div>`}
    ${rows.length > 0 && html`<div class="row">
      <select aria-label="Sayfaları filtrele" value=${filter} onChange=${e => { show(e.target.value); edit(0); }}>
        <option value="all">Tümü (${rows.length})</option><option value="check">Kontrol gerekli (${checks})</option>
        <option value="ready">Hazır (${ready.length})</option><option value="saved">Kaydedilenler (${rows.filter(r => r.saved).length})</option>
        <option value="skip">Atlananlar (${rows.filter(r => r.ignore).length})</option></select>
      <span class="grow">${ready.length} hazır · ${checks} kontrol gerekli</span>
      <button class="btn primary" disabled=${!!busy || !ready.length || !!open} onClick=${save}>Hazır olan ${ready.length} formu kaydet</button>
      <a href=${'#/sinav/' + exam.id + '/cevap'}>Okunan formlar</a></div>
      ${filter === 'check' && !checks && html`<p role="status">Kontrol bekleyen sayfa kalmadı.</p>`}
      ${rows.filter(r => open === r.n || filter === 'all' || state(r) === filter).map(r => html`
        <div class="stack" key=${r.n} style="border-top:1px solid #8884;padding-top:12px">
          <div class="row"><b>Sayfa ${r.n}</b><span class="grow">${names.get(r.no)?.name} ${r.no || r.raw}
            ${r.marks && ' · ' + (r.booklet || '?') + ' · ' + r.marks.replace(/ /g,'').length + '/' + totalQ(exam) + ' işaretli'}</span>
            <b>${r.saved ? 'Kaydedildi' : r.ignore ? 'Atlandı' : issue(r) || 'Hazır'}</b>
            ${!r.saved && !busy && html`<button onClick=${() => edit(open === r.n ? 0 : r.n)}>${open === r.n ? 'Kapat' : r.manual ? 'Elle gir' : 'İncele'}</button>
              <button onClick=${() => { patch(r, { ignore: !r.ignore }); edit(0); }}>${r.ignore ? 'Geri al' : 'Atla'}</button>`}</div>
          ${open === r.n && html`<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px;align-items:start">
            <${Preview} doc=${doc.current} n=${r.n}/>
            ${r.error ? html`<p>Bu sayfa kaydedilmeyecek. Doğru sınavı ve köşe işaretlerini kontrol edin.</p>` : html`<${ReviewFields} r=${r} students=${students} exam=${exam} patch=${patch}
              problem=${issue({ ...r, approved:true })} approve=${() => { patch(r, { approved:true }); edit(0); }}/>` }
          </div>`}
        </div>`)}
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
    ${all || r.checkStudent || !student || r.conflict ? html`<label>Öğrenci · Okunan numara ${r.raw || 'yok'}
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
