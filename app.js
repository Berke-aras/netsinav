import { stableFrame } from './scan-check.js';
import { PdfBatch, inspect, ReviewFields, FormBoard, trackForm, scanStat, useScanStats } from './pdf-batch.js?v=20261223a';
import { html, render, useState, useEffect, useRef, useMemo } from './vendor/preact-htm.js';
import { TEMPLATES, fromTemplate, totalQ, score, OPTS, layout, isRight, assignBooklet, PLANS, SHOW_PRICES, BOOK_DEFAULTS, clampScale, paginateBooklet } from './core.js?v=20261216d';
import { formSVG } from './form.js';
import { ic } from './icons.js';
import { Aydinlatma, Sozlesme, OnBilgi, OPERATOR } from './kvkk.js';
import { MEB_LGS } from './kazanim-lgs.js';
// Ders adına göre MEB listesi (ör. "Türkçe", "Fen Bilimleri", "İngilizce" → Yabancı Dil)
const mebFor = name => { const n = norm(name); const k = Object.keys(MEB_LGS).find(x => n.includes(norm(x).slice(0, 5)) || (n.includes('ingiliz') && x === 'Yabancı Dil') || (n.includes('inkılap') && x.includes('İnkılap'))); return k && MEB_LGS[k].length ? MEB_LGS[k] : null; };
import { grayFrom, readSheet } from './omr.js';

// ---------- yardımcılar ----------
// Arayüz GitHub Pages'ten açılınca istekler bu Mac'teki sunucunun sabit adresine gider
// Arayüz GitHub Pages'ten açılınca sunucuya birden fazla yoldan ulaşılabilir (api.json): biri okul ağında
// engelliyse (ör. MEB filtresi standart dışı portu ya da VPN alan adını kapatıyorsa) diğeri kullanılır.
let API = '', picking = null;
// Adres listesi (api.json) + son çalışan adres paralel denenir, ilk yanıt veren kullanılır. force: bağlantı kopunca yeniden seç.
function pickApi(force) {
  if (!location.hostname.endsWith('github.io')) return Promise.resolve();
  if (picking && !force) return picking;
  picking = (async () => {
    let list = ['https://brk-macbook-air.tail234264.ts.net:8443'];
    try { const c = await (await fetch('api.json?' + Date.now(), { cache: 'no-store' })).json(); if (Array.isArray(c.api) && c.api.length) list = c.api; } catch {}
    let last = ''; try { last = localStorage.getItem('ns-api') || ''; } catch {}
    const cands = [...new Set([...list, last].filter(Boolean))];
    const probe = base => new Promise((ok, no) => {
      const ctl = new AbortController(), t = setTimeout(() => { ctl.abort(); no(); }, 7000);
      fetch(base + '/api/health', { signal: ctl.signal, cache: 'no-store' }).then(r => { clearTimeout(t); r.ok ? ok(base) : no(); }, () => { clearTimeout(t); no(); });
    });
    try { API = await Promise.any(cands.map(probe)); try { localStorage.setItem('ns-api', API); } catch {} } catch { API ||= cands[0]; }
  })();
  return picking;
}
const getTok = () => { try { return localStorage.getItem('ns-token') || ''; } catch { return ''; } };
const setTok = t => { try { t ? localStorage.setItem('ns-token', t) : localStorage.removeItem('ns-token'); } catch {} };
const withT = u => API + u + (getTok() ? (u.includes('?') ? '&' : '?') + 't=' + getTok() : '');
async function api(path, body, method) {
  let r;
  for (let i = 0; ; i++) {
    try {
      const h = body !== undefined ? { 'Content-Type': 'application/json' } : {};
      if (getTok()) h.Authorization = 'Bearer ' + getTok();
      r = await fetch(API + '/api' + path, { method: method || (body !== undefined ? 'POST' : 'GET'),
        keepalive: method === 'DELETE' || path.endsWith('/scan-stats'), headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
      break;
    } catch {
      // bağlantı koptu: başka kapıyı (ör. okul ağında Cloudflare) seçip tekrar dene
      if (i < 2 && location.hostname.endsWith('github.io')) { await pickApi(true); await new Promise(ok => setTimeout(ok, 600 * (i + 1))); continue; }
      throw new Error('Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin. Okul ağındaysanız bir süre sonra tekrar deneyin.');
    }
  }
  const j = await r.json().catch(() => ({ error: `Beklenmeyen yanıt (${r.status})` }));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Hata'), { status: r.status });
  return j;
}
const toast = (msg, err, action) => dispatchEvent(new CustomEvent('toast', { detail: { msg: String(msg?.message || msg), err, action } }));
// Silmeyi 5 sn geciktirir; "Geri al" ile iptal edilir. Sayfa kapanırsa bekleyenler hemen çalışır.
const pendingDeletes = new Set();
addEventListener('pagehide', () => { for (const f of pendingDeletes) f(); });
function undoable(msg, run, onUndo) {
  let done = false;
  const fire = () => { if (done) return; done = true; pendingDeletes.delete(fire); run().catch(e => toast(e, 1)); };
  pendingDeletes.add(fire);
  const t = setTimeout(fire, 5000);
  toast(msg, 0, { label: 'Geri al', fn: () => { done = true; clearTimeout(t); pendingDeletes.delete(fire); onUndo?.(); } });
}
const go = h => { location.hash = h; };
const fmt = x => x == null ? '—' : (+x).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
const pct = x => Math.round(x * 100) + '%';
const cls = (...a) => a.filter(Boolean).join(' ');
const sectionSlices = (exam, str = '') => { let i = 0; return exam.sections.map(s => { const v = str.slice(i, i + s.count); i += s.count; return v; }); };
const examUrl = code => `${location.origin}${location.pathname}#/s/${code}`;
const karneUrl = t => `${location.origin}${location.pathname}#/karne/${t}`;
function QrBox({ text, size = 84 }) {
  const path = useMemo(() => {
    if (!text || !globalThis.qrcode) return null;
    const q = globalThis.qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 1} ${r + 1}h1v1h-1z`;
    return { n: n + 2, d };
  }, [text]);
  if (!path) return null;
  return html`<svg width=${size} height=${size} viewBox=${`0 0 ${path.n} ${path.n}`} shape-rendering="crispEdges" style="flex:none;background:#fff;display:block" aria-label="QR kod"><rect width=${path.n} height=${path.n} fill="#fff"/><path d=${path.d} fill="#000"/></svg>`;
}
const wa = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
const heat = p => `hsl(${Math.round(p * 120)} 65% ${matchMedia('(prefers-color-scheme: dark)').matches ? 30 : 88}%)`;
function useLoad(fn, deps = []) {
  const [s, set] = useState({ data: null, err: null, loading: true });
  const load = () => { set(x => ({ ...x, loading: true })); return fn().then(data => set({ data, err: null, loading: false }), err => set({ data: null, err, loading: false })); };
  useEffect(() => { load(); }, deps);
  return [s.data, load, s.err, s.loading];
}
const Loading = ({ err }) => err ? html`<div class="card bad">${err.message}</div>`
  : html`<div class="stack" aria-busy="true" aria-label="Yükleniyor"><div class="skel" style="height:90px"></div><div class="skel" style="height:220px"></div></div>`;
const Empty = ({ icon, title, text, children }) => html`<div class="card empty"><div class="empty-i">${icon}</div><h3>${title}</h3>${text && html`<p class="mute">${text}</p>`}<div class="row" style="justify-content:center">${children}</div></div>`;
function beep(ok = true) {
  try { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = ok ? 880 : 220; g.gain.value = .15; o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + .12); } catch {}
  navigator.vibrate?.(ok ? 60 : [40, 40, 40]);
}
function downloadXlsx(rows, name) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Sayfa1');
  XLSX.writeFile(wb, name.replace(/[^\wğüşıöçĞÜŞİÖÇ -]/g, '') + '.xlsx');
}
async function readSheetFile(file) {
  // CSV: önce UTF-8 dene, bozuksa Windows Türkçe (1254) ile çöz
  let wb;
  if (/\.(csv|txt)$/i.test(file.name)) {
    const buf = await file.arrayBuffer(); let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('\uFFFD')) text = new TextDecoder('windows-1254').decode(buf);
    wb = XLSX.read(text.replace(/^\uFEFF/, ''), { type: 'string' });
  } else wb = XLSX.read(await file.arrayBuffer());
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
}
const norm = s => String(s).toLocaleLowerCase('tr').replace(/[^a-zğüşıöç0-9]/g, '');

function Modal({ title, onClose, children }) {
  return html`<div class="modal" onClick=${e => e.target === e.currentTarget && onClose()}>
    <div class="card stack"><div class="row"><h2 class="grow" style="margin:0">${title}</h2><button class="link" onClick=${onClose} aria-label="Kapat">${ic('x', 20)}</button></div>${children}</div></div>`;
}
function Toasts() {
  const [list, set] = useState([]);
  useEffect(() => {
    const f = e => { const t = { id: Math.random(), ...e.detail }; set(l => [...l.slice(-3), t]); setTimeout(() => set(l => l.filter(x => x !== t)), e.detail.action ? 5000 : e.detail.err ? 6000 : 2800); };
    addEventListener('toast', f); return () => removeEventListener('toast', f);
  }, []);
  return html`<div class="toasts" role="status" aria-live="polite">${list.map(t => html`<div class=${cls('toast', t.err && 'err')}>${ic(t.err ? 'alert' : 'ok', 18)}<span class="grow">${t.msg}</span>
    ${t.action && html`<button class="toast-btn" onClick=${() => { t.action.fn(); set(l => l.filter(x => x !== t)); }}>${t.action.label}</button>`}</div>`)}</div>`;
}
function Bar({ v, max = 1, color }) { return html`<div class="bar"><i style=${{ width: Math.max(0, Math.min(100, v / max * 100)) + '%', background: color }}></i></div>`; }

// ---------- giriş / kayıt / tanıtım ----------
function Landing() {
  const [code, setCode] = useState(''), [lk, setLk] = useState({ code: '', no: '', pin: '' });
  const lookup = async e => { e.preventDefault(); try { const r = await api('/public/lookup', lk); go('/karne/' + r.token); } catch (x) { toast(x, 1); } };
  return html`<div class="wrap">
    <section class="hero">
      <div>
        <div class="dots" style="margin-bottom:18px"><i class="f"></i><i></i><i class="f"></i><i></i><i></i></div>
        <h1>Optik okuyucu artık <em>cebinizde</em>.</h1>
        <p>Deneme sınavlarını hazırlayın, optik formları basın, telefonun kamerasıyla saniyeler içinde okutun. Net, puan, sıralama, kazanım analizi ve öğrenci karneleri anında hazır. Program kurmadan, her cihazda.</p>
        <div class="row"><a class="btn accent" href="#/kayit">Ücretsiz kurum hesabı aç</a><a class="btn" href="#/giris">Giriş yap</a></div>
      </div>
      <div class="stack">
        <div class="card stack">
          <h3 style="margin:0">Öğrenci girişi</h3>
          <p class="mute small" style="margin:0">Öğretmeninizin verdiği 6 haneli sınav kodunu yazın.</p>
          <form class="row" onSubmit=${e => { e.preventDefault(); code.trim() && go('/s/' + code.trim()); }}>
            <input class="grow mono" inputmode="numeric" placeholder="Sınav kodu" value=${code} onInput=${e => setCode(e.target.value)} style="flex:1;min-width:0" aria-label="Sınav kodu"/>
            <button class="primary">Başla</button>
          </form>
        </div>
        <details class="card"><summary><b>Sonucuma bak</b> <span class="mute small">— karne linkini kaybettiysen</span></summary>
          <form class="stack" style="margin-top:10px" onSubmit=${lookup}>
            <div class="fields"><label>Sınav kodu<input class="mono" inputmode="numeric" required value=${lk.code} onInput=${e => setLk({ ...lk, code: e.target.value })}/></label>
              <label>Numaran<input class="mono" inputmode="numeric" required value=${lk.no} onInput=${e => setLk({ ...lk, no: e.target.value })}/></label></div>
            <label>PIN <span class="mute">(öğretmeninin verdiği 4 haneli kod, karnende yazar)</span><input class="mono" inputmode="numeric" maxlength="4" required value=${lk.pin} onInput=${e => setLk({ ...lk, pin: e.target.value.replace(/\D/g, '') })}/></label>
            <button class="primary">Karnemi aç</button></form></details>
      </div>
    </section>
    <div class="feat">
      ${[['camera', 'Telefonla optik okuma', 'Kamerayı forma tutun, gerisi otomatik. Masaüstü programı, tarayıcı, aynı Wi-Fi şartı yok. Ters tutulan kâğıdı bile okur.'],
        ['printer', 'Kişiye özel optik form', 'QR kodlu, adı, numarası ve kitapçığı basılı formlar; kurum logosu. A/B kitapçık desteği.'],
        ['calc', 'Resmi puan hesabı', 'LGS, TYT, AYT (SAY/EA/SÖZ tek formdan), YDT, KPSS P1/P2/P3. ÖSYM ve MEB kılavuzlarındaki ağırlıklar; tamamen düzenlenebilir.'],
        ['chart', 'Derin analiz', 'Soru başarısı, ayırt edicilik, şık dağılımı, kazanım eksikleri, şube ve il/ilçe karşılaştırması, yazdırılabilir rapor.'],
        ['award', 'Birikimli karne', 'Her öğrenciye kalıcı karne linki: tüm denemeler, gelişim grafiği, eksik konular. Velilere WhatsApp ile tek tıkla.'],
        ['monitor', 'Sorulu online sınav', 'Soru resimleri veya PDF kitapçık ekranda; süre, cihaz kilidi, soru karıştırma, sekme takibi.']]
        .map(([i, t, d]) => html`<div class="card"><h3 class="row"><span class="feat-ic">${ic(i, 22)}</span>${t}</h3><p class="mute" style="margin:0">${d}</p></div>`)}
    </div>
    ${SHOW_PRICES && html`<section style="margin-top:40px" id="fiyat"><h2 style="text-align:center">Fiyatlar</h2>
      <p class="mute" style="text-align:center;margin-top:-6px">Benzer programların çok altında. Ayda 100 okuma her zaman ücretsiz.</p>
      <${Plans} onPick=${() => go('/kayit')} label="Ücretsiz başla"/></section>`}
    <footer class="foot small mute"><a href="#/kvkk">KVKK Aydınlatma Metni</a> · <a href="#/sozlesme">Veri İşleme Sözleşmesi</a></footer>
  </div>`;
}

function Auth({ mode, onDone }) {
  const [f, setF] = useState({}), [busy, setBusy] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const submit = async e => {
    e.preventDefault(); setBusy(true);
    try { const r = await api(mode === 'kayit' ? '/register' : '/login', f); setTok(r.token); await onDone(); go('/panel'); if (mode === 'kayit') toast('Hesabınız hazır'); } catch (x) { toast(x, 1); }
    setBusy(false);
  };
  return html`<div class="wrap narrow"><form class="card stack" onSubmit=${submit}>
    <h2>${mode === 'kayit' ? 'Kurum hesabı aç' : 'Giriş yap'}</h2>
    ${mode === 'kayit' && html`
      <label>Kurum adı (okul / dershane)<input required onInput=${set('org')}/></label>
      <div class="fields"><label>İl<input onInput=${set('city')}/></label><label>İlçe<input onInput=${set('district')}/></label></div>
      <label>Adınız soyadınız<input required onInput=${set('name')}/></label>`}
    <label>E-posta<input type="email" required autocomplete="email" onInput=${set('email')}/></label>
    <label>Şifre<input type="password" required minlength=${mode === 'kayit' ? 8 : 1} autocomplete=${mode === 'kayit' ? 'new-password' : 'current-password'} onInput=${set('password')}/></label>
    ${mode === 'kayit' && html`<label class="chk" style="align-items:flex-start"><input type="checkbox" required checked=${!!f.kvkk} onChange=${e => setF({ ...f, kvkk: e.target.checked })}/>
      <span class="small">Kurum adına <a href="#/sozlesme" target="_blank">Veri İşleme Sözleşmesi</a>'ni kabul ediyorum ve <a href="#/kvkk" target="_blank">Aydınlatma Metni</a>'ni okudum.</span></label>`}
    <button class="primary" disabled=${busy}>${mode === 'kayit' ? 'Hesap oluştur' : 'Giriş'}</button>
    <p class="small mute" style="margin:0">${mode === 'kayit' ? html`Hesabınız var mı? <a href="#/giris">Giriş yapın</a>` : html`Hesabınız yok mu? <a href="#/kayit">Kurum hesabı açın</a>`}</p>
  </form></div>`;
}

// ---------- panel ----------
function Panel({ me }) {
  const [d, reloadD] = useLoad(() => api('/dashboard'));
  const [exams, reloadE] = useLoad(() => api('/exams'));
  const [busy, setBusy] = useState(false);
  const demo = async () => { setBusy(true); try { await api('/demo', {}); toast('Örnek veriler hazır. Hadi bir göz atalım!'); reloadD(); reloadE(); } catch (e) { toast(e, 1); } setBusy(false); };
  const hour = new Date().getHours(), greet = hour < 12 ? 'Günaydın' : hour < 18 ? 'İyi günler' : 'İyi akşamlar';
  const fresh = d && !d.exams;
  const last = exams?.[0];
  return html`<div class="wrap stack">
    <div><h1 style="margin-bottom:4px">${greet}, ${me.user.name.split(' ')[0]}</h1><div class="mute">${me.org.name}</div></div>
    ${fresh && html`<div class="card welcome stack">
      <h2 style="margin:0">NetSınav'a hoş geldiniz!</h2>
      <p style="margin:0">İlk denemenizi 3 adımda sonuçlandırın: <b>sınavı oluşturun → formları basın → telefonla okutun</b>. Önce nasıl göründüğünü merak ediyorsanız örnek verilerle keşfedin.</p>
      <div class="row"><a class="btn accent big" href="#/sinav/yeni">${ic('sparkles')} İlk sınavımı oluştur</a><button class="big" disabled=${busy} onClick=${demo}>${busy ? 'Hazırlanıyor…' : html`${ic('play')} Örnek verilerle keşfet`}</button></div>
    </div>`}
    ${!fresh && html`<div class="grid">
      <a class="card stat link-card" href="#/ogrenciler"><b>${d?.students ?? '…'}</b><span>öğrenci</span></a>
      <a class="card stat link-card" href="#/sinavlar"><b>${d?.exams ?? '…'}</b><span>sınav</span></a>
      <div class="card stat"><b>${d?.answers ?? '…'}</b><span>okunan form</span></div>
    </div>`}
    ${me.plan?.limit && html`<div class="card row usage"><div class="grow"><div class="small mute">Bu ayki ücretsiz optik okuma</div>
      <b class="mono">${me.plan.used} / ${me.plan.limit}</b><div style="margin-top:6px"><${Bar} v=${me.plan.used} max=${me.plan.limit} color=${me.plan.used >= me.plan.limit ? 'var(--bad)' : undefined}/></div></div>
      <a class="btn" href="#/ayarlar">Sınırsız okuma · ${PLANS.ogretmen.price} TL/yıl</a></div>`}
    ${last && html`<div class="card row">
      <div class="grow"><div class="small mute">Son sınav</div><b style="font-size:1.1rem">${last.name}</b><div class="small mute">${last.n} form okundu${!last.hasKey ? ' · cevap anahtarı bekleniyor' : ''}</div></div>
      ${!last.hasKey ? html`<a class="btn accent" href=${`#/sinav/${last.id}/anahtar`}>Anahtarı gir</a>` : html`<a class="btn" href=${`#/sinav/${last.id}/sonuc`}>Sonuçlar</a><a class="btn accent" href=${'#/oku/' + last.id}>${ic('camera')} Okut</a>`}
    </div>`}
    ${!fresh && html`<div class="row"><h2 class="grow" style="margin:0">Sınavlar</h2><a class="btn accent" href="#/sinav/yeni">+ Yeni sınav</a></div>
      <${ExamTable} exams=${exams?.slice(0, 6)}/>`}
  </div>`;
}

function ExamTable({ exams }) {
  if (!exams) return html`<${Loading}/>`;
  if (!exams.length) return html`<${Empty} icon=${ic('file', 40)} title="Henüz sınav yok" text="Hazır şablonlardan biriyle bir dakikada oluşturabilirsiniz."><a class="btn accent" href="#/sinav/yeni">+ Yeni sınav</a></${Empty}>`;
  return html`<div class="tbl-wrap"><table><thead><tr><th>Sınav</th><th>Tür</th><th>Tarih</th><th class="n">Soru</th><th class="n">Form</th><th></th></tr></thead><tbody>
    ${exams.map(e => html`<tr><td><a href=${'#/sinav/' + e.id + '/' + (e.hasKey ? 'sonuc' : 'anahtar')}><b>${e.name}</b></a> ${!e.hasKey && html`<span class="badge warn">anahtar yok</span>`} ${e.online && html`<span class="badge acc">online · ${e.code}</span>`}</td>
      <td>${TEMPLATES[e.type]?.label || e.type}</td><td>${e.date || '—'}</td><td class="n">${e.total}</td><td class="n">${e.n}</td>
      <td><a class="btn small-btn" href=${'#/oku/' + e.id}>${ic('camera', 16)} Okut</a></td></tr>`)}
  </tbody></table></div>`;
}

function Exams() {
  const [exams] = useLoad(() => api('/exams'));
  return html`<div class="wrap stack"><div class="row"><h1 class="grow">Sınavlar</h1><a class="btn" href="#/kazanim-kitapcik">${ic('book')} Kazanım kitapçığı</a><a class="btn" href="#/paylasilan">${ic('share')} Paylaşılan denemeler</a><a class="btn accent" href="#/sinav/yeni">+ Yeni sınav</a></div><${ExamTable} exams=${exams}/></div>`;
}
function Shared() {
  const [list, , err] = useLoad(() => api('/shared'));
  const copy = async x => { try { const r = await api(`/shared/${x.id}/copy`, {}); toast('Deneme kurumunuza kopyalandı'); go(`/sinav/${r.id}/ayar`); } catch (e) { toast(e, 1); } };
  return html`<div class="wrap stack"><div><h1 style="margin-bottom:4px">Paylaşılan denemeler</h1>
    <p class="mute" style="margin:0">Diğer kurumların paylaştığı denemeler: dersler, cevap anahtarı, kazanımlar ve soru görselleri kopyalanır. Aynı denemeyi uygulayan kurumların il, ilçe ve genel ortalamaları sonuç sayfanızda görünür; öğrenci bilgisi paylaşılmaz.</p></div>
    ${!list ? html`<${Loading} err=${err}/>` : !list.length ? html`<${Empty} icon=${ic('share', 40)} title="Henüz paylaşılan deneme yok" text="Bir sınavın Ayarlar sekmesinden “Diğer kurumlarla paylaş”ı açarak ilk paylaşan siz olun."/>`
      : html`<div class="tbl-wrap"><table><thead><tr><th>Deneme</th><th>Tür</th><th class="n">Soru</th><th>Paylaşan</th><th>İçerik</th><th></th></tr></thead><tbody>
      ${list.map(x => html`<tr><td><b>${x.name}</b></td><td>${TEMPLATES[x.type]?.label || x.type}</td><td class="n">${x.total}</td><td>${x.org}${x.city ? ' · ' + x.city : ''}</td>
        <td class="small">${x.hasKey ? 'anahtar' : 'anahtar yok'}${x.kaz ? ` · ${x.kaz} kazanım` : ''}</td><td><button class="small-btn" onClick=${() => copy(x)}>${ic('copy', 14)} Kopyala</button></td></tr>`)}</tbody></table></div>`}
  </div>`;
}

// ---------- öğrenciler ----------
function guessCols(head) {
  const h = head.map(norm), find = (...k) => h.findIndex(x => k.some(y => x.includes(y)));
  return { no: find('numara', 'okulno', 'no'), name: find('adsoyad', 'adısoyadı', 'isim', 'ogrenci', 'öğrenci', 'ad'), surname: find('soyad'),
    grade: find('sınıf', 'sinif', 'seviye'), branch: find('şube', 'sube'), phone: find('telefon', 'veli', 'tel') };
}
function Students() {
  const [list, reload] = useLoad(() => api('/students'));
  const [qs, setQs] = useState(''), [cls_, setCls] = useState(''), [edit, setEdit] = useState(null), [imp, setImp] = useState(null), [sel, setSel] = useState(new Set());
  const [gone, setGone] = useState(new Set()), [bulk, setBulk] = useState(null);
  const groups = useMemo(() => [...new Set((list || []).map(s => [s.grade, s.branch].filter(Boolean).join('/')))].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true })), [list]);
  const shown = (list || []).filter(s => !gone.has(s.id) && (!cls_ || [s.grade, s.branch].filter(Boolean).join('/') === cls_) && (!qs || norm(s.name + s.no).includes(norm(qs))));
  const save = async s => { try { s.id ? await api('/students/' + s.id, s, 'PUT') : await api('/students', s); setEdit(null); reload(); toast('Kaydedildi'); } catch (e) { toast(e, 1); } };
  const onFile = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const rows = await readSheetFile(f);
      const hi = Math.max(0, rows.slice(0, 15).findIndex(r => r.some(c => /numara|no|ad/i.test(c))));
      const c = guessCols(rows[hi]);
      const data = rows.slice(hi + 1).map(r => ({ no: String(r[c.no] ?? '').trim(), name: [r[c.name], c.surname >= 0 && c.surname !== c.name ? r[c.surname] : ''].filter(Boolean).join(' ').trim(),
        grade: c.grade >= 0 ? String(r[c.grade]).trim() : '', branch: c.branch >= 0 ? r[c.branch] : '', phone: c.phone >= 0 ? r[c.phone] : '' })).filter(x => x.no || x.name);
      for (const x of data) {
        const m = /^(\d+)\s*(?:\.?\s*sınıf)?\s*[-/ ]?\s*([A-ZÇĞİÖŞÜ])?\s*(?:şubesi)?$/i.exec(x.grade); // "8-A", "8A", "8. Sınıf"
        if (m) { x.grade = m[1]; if (!x.branch && m[2]) x.branch = m[2]; }
      }
      if (c.no < 0 || c.name < 0) throw new Error('Excel\'de "No/Numara" ve "Ad Soyad" sütunları bulunamadı.');
      setImp(data);
    } catch (x) { toast(x, 1); }
  };
  const doImport = async () => { try { const r = await api('/students', imp); toast(`${r.saved} öğrenci kaydedildi${r.errors.length ? `, ${r.errors.length} satır atlandı` : ''}`); if (r.errors.length) console.warn(r.errors); setImp(null); reload(); } catch (e) { toast(e, 1); } };
  const delSel = () => {
    const ids = [...sel]; setGone(new Set([...gone, ...ids])); setSel(new Set());
    undoable(`${ids.length} öğrenci silindi`, () => api('/students/delete', { ids }).then(reload), () => setGone(g => new Set([...g].filter(x => !ids.includes(x)))));
  };
  const toggle = id => { const s = new Set(sel); s.has(id) ? s.delete(id) : s.add(id); setSel(s); };
  const target = sel.size ? shown.filter(s => sel.has(s.id)) : shown;
  const exportLinks = () => downloadXlsx([
    ['No', 'Ad Soyad', 'Sınıf', 'Şube', 'PIN', 'Karne Linki'],
    ...target.map(s => [s.no, s.name, s.grade, s.branch, s.pin, karneUrl(s.token)])
  ], cls_ ? `karne-linkleri-${cls_}` : 'karne-linkleri');
  const openCards = () => {
    try { sessionStorage.removeItem('ns-card-src'); } catch {}
    if (sel.size) { try { sessionStorage.setItem('ns-card-ids', JSON.stringify(target.map(s => s.id))); } catch {} go('/ogrenciler/kartlar/secili'); }
    else go('/ogrenciler/kartlar' + (cls_ ? '/' + encodeURIComponent(cls_) : ''));
  };
  const distLabel = sel.size ? `Seçilenlere (${target.length})` : cls_ ? `${cls_} (${target.length})` : `Tümüne (${target.length})`;
  return html`<div class="wrap stack">
    <div class="row"><h1 class="grow">Öğrenciler <span class="mute">${list ? list.length : ''}</span></h1>
      <label class="btn">${ic('sheet')} Excel'den al<input type="file" accept=".xlsx,.xls,.xlsm,.ods,.csv" hidden onChange=${onFile}/></label>
      <button onClick=${() => downloadXlsx([['No', 'Ad Soyad', 'Sınıf', 'Şube', 'Veli Telefon'], ['1234', 'Ayşe Yılmaz', '8', 'A', '']], 'ogrenci-sablon')}>Şablon indir</button>
      <button class="accent" onClick=${() => setEdit({ no: '', name: '', grade: '', branch: '', phone: '' })}>+ Öğrenci</button></div>
    ${list?.length > 0 && html`<div class="card row" style="padding:10px 14px;gap:10px">
      <div class="grow"><b style="font-size:.95rem">Karne sayfalarını dağıt</b> <span class="small mute">— kalıcı linkler (bir kez verilir, tüm denemeler aynı sayfada birikir) · sınıf sınıf ayrı A4'te 24 QR kart</span></div>
      <button class="primary" onClick=${openCards} disabled=${!target.length}>${ic('printer')} QR kartı bas · ${distLabel}</button>
      <button onClick=${exportLinks} disabled=${!target.length}>${ic('download')} Linkler Excel</button>
    </div>`}
    <div class="row"><input placeholder="Ara: ad veya numara" value=${qs} onInput=${e => setQs(e.target.value)} style="max-width:280px"/>
      <select value=${cls_} onChange=${e => setCls(e.target.value)} style="max-width:180px"><option value="">Tüm sınıflar</option>${groups.map(g => html`<option>${g}</option>`)}</select>
      ${sel.size > 0 && html`<button onClick=${async () => { if (!confirm(`${sel.size} öğrencinin karne linki yenilensin mi? Eski linkler çalışmaz hâle gelir.`)) return; const r = await api('/students/token', { ids: [...sel] }); toast(`${r.renewed} link yenilendi`); reload(); }}>Linkleri yenile</button>
        <button onClick=${async () => { if (!confirm(`${sel.size} öğrenciye yeni PIN verilsin mi?`)) return; await api('/students/pin', { ids: [...sel] }); toast('PIN\'ler yenilendi'); reload(); }}>PIN yenile</button>
        <button onClick=${() => setBulk({ grade: '', branch: '' })}>Seçilenleri sınıfa ata (${sel.size})</button><button class="danger" onClick=${delSel}>Seçilenleri sil (${sel.size})</button>`}
      <span class="grow"></span><button onClick=${async () => {
        const who = sel.size ? `${sel.size} seçili öğrenci` : 'tüm öğrenciler';
        if (!confirm(`Yeni öğretim yılı: ${who} bir üst sınıfa geçirilsin mi? (12. sınıflar “Mezun” olur, şubeler korunur)`)) return;
        const r = await api('/students/promote', { ids: [...sel] }); toast(`${r.promoted} öğrenci bir üst sınıfa geçirildi`); setSel(new Set()); reload();
      }}>Sınıf atlat</button></div>
    ${bulk && html`<${Modal} title=${`${sel.size} öğrenciyi sınıfa ata`} onClose=${() => setBulk(null)}><form class="stack" onSubmit=${async e => {
        e.preventDefault(); await api('/students/bulk', { ids: [...sel], grade: bulk.grade.trim() || null, branch: bulk.branch.trim() || null }); toast('Sınıf bilgisi güncellendi'); setBulk(null); setSel(new Set()); reload(); }}>
      <div class="fields"><label>Sınıf <span class="mute">(boş = değiştirme)</span><input value=${bulk.grade} onInput=${e => setBulk({ ...bulk, grade: e.target.value })} placeholder="9"/></label>
        <label>Şube <span class="mute">(boş = değiştirme)</span><input value=${bulk.branch} onInput=${e => setBulk({ ...bulk, branch: e.target.value })} placeholder="A"/></label></div>
      <div class="row end"><button class="primary">Uygula</button></div></form></${Modal}>`}
    ${!list ? html`<${Loading}/>` : html`<div class="tbl-wrap"><table><thead><tr><th><input type="checkbox" onChange=${e => setSel(e.target.checked ? new Set(shown.map(s => s.id)) : new Set())}/></th><th>No</th><th>Ad Soyad</th><th>Sınıf</th><th>Şube</th><th title="Sonuç sorgulama kodu">PIN</th><th>Karne</th><th></th></tr></thead><tbody>
      ${shown.map(s => html`<tr><td><input type="checkbox" checked=${sel.has(s.id)} onChange=${() => toggle(s.id)}/></td><td class="mono">${s.no}</td><td><a href=${'#/ogrenci/' + s.id}>${s.name}</a></td><td>${s.grade}</td><td>${s.branch}</td><td class="mono">${s.pin}</td>
        <td><button class="link" onClick=${() => { navigator.clipboard?.writeText(karneUrl(s.token)); toast('Karne linki kopyalandı'); }}>Linki kopyala</button>
          <a href=${wa(`${s.name} deneme karnesi: ${karneUrl(s.token)}`)} target="_blank" rel="noopener">WhatsApp</a></td>
        <td><button class="link" onClick=${() => setEdit(s)}>Düzenle</button></td></tr>`)}
      ${!shown.length && html`<tr><td colspan="7" class="mute" style="padding:24px;text-align:center">${list.length ? 'Aramanıza uyan öğrenci yok.' : html`Henüz öğrenci yok. <b>Excel'den al</b> ile tüm listenizi tek seferde yükleyebilirsiniz (No, Ad Soyad, Sınıf, Şube sütunları yeter).`}</td></tr>`}
    </tbody></table></div>`}
    ${edit && html`<${Modal} title=${edit.id ? 'Öğrenciyi düzenle' : 'Yeni öğrenci'} onClose=${() => setEdit(null)}>
      <form class="stack" onSubmit=${e => { e.preventDefault(); save({ ...edit, ...Object.fromEntries(new FormData(e.target)) }); }}>
        <div class="fields"><label>Numara<input name="no" required pattern="\\d{1,8}" value=${edit.no} inputmode="numeric"/></label><label>Ad Soyad<input name="name" required value=${edit.name}/></label></div>
        <div class="fields"><label>Sınıf<input name="grade" value=${edit.grade} placeholder="8"/></label><label>Şube<input name="branch" value=${edit.branch} placeholder="A"/></label><label>Veli telefon<input name="phone" value=${edit.phone}/></label></div>
        <div class="row end">${edit.id && html`<button type="button" class="danger" onClick=${() => { const s = edit; setEdit(null); setGone(new Set([...gone, s.id])); undoable(`${s.name} silindi`, () => api('/students/' + s.id, undefined, 'DELETE').then(reload), () => setGone(g => { const n = new Set(g); n.delete(s.id); return n; })); }}>Sil</button>`}<button class="primary">Kaydet</button></div>
      </form></${Modal}>`}
    ${imp && html`<${Modal} title=${`İçe aktar: ${imp.length} satır`} onClose=${() => setImp(null)}>
      <p class="mute small" style="margin:0">Aynı numaralı öğrenciler güncellenir. İlk satırları kontrol edin:</p>
      <div class="tbl-wrap"><table><thead><tr><th>No</th><th>Ad Soyad</th><th>Sınıf</th><th>Şube</th></tr></thead><tbody>
        ${imp.slice(0, 8).map(s => html`<tr><td>${s.no}</td><td>${s.name}</td><td>${s.grade}</td><td>${s.branch}</td></tr>`)}</tbody></table></div>
      <div class="row end"><button class="primary" onClick=${doImport}>${imp.length} öğrenciyi kaydet</button></div></${Modal}>`}
  </div>`;
}

// ---------- sınav düzenleme ----------
function NewExam() {
  const [tpl, setTpl] = useState(null);
  if (tpl) return html`<div class="wrap stack" style="max-width:900px">
    <${Steps} at=${1}/>
    <div class="row"><button class="link" onClick=${() => setTpl(null)}>← Şablonu değiştir</button></div>
    <${ExamEdit} init=${{ ...fromTemplate(tpl), name: `${TEMPLATES[tpl].label.replace(/ \(.*\)/, '')} Deneme ${new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}` }}/></div>`;
  return html`<div class="wrap stack" style="max-width:900px">
    <${Steps} at=${0}/>
    <h1>Hangi sınavı yapıyorsunuz?</h1>
    <div class="tpl-grid">${Object.entries(TEMPLATES).map(([k, t]) => html`<button class="tpl" onClick=${() => setTpl(k)}>
      <b>${t.label}</b><span class="mono">${t.sections.reduce((s, x) => s + x[1], 0)} soru · ${t.options} şık</span>
      <span class="small mute">${t.sections.map(x => x[0]).join(' · ')}</span></button>`)}</div>
    <p class="small mute">Seçtikten sonra ders, soru sayısı ve katsayıları istediğiniz gibi değiştirebilirsiniz.</p>
  </div>`;
}
const STEP_NAMES = ['Şablon', 'Bilgiler', 'Cevap anahtarı', 'Formlar', 'Okutma', 'Sonuçlar'];
function Steps({ at, links = {} }) {
  return html`<ol class="steps">${STEP_NAMES.map((s, i) => html`<li class=${cls(i < at && 'done', i === at && 'on')}>
    ${links[i] ? html`<a href=${links[i]}><i>${i < at ? ic('check', 14) : i + 1}</i>${s}</a>` : html`<span><i>${i < at ? ic('check', 14) : i + 1}</i>${s}</span>`}</li>`)}</ol>`;
}

function ExamEdit({ exam, init, onSaved }) {
  const [e, setE] = useState(() => exam || { date: new Date().toISOString().slice(0, 10), booklets: 1, grade: '', online: false, duration: 0, showResult: true, guests: false, key: { A: '', B: '' }, kaz: [], bmap: null, ...init });
  const [ti, setTi] = useState(0);
  const [others] = useLoad(() => api('/exams'));
  const tpl = TEMPLATES[e.type], types = e.types?.length ? e.types : null, T = types?.[Math.min(ti, types.length - 1)];
  const set = (k, v) => setE({ ...e, [k]: v });
  // Puan türü varsa katsayı/ağırlık/ölçek seçili türde tutulur
  const getV = (k, i) => T ? T[k]?.[i] : e.sections[i][k];
  const setV = (k, i, v) => T ? set('types', types.map((x, j) => j === ti ? { ...x, [k]: e.sections.map((_, n) => n === i ? v : x[k]?.[n] ?? 0) } : x)) : set('sections', e.sections.map((s, j) => j === i ? { ...s, [k]: v } : s));
  const getT = k => T ? T[k] : e[k];
  const setT = (k, v) => T ? set('types', types.map((x, j) => j === ti ? { ...x, [k]: v } : x)) : set(k, v);
  const setSec = (i, k, v) => set('sections', e.sections.map((s, j) => j === i ? { ...s, [k]: v } : s));
  const addSec = () => setE({ ...e, sections: [...e.sections, { name: 'Yeni ders', count: 10, coef: 1, w: 1, test: '' }], ...(types && { types: types.map(x => ({ ...x, coef: [...x.coef, 0], w: [...x.w, 0] })) }) });
  const delSec = i => setE({ ...e, sections: e.sections.filter((_, j) => j !== i), ...(types && { types: types.map(x => ({ ...x, coef: x.coef.filter((_, j) => j !== i), w: x.w.filter((_, j) => j !== i) })) }) });
  const upSec = i => { const sw = a => { const b = [...a]; [b[i - 1], b[i]] = [b[i], b[i - 1]]; return b; }; setE({ ...e, sections: sw(e.sections), ...(types && { types: types.map(x => ({ ...x, coef: sw(x.coef), w: sw(x.w) })) }) }); };
  const cur = () => ({ name: 'Puan', base: e.base, top: e.top ?? 500, scale: e.scale || 'minmax', linkW: e.linkW || 0, coef: e.sections.map(s => s.coef || 0), w: e.sections.map(s => s.w || 0) });
  const addType = () => { const list = types || [cur()]; setE({ ...e, types: [...list, { ...list[ti] || list[0], name: 'Yeni tür' }] }); setTi(list.length); };
  const delType = () => { const list = types.filter((_, j) => j !== ti); setE({ ...e, types: list.length ? list : undefined }); setTi(0); };
  const save = async () => {
    try {
      if (exam) { await api('/exams/' + exam.id, e, 'PUT'); toast('Değişiklikler kaydedildi'); onSaved?.(); }
      else { const r = await api('/exams', e); toast('Sınav oluşturuldu. Şimdi cevap anahtarını girin.'); go(`/sinav/${r.id}/anahtar`); }
    } catch (x) { toast(x, 1); }
  };
  const method = e.method || 'yaklasik';
  const curBase = +getT('base') || 0;
  const maxScore = Math.round((curBase + e.sections.reduce((s, x, i) => s + (+x.count || 0) * (+getV('coef', i) || 0), 0)) * 100) / 100;
  const scaleTo = (base, top) => {
    const span = top - base;
    const curW = e.sections.reduce((s, x, i) => s + (+x.count || 0) * Math.max(0, +getV('coef', i) || 0), 0);
    const totQ = totalQ(e) || 1;
    const nextCoefs = e.sections.map((x, i) => Math.round((curW > 0 ? Math.max(0, +getV('coef', i) || 0) * (span / curW) : span / totQ) * 1000) / 1000);
    if (T) setE({ ...e, types: types.map((x, j) => j === ti ? { ...x, base, top, linkW: e.link ? x.linkW : 0, coef: nextCoefs } : x) });
    else setE({ ...e, base, top, linkW: e.link ? e.linkW : 0, sections: e.sections.map((s, i) => ({ ...s, coef: nextCoefs[i] })) });
  };
  return html`<div class="stack">
    <div class="card stack">
      <label>Sınavın adı<input class="big-input" value=${e.name} onInput=${x => set('name', x.target.value)} placeholder="Örn. 8. Sınıf LGS Deneme 3"/></label>
      <div class="fields">
        <label>Tarih<input type="date" value=${e.date} onInput=${x => set('date', x.target.value)}/></label>
        <label>Sınıf düzeyi <span class="mute">(isteğe bağlı)</span><input value=${e.grade} onInput=${x => set('grade', x.target.value)} placeholder="8, 12, Mezun…"/></label>
      </div>
      <div class="row" style="align-items:flex-end;gap:18px">
        <div><div class="lbl">Kitapçık</div><div class="seg">
          ${[[1, 'Tek kitapçık'], [2, 'A ve B kitapçığı']].map(([v, t]) => html`<button type="button" class=${e.booklets === v ? 'on' : ''} onClick=${() => set('booklets', v)}>${t}</button>`)}</div></div>
        ${e.booklets > 1 && html`<label style="min-width:240px">Kitapçık dağıtımı<select value=${e.bookletAssign || 'self'} onChange=${x => set('bookletAssign', x.target.value)}>
          <option value="self">Öğrenci formda işaretler</option><option value="alt">Numaraya göre (tek A, çift B) — forma basılır</option></select></label>`}
      </div>
    </div>
    <details class="card" open=${!!exam}><summary><b>Dersler ve puanlama</b> <span class="mute small">— ${e.sections.length} ders · ${totalQ(e)} soru${types ? ' · ' + types.map(x => x.name).join('/') : ''}</span></summary>
      <div class="stack" style="margin-top:14px">
      ${tpl?.src && html`<div class="card hint small"><b>Resmi kaynak:</b> ${tpl.src}</div>`}
      <div class="fields">
        <label>Şık sayısı<select value=${e.options} onChange=${x => set('options', +x.target.value)}><option value="4">4 (A-D)</option><option value="5">5 (A-E)</option></select></label>
        <label>Yanlış götürme<select value=${e.wrongRatio} onChange=${x => set('wrongRatio', +x.target.value)}><option value="0">Yok (net = doğru)</option><option value="3">3 yanlış 1 doğru</option><option value="4">4 yanlış 1 doğru</option></select></label>
      </div>
      <div><div class="lbl">Puan hesabı</div><div class="seg">
        ${[['yaklasik', 'Yaklaşık (sabit katsayı)'], ['resmi', 'Resmi yöntem (standart puan)'], ['soru', 'Soru başına puan']].map(([v, t]) => html`<button type="button" class=${method === v ? 'on' : ''} onClick=${() => set('method', v)}>${t}</button>`)}</div>
        <p class="small mute" style="margin:6px 0 0">${{ resmi: 'ÖSYM/MEB yöntemi: her testin neti katılımcılara göre standart puana (ort. 50, ss 10) çevrilir, resmi ağırlıklarla toplanır ve ölçeklenir. Kalabalık denemelerde (30+) anlamlıdır.',
          yaklasik: 'Her öğrenci için: puan = taban + Σ (net × katsayı). Katsayılar resmi ağırlıklardan türetilmiştir (puan aralığı × ağırlık ÷ soru sayısı).',
          soru: 'Yazılı tipi: puan = taban + doğru soruların puanları toplamı (yanlış götürme açıksa yanlışın puanı oranında düşülür). Soru puanlarını Cevap anahtarı sekmesinde girin.' }[method]}</p></div>
      ${method !== 'soru' && html`<div class="stack">
        <div class="row"><div class="lbl" style="margin:0">Puan türleri</div>
          ${types && html`<div class="seg">${types.map((x, j) => html`<button type="button" class=${j === ti ? 'on' : ''} onClick=${() => setTi(j)}>${x.name}</button>`)}</div>`}
          <button type="button" class="small-btn" onClick=${addType}>${ic('plus', 14)} Tür ekle</button>
          ${types && html`<input value=${T.name} onInput=${x => setT('name', x.target.value)} style="width:120px" aria-label="Tür adı"/><button type="button" class="link danger" onClick=${delType}>Türü sil</button>`}</div>
        ${types && html`<p class="small mute" style="margin:0">Aynı formdan her tür ayrı hesaplanır (ör. AYT'de SAY, EA, SÖZ). Aşağıdaki katsayı, ağırlık ve ölçek seçili türe aittir.</p>`}
        <div class="fields">
          ${method === 'resmi' && html`<label>Ölçek<select value=${getT('scale') || 'minmax'} onChange=${x => setT('scale', x.target.value)}><option value="minmax">En düşük–en yüksek (YKS/LGS)</option><option value="kpss">KPSS formülü</option></select></label>`}
          ${(method !== 'resmi' || getT('scale') !== 'kpss') && html`<label>${method === 'resmi' ? 'En düşük puan' : 'Taban puan'}<input type="number" step="any" value=${getT('base')} onInput=${x => setT('base', +x.target.value)}/></label>`}
          ${method === 'resmi' && getT('scale') !== 'kpss' && html`<label>En yüksek puan<input type="number" step="any" value=${getT('top') ?? 500} onInput=${x => setT('top', +x.target.value)}/></label>`}
          <label>Bağlı sınav katkısı (%)<input type="number" min="0" max="100" value=${getT('linkW') || 0} onInput=${x => setT('linkW', +x.target.value)}/></label>
        </div>
        <label>Bağlı sınav <span class="mute">(ör. AYT/YDT için aynı öğrencilerin TYT denemesi)</span><select value=${e.link || ''} onChange=${x => set('link', +x.target.value || null)}>
          <option value="">— Yok —</option>${(others || []).filter(o => o.id !== exam?.id).map(o => html`<option value=${o.id}>${o.name}</option>`)}</select></label>
        ${tpl?.linkW > 0 && !e.link && html`<div class="small warn">Resmi hesapta bu puanın %${tpl.linkW}'i TYT'den gelir. TYT denemesini bağlamazsanız puan TYT katkısı olmadan hesaplanır.</div>`}
      </div>`}
      <div class="tbl-wrap"><table><thead><tr><th>Ders</th><th class="n">Soru</th>${method !== 'soru' && html`<th class="n" title="Yaklaşık yöntemde net başına puan">Katsayı</th><th class="n" title="Resmi yöntemde ağırlık">Resmi ağırlık</th><th title="Aynı test adındaki dersler resmi yöntemde tek test sayılır">Test</th>`}<th></th></tr></thead><tbody>
        ${e.sections.map((s, i) => html`<tr><td><input value=${s.name} onInput=${x => setSec(i, 'name', x.target.value)} aria-label="Ders adı"/></td>
          <td><input type="number" min="1" max="200" value=${s.count} onInput=${x => setSec(i, 'count', +x.target.value)} style="width:76px" aria-label="Soru sayısı"/></td>
          ${method !== 'soru' && html`<td><input type="number" step="any" value=${getV('coef', i) ?? 0} onInput=${x => setV('coef', i, +x.target.value)} style="width:86px" aria-label="Katsayı"/></td>
          <td><input type="number" step="any" min="0" value=${getV('w', i) ?? ''} placeholder=${Math.round((getV('coef', i) || 0) * s.count * 100) / 100} onInput=${x => setV('w', i, x.target.value === '' ? null : +x.target.value)} style="width:78px" aria-label="Resmi ağırlık"/></td>
          <td><input value=${s.test || ''} onInput=${x => setSec(i, 'test', x.target.value)} style="width:120px" placeholder="—" aria-label="Test grubu"/></td>`}
          <td>${i > 0 && html`<button class="link" title="Yukarı taşı" onClick=${() => upSec(i)}>↑</button>`}${e.sections.length > 1 && html`<button class="link danger" onClick=${() => delSec(i)}>Sil</button>`}</td></tr>`)}
      </tbody></table></div>
      <div class="row"><button onClick=${addSec}>+ Ders ekle</button><span class="small mute grow">Değerleri resmi kaynaktan farklı kullanmak isterseniz serbestçe değiştirebilirsiniz.</span></div>
      ${method === 'yaklasik' && html`<div class="stack" style="gap:6px">
        <div class="row" style="gap:8px">
          <span class="small">Tavan puan: <b>${fmt(maxScore)}</b></span>
          <span class="grow"></span>
          <button type="button" class="small-btn" onClick=${() => scaleTo(100, 500)}>500'e ayarla (100–500)</button>
          <button type="button" class="small-btn" onClick=${() => scaleTo(0, 100)}>100'e ayarla (0–100)</button>
        </div>
        ${maxScore > 0 && Math.abs(maxScore - (getT('top') || 500)) > 5 && html`<div class="small warn">En yüksek puan şu an ${fmt(maxScore)} çıkıyor</div>`}
      </div>`}
      </div>
    </details>
    <details class="card" open=${!!exam?.online}><summary><b>Online sınav</b> <span class="mute small">— öğrenciler kodla internetten çözsün</span></summary>
      <div class="stack" style="margin-top:14px">
      <label class="chk"><input type="checkbox" checked=${e.online} onChange=${x => set('online', x.target.checked)}/> Online sınavı aç</label>
      ${e.online && html`<label style="max-width:240px">Süre (dakika, 0 = sınırsız)<input type="number" min="0" value=${e.duration} onInput=${x => set('duration', +x.target.value)}/></label>
        <label class="chk"><input type="checkbox" checked=${e.showResult} onChange=${x => set('showResult', x.target.checked)}/> Gönderince sonucunu görsün (ve “Sonucuma bak” ile karnesine ulaşabilsin)</label>
        <label class="chk"><input type="checkbox" checked=${e.guests} onChange=${x => set('guests', x.target.checked)}/> Kayıtlı olmayanlar da katılabilsin (adını yazarak)</label>
        <label class="chk"><input type="checkbox" checked=${e.oneDevice} onChange=${x => set('oneDevice', x.target.checked)}/> Her öğrenci tek cihazdan girsin</label>
        <label class="chk"><input type="checkbox" checked=${e.shuffle} onChange=${x => set('shuffle', x.target.checked)}/> Soru sırasını öğrenciye göre karıştır (soru görselleri yüklüyse)</label>
        <p class="small mute" style="margin:0">Sekmeden çıkma sayısı her öğrencinin sonucunda gösterilir.</p>`}
      </div>
    </details>
    <details class="card"><summary><b>Optik form ve paylaşım</b></summary>
      <div class="stack" style="margin-top:14px">
        <label>Formda ek başlık <span class="mute">(isteğe bağlı)</span><input value=${e.formTitle || ''} onInput=${x => set('formTitle', x.target.value)} placeholder="Örn. 2026-2027 1. Dönem Kurum Denemesi"/></label>
        <p class="small mute" style="margin:0">Kurum logosu Ayarlar sayfasından eklenir ve tüm formlara basılır.</p>
        <label class="chk"><input type="checkbox" checked=${e.shared} onChange=${x => set('shared', x.target.checked)}/> Diğer kurumlarla paylaş (dersler, anahtar, kazanımlar, soru görselleri; öğrenci bilgisi paylaşılmaz)</label>
      </div>
    </details>
    <div class="row end"><button class="primary big" onClick=${save}>${exam ? 'Değişiklikleri kaydet' : 'Devam: Cevap anahtarı →'}</button></div>
  </div>`;
}

function KeyGrid({ exam, value, onChange, alt = {}, onAlt, altMode, points, onPoints }) {
  const opts = OPTS.slice(0, exam.options), T = totalQ(exam);
  const [at, setAt] = useState(Math.max(0, value.findIndex(c => c === ' ')));
  const box = useRef();
  const put = (i, c) => { const v = [...value]; v[i] = c; onChange(v); };
  const togAlt = (i, o) => { const cur = alt[i] || ''; const n = cur.includes(o) ? cur.replace(o, '') : [...cur + o].sort().join(''); onAlt({ ...alt, [i]: n }); };
  const move = i => { const n = Math.max(0, Math.min(T - 1, i)); setAt(n); box.current?.querySelector(`[data-q="${n}"]`)?.scrollIntoView({ block: 'nearest' }); };
  const key = e => {
    if (e.target.tagName === 'INPUT') return;
    const k = e.key.toUpperCase();
    const c = opts.includes(k) ? k : /^[1-5]$/.test(k) && +k <= opts.length ? opts[+k - 1] : k === 'X' ? 'X' : null;
    if (c) { put(at, c); move(at + 1); e.preventDefault(); }
    else if (e.key === 'Backspace' || e.key === 'Delete') { put(at, ' '); if (e.key === 'Backspace') move(at - 1); e.preventDefault(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'Enter') { move(at + 1); e.preventDefault(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { move(at - 1); e.preventDefault(); }
  };
  const paste = e => {
    if (e.target.tagName === 'INPUT') return;
    const t = (e.clipboardData.getData('text') || '').toUpperCase().replace(/[^A-EX]/g, '');
    if (!t) return; e.preventDefault();
    const v = [...value]; [...t].forEach((c, j) => { if (at + j < T) v[at + j] = c; }); onChange(v); move(at + t.length);
    toast(`${t.length} cevap yapıştırıldı`);
  };
  let qi = 0;
  return html`<div class="keygrid" tabIndex="0" ref=${box} onKeyDown=${key} onPaste=${paste}>
    ${exam.sections.map(s => { const st = qi; qi += s.count; const filled = value.slice(st, st + s.count).filter(c => c !== ' ').length;
      return html`<div class="kg-sec"><div class="row"><b class="grow">${s.name}</b><span class=${filled === s.count ? 'badge ok' : 'badge'}>${filled === s.count ? ic('check', 13) : ''}${filled}/${s.count}</span></div>
      <div class="kg-rows">${Array.from({ length: s.count }, (_, k) => { const i = st + k; return html`<div data-q=${i} class=${cls('kg-row', i === at && 'on', value[i] === ' ' && 'empty')} onClick=${() => setAt(i)}>
        <span class="qn">${k + 1}</span>${[...opts].map(o => html`<button type="button" tabIndex="-1" class=${cls('kb', value[i] === o && 'f', (alt[i] || '').includes(o) && 'alt')}
          title=${altMode ? 'Ek doğru cevap olarak işaretle' : 'Shift+tık: ek doğru cevap'}
          onClick=${ev => { ev.stopPropagation(); if ((altMode || ev.shiftKey) && onAlt) { if (value[i] !== o) togAlt(i, o); } else put(i, value[i] === o ? ' ' : o); setAt(i); box.current.focus(); }}>${o}</button>`)}
        ${value[i] === 'X' && html`<span class="badge warn" title="İptal: değerlendirme dışı">iptal</span>`}
        ${points && html`<input type="number" min="0" step="any" class="kp" value=${points[i] ?? 1} onClick=${ev => ev.stopPropagation()} onInput=${ev => { const p = [...points]; p[i] = +ev.target.value; onPoints(p); }} aria-label=${`${k + 1}. soru puanı`}/>`}</div>`; })}</div></div>`; })}
  </div>`;
}
function KeyEdit({ exam, onSaved }) {
  const books = exam.booklets > 1 ? ['A', 'B'] : ['A'], T = totalQ(exam);
  const [book, setBook] = useState('A'), [altMode, setAltMode] = useState(false);
  const [key, setKey] = useState(() => Object.fromEntries(books.map(b => [b, Array.from({ length: T }, (_, i) => (exam.key?.[b] || '')[i] || ' ')])));
  const [alt, setAlt] = useState(() => ({ A: { ...exam.multi?.A }, B: { ...exam.multi?.B } }));
  const [qp, setQp] = useState(() => Array.from({ length: T }, (_, i) => exam.qp?.[i] ?? 1));
  const [kaz, setKaz] = useState(() => { let i = 0; return exam.sections.map(s => { const v = (exam.kaz || []).slice(i, i + s.count).join('\n'); i += s.count; return v; }); });
  const [bmap, setBmap] = useState((exam.bmap || []).join(','));
  const [lib] = useLoad(() => api('/kazanim'));
  const missing = books.map(b => key[b].filter(c => c === ' ').length);
  const perQ = exam.method === 'soru';
  const addKaz = (i, v) => setKaz(kaz.map((y, j) => j === i ? (y && !y.endsWith('\n') ? y + '\n' : y) + v : y));
  const save = async () => {
    const kz = exam.sections.flatMap((s, i) => { const l = kaz[i].split('\n'); return Array.from({ length: s.count }, (_, j) => (l[j] || '').trim()); });
    const bm = bmap.trim() ? bmap.split(/[\s,;]+/).filter(Boolean).map(Number) : null;
    try {
      await api('/exams/' + exam.id, { ...exam, key: { ...exam.key, ...Object.fromEntries(books.map(b => [b, key[b].join('')])) }, kaz: kz, bmap: bm, multi: alt, ...(perQ && { qp }) }, 'PUT');
      toast(missing.some(Boolean) ? `Kaydedildi — ${missing.reduce((a, b) => a + b)} soru hâlâ boş` : 'Cevap anahtarı kaydedildi'); onSaved();
    } catch (x) { toast(x, 1); }
  };
  const fromExcel = async ev => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try {
      const rows = (await readSheetFile(f)).filter(r => r.some(Boolean)), nk = { ...key };
      let n = 0;
      rows.forEach(r => {
        const si = exam.sections.findIndex(s => norm(s.name) === norm(r[0])), b = /b/i.test(r[2] || '') ? 'B' : 'A';
        if (si < 0 || !books.includes(b)) return;
        const st = exam.sections.slice(0, si).reduce((a, s) => a + s.count, 0), v = String(r[1]).toUpperCase().replace(/[^A-EX1-5]/g, '').replace(/[1-5]/g, d => OPTS[d - 1]);
        nk[b] = [...nk[b]]; [...v].slice(0, exam.sections[si].count).forEach((c, j) => { nk[b][st + j] = c; }); n++;
      });
      if (!n) throw new Error('Ders adları eşleşmedi. Satır başına: Ders adı | Cevaplar | Kitapçık');
      setKey(nk); toast(`${n} ders Excel'den alındı. Kontrol edip kaydedin.`);
    } catch (x) { toast(x, 1); }
  };
  const altCount = Object.values(alt[book] || {}).filter(Boolean).length;
  return html`<div class="stack">
    <div class="card hint row"><span style="color:var(--accent)">${ic('keyboard', 26)}</span><div class="grow small"><span class="mob">Her soru için doğru şıkka dokunun.</span><span class="desk">Tabloya tıklayıp klavyeden <b>A B C D${exam.options > 4 ? ' E' : ''}</b> (ya da 1-${exam.options}) tuşlarına basın, imleç kendiliğinden ilerler.
      <b>X</b> iptal edilen soru, <b>⌫</b> siler. Kopyaladığınız cevapları <b>yapıştırabilirsiniz</b> (Ctrl/⌘+V).</span>
      Birden fazla doğru kabul edilen sorularda <b>Shift+tık</b> ya da “Ek doğru” modunu kullanın.</div>
      <label class="btn">${ic('sheet')} Excel'den al<input type="file" accept=".xlsx,.xls,.csv,.ods" hidden onChange=${fromExcel}/></label></div>
    <div class="row">
      ${books.length > 1 && html`<div class="seg">${books.map((b, i) => html`<button class=${book === b ? 'on' : ''} onClick=${() => setBook(b)}>${b} kitapçığı ${missing[i] ? html`<span class="mute">(${missing[i]} boş)</span>` : ic('check', 14)}</button>`)}</div>`}
      <button class=${cls('small-btn', altMode && 'accent')} onClick=${() => setAltMode(!altMode)}>${ic('plus', 14)} Ek doğru modu ${altMode ? 'açık' : ''}</button>
      ${altCount > 0 && html`<span class="small mute">${altCount} soruda birden fazla doğru kabul ediliyor</span>`}
      ${perQ && book === 'A' && html`<span class="small mute">Toplam puan: <b>${fmt(qp.reduce((a, b) => a + (+b || 0), 0) + (+exam.base || 0))}</b></span>`}
    </div>
    <${KeyGrid} key=${book} exam=${exam} value=${key[book]} onChange=${v => setKey({ ...key, [book]: v })} alt=${alt[book]} onAlt=${a => setAlt({ ...alt, [book]: a })} altMode=${altMode}
      points=${perQ && book === 'A' ? qp : null} onPoints=${setQp}/>
    <details class="card"><summary><b>Kazanımlar / konular</b> <span class="mute small">— kazanım analizi, karnede konu konu yanlış inceleme ve kazanım kitapçığı için</span></summary>
      <p class="small mute">A kitapçığı sırasıyla her satıra bir sorunun konusu. Önceki sınavlarınızdaki kazanımlar yazarken önerilir; Excel'den sütun kopyalayıp yapıştırabilirsiniz.</p>
      <div class="card hint small" style="margin-bottom:10px">Girdiğiniz kazanımlar üç yerde kullanılır: <b>sonuçlardaki kazanım analizi</b>, <b>öğrenci karnesinde yanlışların konu konu gösterimi</b> ve <b><a href="#/kazanim-kitapcik">kazanım kitapçığı</a></b>. Kitapçıkta ve karnede soru resminin görünmesi için ayrıca <a href=${`#/sinav/${exam.id}/sorular`}>Sorular</a> sekmesinden görsel yükleyin. Aynı konuyu farklı sınavlarda <b>aynı adla</b> yazın (önerilen listeden seçmek en kolayı); kitapçık soruları ada göre birleştirir.</div>
      <datalist id="kazlib">${(lib || []).map(k => html`<option value=${k}/>`)}</datalist>
      ${exam.sections.map((s, i) => html`<div class="stack" style="gap:6px"><label>${s.name} <span class="mute">(${kaz[i].split('\n').filter(Boolean).length}/${s.count} satır)</span><textarea rows="5" value=${kaz[i]} onInput=${x => setKaz(kaz.map((y, j) => j === i ? x.target.value : y))} placeholder=${'Çarpanlar ve Katlar\nÜslü İfadeler\n…'}></textarea></label>
        <div class="row"><input list="kazlib" placeholder="Kütüphaneden ekle…" style="max-width:300px" onChange=${x => { const v = x.target.value.trim(); if (v) { addKaz(i, v); x.target.value = ''; } }}/>
          ${exam.type === 'LGS' && mebFor(s.name) && html`<select style="max-width:420px" aria-label="MEB kazanım listesi" onChange=${x => { if (x.target.value) { addKaz(i, x.target.value); x.target.value = ''; } }}>
            <option value="">MEB 8. sınıf listesinden ekle…</option>${mebFor(s.name).map(k => html`<option value=${k}>${k.length > 110 ? k.slice(0, 110) + '…' : k}</option>`)}</select>`}</div></div>`)}
      <p class="small mute" style="margin:0">MEB listesi: Temel Eğitim Genel Müdürlüğü “8. Sınıf LGS Kazanımlar” belgesi (Fen konu, İngilizce ünite düzeyinde).</p>
    </details>
    ${books.length > 1 && html`<details class="card"><summary><b>B → A soru eşlemesi</b> <span class="mute small">— soru analizinin doğru olması için</span></summary>
      <p class="small mute">B kitapçığındaki 1., 2., 3.… sorunun A kitapçığındaki genel sırası (1–${T}), virgülle. Boşsa aynı sırada sayılır.</p>
      <textarea class="mono" rows="3" value=${bmap} onInput=${x => setBmap(x.target.value)}></textarea></details>`}
    <div class="row end sticky-save"><span class="grow small mute">${missing.some(Boolean) ? `${missing.reduce((a, b) => a + b)} soru boş` : 'Tüm sorular dolu'}</span>
      <button class="primary big" onClick=${save}>Kaydet</button>
      ${!missing.some(Boolean) && html`<a class="btn accent big" href=${`#/sinav/${exam.id}/form`} onClick=${save}>Kaydet ve formlara geç →</a>`}</div>
  </div>`;
}

// ---------- cevaplar (okunan formlar) ----------
function ReaderImport({ T, parseDelim, onSave }) {
  const saved = (() => { try { return JSON.parse(localStorage.getItem('ns-reader') || 'null'); } catch { return null; } })();
  const [mode, setMode] = useState(saved ? 'sabit' : 'ayrac'), [text, setText] = useState('');
  const [c, setC] = useState(saved || { noStart: 1, noLen: 6, bk: 0, ans: 20 });
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  const fixed = () => lines.map(l => ({ no: l.substr(c.noStart - 1, c.noLen).trim().replace(/^0+(?=\d)/, ''), booklet: c.bk ? (l[c.bk - 1] || 'A').toUpperCase() : 'A',
    marks: l.substr(c.ans - 1, T).toUpperCase().replace(/[^A-E*]/g, ' ') })).filter(x => x.no);
  const rows = mode === 'sabit' ? fixed() : parseDelim(text);
  const ruler = Array.from({ length: Math.min(120, Math.max(40, ...lines.slice(0, 3).map(l => l.length))) }, (_, i) => (i + 1) % 10 === 0 ? String((i + 1) / 10 % 10) : (i + 1) % 5 === 0 ? '+' : '·').join('');
  const num = (k, label) => html`<label>${label}<input type="number" min="0" value=${c[k]} onInput=${e => setC({ ...c, [k]: +e.target.value })}/></label>`;
  return html`<div class="stack">
    <div class="seg">${[['ayrac', 'Ayraçlı (; veya sekme)'], ['sabit', 'Sabit sütunlu (optik okuyucu .txt/.dat)']].map(([k, t]) => html`<button class=${mode === k ? 'on' : ''} onClick=${() => setMode(k)}>${t}</button>`)}</div>
    <label class="btn" style="width:max-content">${ic('file')} Dosyadan yükle<input type="file" accept=".txt,.dat,.csv" hidden onChange=${async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const b = await f.arrayBuffer(); let t = new TextDecoder('utf-8').decode(b); if (t.includes('�')) t = new TextDecoder('windows-1254').decode(b); setText(t); }}/></label>
    ${mode === 'ayrac' ? html`<p class="small mute" style="margin:0">Her satır bir öğrenci: <span class="mono">numara;kitapçık;cevaplar</span> ya da <span class="mono">1234 A ABCD DCBA…</span>. Boş soru için boşluk. Toplam ${T} soru.</p>`
      : html`<div class="stack"><p class="small mute" style="margin:0">Optik okuyucunun ürettiği dosyada her bilginin hangi sütunda başladığını yazın (1'den başlar). Ayarlar bu cihazda hatırlanır.</p>
        <div class="fields">${num('noStart', 'Numara başlangıcı')}${num('noLen', 'Numara uzunluğu')}${num('bk', 'Kitapçık sütunu (0 = yok)')}${num('ans', 'Cevapların başladığı sütun')}</div>
        <pre class="ruler">${ruler}\n${lines.slice(0, 3).join('\n')}</pre></div>`}
    <textarea class="mono" rows="8" value=${text} onInput=${e => setText(e.target.value)} placeholder="Dosyayı yükleyin veya satırları buraya yapıştırın"></textarea>
    ${rows.length > 0 && html`<div class="small mute">İlk satır: no <b class="mono">${rows[0].no}</b> · kitapçık <b>${rows[0].booklet}</b> · <span class="mono">${rows[0].marks.slice(0, 40).replace(/ /g, '·')}…</span></div>`}
    <div class="row end"><span class="mute grow">${rows.length} satır tanındı</span><button class="primary" disabled=${!rows.length} onClick=${() => { if (mode === 'sabit') try { localStorage.setItem('ns-reader', JSON.stringify(c)); } catch {} onSave(rows); }}>Kaydet</button></div>
  </div>`;
}
function OnlineSessions({ exam }) {
  const [list, reload] = useLoad(() => api(`/exams/${exam.id}/starts`), [exam.id]);
  const open = (list || []).filter(x => !x.done);
  if (!open.length) return null;
  return html`<details class="card"><summary><b>Devam eden online oturumlar</b> <span class="mute small">— ${open.length} öğrenci başladı, henüz göndermedi</span></summary>
    <p class="small mute">Cihazı değişen ya da süresi yanlışlıkla dolan öğrencinin oturumunu sıfırlayabilirsiniz; sınava baştan başlar.</p>
    <div class="tbl-wrap"><table><tbody>${open.map(x => html`<tr><td class="mono">${x.student_no}</td><td class="small mute">${new Date(x.at).toLocaleString('tr-TR')}</td>
      <td><button class="link" onClick=${async () => { await api(`/exams/${exam.id}/starts/${x.student_no}`, undefined, 'DELETE'); toast('Oturum sıfırlandı'); reload(); }}>Sıfırla</button></td></tr>`)}</tbody></table></div></details>`;
}
function MissingSummary({ exam, answeredNos, students }) {
  const [open, setOpen] = useState(false), [br, setBr] = useState('');
  const info = useMemo(() => {
    if (!students?.length) return null;
    const done = new Set(answeredNos || []);
    const nat = (a, b) => a.localeCompare(b, 'tr', { numeric: true });
    let pool = exam.grade ? students.filter(s => String(s.grade) === String(exam.grade)) : [];
    if (!pool.length && done.size) {
      const grades = new Set(students.filter(s => done.has(s.no)).map(s => String(s.grade || '')).filter(Boolean));
      pool = grades.size ? students.filter(s => grades.has(String(s.grade || ''))) : students;
    }
    if (!pool.length) pool = students;
    const byCls = new Map();
    for (const s of pool) {
      const k = [s.grade, s.branch].filter(Boolean).join('/') || 'Sınıfsız';
      const g = byCls.get(k) || { cls: k, total: 0, ok: 0, miss: [] };
      g.total++; done.has(s.no) ? g.ok++ : g.miss.push(s);
      byCls.set(k, g);
    }
    const branches = [...byCls.keys()].sort(nat).map(k => byCls.get(k));
    const missing = branches.flatMap(b => b.miss);
    return { branches, missing, total: pool.length, ok: pool.length - missing.length };
  }, [exam.grade, answeredNos, students]);
  if (!info || !info.total) return null;
  const shown = br ? info.missing.filter(s => ([s.grade, s.branch].filter(Boolean).join('/') || 'Sınıfsız') === br) : info.missing;
  const exportMiss = () => downloadXlsx([['No', 'Ad Soyad', 'Sınıf', 'Şube'], ...shown.map(s => [s.no, s.name, s.grade, s.branch])], `${exam.name} okutulmayanlar`);
  return html`<div class="card stack" style="padding:10px 14px;gap:8px">
    <div class="row" style="gap:8px">
      <b class="small">Şube kapsamı (${info.ok}/${info.total})</b>
      <div class="row grow" style="gap:6px">${info.branches.map(b => {
        const ratio = b.ok / b.total, low = b.miss.length > 0 && ratio < 0.65;
        return html`<button type="button" class=${cls('kn-pill', low && 'warn-pill')} style="padding:3px 9px;font-size:.78rem" onClick=${() => { setBr(b.cls); setOpen(true); }} title=${`${b.cls}: ${b.ok} okundu, ${b.miss.length} eksik`}>${b.cls} <span>${b.ok}/${b.total}${b.miss.length ? ` · ${b.miss.length} eksik` : ' ✓'}</span></button>`;
      })}</div>
      ${info.missing.length > 0 && html`<button type="button" class="small-btn" onClick=${() => { setBr(''); setOpen(true); }}>Okutulmayanlar (${info.missing.length})</button>`}
    </div>
    ${open && html`<${Modal} title=${`Okutulmayan öğrenciler (${shown.length})`} onClose=${() => setOpen(false)}>
      <div class="row">
        <select value=${br} onChange=${e => setBr(e.target.value)} style="max-width:200px" aria-label="Şube">
          <option value="">Tüm şubeler (${info.missing.length})</option>
          ${info.branches.filter(b => b.miss.length).map(b => html`<option value=${b.cls}>${b.cls} (${b.miss.length} eksik)</option>`)}
        </select>
        <span class="grow"></span>
        <button onClick=${exportMiss} disabled=${!shown.length}>${ic('download')} Excel indir</button>
      </div>
      ${!shown.length ? html`<p class="small mute">Bu şubede eksik öğrenci yok.</p>` : html`<div class="tbl-wrap" style="max-height:55vh"><table><thead><tr><th>No</th><th>Ad Soyad</th><th>Şube</th></tr></thead><tbody>
        ${shown.map(s => html`<tr><td class="mono">${s.no}</td><td>${s.name}</td><td>${[s.grade, s.branch].filter(Boolean).join('/')}</td></tr>`)}</tbody></table></div>`}
    </${Modal}>`}
  </div>`;
}
function Answers({ exam }) {
  const [list, reload] = useLoad(() => api(`/exams/${exam.id}/answers`), [exam.id]);
  const [students] = useLoad(() => api('/students'));
  const [man, setMan] = useState(null), [paste, setPaste] = useState(null), [hidden, setHidden] = useState(new Set());
  const T = totalQ(exam);
  const del = a => {
    setHidden(new Set([...hidden, a.id]));
    undoable(`${a.name || a.student_no} formu silindi`, () => api(`/exams/${exam.id}/answers/${a.id}`, undefined, 'DELETE'), () => setHidden(h => { const n = new Set(h); n.delete(a.id); return n; }));
  };
  const send = async (rows, source) => { try { const r = await api(`/exams/${exam.id}/answers`, rows.map(x => ({ ...x, source }))); toast(`${r.saved} yeni form, ${r.updated} güncellendi${r.errors.length ? ` · ${r.errors.length} satır atlandı` : ''}`); reload(); return true; } catch (e) { toast(e, 1); } };
  const parsePaste = text => text.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const p = l.split(/\t|;|\|/);
    if (p.length >= 3) return { no: p[0].trim(), booklet: p[1].trim().toUpperCase(), marks: p.slice(2).join('').replace(/[^A-Ea-e* ]/g, ' ') };
    const m = /^(\d+)\s+([AB])?\s*(.*)$/i.exec(l); return m && { no: m[1], booklet: (m[2] || 'A').toUpperCase(), marks: m[3] };
  }).filter(Boolean);
  const fromExcel = async ev => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try {
      const rows = await readSheetFile(f), hi = rows.findIndex(r => r.some(c => /no|numara/i.test(c)));
      if (hi < 0) throw new Error('"No" veya "Numara" başlıklı sütun bulunamadı.');
      const head = rows[hi].map(norm), ci = k => head.findIndex(x => k.some(y => x.includes(y)));
      const no = ci(['numara', 'no']), bk = ci(['kitapçık', 'kitapcik', 'grup']), cv = ci(['cevap']), nm = ci(['ad']);
      const qcols = head.map((x, i) => /^\d+$/.test(x) ? i : -1).filter(i => i >= 0);
      await send(rows.slice(hi + 1).filter(r => r[no]).map(r => ({ no: String(r[no]).trim(), name: nm >= 0 ? r[nm] : '', booklet: bk >= 0 ? String(r[bk]).toUpperCase() : 'A',
        marks: cv >= 0 ? String(r[cv]) : qcols.map(i => String(r[i] || ' ').toUpperCase()[0] || ' ').join('') })), 'excel');
    } catch (x) { toast('Excel okunamadı: ' + x.message, 1); }
  };
  const shown = (list || []).filter(a => !hidden.has(a.id));
  const unknown = shown.filter(a => !a.student_id).length;
  return html`<div class="stack">
    <div class="row"><a class="btn accent" href=${'#/oku/' + exam.id}>${ic('camera')} Telefonla okut</a>
      <button onClick=${() => setMan({ no: '', booklet: 'A', marks: '' })}>${ic('pencil')} Elle gir</button>
      <button onClick=${() => setPaste('')}>${ic('clipboard')} Optik okuyucu çıktısı</button>
      <label class="btn">${ic('sheet')} Excel'den al<input type="file" hidden accept=".xlsx,.xls,.csv,.ods" onChange=${fromExcel}/></label>
      <span class="grow"></span><span class="mute">${list ? shown.length + ' form' : ''}</span></div>
    ${unknown > 0 && html`<div class="card hint small row">${ic('alert')} ${unknown} formun numarası öğrenci listesinde yok. Numarayı “Düzelt” ile değiştirin ya da öğrenciyi ekleyin.</div>`}
    ${list && students && html`<${MissingSummary} exam=${exam} answeredNos=${shown.map(a => a.student_no)} students=${students}/>`}
    ${!list ? html`<${Loading}/>` : !shown.length ? html`<${Empty} icon=${ic('inbox', 40)} title="Henüz form okunmadı" text="Sınavdan sonra formları telefonla okutun; birkaç saniyede biter."><a class="btn accent" href=${'#/oku/' + exam.id}>${ic('camera')} Okutmaya başla</a></${Empty}>`
      : html`<div class="tbl-wrap"><table><thead><tr><th>No</th><th>Ad</th><th>Kit.</th><th>Cevaplar</th><th>Kaynak</th><th></th></tr></thead><tbody>
      ${shown.map(a => html`<tr><td class="mono">${a.student_no}</td><td>${a.name || html`<span class="warn">listede yok</span>`}</td><td>${a.booklet}</td>
        <td class="mono small" style="max-width:420px;overflow:hidden;text-overflow:ellipsis" title=${a.marks}>${a.marks.replace(/ /g, '·')}</td><td><span class="badge">${(([i, t]) => html`${ic(i, 12)} ${t}`)({ scan: ['camera', 'kamera'], online: ['monitor', 'online'], manual: ['pencil', 'elle'], excel: ['sheet', 'excel'], txt: ['clipboard', 'okuyucu'], demo: ['sparkles', 'örnek'] }[a.source] || ['file', a.source])}</span></td>
        <td><button class="link" onClick=${() => setMan({ no: a.student_no, booklet: a.booklet, marks: a.marks })}>Düzelt</button><button class="link danger" onClick=${() => del(a)}>Sil</button></td></tr>`)}
    </tbody></table></div>`}
    ${man && html`<${Modal} title="Cevapları elle gir / düzelt" onClose=${() => setMan(null)}>
      <${ManualEntry} exam=${exam} init=${man} onSave=${async v => { if (await send([v], 'manual')) setMan(null); }}/></${Modal}>`}
    ${paste != null && html`<${Modal} title="Optik okuyucu çıktısı" onClose=${() => setPaste(null)}>
      <${ReaderImport} T=${T} parseDelim=${parsePaste} onSave=${async rows => { if (await send(rows, 'txt')) setPaste(null); }}/></${Modal}>`}
    ${exam.online && html`<${OnlineSessions} exam=${exam}/>`}
  </div>`;
}

function ManualEntry({ exam, init, onSave }) {
  const [no, setNo] = useState(init.no), [bk, setBk] = useState(init.booklet || 'A');
  const [m, setM] = useState(() => Array.from({ length: totalQ(exam) }, (_, i) => (init.marks || '')[i] || ' '));
  const opts = OPTS.slice(0, exam.options);
  let qi = 0;
  return html`<div class="stack">
    <div class="fields"><label>Öğrenci no<input class="mono" value=${no} onInput=${e => setNo(e.target.value)}/></label>
      ${exam.booklets > 1 && html`<label>Kitapçık<select value=${bk} onChange=${e => setBk(e.target.value)}><option>A</option><option>B</option></select></label>`}</div>
    ${exam.sections.map(s => { const start = qi; qi += s.count; return html`<div><b>${s.name}</b>
      <div class="qgrid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${Array.from({ length: s.count }, (_, k) => { const i = start + k; return html`<div class="row" style="gap:3px"><span class="mono small mute" style="width:22px;text-align:right">${k + 1}</span>
        ${[...opts].map(o => html`<button type="button" class=${cls('opt', m[i] === o && 'on')} style="width:24px;height:24px;font-size:.7rem" onClick=${() => setM(m.map((x, j) => j === i ? (x === o ? ' ' : o) : x))}>${o}</button>`)}</div>`; })}</div></div>`; })}
    <div class="row end"><button class="primary" onClick=${() => onSave({ no, booklet: bk, marks: m.join('') })}>Kaydet</button></div>
  </div>`;
}

// ---------- sonuçlar ----------
function VeliModal({ exam, rep, onClose }) {
  const tel = p => { const d = String(p || '').replace(/\D/g, '').replace(/^0+/, ''); return d.length === 10 ? '90' + d : d.startsWith('90') && d.length === 12 ? d : ''; };
  const msg = r => `Sayın veli, ${r.name} öğrencimizin "${exam.name}" sonucu: Net ${fmt(r.net)}, Puan ${fmt(r.score)}, Sıra ${r.rank}/${rep.count}. Tüm denemeler ve eksik konular: ${karneUrl(r.token)}`;
  const withTel = rep.rows.filter(r => r.token && tel(r.phone)), without = rep.rows.filter(r => r.token && !tel(r.phone));
  return html`<${Modal} title="Velilere gönder" onClose=${onClose}>
    <p class="small mute" style="margin:0">Her satır WhatsApp'ı hazır mesajla açar; göndermek için WhatsApp'ta onaylayın. Veli telefonu Öğrenciler sayfasından (veya Excel'deki “Veli Telefon” sütunundan) eklenir.</p>
    <div class="tbl-wrap" style="max-height:50vh"><table><tbody>${withTel.map(r => html`<tr><td>${r.name}</td><td class="mono small">${r.phone}</td>
      <td><a class="btn small-btn" target="_blank" rel="noopener" href=${`https://wa.me/${tel(r.phone)}?text=${encodeURIComponent(msg(r))}`}>WhatsApp</a></td></tr>`)}</tbody></table></div>
    ${without.length > 0 && html`<details><summary class="small">${without.length} öğrencinin veli telefonu yok</summary><div class="small mute">${without.map(r => r.name).join(', ')}</div></details>`}
  </${Modal}>`;
}
function Results({ exam }) {
  const [t, setT] = useState(0);
  const [rep, , err] = useLoad(() => api(`/exams/${exam.id}/report?t=${t}`), [exam.id, t]);
  const [students] = useLoad(() => api('/students'));
  const [view, setView] = useState('liste'), [br, setBr] = useState(''), [veli, setVeli] = useState(false);
  if (!rep) return html`<${Loading} err=${err}/>`;
  if (!exam.key?.A?.trim()) return html`<${Empty} icon=${ic('key', 40)} title="Önce cevap anahtarı" text="Sonuçları hesaplayabilmemiz için cevap anahtarını girin."><a class="btn accent" href=${`#/sinav/${exam.id}/anahtar`}>Cevap anahtarını gir</a></${Empty}>`;
  if (!rep.count) return html`<${Empty} icon=${ic('camera', 40)} title="Sonuçlar burada görünecek" text="Formları okuttukça net, puan, sıralama ve analizler kendiliğinden hazırlanır.">
    <a class="btn accent" href=${'#/oku/' + exam.id}>${ic('camera')} Telefonla okut</a><a class="btn" href=${`#/sinav/${exam.id}/form`}>${ic('printer')} Önce formları yazdır</a></${Empty}>`;
  const multiT = rep.types.length > 1;
  const rows = rep.rows.filter(r => !br || [r.grade, r.branch].filter(Boolean).join('/') === br);
  const hard = rep.questions.filter(q => OPTS.includes(q.key)).sort((a, b) => a.p - b.p).slice(0, 5);
  const up = rep.prev ? rep.rows.filter(r => r.delta != null).sort((a, b) => b.delta - a.delta).slice(0, 5) : [];
  const exportX = () => downloadXlsx([
    ['Sıra', 'Şube Sırası', 'No', 'Ad Soyad', 'Sınıf', 'Şube', 'Kitapçık', ...exam.sections.flatMap(s => [s.name + ' D', s.name + ' Y', s.name + ' Net']), 'Doğru', 'Yanlış', 'Boş', 'Net', ...(multiT ? rep.types.map(x => x + ' Puan') : ['Puan']), 'Gelişim'],
    ...rep.rows.map(r => [r.rank, r.branchRank, r.no, r.name, r.grade, r.branch, r.booklet, ...r.sections.flatMap(s => [s.d, s.y, s.net]), r.d, r.y, r.b, r.net, ...(multiT ? r.scores : [r.score]), r.delta ?? ''])], exam.name + ' sonuçlar');
  const Delta = ({ v }) => v == null ? '' : html`<span class=${v >= 0 ? 'ok' : 'bad'}>${v >= 0 ? '▲' : '▼'} ${fmt(Math.abs(v))}</span>`;
  const tabs = (rep.rows.some(r => r.flags) ? 1 : 0);
  return html`<div class="stack">
    ${multiT && html`<div class="row"><span class="lbl" style="margin:0">Puan türü</span><div class="seg">${rep.types.map((x, j) => html`<button class=${j === rep.t ? 'on' : ''} onClick=${() => setT(j)}>${x}</button>`)}</div><span class="small mute">Sıralama ve analizler seçili türe göre</span></div>`}
    <div class="grid">
      <div class="card stat"><b>${rep.count}</b><span>katılımcı</span></div>
      <div class="card stat"><b>${fmt(rep.avgNet)}</b><span>ortalama net (${totalQ(exam)} soruda)</span></div>
      <div class="card stat"><b>${fmt(rep.avgScore)}</b><span>ortalama ${multiT ? rep.types[rep.t] + ' ' : ''}puan</span></div>
      <div class="card stat"><b>${fmt(rep.max)}</b><span>en yüksek · ${rep.rows[0].name}</span></div>
    </div>
    <div class="small mute">Puan: ${{ resmi: `resmi yöntem (${exam.scale === 'kpss' || exam.types?.[rep.t]?.scale === 'kpss' ? 'KPSS formülü' : 'standart puan, ölçeklenmiş'}; ${rep.count} katılımcıya göre)`, soru: 'soru başına puan' }[exam.method] || 'yaklaşık yöntem (sabit katsayılar)'}
      ${exam.link ? ` · bağlı sınav katkısı %${exam.types?.[rep.t]?.linkW ?? exam.linkW}` : ''} · <a href=${`#/sinav/${exam.id}/ayar`}>değiştir</a></div>
    ${students && html`<${MissingSummary} exam=${exam} answeredNos=${rep.rows.map(r => r.no)} students=${students}/>`}
    ${exam.method === 'resmi' && rep.count < 30 && html`<div class="card hint small row">${ic('alert')} Resmi yöntem katılımcılara göre standart puan hesaplar; ${rep.count} kişiyle puanlar dalgalı olabilir.</div>`}
    ${exam.link && rep.rows.some(r => !r.linked) && html`<div class="card hint small row">${ic('alert')} ${rep.rows.filter(r => !r.linked).length} öğrenci bağlı sınavda bulunamadı; bu öğrencilerde bağlı sınav katkısı ${exam.method === 'resmi' ? 'ortalama (50)' : 'sıfır'} alındı.</div>`}
    ${rep.compare && html`<div class="card"><h3 class="row">${ic('chart')} Kurumlar arası karşılaştırma <span class="small mute">· aynı denemeyi uygulayan ${rep.compare.orgs} kurum</span></h3>
      <div class="row" style="gap:28px">${[['Kurumunuz', { avg: rep.avgScore, n: rep.count }], ['İlçe', rep.compare.ilce], ['İl', rep.compare.il], ['Genel', rep.compare.genel]].filter(x => x[1]).map(([k, v]) =>
        html`<div><div class="small mute">${k} ortalaması</div><b class="mono" style="font-size:1.4rem">${fmt(v.avg)}</b><div class="small mute">${v.n} öğrenci</div></div>`)}</div>
      ${rep.compare.branches && html`<h3 style="margin-top:14px">Şubeler</h3><div class="tbl-wrap"><table><thead><tr><th class="n">#</th><th>Şube</th><th class="n">Öğrenci</th><th class="n">Ortalama puan</th><th style="width:35%"></th></tr></thead><tbody>
        ${rep.compare.branches.map((b, i) => html`<tr class=${b.me ? 'on-col' : ''}><td class="n">${i + 1}</td><td>${b.name}${b.me ? ' (bu şube)' : ''}</td><td class="n">${b.n}</td><td class="n"><b>${fmt(b.avg)}</b></td><td><${Bar} v=${b.avg} max=${Math.max(...rep.compare.branches.map(x => x.avg)) || 1}/></td></tr>`)}</tbody></table></div>`}</div>`}
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
      <div class="card"><h3 class="row">${ic('hard')} En çok zorlanılan sorular</h3>${hard.map(q => html`<div class="row small" style="margin:6px 0"><span class="grow">${exam.sections[q.section].name} ${q.qn}. soru${q.kaz ? html` <span class="mute">· ${q.kaz}</span>` : ''}</span><b>${pct(q.p)}</b><div style="width:70px"><${Bar} v=${q.p} color="var(--bad)"/></div></div>`)}
        <button class="link small" onClick=${() => setView('soru')}>Tüm soru analizi →</button></div>
      ${up.length ? html`<div class="card"><h3 class="row">${ic('trend')} En çok gelişenler</h3><div class="small mute" style="margin:-6px 0 6px">${rep.prev.name} ile karşılaştırma</div>
        ${up.map(r => html`<div class="row small" style="margin:6px 0"><span class="grow">${r.name}</span><b class="mono">${fmt(r.score)}</b> <${Delta} v=${r.delta}/></div>`)}</div>`
      : html`<div class="card"><h3 class="row">${ic('book')} Ders ortalamaları</h3>${rep.sectionAvg.map(s => html`<div class="row small" style="margin:6px 0"><span class="grow">${s.name}</span><b class="mono">${fmt(s.net)}</b><span class="mute">/${s.count}</span><div style="width:90px"><${Bar} v=${s.net} max=${s.count}/></div></div>`)}</div>`}
    </div>
    ${rep.kazanim.some(k => k.p < 0.5) && html`<div class="row"><button onClick=${() => kitapcikAc(rep.kazanim.filter(k => k.p < 0.5).map(k => k.name))}>${ic('book')} Zayıf kazanımlardan kitapçık</button><span class="small mute">Başarısı %50'nin altındaki ${rep.kazanim.filter(k => k.p < 0.5).length} kazanım</span></div>`}
    <div class="tabs">${[['liste', 'Sıralama'], ['ders', 'Dersler'], ['soru', 'Soru analizi'], ['kazanim', 'Kazanımlar'], ['sube', 'Şubeler']].map(([k, tt]) => html`<a href="javascript:" class=${view === k ? 'on' : ''} onClick=${() => setView(k)}>${tt}</a>`)}</div>
    ${view === 'liste' && html`<div class="stack">
      <div class="row"><select value=${br} onChange=${e => setBr(e.target.value)} style="max-width:200px" aria-label="Şube"><option value="">Tüm şubeler</option>${rep.branches.map(b => html`<option>${b.name}</option>`)}</select>
        <span class="grow"></span><button onClick=${() => setVeli(true)}>${ic('share')} Velilere gönder</button>
        <button onClick=${() => { const ids = [...new Set(rows.map(r => r.student_id).filter(Boolean))]; if (!ids.length) return toast('Kayıtlı öğrenci yok', 1); try { sessionStorage.setItem('ns-card-ids', JSON.stringify(ids)); sessionStorage.setItem('ns-card-src', JSON.stringify({ back: `#/sinav/${exam.id}/sonuc`, label: br ? `${br} — sınava girenler` : 'Bu sınava girenler' })); } catch {} go('/ogrenciler/kartlar/secili'); }} title="Bu sınava giren öğrencilerin kalıcı karne QR kartları (sınıf sınıf ayrı)">${ic('printer')} QR kartları</button>
        <button onClick=${exportX}>${ic('download')} Excel</button>
        <a class="btn" href=${`#/yazdir/${exam.id}/rapor/${rep.t}`}>${ic('printer')} Rapor</a><a class="btn" href=${`#/yazdir/${exam.id}/karne/${rep.t}`}>${ic('printer')} Karneler</a></div>
      <div class="tbl-wrap"><table><thead><tr><th class="n">#</th><th>No</th><th>Ad Soyad</th><th>Şube</th>${exam.sections.map(s => html`<th class="n" title=${s.name}>${s.name.slice(0, 10)}</th>`)}<th class="n">D/Y/B</th><th class="n">Net</th>
        ${multiT ? rep.types.map((x, j) => html`<th class=${cls('n', j === rep.t && 'on-col')}>${x}</th>`) : html`<th class="n">Puan</th>`}${rep.prev && html`<th class="n" title=${'Önceki: ' + rep.prev.name}>Gelişim</th>`}<th class="n">Şb.#</th>${tabs ? html`<th title="Online sınavda sekmeden çıkma">Sekme</th>` : ''}<th></th></tr></thead><tbody>
        ${rows.map(r => html`<tr><td class="n">${r.rank <= 3 ? html`<span class=${'medal m' + r.rank}>${r.rank}</span>` : r.rank}</td><td class="mono">${r.no}</td><td>${r.student_id ? html`<a href=${'#/ogrenci/' + r.student_id}>${r.name}</a>` : r.name}</td><td>${[r.grade, r.branch].filter(Boolean).join('/')}</td>
          ${r.sections.map(s => html`<td class="n" title=${`${s.d} doğru · ${s.y} yanlış · ${s.b} boş`}>${fmt(s.net)}</td>`)}<td class="n small mute">${r.d}/${r.y}/${r.b}</td><td class="n"><b>${fmt(r.net)}</b></td>
          ${multiT ? r.scores.map((x, j) => html`<td class=${cls('n', j === rep.t && 'on-col')}>${j === rep.t ? html`<b>${fmt(x)}</b>` : fmt(x)}</td>`) : html`<td class="n"><b>${fmt(r.score)}</b></td>`}
          ${rep.prev && html`<td class="n"><${Delta} v=${r.delta}/></td>`}<td class="n">${r.branchRank}</td>${tabs ? html`<td class=${cls('small', /sekme:[1-9]/.test(r.flags) && 'warn')}>${(/sekme:(\d+)/.exec(r.flags) || [])[1] || ''}</td>` : ''}
          <td>${r.token && html`<a href=${'#/karne/' + r.token} target="_blank">Karne</a>`}</td></tr>`)}</tbody></table></div></div>`}
    ${view === 'ders' && html`<div class="card"><div class="tbl-wrap" style="border:0"><table><thead><tr><th>Ders</th><th class="n">Doğru</th><th class="n">Yanlış</th><th class="n">Boş</th><th class="n">Net</th><th style="width:40%">Başarı</th></tr></thead><tbody>
      ${rep.sectionAvg.map(s => html`<tr><td>${s.name}</td><td class="n">${fmt(s.d)}</td><td class="n">${fmt(s.y)}</td><td class="n">${fmt(s.b)}</td><td class="n"><b>${fmt(s.net)}</b></td><td><${Bar} v=${s.net} max=${s.count}/></td></tr>`)}</tbody></table></div></div>`}
    ${view === 'soru' && html`<div class="stack">
      <p class="small mute" style="margin:0">Kutunun rengi sorunun başarısını gösterir (kırmızı zor → yeşil kolay). Üzerine gelince şık dağılımı görünür. Ayırt ediciliği (r) 0,20'nin altındaki sorular gözden geçirilmeli; kırmızı çerçeveli sorularda cevap anahtarı hatalı olabilir.</p>
      ${exam.sections.map((s, si) => html`<div class="card"><h3>${s.name}</h3><div class="qgrid">
        ${rep.questions.filter(q => q.section === si).map(q => html`<div class="qcell" style=${{ background: OPTS.includes(q.key) ? heat(q.p) : 'transparent', outline: q.disc != null && q.disc < 0 ? '2px solid var(--bad)' : '' }}
          title=${`${s.name} ${q.qn}. soru · Cevap ${q.key}${q.alt ? '/' + q.alt : ''}\nBaşarı ${pct(q.p)} · Ayırt edicilik ${q.disc ?? '—'}\n${Object.entries(q.dist).sort().map(([k, v]) => `${k === ' ' ? 'Boş' : k}: ${v}`).join('  ')}${q.kaz ? '\n' + q.kaz : ''}`}>
          <span class="mute">${q.qn}</span><b>${q.key}${q.alt ? '/' + q.alt : ''}</b>${pct(q.p)}<div class="small mute">${q.disc == null ? '' : 'r ' + q.disc}</div></div>`)}</div></div>`)}
      <div class="card"><h3>Şık dağılımı</h3><div class="tbl-wrap" style="border:0;max-height:420px"><table><thead><tr><th>Soru</th><th>Cevap</th>${[...OPTS.slice(0, exam.options)].map(o => html`<th class="n">${o}</th>`)}<th class="n">Boş</th><th class="n">Başarı</th><th class="n">Ayırt.</th></tr></thead><tbody>
        ${rep.questions.map(q => html`<tr><td>${exam.sections[q.section].name} ${q.qn}</td><td><b>${q.key}${q.alt ? '/' + q.alt : ''}</b></td>${[...OPTS.slice(0, exam.options)].map(o => html`<td class=${cls('n', (o === q.key || q.alt.includes(o)) && 'ok')}>${q.dist[o] || 0}</td>`)}<td class="n">${q.dist[' '] || 0}</td><td class="n">${pct(q.p)}</td><td class=${cls('n', q.disc != null && q.disc < 0.2 && 'warn')}>${q.disc ?? '—'}</td></tr>`)}</tbody></table></div></div>
    </div>`}
    ${view === 'kazanim' && (rep.kazanim.length ? html`<div class="tbl-wrap"><table><thead><tr><th>Kazanım / konu</th><th>Sorular</th><th class="n">Başarı</th><th style="width:30%"></th><th></th></tr></thead><tbody>
      ${rep.kazanim.map(k => html`<tr><td style="white-space:normal"><span class="dot" style=${{ background: k.p < 0.5 ? 'var(--bad)' : k.p < 0.7 ? 'var(--warn)' : 'var(--ok)' }}></span>${k.name}</td><td class="small mute" style="white-space:normal">${k.qs.join(', ')}</td><td class="n">${pct(k.p)}</td><td><${Bar} v=${k.p} color=${heat(k.p).replace(/\d+%\)$/, '45%)')}/></td><td><button class="small-btn" onClick=${() => kitapcikAc([k.name])}>${ic('book', 14)} Kitapçık</button></td></tr>`)}</tbody></table></div>`
      : html`<${Empty} icon=${ic('target', 40)} title="Kazanım girilmemiş" text="Her sorunun konusunu girerseniz sınıfın ve her öğrencinin eksik konularını gösteririz."><a class="btn" href=${`#/sinav/${exam.id}/anahtar`}>Kazanımları ekle</a></${Empty}>`)}
    ${view === 'sube' && html`<div class="tbl-wrap"><table><thead><tr><th>Şube</th><th class="n">Kişi</th>${exam.sections.map(s => html`<th class="n">${s.name.slice(0, 10)}</th>`)}<th class="n">Net</th><th class="n">Puan</th></tr></thead><tbody>
      ${rep.branches.map(b => html`<tr><td><b>${b.name}</b></td><td class="n">${b.count}</td>${b.sections.map(x => html`<td class="n">${fmt(x)}</td>`)}<td class="n">${fmt(b.avgNet)}</td><td class="n"><b>${fmt(b.avgScore)}</b></td></tr>`)}
      <tr><td class="mute">Genel</td><td class="n">${rep.count}</td>${rep.sectionAvg.map(s => html`<td class="n mute">${fmt(s.net)}</td>`)}<td class="n mute">${fmt(rep.avgNet)}</td><td class="n mute">${fmt(rep.avgScore)}</td></tr></tbody></table></div>`}
    ${veli && html`<${VeliModal} exam=${exam} rep=${rep} onClose=${() => setVeli(false)}/>`}
  </div>`;
}

// ---------- formlar ----------
async function shrink(file, max = 1600) {
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
const readData = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
function Questions({ exam, onSaved }) {
  const [media, reload] = useLoad(() => api(`/exams/${exam.id}/media`), [exam.id]);
  const [start, setStart] = useState(1), [busy, setBusy] = useState(''), [crop, setCrop] = useState(null);
  const [book, setBook] = useState(() => ({ ...BOOK_DEFAULTS, title: exam.name, ...Object.fromEntries(Object.entries(exam.book || {}).filter(([, v]) => v != null)) }));
  useEffect(() => {
    setBook({ ...BOOK_DEFAULTS, title: exam.name, ...Object.fromEntries(Object.entries(exam.book || {}).filter(([, v]) => v != null)) });
  }, [exam.id, exam.book]);
  const T = totalQ(exam), byQ = new Map((media || []).map(m => [m.q, m])), pdf = byQ.get(-1);
  const maxSc = 100;
  const gScale = clampScale(book.scale ?? 100, 40, maxSc);
  const qScales = book.qScales || {};
  const saveBook = async nextBook => {
    setBook(nextBook);
    try { await api('/exams/' + exam.id, { ...exam, book: nextBook }, 'PUT'); onSaved?.(); }
    catch (x) { toast(x, 1); }
  };
  const setQScale = (qKey, val) => {
    const nextQs = { ...(book.qScales || {}) };
    if (val == null || val === gScale) delete nextQs[qKey];
    else nextQs[qKey] = clampScale(val, 30, maxSc);
    saveBook({ ...book, qScales: nextQs });
  };
  const up = async ev => {
    const fs = [...ev.target.files].sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true })); ev.target.value = '';
    try {
      for (let j = 0; j < fs.length && start - 1 + j < T; j++) { setBusy(`${j + 1}/${fs.length} yükleniyor…`); await api(`/exams/${exam.id}/media`, { q: start - 1 + j, data: await shrink(fs[j]) }); }
      toast(`${fs.length} soru görseli yüklendi`); setStart(Math.min(T, start + fs.length));
    } catch (x) { toast(x, 1); }
    setBusy(''); reload();
  };
  const upPdf = async ev => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    if (f.size > 20e6) return toast('PDF en fazla 20 MB olabilir', 1);
    setBusy('PDF yükleniyor…');
    try { await api(`/exams/${exam.id}/media`, { q: -1, data: await readData(f) }); toast('Kitapçık PDF\'i yüklendi'); } catch (x) { toast(x, 1); }
    setBusy(''); reload();
  };
  const del = async m => { await api(`/exams/${exam.id}/media/${m.id}`, undefined, 'DELETE'); toast('Soru görseli silindi'); reload(); };
  const reorder = async (body, msg) => {
    try { await api(`/exams/${exam.id}/media/reorder`, body); if (msg) toast(msg); reload(); onSaved?.(); }
    catch (x) { toast(x, 1); }
  };
  let qi = 0;
  return html`<div class="stack">
    <div class="card hint stack" style="gap:8px">
      <b class="row">${ic('image')} Soru görselleri nerede kullanılır?</b>
      <ul class="small" style="margin:0;padding-left:18px">
        <li><b>Online sınav:</b> öğrenciler soruları ekranda görür (soru karıştırma tek tek görsellerle çalışır).</li>
        <li><b>Öğrenci karnesi:</b> yanlış yaptığı sorular, kazanım başlıkları altında sorunun kendisiyle görünür.</li>
        <li><b><a href="#/kazanim-kitapcik">Kazanım kitapçığı</a>:</b> tüm sınavlardaki aynı kazanımın soruları tek kitapçıkta toplanır.</li>
      </ul>
      <div class="small">Karne ve kazanım kitapçığı için her sorunun <b>hem görseli hem kazanımı</b> olmalı. Kazanımları <a href=${`#/sinav/${exam.id}/anahtar`}>Cevap anahtarı</a> sekmesinin altından girin. Tüm kitapçığı tek PDF olarak yüklediyseniz “PDF'ten soru kırp” ile soruları ayırın; tek PDF yalnızca online sınavda gösterilir.</div>
      ${media && (() => { const img = new Set(media.filter(m => m.q >= 0).map(m => m.q)), kz = (exam.kaz || []).map(x => !!String(x || '').trim()), both = [...img].filter(q => kz[q]).length, kzN = kz.filter(Boolean).length;
        return html`<div class="row small"><span>Görsel: <b>${img.size}/${T}</b></span><span>Kazanım: <b>${kzN}/${T}</b></span>
          <span class=${both === T ? 'ok' : 'warn'}>Karne ve kitapçığa hazır: <b>${both}/${T}</b></span><div style="flex:1;min-width:120px"><${Bar} v=${both} max=${T || 1}/></div></div>`; })()}
    </div>
    <div class="row">
      <label class="btn accent">${ic('image')} Soru görselleri yükle<input type="file" accept="image/*" multiple hidden onChange=${up}/></label>
      <label class="small">başlangıç sorusu <input type="number" min="1" max=${T} value=${start} onInput=${e => setStart(Math.max(1, Math.min(T, +e.target.value)))} style="width:80px;display:inline-block"/></label>
      <label class="btn">${ic('file')} PDF'ten soru kırp<input type="file" accept="application/pdf" hidden onChange=${e => { const f = e.target.files[0]; e.target.value = ''; if (f) setCrop(f); }}/></label>
      ${pdf && html`<button onClick=${() => setCrop(withT('/api/media/' + pdf.id))}>${ic('file')} Yüklü PDF'ten kırp</button>`}
      <label class="btn">${ic('file')} Kitapçık PDF'i yükle (online sınav)<input type="file" accept="application/pdf" hidden onChange=${upPdf}/></label>
      ${(media || []).some(m => m.q >= 0) && html`<a class="btn primary" href=${`#/yazdir/${exam.id}/kitapcik`}>${ic('printer')} Kitapçık oluştur / yazdır</a>`}
      <span class="small mute">${busy || 'Görseller dosya adına göre sıralanıp başlangıç sorusundan itibaren dağıtılır (01.png, 02.png…).'}</span>
    </div>
    ${crop && html`<${PdfCropper} exam=${exam} src=${crop} start=${start} onUploaded=${n => { setStart(Math.min(T, n + 1)); reload(); }} onClose=${() => { setCrop(null); reload(); }}/>`}
    ${pdf && html`<div class="card row">${ic('file', 22)}<span class="grow">Kitapçık PDF'i yüklü · ${Math.round(pdf.size / 1024)} KB</span><a href=${withT('/api/media/' + pdf.id)} target="_blank">Aç</a><button class="link danger" onClick=${() => del(pdf)}>Sil</button></div>`}
    ${!media ? html`<${Loading}/>` : exam.sections.map((s, si) => {
      const st = qi; qi += s.count;
      const present = Array.from({ length: s.count }, (_, k) => byQ.has(st + k));
      const countIn = present.filter(Boolean).length;
      const lastIdx = present.lastIndexOf(true);
      const hasGap = countIn > 0 && lastIdx >= countIn;
      return html`<div class="card">
        <div class="row" style="margin-bottom:8px">
          <h3 class="grow" style="margin:0">${s.name} <span class="mute small">${countIn}/${s.count}</span></h3>
          ${hasGap && html`<button type="button" class="small" onClick=${() => reorder({ action: 'compact', sectionIndex: si }, `${s.name} boşlukları kapatıldı`)}>Boşlukları kapat</button>`}
        </div>
        <div class="qthumbs">${Array.from({ length: s.count }, (_, k) => {
          const qIdx = st + k, m = byQ.get(qIdx);
          const sc = qScales[qIdx] != null ? clampScale(qScales[qIdx], 30, maxSc) : gScale;
          const isCustom = qScales[qIdx] != null;
          const hasAfter = present.slice(k + 1).some(Boolean);
          return html`<div class=${cls('qthumb', !m && 'none')}>
            <div class="qt-top">
              <span>${k + 1}</span>
              ${m && html`<span class="qt-mv">
                <button type="button" disabled=${k === 0} onClick=${() => reorder({ action: 'move', from: qIdx, to: qIdx - 1 })} title="Bir öne taşı (←)">←</button>
                <button type="button" disabled=${k === s.count - 1} onClick=${() => reorder({ action: 'move', from: qIdx, to: qIdx + 1 })} title="Bir arkaya taşı (→)">→</button>
              </span>`}
            </div>
            ${m ? html`
              <img src=${withT('/api/media/' + m.id)} alt=${`${s.name} ${k + 1}. soru`} loading="lazy"/>
              <div class="qt-sz">
                <button type="button" disabled=${sc <= 30} onClick=${() => setQScale(qIdx, clampScale(sc - 5, 30, maxSc))} title="Soruyu küçült (−5%)">−</button>
                <span class=${'mono small' + (isCustom ? ' qt-sz-on' : '')}>%${sc}</span>
                <button type="button" disabled=${sc >= maxSc} onClick=${() => setQScale(qIdx, clampScale(sc + 5, 30, maxSc))} title="Soruyu büyüt (+5%)">+</button>
                ${isCustom && html`<button type="button" onClick=${() => setQScale(qIdx, null)} title="Genel boyuta sıfırla">↺</button>`}
              </div>
              <div class="qt-act">
                <button class="link danger small" onClick=${() => del(m)} title="Sadece bu görseli sil (yerini boş bırak)">Sil</button>
                ${hasAfter && html`<button class="link danger small" onClick=${() => reorder({ action: 'deleteShift', q: qIdx }, `${k + 1}. soru silindi, sonrakiler öne kaydırıldı`)} title="Sil ve arkadaki soruları 1 öne çek">Sil & kaydır</button>`}
              </div>`
              : html`<button class="link small" onClick=${() => setStart(qIdx + 1)}>buradan başla</button>`}
          </div>`;
        })}</div>
      </div>`;
    })}
  </div>`;
}

function Forms({ exam }) {
  const [students] = useLoad(() => api('/students'));
  const [g, setG] = useState(''), [blank, setBlank] = useState(30);
  const groups = [...new Set((students || []).map(s => [s.grade, s.branch].filter(Boolean).join('/')))].sort();
  const n = (students || []).filter(s => !g || [s.grade, s.branch].filter(Boolean).join('/') === g).length;
  return html`<div class="stack">
    <div class="card stack"><h3 style="margin:0">Kişiye özel formlar</h3>
      <p class="mute small" style="margin:0">Adı, numarası ve QR kodu basılı. Okuturken öğrenci otomatik tanınır, numara kodlama hatası olmaz.${exam.booklets > 1 ? (exam.bookletAssign === 'alt' ? ' Kitapçık numaraya göre atanır ve forma basılır (tek A, çift B).' : ' Kitapçık türünü öğrenci kendisi işaretler.') : ''}</p>
      <div class="row"><select value=${g} onChange=${e => setG(e.target.value)} style="max-width:220px" aria-label="Sınıf"><option value="">Tüm öğrenciler</option>${groups.map(x => html`<option>${x}</option>`)}</select>
        <a class="btn primary" href=${`#/yazdir/${exam.id}/ogrenci/${encodeURIComponent(g)}`}>${ic('printer')} ${n} form yazdır</a></div></div>
    <div class="card stack"><h3 style="margin:0">Boş form</h3>
      <p class="mute small" style="margin:0">Öğrenci numarasını kendisi kodlar. Fotokopi ile çoğaltılabilir.</p>
      <div class="row"><input type="number" min="1" max="500" value=${blank} onInput=${e => setBlank(+e.target.value)} style="width:100px" aria-label="Adet"/> <a class="btn" href=${`#/yazdir/${exam.id}/bos/${blank}`}>${ic('printer')} Yazdır</a></div></div>
    <div class="card stack"><h3 style="margin:0">Cevap anahtarı formu</h3><a class="btn" href=${`#/yazdir/${exam.id}/anahtar`} style="width:max-content">${ic('printer')} Anahtar formunu yazdır</a></div>
    <p class="small mute">Yazdırırken: kağıt A4, ölçek %100 (“Sayfaya sığdır” kapalı), kenar boşluğu yok. Formdaki başlık ve logo Ayarlar'dan değiştirilebilir.</p>
  </div>`;
}

function PrintView({ exam, org, mode, arg }) {
  const [canPrint,setCanPrint] = useState(false);
  const [students] = useLoad(() => api('/students'));
  const [rep] = useLoad(() => ['karne', 'rapor'].includes(mode) ? api(`/exams/${exam.id}/report${arg ? '?t=' + arg : ''}`) : Promise.resolve(null), [mode, arg]);
  const [media] = useLoad(() => mode === 'kitapcik' ? api(`/exams/${exam.id}/media`) : Promise.resolve(null), [mode]);
  const [parts, setParts] = useState({ genel: true, ders: true, soru: true, kazanim: true, sube: true, ogrenci: true });
  if (!students || (['karne', 'rapor'].includes(mode) && !rep) || (mode === 'kitapcik' && !media)) return html`<div class="wrap"><${Loading}/></div>`;
  const back = `#/sinav/${exam.id}/${{ karne: 'sonuc', rapor: 'sonuc', kitapcik: 'sorular' }[mode] || 'form'}`;
  const bar = (label, extra) => html`<div class="top noprint"><a href=${back}>← Geri</a><span class="grow">${label} <span class="small mute">· PDF için yazdırma penceresinde “PDF olarak kaydet”i seçin. Ölçek %100 olmalı.</span></span>${extra}<button class="primary" disabled=${mode === 'kitapcik' && !canPrint} onClick=${() => print()}>${ic('printer')} Yazdır / PDF</button></div>`;
  if (mode === 'karne') return html`<div>${bar(rep.rows.length + ' karne')}<div class="wrap">${rep.rows.map(r => html`<div class="page"><${ExamKarne} exam=${exam} rep=${rep} row=${r} org=${org}/></div>`)}</div></div>`;
  if (mode === 'rapor') return html`<div>${bar('Sınav raporu', html`<span class="row small noprint">${Object.entries({ genel: 'Genel', ders: 'Dersler', soru: 'Sorular', kazanim: 'Kazanımlar', sube: 'Şubeler', ogrenci: 'Öğrenci listesi' }).map(([k, t]) =>
      html`<label class="chk"><input type="checkbox" checked=${parts[k]} onChange=${e => setParts({ ...parts, [k]: e.target.checked })}/>${t}</label>`)}</span>`)}
    <div class="wrap"><${ReportPrint} exam=${exam} rep=${rep} org=${org} parts=${parts}/></div></div>`;
  if (mode === 'kitapcik') return html`<div>${bar('Soru kitapçığı')}<div class="wrap"><${BookletPrint} onPrintable=${setCanPrint} exam=${exam} org=${org} media=${media}/></div></div>`;
  let pages;
  const bk = s => exam.booklets > 1 && exam.bookletAssign === 'alt' ? { ...s, booklet: assignBooklet(s.no) } : s;
  if (mode === 'ogrenci') pages = students.filter(s => !arg || [s.grade, s.branch].filter(Boolean).join('/') === decodeURIComponent(arg)).map(s => formSVG(exam, org, bk(s)));
  else if (mode === 'bos') pages = Array.from({ length: Math.min(500, +arg || 1) }, () => formSVG(exam, org, null));
  else if (mode === 'anahtar') pages = (exam.booklets > 1 ? ['A', 'B'] : ['A']).map(b => {
    const svg = formSVG({ ...exam, name: exam.name + ' — CEVAP ANAHTARI ' + b }, org, { id: 0, no: '', name: 'CEVAP ANAHTARI', booklet: b });
    return svg.replace('</svg>', fillMarks(exam, exam.key?.[b] || '') + '</svg>');
  });
  return html`<div>${bar(pages.length + ' sayfa')}<div class="wrap">${pages.map(p => html`<div dangerouslySetInnerHTML=${{ __html: p }}></div>`)}</div></div>`;
}
function ReportPrint({ exam, rep, org, parts }) {
  const head = t => html`<div class="row" style="border-bottom:2px solid #111;padding-bottom:6px;margin-bottom:10px">${org?.logo && html`<img src=${org.logo} style="height:34px" alt=""/>`}<div class="grow"><b>${exam.name}</b> — ${t}<div class="small">${org?.name} · ${exam.date || ''} · ${rep.count} katılımcı${rep.types.length > 1 ? ' · ' + rep.types[rep.t] + ' puanına göre' : ''}</div></div></div>`;
  const byBranch = rep.branches.map(b => ({ ...b, rows: rep.rows.filter(r => ([r.grade, r.branch].filter(Boolean).join('/') || 'Şubesiz') === b.name) }));
  const range = rep.range ?? (rep.count ? Math.round((rep.max - rep.min) * 100) / 100 : 0);
  const netSd = rep.netSd != null ? rep.netSd : (rep.count ? Math.sqrt(rep.rows.reduce((s, r) => s + (r.net - rep.avgNet) ** 2, 0) / rep.count) : 0);
  const cv = rep.cv != null ? rep.cv : (rep.avgNet > 0 ? Math.round(netSd / rep.avgNet * 10000) / 100 : null);
  const cvText = cv == null ? '—' : `%${fmt(cv)} (${cv < 15 ? 'Homojen' : cv < 25 ? 'Orta' : 'Heterojen'})`;
  return html`<div>
    ${parts.genel && html`<div class="page">${head('Genel sonuçlar')}
      <table><tbody><tr><td>Katılımcı</td><td class="n">${rep.count}</td><td>Ortalama net</td><td class="n">${fmt(rep.avgNet)}</td></tr>
        <tr><td>Ortalama puan</td><td class="n">${fmt(rep.avgScore)}</td><td>Standart sapma</td><td class="n">${fmt(rep.sd)}</td></tr>
        <tr><td>En yüksek</td><td class="n">${fmt(rep.max)}</td><td>En düşük</td><td class="n">${fmt(rep.min)}</td></tr>
        <tr><td>Ranj</td><td class="n">${fmt(range)}</td><td>Bağıl değişkenlik</td><td class="n">${cvText}</td></tr></tbody></table>
      ${parts.ders && html`<h3 style="margin-top:16px">Ders ortalamaları</h3><table><thead><tr><th>Ders</th><th class="n">Soru</th><th class="n">D</th><th class="n">Y</th><th class="n">B</th><th class="n">Net</th><th class="n">Başarı</th></tr></thead><tbody>
        ${rep.sectionAvg.map(s => html`<tr><td>${s.name}</td><td class="n">${s.count}</td><td class="n">${fmt(s.d)}</td><td class="n">${fmt(s.y)}</td><td class="n">${fmt(s.b)}</td><td class="n"><b>${fmt(s.net)}</b></td><td class="n">${pct(s.net / s.count)}</td></tr>`)}</tbody></table>`}
      ${parts.sube && html`<h3 style="margin-top:16px">Şube karşılaştırması</h3><table><thead><tr><th>Şube</th><th class="n">Kişi</th>${exam.sections.map(s => html`<th class="n">${s.name.slice(0, 8)}</th>`)}<th class="n">Net</th><th class="n">Puan</th></tr></thead><tbody>
        ${rep.branches.map(b => html`<tr><td>${b.name}</td><td class="n">${b.count}</td>${b.sections.map(x => html`<td class="n">${fmt(x)}</td>`)}<td class="n">${fmt(b.avgNet)}</td><td class="n"><b>${fmt(b.avgScore)}</b></td></tr>`)}</tbody></table>`}
      ${rep.compare && html`<h3 style="margin-top:16px">Kurumlar arası</h3><table><tbody>${[['Kurum', { n: rep.count, avg: rep.avgScore }], ['İlçe', rep.compare.ilce], ['İl', rep.compare.il], ['Genel', rep.compare.genel]].filter(x => x[1]).map(([k, v]) => html`<tr><td>${k} ortalaması</td><td class="n">${fmt(v.avg)}</td><td class="n">${v.n} öğrenci</td></tr>`)}</tbody></table>`}
    </div>`}
    ${parts.soru && html`<div class="page">${head('Soru analizi')}<table class="small"><thead><tr><th>Soru</th><th>Cevap</th>${[...OPTS.slice(0, exam.options)].map(o => html`<th class="n">${o}</th>`)}<th class="n">Boş</th><th class="n">Başarı</th><th class="n">Ayırt.</th><th>Kazanım</th></tr></thead><tbody>
      ${rep.questions.map(q => html`<tr><td>${exam.sections[q.section].name.slice(0, 12)} ${q.qn}</td><td><b>${q.key}${q.alt ? '/' + q.alt : ''}</b></td>${[...OPTS.slice(0, exam.options)].map(o => html`<td class="n">${q.dist[o] || 0}</td>`)}<td class="n">${q.dist[' '] || 0}</td><td class="n">${pct(q.p)}</td><td class="n">${q.disc ?? '—'}</td><td style="white-space:normal">${q.kaz}</td></tr>`)}</tbody></table></div>`}
    ${parts.kazanim && rep.kazanim.length > 0 && html`<div class="page">${head('Kazanım analizi')}<table><thead><tr><th>Kazanım</th><th>Sorular</th><th class="n">Başarı</th></tr></thead><tbody>
      ${rep.kazanim.map(k => html`<tr><td style="white-space:normal">${k.name}</td><td class="small" style="white-space:normal">${k.qs.join(', ')}</td><td class="n">${pct(k.p)}</td></tr>`)}</tbody></table></div>`}
    ${parts.ogrenci && byBranch.map(b => html`<div class="page">${head(`${b.name} şubesi · ${b.count} öğrenci · ort. ${fmt(b.avgScore)}`)}<table class="small"><thead><tr><th class="n">Şb.</th><th class="n">Gn.</th><th>No</th><th>Ad Soyad</th>${exam.sections.map(s => html`<th class="n">${s.name.slice(0, 7)}</th>`)}<th class="n">Net</th><th class="n">Puan</th></tr></thead><tbody>
      ${b.rows.map(r => html`<tr><td class="n">${r.branchRank}</td><td class="n">${r.rank}</td><td>${r.no}</td><td>${r.name}</td>${r.sections.map(s => html`<td class="n">${fmt(s.net)}</td>`)}<td class="n">${fmt(r.net)}</td><td class="n"><b>${fmt(r.score)}</b></td></tr>`)}</tbody></table></div>`)}
  </div>`;
}
// PDF sayfasından fareyle/parmakla alan seçip soru görseli olarak kaydeder
function PdfCropper({ exam, src, start, onUploaded, onClose }) {
  const T = totalQ(exam), wrap = useRef(), cv = useRef();
  const [doc, setDoc] = useState(null), [pg, setPg] = useState(1), [sel, setSel] = useState(null), [q, setQ] = useState(start), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const drag = useRef(null);
  useEffect(() => { (async () => {
    try { const lib = await loadPdfjs(); setDoc(await lib.getDocument(typeof src === 'string' ? { url: src, isEvalSupported: false } : { data: new Uint8Array(await src.arrayBuffer()), isEvalSupported: false }).promise); }
    catch { setErr('PDF açılamadı. Dosya bozuk ya da şifreli olabilir.'); }
  })(); }, []);
  useEffect(() => { if (!doc) return; (async () => {
    const page = await doc.getPage(pg), w = wrap.current.clientWidth || 800, vp = page.getViewport({ scale: w / page.getViewport({ scale: 1 }).width * 2 });
    const c = cv.current; c.width = vp.width; c.height = vp.height; await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; setSel(null);
  })(); }, [doc, pg]);
  const pos = e => { const r = cv.current.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
  const down = e => { e.preventDefault(); cv.current.setPointerCapture(e.pointerId); drag.current = pos(e); setSel(null); };
  const move = e => { if (!drag.current) return; const [x, y] = pos(e), [x0, y0] = drag.current; setSel({ x: Math.min(x, x0), y: Math.min(y, y0), w: Math.abs(x - x0), h: Math.abs(y - y0) }); };
  const up = () => { drag.current = null; };
  const save = async () => {
    if (!sel || sel.w < 0.02 || sel.h < 0.01) return toast('Önce soruyu çerçeve içine alın', 1);
    const c = cv.current, sx = sel.x * c.width, sy = sel.y * c.height, sw = sel.w * c.width, sh = sel.h * c.height, k = Math.min(1, 1600 / sw);
    const o = Object.assign(document.createElement('canvas'), { width: Math.round(sw * k), height: Math.round(sh * k) });
    const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, sx, sy, sw, sh, 0, 0, o.width, o.height);
    setBusy(true);
    try { await api(`/exams/${exam.id}/media`, { q: q - 1, data: o.toDataURL('image/jpeg', 0.88) }); toast(`${q}. soru kaydedildi`); onUploaded(q); setQ(Math.min(T, q + 1)); setSel(null); }
    catch (x2) { toast(x2, 1); }
    setBusy(false);
  };
  const label = (() => { let i = q - 1; for (const s2 of exam.sections) { if (i < s2.count) return `${s2.name} ${i + 1}. soru`; i -= s2.count; } return ''; })();
  return html`<div class="modal"><div class="card stack cropper">
    <div class="row"><h2 class="grow" style="margin:0">PDF'ten soru kırp</h2><button class="link" onClick=${onClose} aria-label="Kapat">${ic('x', 20)}</button></div>
    <p class="small mute" style="margin:0">Soruyu fareyle ya da parmağınızla çerçeveye alın, sonra kaydedin. Sıradaki soruya kendiliğinden geçer.</p>
    <div class="row"><button disabled=${pg <= 1} onClick=${() => setPg(pg - 1)}>← Önceki sayfa</button><span class="mono">${doc ? `${pg} / ${doc.numPages}` : '…'}</span><button disabled=${!doc || pg >= doc.numPages} onClick=${() => setPg(pg + 1)}>Sonraki sayfa →</button>
      <span class="grow"></span><label class="small">Kaydedilecek soru <input type="number" min="1" max=${T} value=${q} onInput=${e => setQ(Math.max(1, Math.min(T, +e.target.value)))} style="width:76px;display:inline-block"/></label>
      <b class="small">${label}</b><button class="accent" disabled=${busy || !sel} onClick=${save}>${ic('check', 16)} Kaydet</button></div>
    ${err && html`<div class="card bad">${err}</div>`}
    <div class="crop-wrap" ref=${wrap}><canvas ref=${cv} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} style="touch-action:none"></canvas>
      ${sel && html`<div class="crop-sel" style=${{ left: sel.x * 100 + '%', top: sel.y * 100 + '%', width: sel.w * 100 + '%', height: sel.h * 100 + '%' }}></div>`}</div>
  </div></div>`;
}
// Görsellerin doğal boyutlarını paralel ölçer (kitapçık sayfalama için tek seferde günceller)
const trimCache = new Map();
// Soru görselinin etrafındaki gereksiz beyaz boşluğu kırpar (yazılar aynı sütunda daha büyük görünür).
// Kırpılamazsa (CORS vb.) özgün görsel kullanılır.
// Yalnızca boş dikey koridor öner. Sözcükleri OCR ile yeniden yazma.
function suggestSplit(im) {
  const w = im.naturalWidth, h = im.naturalHeight;
  if (w < 1.6*h) return null;
  const c = Object.assign(document.createElement('canvas'), {width:w,height:h});
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'white'; ctx.fillRect(0,0,w,h); ctx.drawImage(im,0,0);
  const data = ctx.getImageData(0,0,w,h).data;
  const ink = new Uint32Array(w);
  for (let i=0; i<w*h; i++) if (Math.min(data[4*i],data[4*i+1],data[4*i+2]) < 195) ink[i%w]++;
  let best = w*.017, split = null;
  for (let x=0; x<w;) {
    if (ink[x]) { x++; continue; }
    const start=x;
    while (x<w && !ink[x]) x++;
    const mid=(x+start)/2;
    if (x-start <= best || mid<w*.19 || mid>w*.81 || Math.abs(mid/w-.5)<.06) continue;
    const solid = part => part.filter(v=>v>0).length > w*.09 && part.some(v=>v>h*.06);
    if (solid(ink.slice(0,start)) && solid(ink.slice(x))) {
      best=x-start; split=Math.round(mid*1000/w)/10;
    }
  }
  return split;
}

// İki bölge ortak sınırı paylaşır. Her piksel bir kez alınır.
function stackQuestion(source, cut, figureLeft, size) {
  const {width:w,height:h}=source;
  if (cut<1 || cut>=w) throw Error('Ayırma çizgisi kırpılan alanın dışında');
  const parts=[[0,cut],[cut,w-cut]];
  if (figureLeft) parts.reverse();
  const width=parts[0][1], fw=Math.round(width*size/100);
  const fh=Math.round(h*fw/parts[1][1]), gap=Math.ceil(width*.025);
  if (!fw || !fh || h+gap+fh>16384 || width*(h+gap+fh)>24000000) throw Error('Boyut sınırı');
  const out=Object.assign(document.createElement('canvas'),{width,height:h+gap+fh});
  const ctx=out.getContext('2d');
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,width,out.height);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(source,parts[0][0],0,width,h,0,0,width,h);
  ctx.drawImage(source,parts[1][0],0,parts[1][1],h,Math.floor((width-fw)/2),h+gap,fw,fh);
  return out;
}
// Liste görselleri CORS başlığı olmadan önbelleğe alınabilir.
// Canvas için ayrı bir önbellek anahtarı kullan.
function canvasImageURL(src) {
  const url = new URL(src, document.baseURI);
  if (url.origin === location.origin || !/^https?:$/.test(url.protocol)) return src;
  url.searchParams.set('canvas', '1');
  return url.href;
}
function loadImg(u, trim, adjustment) {
  const key = (trim ? 't|' : 'o|') + u + JSON.stringify(adjustment || null);
  if (trimCache.has(key)) return trimCache.get(key);
  const p = new Promise(ok => {
    const im = new Image();
    if (trim || adjustment) im.crossOrigin = 'anonymous';
    im.onload = () => {
      const base = { w: im.naturalWidth, h: im.naturalHeight };
      if ((!trim && !adjustment) || !base.w || !base.h) return ok([u, base.w ? base : null]);
      try {
        const c = Object.assign(document.createElement('canvas'), { width: base.w, height: base.h });
        const x = c.getContext('2d', { willReadFrequently: true });
        x.fillStyle = '#fff'; x.fillRect(0, 0, base.w, base.h); x.drawImage(im, 0, 0);
        const d = x.getImageData(0, 0, base.w, base.h).data;
        let x0 = base.w, y0 = base.h, x1 = -1, y1 = -1;
        if (adjustment?.edges || !trim) {
          const [left, top, right, bottom] = adjustment?.edges || [0, 0, 0, 0];
          x0 = Math.floor(base.w * left / 100); y0 = Math.floor(base.h * top / 100);
          x1 = base.w - 1 - Math.floor(base.w * right / 100); y1 = base.h - 1 - Math.floor(base.h * bottom / 100);
        } else for (let y = 0; y < base.h; y++) for (let xx = 0; xx < base.w; xx++) {
          const i = (y * base.w + xx) * 4;
          if (d[i] < 235 || d[i + 1] < 235 || d[i + 2] < 235) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        if (x1 < 0) return ok([u, base]);
        const pad = adjustment?.edges ? 0 : Math.round(Math.max(base.w, base.h) * 0.008) + 3;
        x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(base.w - 1, x1 + pad); y1 = Math.min(base.h - 1, y1 + pad);
        const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
        if (!adjustment && cw * ch > base.w * base.h * 0.96) return ok([u, base]);
        const o = Object.assign(document.createElement('canvas'), { width: cw, height: ch });
        o.getContext('2d').drawImage(c, x0, y0, cw, ch, 0, 0, cw, ch);
        if (adjustment?.sharp) {
          const ctx = o.getContext('2d'), pixels = ctx.getImageData(0, 0, cw, ch);
          const out = pixels.data, src = new Uint8ClampedArray(out);
          for (let y = 1; y < ch - 1; y++) for (let x = 1; x < cw - 1; x++) {
            const pos = (y * cw + x) * 4;
            for (let channel = 0; channel < 3; channel++) {
              const i = pos + channel;
              out[i] = 2 * src[i] - (src[i-4] + src[i+4] + src[i-cw*4] + src[i+cw*4]) / 4;
            }
          }
          ctx.putImageData(pixels, 0, 0);
        }
        const output = adjustment?.split ? stackQuestion(o, Math.round(base.w*adjustment.split/100)-x0, adjustment.figureLeft, adjustment.size) : o;
        output.toBlob(bl => ok([u, bl ? { w: output.width, h: output.height, src: URL.createObjectURL(bl) } : base]), 'image/png');
      } catch { ok([u, base]); }
    };
    im.onerror = () => ok([u, null]);
    im.src = trim || adjustment ? canvasImageURL(u) : u;
  });
  if (!adjustment) {
    trimCache.set(key, p);
    p.then(([, d]) => { if (!d) trimCache.delete(key); });
  }
  return p;
}
// Görsellerin boyutlarını (ve istenirse boşluğu kırpılmış halini) paralel ölçer
function useImgDims(urls, trim = false, adjustments = {}, attempt = 0) {
  const sig = attempt + ':' + urls.join('|') + (trim ? '|T' : '') + JSON.stringify(adjustments);
  const [st, setSt] = useState({ dims: {}, ready: !urls.length });
  useEffect(() => {
    if (!urls.length) { setSt({ dims: {}, ready: true }); return; }
    let dead = false;
    const owned = [];
    setSt(prev => ({ dims: prev.dims, ready: false }));
    Promise.all(urls.map(u => loadImg(u, trim, adjustments[u]))).then(list => {
      for (const [u, d] of list) if (adjustments[u] && d?.src) owned.push(d.src);
      if (dead) { owned.forEach(u => URL.revokeObjectURL(u)); return; }
      const dims = {};
      for (const [u, d] of list) if (d && d.w && d.h) dims[u] = d;
      setSt({ dims, ready: true, sig });
    });
    return () => { dead = true; owned.forEach(u => URL.revokeObjectURL(u)); };
  }, [sig]);
  return urls.length && st.sig !== sig ? {dims:{},ready:false} : st;
}
function BookletQuestion({ it, metrics, onScale, onAdjust }) {
  const wrapRef = useRef(), boxRef = useRef();
  const [drag, setDrag] = useState(null);
  const [edit, setEdit] = useState(null);
  const k = it.scaleKey ?? it.q;
  const maxSc = 100;
  const sc = drag ?? it.scale ?? 100;
  const startDrag = e => {
    if (!onScale || k == null) return;
    e.preventDefault(); e.stopPropagation();
    const cw = wrapRef.current?.getBoundingClientRect().width;
    const br = boxRef.current?.getBoundingClientRect();
    if (!cw || !br) return;
    const unitW = cw;
    const sx = e.clientX, sy = e.clientY, sw = br.width, sh = Math.max(10, br.height);
    let cur = it.scale ?? 100;
    let exceedsColumn = false;
    setDrag(cur);
    const move = ev => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      const ratio = Math.abs(dx) >= Math.abs(dy) ? (sw + dx) / unitW : (sw * (sh + dy) / sh) / unitW;
      exceedsColumn = ratio > 1.02;
      cur = clampScale(ratio * 100, 30, maxSc);
      setDrag(cur);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setDrag(null);
      if (exceedsColumn && onAdjust) return onAdjust(it);
      if (cur !== (it.scale ?? 100)) onScale(k, cur);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  const commitEdit = () => {
    if (edit == null) return;
    if (+edit > maxSc && onAdjust) { setEdit(null); onAdjust(it); return; }
    const v = clampScale(edit, 30, maxSc);
    setEdit(null);
    if (v !== (it.scale ?? 100)) onScale(k, v);
  };
  const boxStyle = { width: Math.min(100, sc) + '%' };
  const imgStyle = it.maxH ? { maxHeight: it.maxH + 'mm', width: 'auto', maxWidth: '100%' } : null;
  return html`<div class=${'bk-q' + (drag != null ? ' dragging' : '') + (it.customScale ? ' custom' : '')}>
    <b>${it.n}.</b>
    <div class="bk-q-wrap" ref=${wrapRef}>
      <div class="bk-q-box" ref=${boxRef} style=${boxStyle}>
        <img src=${it.src} alt="" style=${imgStyle} draggable="false"/>
        ${onScale && k != null && html`
          <div class="bk-q-ctl noprint">
            <button type="button" disabled=${sc <= 30} onClick=${() => onScale(k, clampScale(sc - 5, 30, maxSc))} title="Küçült (−5%)">−</button>
            ${edit != null
              ? html`<input type="number" class="bk-q-in" min="30" max=${maxSc} value=${edit} autoFocus
                  onInput=${e => setEdit(e.target.value)} onBlur=${commitEdit}
                  onKeyDown=${e => { if (e.key === 'Enter') commitEdit(); else if (e.key === 'Escape') setEdit(null); }}/>`
              : html`<button type="button" class="bk-q-pct" onClick=${() => setEdit(String(sc))} title="Elle yüzde girmek için tıklayın">%${sc}</button>`}
            <button type="button" disabled=${sc >= maxSc && !onAdjust} onClick=${() => sc >= maxSc && onAdjust ? onAdjust(it) : onScale(k, clampScale(sc + 5, 30, maxSc))} title=${sc >= maxSc ? `Kırpma ve büyütme seçenekleri` : 'Büyüt (+5%)'}>+</button>
            ${onAdjust && html`<button type="button" onClick=${() => onAdjust(it)}>Akıllı büyüt</button>`}
            ${it.customScale && html`<button type="button" onClick=${() => onScale(k, null)} title="Genel boyuta sıfırla">↺</button>`}
          </div>
          <div class="bk-rz noprint" onPointerDown=${startDrag} title="Sürükleyerek büyüt / küçült"></div>
        `}
      </div>
    </div>
  </div>`;
}
function BookletPages({ pages, metrics, head, title, orgName, pageNum, totalPages, onScale, onPageScale, onAdjust }) {
  const pageStyle = { '--bk-m': metrics.margin + 'mm', '--bk-cols': metrics.cols, '--bk-cgap': metrics.cgap + 'mm', '--bk-qgap': metrics.qgap + 'mm' };
  const maxSc = 100;
  return pages.map((p, pi) => {
    const pItems = p.blocks.flatMap(blk => blk.cols.flat());
    const pKeys = pItems.map(it => it.scaleKey ?? it.q).filter(k => k != null);
    const scales = pItems.map(it => it.scale ?? 100);
    const same = scales.length > 0 && scales.every(v => v === scales[0]);
    const avg = scales.length ? Math.round(scales.reduce((a, b) => a + b, 0) / scales.length) : 100;
    const anyCustom = pItems.some(it => it.customScale);
    const minSc = scales.length ? Math.min(...scales) : 100;
    const maxCur = scales.length ? Math.max(...scales) : 100;
    return html`<div class="bk-page-wrap">
      ${onPageScale && pKeys.length > 0 && html`<div class="bk-page-bar noprint">
        <span class="small"><b>Sayfa ${pi + 1} / ${totalPages}</b>${p.secName ? ` · ${p.secName}` : ''} · ${p.qCount} soru</span>
        <span class="grow"></span>
        <span class="small mute">Bu sayfa:</span>
        <button type="button" class="bk-step" disabled=${maxCur <= 30} onClick=${() => onPageScale(pItems, -5)} title="Bu sayfadaki soruları küçült (−5%)">−</button>
        <span class="mono small" style="min-width:44px;text-align:center">${same ? `%${avg}` : `~%${avg}`}</span>
        <button type="button" class="bk-step" disabled=${minSc >= maxSc} onClick=${() => onPageScale(pItems, +5)} title="Bu sayfadaki soruları büyüt (+5%)">+</button>
        ${anyCustom && html`<button type="button" class="bk-step" onClick=${() => onPageScale(pItems, null)} title="Bu sayfayı genel boyuta sıfırla">↺</button>`}
      </div>`}
      <div class="bk-page" style=${pageStyle}>
        ${pi === 0 ? head : html`<div class="bk-rhead"><span>${title}</span><span>${p.secName}</span></div>`}
        <div class="bk-body">${p.blocks.map(blk => html`<div class="bk-blk" style=${blk.topGap ? { marginTop: blk.topGap + 'mm' } : null}>
          ${blk.title && html`<h3 class="bk-sec">${blk.title}</h3>`}
          <div class="bk-grid" style=${{ '--bk-cols': p.cols, '--bk-cgap': p.cgap + 'mm' }}>${blk.cols.map(col => html`<div class="bk-col">
            ${col.map(it => html`<${BookletQuestion} key=${it.scaleKey ?? it.q ?? it.n} it=${it} metrics=${metrics} onScale=${onScale} onAdjust=${onAdjust}/>`)}
          </div>`)}</div>
        </div>`)}</div>
        ${pageNum !== false && html`<div class="bk-foot"><span>${orgName || ''}</span><span>${pi + 1} / ${totalPages}</span></div>`}
      </div>
    </div>`;
  });
}
function QuestionCrop({ item, book, apply, close }) {
  const original = withT('/api/media/' + item.m.id);
  const existing = book.adjustments?.[item.m.id] || {};
  const [edges, setEdges] = useState(existing.edges || [0, 0, 0, 0]);
  const [manual, setManual] = useState(!!existing.edges);
  const [sharp, setSharp] = useState(!!existing.sharp);
  const [zoom, setZoom] = useState(100);
  const [split,setSplit] = useState(existing.split || null);
  const [suggestion,setSuggestion] = useState(undefined);
  const [figureLeft,setLeft] = useState(!!existing.figureLeft);
  const [size,setSize] = useState(existing.size || 60);
  const adjustment = { ...(manual ? {edges} : {}), ...(sharp ? {sharp:true} : {}), ...(split ? {split,figureLeft,size} : {}) };
  const [preview,setPreview] = useState(null);
  const signature=JSON.stringify(adjustment);
  useEffect(()=>{
    if (!split) return;
    let stopped=false, url;
    const timer=setTimeout(async()=>{
      const [,result]=await loadImg(original,book.trim!==false,adjustment);
      url=result?.src;
      if (stopped) { if(url) URL.revokeObjectURL(url); return; }
      setPreview({signature,url});
    },120);
    return ()=>{ stopped=true; clearTimeout(timer); if(url) URL.revokeObjectURL(url); };
  },[signature]);
  const pending = split && preview?.signature!==signature;
  const suggest=()=>{ setSplit(suggestion || 65); setLeft(!!suggestion && suggestion<50); };
  const cols = book.secCols?.[item.si] || book.cols;
  const change = (i, value) => setEdges(prev => prev.map((v, j) => i === j ? Math.min(value, 95 - prev[(i + 2) % 4]) : v));
  return html`<div class="modal noprint"><section role="dialog" aria-label="Soruyu kırp ve büyüt" class="card stack cropper">
    <h2>${item.n}. soruyu kırp ve büyüt</h2>
    <p>Metin ve şekil yan yanaysa, şekli metnin altına taşıyarak sütunu koruyabilirsiniz. Çizginin yazı veya şekilden geçmediğini kontrol edin.</p>
    <div class="ns-source">
      <img crossOrigin="anonymous" src=${canvasImageURL(original)} onLoad=${e=>{try {setSuggestion(suggestSplit(e.target))} catch {setSuggestion(null)}}} onError=${()=>setSuggestion(null)} alt="Kırpma önizlemesi" style=${{clipPath: manual ? 'inset(' + [edges[1],edges[2],edges[3],edges[0]].map(v=>v+'%').join(' ') + ')' : undefined}}/>
      ${split && html`<i style=${{left:split+'%'}}></i>`}
    </div>
    <div class="row">
      <button class="primary" disabled=${suggestion===undefined} onClick=${suggest}>${suggestion ? 'Akıllı büyüt' : 'Elle ayır'}</button>
      ${split && html`<button onClick=${()=>{setSplit(null);setPreview(null)}}>Ayırmayı kaldır</button>`}
      ${suggestion===null && html`<small>Belirgin bir boşluk bulunamadı. Yalnızca yan yana bölümler varsa elle ayırın.</small>`}
    </div>
    ${split && html`<div class="stack">
      <div class="fields">
        <label>Ayırma çizgisi %${split}<input type="range" min="10" max="90" step="0.1" value=${split} onInput=${e=>setSplit(+e.target.value)}/></label>
        <label>Şekil genişliği %${size}<input type="range" min="25" max="100" value=${size} onInput=${e=>setSize(+e.target.value)}/></label>
        <label><input type="checkbox" checked=${figureLeft} onChange=${e=>setLeft(e.target.checked)}/> Şekil solda</label>
      </div>
      ${pending ? 'Hazırlanıyor…' : preview?.url ? html`<img class="ns-result" src=${preview.url} alt="Baskı için alt alta yerleşim"/>` : 'Yerleşim oluşturulamadı. Çizgiyi veya kırpmayı değiştirin.'}
    </div>`}
    <label><input type="checkbox" checked=${manual} onChange=${e=>setManual(e.target.checked)}/> Kenarları elle kırp</label>
    ${manual && html`<div class="fields">${['Sol','Üst','Sağ','Alt'].map((name,i)=>html`<label>${name} %${edges[i]}<input type="range" min="0" max="95" value=${edges[i]} onInput=${e=>change(i,+e.target.value)}/></label>`)}</div>`}
    <label><input type="checkbox" checked=${sharp} onChange=${e=>setSharp(e.target.checked)}/> Yazı kenarlarını netleştir</label>
    ${cols > 1 && html`<label>Daha büyük baskı<select value=${zoom} onChange=${e=>setZoom(+e.target.value)}><option value="100">Sütunu koru</option><option value="150">%150 — bu dersi tek sütuna geçir</option><option value="200">%200 — bu dersi tek sütuna geçir</option></select></label>`}
    <div class="row"><button onClick=${close}>Vazgeç</button><button class="primary" disabled=${!!split && (pending || !preview?.url)} onClick=${()=>apply(adjustment, zoom)}>Önizlemeye uygula</button></div>
  </section></div>`;
}
function BookletPrint({ exam, org, media, onPrintable }) {
  const [b, setB] = useState(() => ({ ...BOOK_DEFAULTS, title: exam.name, ...Object.fromEntries(Object.entries(exam.book || {}).filter(([, v]) => v != null)) }));
  const [editing, setEditing] = useState(null);
  const byQ = useMemo(() => new Map(media.map(m => [m.q, m])), [media]);
  const maxSc = 100;
  const gScale = clampScale(b.scale ?? 100, 40, maxSc);
  const qScales = b.qScales || {};
  const customCount = Object.keys(qScales).length;
  const setGScale = v => setB(prev => ({ ...prev, scale: clampScale(v, 40, 100) }));
  const setQScale = (qKey, val) => setB(prev => {
    const mx = 100;
    const next = { ...(prev.qScales || {}) };
    if (val == null || val === clampScale(prev.scale ?? 100, 40, mx)) delete next[qKey];
    else next[qKey] = clampScale(val, 30, mx);
    return { ...prev, qScales: next };
  });
  const setPageScale = (pItems, delta) => setB(prev => {
    const mx = 100;
    const base = clampScale(prev.scale ?? 100, 40, mx);
    const next = { ...(prev.qScales || {}) };
    for (const it of pItems) {
      const k = it.scaleKey ?? it.q;
      if (k == null) continue;
      if (delta == null) delete next[k];
      else {
        const v = clampScale((next[k] ?? base) + delta, 30, mx);
        if (v === base) delete next[k]; else next[k] = v;
      }
    }
    return { ...prev, qScales: next };
  });
  const resetScales = () => setB(prev => ({ ...prev, scale: 100, qScales: {} }));
  const save = async () => { try { await api('/exams/' + exam.id, { ...exam, book: b }, 'PUT'); toast('Kitapçık ayarları kaydedildi'); } catch (x) { toast(x, 1); } };
  const rawItems = useMemo(() => {
    const out = []; let qi = 0;
    exam.sections.forEach((s2, si) => {
      for (let k = 0; k < s2.count; k++, qi++) {
        const m = byQ.get(qi);
        if (m) out.push({ si, secKey: si, secName: s2.name, n: k + 1, q: qi, m, src: withT('/api/media/' + m.id) });
      }
    });
    return out;
  }, [exam, byQ]);
  const absent = useMemo(() => {
    let q = 0;
    return exam.sections.map(section => {
      const numbers = [];
      for (let n = 1; n <= section.count; n++, q++) if (!byQ.has(q)) numbers.push(n);
      return numbers.length ? section.name + ' (' + numbers.join(', ') + ')' : '';
    }).filter(Boolean);
  }, [exam, byQ]);
  const [partial, setPartial] = useState(false);
  const [attempt,retry] = useState(0);
  const { dims, ready } = useImgDims(useMemo(() => rawItems.map(x => x.src), [rawItems]), b.trim !== false,
    Object.fromEntries(rawItems.filter(it => b.adjustments?.[it.m.id]).map(it => [it.src, b.adjustments[it.m.id]])), attempt);
  const items = useMemo(() => rawItems.map(x => dims[x.src] ? { ...x, ...dims[x.src] } : x), [rawItems, dims]);
  const { pages, metrics } = useMemo(() => paginateBooklet(items, {
    cols: b.cols, secCols: b.secCols, per: b.per, margin: b.margin, gap: b.gap, scale: gScale, qScales, secBreak: b.secBreak, pageNum: b.pageNum, hasNote: !!b.note
  }), [items, b.cols, b.secCols, b.per, b.margin, b.gap, gScale, qScales, b.secBreak, b.pageNum, b.note]);
  const titleText = b.title || exam.name;
  const head = html`<div class="bk-head">${org?.logo && html`<img src=${org.logo} alt=""/>`}<div class="grow"><b class="bk-title">${titleText}</b><div class="small">${org?.name}${exam.date ? ' · ' + exam.date : ''}</div>
    ${b.note && html`<div class="bk-note">${b.note}</div>`}</div></div>`;
  const key = (exam.key?.A || '').toUpperCase();
  const keySections = useMemo(() => {
    let ki = 0;
    const all = exam.sections.map((s2, si) => {
      const st = ki; ki += s2.count;
      const slice = key.slice(st, st + s2.count);
      const hasMedia = rawItems.some(x => x.si === si);
      return { name: s2.name, count: s2.count, st, hasAns: slice.trim().length > 0, hasMedia };
    });
    const active = all.filter(s => s.hasAns || s.hasMedia);
    return active.length ? active : all;
  }, [exam, key, rawItems]);
  const showKey = !!(b.key && key.trim());
  const totalPages = pages.length + (showKey ? 1 : 0);
  const root = useRef(null);
  const [checked, setChecked] = useState(null);
  const missing = items.filter(it => !it.w || !it.h);
  const measured = ready && items.length > 0 && !missing.length;
  const verified = measured && checked?.pages === pages && checked.titleText === titleText && checked.note === b.note;
  const printable = verified && !checked.error && (!absent.length || partial);
  useEffect(() => {
    if (!measured) return;
    let dead = false;
    const box = root.current;
    const images = [...box.querySelectorAll('.bk-q-box > img, .bk-head img')];
    const check = async () => {
      await document.fonts.ready;
      await Promise.all(images.map(img => img.complete ? null : new Promise(resolve => {
        img.addEventListener('load', resolve, {once:true});
        img.addEventListener('error', resolve, {once:true});
      })));
      if (dead) return;
      const bad = images.some(img => !img.naturalWidth) || box.querySelectorAll('.bk-q').length !== items.length;
      const overflow = [...box.querySelectorAll('.bk-body')].findIndex(body => body.scrollHeight > body.clientHeight + 1 || (body.lastElementChild && body.lastElementChild.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom - 2));
      const error = bad ? 'Bazı görseller yüklenemedi.' : overflow >= 0 ? (overflow+1) + '. sayfada taşma var. Başlığı kısaltın veya soru boyutunu azaltın.' : '';
      setChecked({pages,error,titleText,note:b.note});
    };
    check();
    return () => { dead = true; };
  }, [pages, measured, titleText, b.note, org?.logo]);
  useEffect(() => { onPrintable?.(printable); }, [printable]);
  const issue = !ready ? '' : !items.length ? 'Kitapçıkta soru yok.' : missing.length
    ? 'Yüklenemeyen sorular — ' + missing.map(it => it.secName + ' ' + it.n).join(', ')
    : verified ? checked.error : '';
  return html`<div ref=${root} class=${printable ? '' : 'bk-pending'}>
    ${absent.length > 0 && items.length > 0 && html`<div class="card stack noprint" role="alert">
      <b>Görseli olmayan sorular kitapçığa alınmadı.</b>
      <span>${absent.join(' · ')}</span>
      <span>Tam kitapçık için Sorular ekranından eksikleri yükleyin.</span>
      <label class="chk"><input type="checkbox" checked=${partial} onChange=${e=>setPartial(e.target.checked)}/> Yalnızca mevcut ${items.length} soruyu yazdırmak istiyorum.</label>
    </div>`}
    ${!printable && html`<div class="card stack" role=${issue ? 'alert' : 'status'}>
      ${issue || (verified ? 'Eksik sorular var. Tam kitapçık yazdırılamıyor.' : 'Sorular ölçülüyor ve sayfa sınırları kontrol ediliyor. Lütfen bekleyin.')}
      ${issue && html`<button class="noprint" onClick=${()=>retry(v=>v+1)}>Tekrar dene</button>`}
    </div>`}
    <div class="card stack noprint" style="max-width:210mm;margin:0 auto 16px">
      <div class="fields">
        <label>Kitapçık başlığı<input value=${b.title} onInput=${e => setB({ ...b, title: e.target.value })}/></label>
        <label>Sütun<select value=${b.cols} onChange=${e => setB({ ...b, cols: +e.target.value })}><option value="1">Tek sütun</option><option value="2">İki sütun</option><option value="3">Üç sütun</option></select></label>
        <label>Sayfa başına soru<select value=${b.per} onChange=${e => setB({ ...b, per: +e.target.value })}><option value="0">Otomatik (en uygun)</option>${[2, 4, 6, 8, 10, 12, 16, 20].map(n => html`<option value=${n}>En fazla ${n} soru</option>`)}</select></label>
        <label>Kenar boşluğu<select value=${b.margin || 'normal'} onChange=${e => setB({ ...b, margin: e.target.value })}><option value="dar">Dar (10 mm)</option><option value="normal">Normal (13 mm)</option><option value="genis">Geniş (17 mm)</option></select></label>
        <label>Soru aralığı<select value=${b.gap || 'normal'} onChange=${e => setB({ ...b, gap: e.target.value })}><option value="siki">Sıkı</option><option value="normal">Normal</option><option value="ferah">Ferah</option></select></label>
        <label>Soru boyutu
          <div class="bk-scale-bar">
            <button type="button" class="bk-step" disabled=${gScale <= 40} onClick=${() => setGScale(gScale - 5)} aria-label="Tüm soruları küçült">−</button>
            <input type="range" min="40" max=${maxSc} step="5" value=${gScale} onInput=${e => setGScale(+e.target.value)}/>
            <button type="button" class="bk-step" disabled=${gScale >= maxSc} onClick=${() => setGScale(gScale + 5)} aria-label="Tüm soruları büyüt">+</button>
            <input type="number" class="bk-pct" min="40" max=${maxSc} value=${gScale} onChange=${e => setGScale(+e.target.value)} aria-label="Soru boyutu yüzde"/>
            <span class="small mute">%</span>
          </div>
        </label>
      </div>
      <div class="bk-seccols"><span class="small mute">Ders bazında sütun (bir ders kendi sayfalarında hep aynı düzende kalır):</span>
        ${exam.sections.map((s2, si) => rawItems.some(x => x.si === si) && html`<label class="small">${s2.name}
          <select value=${(b.secCols || {})[si] || 0} onChange=${e => setB(prev => { const n = { ...(prev.secCols || {}) }; if (+e.target.value) n[si] = +e.target.value; else delete n[si]; return { ...prev, secCols: n }; })}><option value="0">Genel (${b.cols} sütun)</option><option value="1">Tek sütun</option><option value="2">İki sütun</option><option value="3">Üç sütun</option></select></label>`)}</div>
      <label>Açıklama <span class="mute">(ör. “Süre 75 dakikadır. Her soru 1 puandır.”)</span><input value=${b.note} onInput=${e => setB({ ...b, note: e.target.value })}/></label>
      <div class="row">
        <label class="chk"><input type="checkbox" checked=${b.trim !== false} onChange=${e => setB({ ...b, trim: e.target.checked })}/> Soru çevresindeki boş beyazlığı kırp (yazılar büyür)</label>
        <label class="chk"><input type="checkbox" checked=${b.secBreak !== false} onChange=${e => setB({ ...b, secBreak: e.target.checked })}/> Her ders yeni sayfada başlasın</label>
        <label class="chk"><input type="checkbox" checked=${b.pageNum !== false} onChange=${e => setB({ ...b, pageNum: e.target.checked })}/> Sayfa numarası</label>
        <label class="chk"><input type="checkbox" checked=${b.key} onChange=${e => setB({ ...b, key: e.target.checked })}/> Sona cevap anahtarı ekle</label>
        <label class="chk"><input type="checkbox" checked=${b.form} onChange=${e => setB({ ...b, form: e.target.checked })}/> Sona boş optik form ekle</label>
        <span class="grow"></span>
        ${(gScale !== 100 || customCount > 0) && html`<button type="button" onClick=${resetScales}>Boyutları sıfırla${customCount ? ` (${customCount})` : ''}</button>`}
        <button class="primary" onClick=${save}>Ayarları kaydet</button>
      </div>
      <p class="small mute" style="margin:0">${verified && !issue ? `${items.length} soru · ${totalPages} sayfa (A4)${b.form ? ' + 1 optik form' : ''} · Sayfa sınırları kontrol edildi.` : `${items.length} soru ölçülüyor ve sayfalara yerleştiriliyor…`} Soruların üzerine gelip <b>− / +</b> ile veya sağ-alt köşesinden sürükleyerek tek tek boyutlandırabilirsiniz.</p>
    </div>
    ${editing && html`<${QuestionCrop} item=${editing} book=${b} close=${()=>setEditing(null)} apply=${(adjustment, zoom)=>{
      setB(prev => {
        const adjustments = { ...prev.adjustments };
        if (Object.keys(adjustment).length) adjustments[editing.m.id] = adjustment;
        else delete adjustments[editing.m.id];
        if (zoom === 100) return {...prev, adjustments};
        const cols = prev.secCols?.[editing.si] || prev.cols;
        const content = 210 - 2 * ({dar:10, normal:13, genis:17}[prev.margin] || 13);
        const oldWidth = (content - (cols - 1) * (cols === 3 ? 6 : 8)) / cols - 8;
        const qScales = {...prev.qScales};
        for (const it of rawItems.filter(it=>it.si === editing.si)) {
          const scale = it.q === editing.q ? zoom : (qScales[it.q] ?? prev.scale ?? 100);
          qScales[it.q] = clampScale(scale * oldWidth / (content - 8), 30, 100);
        }
        return {...prev, adjustments, secCols:{...prev.secCols,[editing.si]:1}, qScales};
      });
      setEditing(null);
    }}/>`}
    ${measured && html`<${BookletPages} onAdjust=${setEditing} pages=${pages} metrics=${metrics} head=${head} title=${titleText} orgName=${org?.name} pageNum=${b.pageNum} totalPages=${totalPages} onScale=${setQScale} onPageScale=${setPageScale}/>`}
    ${measured && showKey && html`<div class="bk-page bk-key-page" style=${{ '--bk-m': metrics.margin + 'mm' }}>
      ${head}<h3 class="bk-sec">Cevap anahtarı</h3>
      <div class="bk-key">${keySections.map(s2 => html`<div><b>${s2.name}</b><div class="bk-key-grid">${Array.from({ length: s2.count }, (_, k) => html`<span>${k + 1}. <b>${key[s2.st + k] && key[s2.st + k] !== ' ' ? key[s2.st + k] : '—'}</b></span>`)}</div></div>`)}</div>
      ${b.pageNum !== false && html`<div class="bk-foot"><span>${org?.name || ''}</span><span>${totalPages} / ${totalPages}</span></div>`}
    </div>`}
    ${measured && b.form && html`<div dangerouslySetInnerHTML=${{ __html: formSVG(exam, org, null) }}></div>`}
  </div>`;
}
function fillMarks(exam, key) {
  const L = layout(exam);
  return L.questions.map((q, i) => { const b = q.opts.find(o => o.o === key[i]); return b ? `<circle cx="${b.x}" cy="${b.y}" r="${L.r}" fill="#000"/>` : ''; }).join('');
}

// Bir sınav için tek öğrencinin karne bölümü (toplu yazdırma)
function ExamKarne({ exam, rep, row, org }) {
  const key = rep.questions;
  const wrong = key.filter(q => OPTS.includes(q.key) && !isRight(q, row.aMarks[q.q]));
  const weak = Object.entries(wrong.map(q => q.kaz).filter(Boolean).reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1]).map(([k, n]) => n > 1 ? `${k} (×${n})` : k);
  return html`<div class="stack">
    <div class="row"><div class="grow"><h2 style="margin:0">${row.name}</h2><div class="small">${org?.name} · No ${row.no} · ${[row.grade, row.branch].filter(Boolean).join('/')}</div></div>
      <div style="text-align:right"><b>${exam.name}</b><div class="small">${exam.date || ''}</div></div></div>
    <table><thead><tr><th>Ders</th><th class="n">D</th><th class="n">Y</th><th class="n">B</th><th class="n">Net</th><th class="n">Ort. net</th></tr></thead><tbody>
      ${exam.sections.map((s, i) => html`<tr><td>${s.name}</td><td class="n">${row.sections[i].d}</td><td class="n">${row.sections[i].y}</td><td class="n">${row.sections[i].b}</td><td class="n"><b>${fmt(row.sections[i].net)}</b></td><td class="n">${fmt(rep.sectionAvg[i].net)}</td></tr>`)}
      <tr><td><b>Toplam</b></td><td class="n">${row.d}</td><td class="n">${row.y}</td><td class="n">${row.b}</td><td class="n"><b>${fmt(row.net)}</b></td><td class="n">${fmt(rep.avgNet)}</td></tr></tbody></table>
    <div class="row" style="gap:28px">${rep.types.length > 1 ? rep.types.map((n, j) => html`<div><div class="small">${n} puanı</div><b style="font-size:1.6rem">${fmt(row.scores[j])}</b></div>`) : html`<div><div class="small">Puan</div><b style="font-size:1.6rem">${fmt(row.score)}</b></div>`}<div><div class="small">Genel sıra</div><b style="font-size:1.6rem">${row.rank}/${rep.count}</b></div>
      <div><div class="small">Şube sırası</div><b style="font-size:1.6rem">${row.branchRank}</b></div><div><div class="small">Ortalama puan</div><b style="font-size:1.6rem">${fmt(rep.avgScore)}</b></div></div>
    ${wrong.length > 0 && html`<div><h3>Yanlış / boş sorular</h3><div class="small" style="columns:3">${wrong.map(q => html`<div>${exam.sections[q.section].name} ${q.qn}: <b>${q.key}${q.alt ? '/' + q.alt : ''}</b> (senin: ${(row.aMarks[q.q] || ' ').trim() || 'boş'})</div>`)}</div></div>`}
    ${weak.length > 0 && html`<div><h3>Tekrar edilmesi gereken kazanımlar</h3><ul class="small" style="margin:0">${weak.map(k => html`<li>${k}</li>`)}</ul></div>`}
    ${row.token && html`<div class="row" style="align-items:center;gap:12px;margin-top:6px;padding-top:8px;border-top:1px solid #ddd"><${QrBox} text=${karneUrl(row.token)} size=${72}/><div class="small grow"><div><b>Tüm denemelerin ve gelişim grafiğin</b> (QR kodu okut veya linki aç):</div><div class="mono" style="word-break:break-all">${karneUrl(row.token)}</div>${row.pin ? html`<div>Sonuç sorgulama PIN'in: <b class="mono">${row.pin}</b></div>` : ''}</div></div>`}
  </div>`;
}

// ---------- tarayıcı (kamera) ----------
const SCAN_MSG = { 'Köşe işaretleri bulunamadı': 'Kâğıdı çerçeveye yerleştirin — 4 siyah köşe kare görünmeli', 'Görüntü çok karanlık/bulanık': 'Görüntü karanlık ya da bulanık — ışığı açın veya telefonu sabit tutun' };
function Ring({ v, max }) {
  const r = 18, c = 2 * Math.PI * r, p = max ? Math.min(1, v / max) : 0;
  return html`<svg width="46" height="46" viewBox="0 0 46 46" aria-label=${`${v}/${max}`}><circle cx="23" cy="23" r=${r} fill="none" stroke="#333" stroke-width="5"/>
    <circle cx="23" cy="23" r=${r} fill="none" stroke="#51cf66" stroke-width="5" stroke-dasharray=${c} stroke-dashoffset=${c * (1 - p)} transform="rotate(-90 23 23)" style="transition:stroke-dashoffset .4s"/>
    <text x="23" y="27" text-anchor="middle" font-size="11" fill="#fff" font-weight="700">${v}</text></svg>`;
}
function Scanner({ exam }) {
  const log = useScanStats(api,exam.id);
  const vid = useRef(), cv = useRef(), track = useRef();
  const [msg, setMsg] = useState('Kamera açılıyor…'), [res, setRes] = useState(null), [ok, setOk] = useState(false), [flash, setFlash] = useState(false);
  const [students, retryStudents, studentError] = useLoad(() => api('/students'));
  const [answers, retryAnswers, answerError] = useLoad(() => api(`/exams/${exam.id}/answers`));
  const [done, setDone] = useState(null), [recent, setRecent] = useState([]), [showLeft, setShowLeft] = useState(false), [torch, setTorch] = useState(null);
  const [forms, setForms] = useState([]), [selected, select] = useState(0);
  const [checksOnly, filterChecks] = useState(false);
  const [legacyRow, change] = useState(null);
  const review = legacyRow || forms.find(x => x.n === selected);
  const patchForm = (n, changes) => setForms(list => list.map(x => x.n === n ? { ...x,...changes } : x));
  const updateQueued = (key, changes) => setForms(list => list.map(x => x.key === key ? { ...x,...changes } : x));
  const [uploading, upload] = useState(false);
  const st = useRef({ last: '', students: [], known: new Set() });
  const s = st.current;
  const qkey = 'ns-queue-' + exam.id;
  const queue = () => { try { return JSON.parse(localStorage.getItem(qkey) || '[]'); } catch { return []; } };
  const [pending, setPending] = useState(queue().length);
  const writeQueue = items => {
    if (items.length) localStorage.setItem(qkey, JSON.stringify(items));
    else localStorage.removeItem(qkey);
    setPending(items.length);
  };
  const refresh = () => setDone(new Set([...s.known, ...queue().map(x => x.no)]));
  const expected = useMemo(() => { const list = students || []; const g = exam.grade && list.filter(x => x.grade === exam.grade); return g && g.length ? g : list; }, [students]);
  const left = expected.filter(x => !done?.has(x.no));
  const path = '/exams/' + exam.id;
  const flush = async () => {
    if (s.sync || !s.ready || s.closed || !queue().length) return;
    s.sync = true;
    try {
      // Re-read after every request. Other forms may have arrived while awaiting the network.
      while (!s.closed && queue().length) {
        const item = queue()[0];
        if (!item.checked) {
          setRes({ bad:true, text:'Önceki sürümden bekleyen form var. Kaydetmeden önce inceleyin.', legacy:item });
          break;
        }
        const result = await api(path + '/scan-answers', [item]);
        if (result.rejected.length) { setRes({ bad:true, text:result.errors.join(' ') }); break; }
        const reason = result.skipped[0]?.reason;
        if (!reason && !result.receipts?.length) throw Error('Kayıt doğrulanamadı.');
        writeQueue(queue().filter(x => x.key !== item.key));
        if (!reason || reason === 'Zaten kayıtlı') s.known.add(item.no);
        refresh();
        if (reason) { updateQueued(item.key,{pending:false,conflict:reason}); setRes({ bad:true, text:item.no + ' · ' + reason + '. Üzerine yazılmadı.' }); continue; }
        const saved = { ...item, ...result.receipts[0] };
        updateQueued(item.key,{ ...saved, pending:false, saved:true });
        setRecent(l => [saved, ...l].slice(0, 6));
        setRes({ item:saved, text:item.name + ' · ' + item.no + ' kaydedildi', sc:exam.key?.A?.trim() ? score(exam,item) : null });
      }
    } catch (err) { setRes({ bad:true, text:err.message + ' Form cihazda bekliyor.' }); }
    finally { s.sync = false; }
  };
  useEffect(() => {
    if (!students || !answers) return;
    s.students = students;
    s.known = new Set(answers.map(a => a.student_no));
    s.ready = true; refresh(); flush();
  }, [students, answers]);
  const undo = async item => {
    if (s.undoing || !confirm(item.no + ' numaralı öğrencinin kaydedilen cevapları silinsin mi?')) return;
    s.undoing = true;
    try {
      const { scanRef, student_id, no, booklet, marks } = item;
      await api(path + '/undo-scan', { scanRef, student_id, no, booklet, marks });
      updateQueued(item.key,{ saved:false, ignore:true, scanRef:null, key:null });
      s.known.delete(item.no); refresh();
      setRecent(l => l.filter(x => x.key !== item.key));
      setRes(r => r?.item?.key === item.key ? null : r);
      setMsg('Geri alındı. Formu kadrajdan çıkarın.'); toast(item.name + ' geri alındı');
    } catch (err) { toast(err, 1); }
    finally { s.undoing = false; }
  };
  const submit = (row, legacy) => {
    const person = s.students.find(x => x.no === row.no);
    if (!person || !row.booklet || !row.marks.trim()) return false;
    const current = queue();
    if (legacy && current[0]?.no !== legacy.no) return false;
    const rest = legacy ? current.slice(1) : current;
    if (s.known.has(row.no) || rest.some(x => x.no === row.no)) {
      setRes({ bad:true, text:person.name + ' · Önceden okundu. Kayıt korundu.' });
      return false;
    }
    const item = { checked:true, stat:scanStat(row), key:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'), student_id:person.id, no:person.no,
      name:person.name, booklet:row.booklet, marks:row.marks };
    try { writeQueue([...rest, item]); }
    catch { setRes({ bad:true, text:'Cihaza yazılamadı. Depolama alanını kontrol edin.' }); return false; }
    if (row.n) patchForm(row.n,{ ...item, pending:true, conflict:null });
    refresh(); beep(true); setFlash(true); setTimeout(() => setFlash(false), 450);
    setMsg('Okundu — sıradaki formu gösterin');
    flush(); return true;
  };
  const ask = row => new Promise(resolve => {
    s.resolve = resolve; s.waiting = row.n; filterChecks(false);
    if (row.legacy) change(row);
    else select(row.n);
  });
  const finish = value => {
    if (!value) setMsg('Kâğıdı kadrajdan çıkarın. İncelemek için Formlar’a dokunun.');
    const resolve = s.resolve;
    s.resolve = null; change(null); select(0); resolve?.(value);
  };
  const cameraIssue = row => row.error || row.conflict || (!row.no ? 'Öğrenciyi seçin' :
    s.known.has(row.no) || queue().slice(row.legacy ? 1 : 0).some(x => x.no === row.no) ? 'Zaten kayıtlı' :
    !row.booklet ? 'Kitapçık seçin' : !row.marks.trim() ? 'Cevap bulunamadı' : '');
  const cameraState = row => row.ignore ? 'skip' : row.saved ? 'saved' : row.pending ? 'pending' : 'check';
  const checks = forms.filter(x => cameraState(x) === 'check');
  const openList = () => {
    const target = checks[0] || forms.at(-1);
    ask(target);
  };
  const removeForm = row => {
    if (row.saved) return undo(row);
    log({ ...row,ignore:!row.ignore });
    patchForm(row.n,{ignore:!row.ignore});
    if (row.ignore) select(row.n);
    else if (checksOnly && row.n === selected) {
      const next = checks.find(x => x.n !== row.n);
      if (next) select(next.n);
      else filterChecks(false);
    }
  };
  const handle = async (r, source, fileName, manual = false) => {
    if (!r.ok && !manual && !fileName) {
      stableFrame(s,r); s.last = ''; setOk(false);
      setMsg((SCAN_MSG[r.reason] || r.reason) + ' · Okunmuyorsa “Elle gir”e dokunun.');
      return false;
    }
    if (!fileName && !manual && !stableFrame(s,r)) { setOk(false); setMsg('Sabit tutun… ' + s.frames + '/3'); return false; }
    if (!fileName && !manual && s.last === s.signature) return false;
    if (!fileName) {
      if (manual) stableFrame(s,r);
      s.last = s.signature;
    }
    const inspected = inspect(r, exam, s.students);
    const duplicate = !!(!inspected.checkStudent && inspected.no && (s.known.has(inspected.no) || queue().some(x => x.no === inspected.no)));
    const row = trackForm(inspected,fileName ? 'photo' : 'camera',duplicate);
    log(row);
    if (row.error && !fileName && !manual) { setOk(false); setMsg(row.error); return false; }
    if (duplicate) {
      setMsg(row.no + ' zaten okundu. Kayıt korundu.'); return false;
    }
    setOk(r.ok);

    const snap = document.createElement('canvas');
    const width = source.videoWidth || source.width, height = source.videoHeight || source.height;
    const scale = Math.min(1,1600 / Math.max(width,height));
    snap.width = width * scale; snap.height = height * scale;
    snap.getContext('2d').drawImage(source,0,0,snap.width,snap.height);
    s.sequence = (s.sequence || 0) + 1;
    const form = { ...row, n:s.sequence, fileName, preview:snap.toDataURL('image/jpeg',.85) };
    setForms(list => [...list,form]);
    if (row.approved && !manual && !s.verifyAll) return submit(form);
    if (fileName && !s.verifyAll) return true;
    beep(false); setMsg('Formu kontrol edin');
    return ask(form);
  };
  useEffect(() => {
    let stream, stop = false, timer;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (stop) { stream.getTracks().forEach(t => t.stop()); return; }
        vid.current.srcObject = stream; await vid.current.play();
        track.current = stream.getVideoTracks()[0];
        if (track.current.getCapabilities?.().torch) setTorch(false);
        setMsg('Kâğıdı çerçeveye yerleştirin');
      } catch (e) { setMsg(location.protocol !== 'https:' && location.hostname !== 'localhost' ? 'Kamera için güvenli bağlantı (https) gerekli' : 'Kameraya izin verilmedi. Tarayıcı ayarlarından izin verin ya da “Fotoğraf yükle”yi kullanın.'); return; }
      const tick = () => {
        if (stop) return;
        const v = vid.current;
        if (v.videoWidth && s.ready && s.students.length && !s.resolve && !s.upload && !s.undoing && !st.current.busy) {
          st.current.busy = true;
          try { const img = grayFrom(v), r = readSheet(img, exam); draw(r, img); handle(r, v).catch(err => setMsg(err.message)); } catch (e) { console.error(e); }
          st.current.busy = false;
        }
        timer = setTimeout(tick, 220);
      };
      tick();
    })();
    addEventListener('online', flush); flush();
    return () => { stop = true; s.closed = true; s.resolve?.(false); clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); removeEventListener('online', flush); };
  }, []);
  const draw = (r, img) => {
    const c = cv.current; if (!c) return;
    c.width = img.w; c.height = img.h; const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    if (!r.corners) return;
    const [a, b, cc, d] = r.corners; x.strokeStyle = r.ok ? '#51cf66' : '#ff6b6b'; x.lineWidth = 6; x.fillStyle = r.ok ? 'rgba(81,207,102,.12)' : 'transparent';
    x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.lineTo(...d); x.lineTo(...cc); x.closePath(); x.fill(); x.stroke();
  };
  const files = async e => {
    const fs = [...e.target.files]; e.target.value = '';
    if (!fs.length || s.upload || s.resolve || !s.ready) return;
    s.upload = true; upload(true);
    const failed = [];
    for (const f of fs) {
      if (s.closed) break;
      let bmp;
      try {
        setMsg('Okunuyor · ' + f.name);
        bmp = await createImageBitmap(f);
        if (s.closed) break;
        const r = readSheet(grayFrom(bmp),exam);
        if (!await handle(r,bmp,f.name)) failed.push(f.name + ' · ' + (r.reason || (r.qr && r.qr.examId !== exam.id ? 'Başka sınav' : 'Atlandı veya kayıtlı')));
      } catch { failed.push(f.name + ' · Dosya açılamadı'); }
      finally { bmp?.close(); }
    }
    s.upload = false; upload(false);
    setMsg((fs.length - failed.length) + '/' + fs.length + ' fotoğraf işleme alındı · Formlar listesini kontrol edin.');
    if (failed.length) alert('İşleme alınmayan fotoğraflar\n' + failed.join('\n'));
  };
  const capture = async () => {
    if (!vid.current?.videoWidth || !s.ready || s.resolve || s.upload) return;
    try {
      const r = readSheet(grayFrom(vid.current), exam);
      await handle(r, vid.current, '', true);
    } catch (e) { toast(e, 1); }
  };
  const toggleTorch = async () => { try { await track.current.applyConstraints({ advanced: [{ torch: !torch }] }); setTorch(!torch); } catch { toast('Flaş açılamadı', 1); } };
  const guardExit = e => {
    if (checks.length && !confirm('İncelenecek formlar kaybolacak. Çıkılsın mı?')) e.preventDefault();
  };
  return html`<div class="scan">
    ${review && html`<div class="camera-review"><${Modal} title=${review.legacy ? 'Kaydı doğrulayın' : 'Formlar · '+forms.length} onClose=${() => finish(false)}>
      ${review.legacy ? html`<${ReviewFields} r=${review} students=${s.students} exam=${exam} patch=${(_,v) => change(x => ({ ...x,...v }))}
        problem=${cameraIssue(review)} label="Kontrol ettim, kaydet" approve=${() => { if (submit(review,review.legacy)) finish(true); }}/>` :
        html`<div class="small">Görüntüler bu sayfada kalır. Okuma ve düzeltme sayıları sunucuya gönderilir.</div>
        <div class="row">
          <button class=${checksOnly ? '' : 'primary'} onClick=${() => filterChecks(false)}>Tümü (${forms.length})</button>
          <button class=${checksOnly ? 'primary' : ''} disabled=${!checks.length} onClick=${() => {
            filterChecks(true);
            if (!checks.includes(review)) select(checks[0].n);
          }}>İncelenecek (${checks.length})</button>
        </div>
        <${FormBoard} rows=${checksOnly ? checks : forms} selected=${selected} select=${select} students=${s.students}
          state=${cameraState} issue=${x => cameraIssue(x) || x.warnings.join(' · ') || 'Onay bekliyor'} remove=${removeForm}>
          ${!review.error && html`<${ReviewFields} r=${review} students=${s.students} exam=${exam} patch=${(r,v) => { log({...r,...v}); patchForm(r.n,v); }}
            problem=${cameraIssue(review)} label="Kontrol ettim, kaydet" approve=${() => {
              if (submit(review)) finish(selected === s.waiting);
            }}/>`}
        </${FormBoard}>`}
      ${review.legacy && html`<button onClick=${() => {
        if (!confirm('Bu bekleyen form cihazdan kaldırılsın mı?')) return;
        writeQueue(queue().slice(1)); refresh(); finish(false); setRes(null); flush();
      }}>Bekleyen formu kaldır</button>`}
      <button onClick=${() => finish(false)}>${review.legacy ? 'Kaydetmeden geç' : 'Kameraya dön'}</button>
    </${Modal}></div>`}
    <div class="bar2"><a class="btn" onClick=${guardExit} href=${'#/sinav/' + exam.id + '/sonuc'}>← Bitir</a>
      <div class="grow" style="min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${exam.name}</b><span class="small" style="opacity:.7">${pending ? `${pending} form bekliyor` : !done ? 'Listeler yükleniyor…' : 'Şüpheli formlar onay bekler'}</span></div>
      ${(studentError || answerError) && html`<button onClick=${() => { retryStudents(); retryAnswers(); }}>Liste alınamadı · Tekrar dene</button>`}
      ${pending > 0 && html`<button onClick=${flush}>Gönder</button>`}
      <button class="ringbtn" onClick=${() => setShowLeft(!showLeft)} title="Kimler kaldı?"><${Ring} v=${done?.size || 0} max=${expected.length}/><span class="small">/${expected.length}</span></button></div>
    <div class=${cls('view', flash && 'flash')}><video ref=${vid} playsinline muted></video><canvas ref=${cv}></canvas>
      <div class=${cls('guide', ok && 'ok')}><i></i><i></i><i></i><i></i></div>
      <div class="msg" style="white-space:normal;text-align:center;width:max-content;max-width:95%">${students && !students.length ? 'Önce öğrenci listesini ekleyin' : msg}</div>
      ${showLeft && html`<div class="left-panel"><div class="row"><b class="grow">Okutulmayanlar (${left.length})</b><button class="link" style="color:#fff" onClick=${() => setShowLeft(false)} aria-label="Kapat">${ic('x', 20)}</button></div>
        ${left.length ? left.map(s => html`<div class="small">${s.no} · ${s.name} <span style="opacity:.6">${[s.grade, s.branch].filter(Boolean).join('/')}</span></div>`) : html`<div class="row">${ic('ok')} Herkes okutuldu!</div>`}</div>`}
      ${res && html`<div class=${cls('res', res.bad ? 'bad' : 'ok')}><div class="row"><b class="grow" style="font-size:1.1rem">${ic(res.bad ? 'alert' : 'ok', 20)} ${res.text}</b>
        ${res.item && html`<button class="link" style="color:#ffa94d" onClick=${() => undo(res.item)}>Geri al</button>`}</div>
        ${res.legacy && html`<button onClick=${() => ask({ ...res.legacy, raw:res.legacy.no, legacy:res.legacy, warnings:['Eski kaydı doğrulayın'] })}>İncele</button>`}
        ${res.sc && html`<div class="small">${res.sc.d} doğru · ${res.sc.y} yanlış · ${res.sc.b} boş — Net ${fmt(res.sc.net)} · Puan ${exam.method === 'resmi' || exam.link ? '≈' : ''}${fmt(res.sc.score)}</div>`}
        </div>`}
    </div>
    <div class="bar2">
      ${forms.length > 0 && html`<button disabled=${uploading} onClick=${openList}>Formlar (${forms.length}) · ${checks.length} incelenecek</button>`}
      <button disabled=${!done || uploading || !students?.length || !track.current} onClick=${capture}>${ok ? 'Yakala ve incele' : 'Yakala / Elle gir'}</button>
      <label class="small"><input type="checkbox" style="width:auto" onChange=${e => { s.verifyAll = e.target.checked; }}/> Her formu onayla</label>
      <a class="btn" onClick=${guardExit} href=${'#/sinav/' + exam.id + '/pdf'}>PDF ile okut</a>
      <label class="btn">${ic('image')} Fotoğraf yükle<input type="file" accept="image/*" multiple hidden disabled=${!done || uploading || !students?.length} onChange=${files}/></label>
      ${torch != null && html`<button onClick=${toggleTorch}>${ic('zap')} ${torch ? 'Flaşı kapat' : 'Flaş'}</button>`}
      <span class="grow"></span>
      ${recent.length > 0 && html`<span class="small" style="opacity:.75;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;max-width:50vw">Son: ${recent.map(r => r.name || r.no).join(', ')}</span>`}
    </div>
  </div>`;
}

// ---------- sınav sayfası ----------
function PdfMissing({ exam }) {
  const [ans] = useLoad(() => api(`/exams/${exam.id}/answers`), [exam.id, exam.n]);
  const [students] = useLoad(() => api('/students'));
  return ans && students ? html`<${MissingSummary} exam=${exam} answeredNos=${ans.map(a => a.student_no)} students=${students}/>` : null;
}
function ExamPage({ id, tab, me }) {
  const [exam, reload, err] = useLoad(() => api('/exams/' + id), [id]);
  if (!exam) return html`<div class="wrap"><${Loading} err=${err}/></div>`;
  const tabs = [['sonuc', 'Sonuçlar'], ['cevap', 'Okunan formlar'], ['anahtar', 'Cevap anahtarı'], ['form', 'Optik formlar'], ['sorular', 'Sorular'], ['ayar', 'Ayarlar']];
  const hasKey = !!exam.key?.A?.trim(), at = !hasKey ? 2 : !exam.n ? (tab === 'form' ? 3 : 4) : 6;
  const del = async () => { if (confirm(`“${exam.name}” ve okunan ${exam.n} form kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`)) { await api('/exams/' + id, undefined, 'DELETE'); toast('Sınav silindi'); go('/sinavlar'); } };
  const copy = async () => { const r = await api(`/exams/${id}/copy`, {}); toast('Sınav kopyalandı — adını ve tarihini güncelleyin'); go(`/sinav/${r.id}/ayar`); };
  return html`<div class="wrap stack">
    <div class="row"><div class="grow"><h1 style="margin:0">${exam.name}</h1><div class="mute small">${TEMPLATES[exam.type]?.label || exam.type} · ${totalQ(exam)} soru · ${exam.date || ''} · ${exam.n} form${exam.shared ? ' · paylaşılıyor' : ''}</div></div>
      ${exam.online && html`<div class="card small" style="padding:8px 12px">Online kod: <b class="mono" style="font-size:1.1rem;letter-spacing:.1em">${exam.code}</b>
        <button class="link" onClick=${() => { navigator.clipboard?.writeText(examUrl(exam.code)); toast('Sınav linki kopyalandı'); }}>Linki kopyala</button>
        <a href=${wa(`${exam.name} online sınavı: ${examUrl(exam.code)} (kod: ${exam.code})`)} target="_blank" rel="noopener">WhatsApp</a></div>`}
      <a class="btn primary" href=${'#/sinav/' + id + '/pdf'}>${ic('file')} PDF ile okut</a>
      <a class="btn accent" href=${'#/oku/' + id}>${ic('camera')} Okut</a></div>
    ${at < 6 && html`<${Steps} at=${at} links=${{ 2: `#/sinav/${id}/anahtar`, 3: `#/sinav/${id}/form`, 4: `#/oku/${id}` }}/>`}
    <div class="tabs">${tabs.map(([k, t]) => html`<a href=${`#/sinav/${id}/${k}`} class=${tab === k ? 'on' : ''}>${t}</a>`)}</div>
    ${tab === 'pdf' && html`<div class="stack"><${PdfMissing} exam=${exam}/><${PdfBatch} key=${exam.id} exam=${exam} api=${api} loadPdfjs=${loadPdfjs} reload=${reload}/></div>`}
    ${tab === 'sonuc' && html`<${Results} exam=${exam}/>`}
    ${tab === 'cevap' && html`<${Answers} exam=${exam}/>`}
    ${tab === 'anahtar' && html`<${KeyEdit} exam=${exam} onSaved=${reload}/>`}
    ${tab === 'form' && html`<${Forms} exam=${exam}/>`}
    ${tab === 'sorular' && html`<${Questions} exam=${exam} onSaved=${reload}/>`}
    ${tab === 'ayar' && html`<div class="stack"><${ExamEdit} exam=${exam} onSaved=${reload}/><div class="row"><button onClick=${copy}>${ic('copy')} Sınavı kopyala</button>${me?.branches?.length > 1 && me.org.id === me.home.id && html`<button onClick=${async () => {
      if (!confirm('Bu sınav (dersler, anahtar, kazanımlar, soru görselleri) tüm şubelere kopyalansın mı? Şube sonuçları burada karşılaştırılır.')) return;
      const r = await api(`/exams/${id}/distribute`, {}); toast(r.copied ? `${r.copied} şubeye dağıtıldı` : 'Tüm şubelerde zaten var'); }}>${ic('share')} Şubelere dağıt</button>`}<span class="grow"></span><button class="danger" onClick=${del}>Sınavı sil</button></div></div>`}
  </div>`;
}

// ---------- öğrenci karnesi ----------
function LineChart({ pts }) {
  if (pts.length < 2) return null;
  const W = 600, H = 170, P = 34, all = pts.flatMap(p => [p.v, p.a]), lo = Math.min(...all), hi = Math.max(...all), pad = Math.max(10, (hi - lo) * 0.25);
  const x = i => P + i * (W - 2 * P) / (pts.length - 1), y = v => H - P - (v - lo + pad) / (hi - lo + 2 * pad) * (H - 2 * P);
  const path = k => pts.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p[k])}`).join('');
  return html`<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="Puan gelişimi">
    <path d=${path('a')} fill="none" stroke="var(--mute)" stroke-dasharray="4 4" stroke-width="2"/>
    <path d=${path('v')} fill="none" stroke="var(--accent)" stroke-width="3"/>
    ${pts.map((p, i) => html`<g><circle cx=${x(i)} cy=${y(p.v)} r="4" fill="var(--accent)"/><text x=${x(i)} y=${y(p.v) - 9} text-anchor="middle" font-size="12" fill="currentColor">${fmt(p.v)}</text>
      <text x=${x(i)} y=${H - 6} text-anchor=${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'} font-size="10" fill="var(--mute)">${p.l.slice(-16)}</text></g>`)}
  </svg>`;
}
// Yanlış/boş sorular: ders ve durum filtresiyle kompakt kartlar, tıklayınca soru görseli açılır
function SoruInceleme({ history, mediaUrl, onKitapcik }) {
  const list = history.filter(h => h.wrong.length);
  const [i, setI] = useState(list.length - 1);
  const h = list[Math.min(i, Math.max(0, list.length - 1))];
  const secs = useMemo(() => {
    if (!h) return [];
    const cnt = new Map();
    for (const w of h.wrong) cnt.set(w.s, (cnt.get(w.s) || 0) + 1);
    const order = (h.exam.sections || []).filter(s => cnt.has(s));
    for (const s of cnt.keys()) if (!order.includes(s)) order.push(s);
    return order.map(s => [s, cnt.get(s)]);
  }, [h]);
  const [sec, setSec] = useState('');
  const [kind, setKind] = useState('all'); // all | y | b
  const [open, setOpen] = useState(() => new Set());
  const [allOpen, setAllOpen] = useState(false);
  useEffect(() => { setSec(secs.length > 1 && h?.wrong.length > 12 ? secs[0][0] : ''); setKind('all'); setOpen(new Set()); setAllOpen(false); }, [h?.exam?.id]);
  if (!list.length) return null;
  const isEmpty = w => !w.m || !w.m.trim();
  const bySec = sec ? h.wrong.filter(w => w.s === sec) : h.wrong;
  const yCnt = bySec.filter(w => !isEmpty(w)).length, bCnt = bySec.length - yCnt;
  const shown = bySec.filter(w => kind === 'all' ? true : kind === 'y' ? !isEmpty(w) : isEmpty(w));
  const hasImg = shown.some(w => w.mid);
  const qKey = w => `${w.s}:${w.n}`;
  const toggle = k => { setAllOpen(false); setOpen(p => { const n = new Set(p); n.has(k) ? n.delete(k) : n.add(k); return n; }); };
  const toggleAll = () => { setAllOpen(v => !v); setOpen(new Set()); };
  const pc = x => `%${Math.round(x * 100)}`;
  const hasKaz = shown.some(w => w.kaz);
  return html`<div class="card stack">
    <div class="row"><h3 class="grow row" style="margin:0">${ic('target')} Yanlış ve boş sorular <span class="badge">${h.wrong.length}</span></h3>
      ${list.length > 1 && html`<select style="max-width:260px" value=${i} onChange=${e => setI(+e.target.value)} aria-label="Deneme">${list.map((x, j) => html`<option value=${j}>${x.exam.name}</option>`)}</select>`}</div>
    ${secs.length > 1 && html`<div class="kn-pills">
      <button type="button" class=${cls('kn-pill', !sec && 'on')} onClick=${() => { setSec(''); setAllOpen(false); }}>Tümü <span>${h.wrong.length}</span></button>
      ${secs.map(([s, n]) => html`<button type="button" class=${cls('kn-pill', sec === s && 'on')} onClick=${() => { setSec(s); setAllOpen(false); }}>${s} <span>${n}</span></button>`)}
    </div>`}
    <div class="row" style="gap:8px">
      <div class="seg">
        ${[['all', `Hepsi (${bySec.length})`], ['y', `Yanlış (${yCnt})`], ['b', `Boş (${bCnt})`]].map(([k, t]) =>
          html`<button type="button" class=${kind === k ? 'on' : ''} onClick=${() => setKind(k)}>${t}</button>`)}
      </div>
      <span class="grow"></span>
      ${hasImg && html`<button type="button" class="small-btn noprint" onClick=${toggleAll}>${allOpen ? 'Görselleri kapat' : 'Tüm görselleri aç'}</button>`}
    </div>
    ${h.result.booklet === 'B' && html`<div class="small mute">Soru numaraları A kitapçığına göredir.</div>`}
    ${!shown.length ? html`<div class="small mute" style="padding:8px 0">Bu filtrede soru yok.</div>` : html`<div class=${cls('kn-grid', allOpen && 'wide')}>
      ${shown.map(w => {
        const k = qKey(w), emp = isEmpty(w), isOpen = !!w.mid && (allOpen || open.has(k));
        return html`<div class=${cls('kn-q', isOpen && 'open', w.mid && 'has-img')}>
          <div class="kn-q-head" onClick=${() => w.mid && toggle(k)} role=${w.mid ? 'button' : undefined} tabindex=${w.mid ? 0 : undefined} onKeyDown=${e => w.mid && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggle(k))}>
            <div class="kn-q-id">
              <b>${!sec ? `${w.s} ` : ''}${w.n}.</b>
              ${hasKaz && w.kaz && html`<span class="kn-q-kaz" title=${w.kaz}>${w.kaz}</span>`}
            </div>
            <div class="kn-q-ans">
              <span class="kn-ans ok" title="Doğru cevap">Doğru <b>${w.key}</b></span>
              <span class=${cls('kn-ans', emp ? 'emp' : 'bad')} title="Senin cevabın">${emp ? 'Boş' : html`Senin <b>${w.m === '*' ? 'Çift' : w.m}</b>`}</span>
              ${w.p != null && html`<span class="kn-p" title="Sınıf başarı oranı">${pc(w.p)}</span>`}
              ${w.mid && html`<span class="kn-chev noprint">${isOpen ? '▴' : '▾'}</span>`}
            </div>
          </div>
          ${isOpen && html`<div class="kn-q-body">
            <img src=${mediaUrl(w.mid)} alt=${`${w.s} ${w.n}. soru`} loading="lazy"/>
            <div class="row small mute">
              <span class="grow">${w.p != null ? `Sınıfın ${pc(w.p)}'i doğru yaptı${w.p < 0.35 ? ' · zor soru' : w.p > 0.75 ? ' · kolay soru, tekrar et' : ''}` : ''}</span>
              ${onKitapcik && w.kaz && html`<button type="button" class="small-btn noprint" onClick=${() => onKitapcik(w.kaz)}>${ic('book', 14)} Kitapçık</button>`}
            </div>
          </div>`}
        </div>`;
      })}
    </div>`}
  </div>`;
}
function Karne({ data, mediaUrl, onKitapcik }) {
  const { student, history, org } = data;
  const last = history[history.length - 1];
  const byType = {};
  for (const h of history) (byType[h.exam.type] ??= []).push(h);
  const prev = last && [...history].reverse().find(h => h !== last && h.exam.type === last.exam.type);
  const diff = prev ? Math.round((last.result.score - prev.result.score) * 100) / 100 : null;
  return html`<div class="wrap stack" style="max-width:900px">
    <div class="row"><div class="grow"><h1 style="margin:0">${student.name}</h1><div class="mute">${org || ''} · No ${student.no} · ${[student.grade, student.branch].filter(Boolean).join('/')}</div></div>
      <button class="noprint" onClick=${() => print()}>${ic('printer')} Yazdır / PDF</button>
      <button class="noprint" onClick=${() => navigator.share ? navigator.share({ title: student.name + ' karnesi', url: location.href }).catch(() => {}) : (navigator.clipboard?.writeText(location.href), toast('Link kopyalandı'))}>${ic('share')} Paylaş</button></div>
    ${!history.length && html`<${Empty} icon=${ic('file', 40)} title="Henüz sonuç yok" text="Deneme sonuçların açıklandıkça burada görünecek."/>`}
    ${last && html`<div class="card stack"><h3 style="margin:0">${last.exam.name}${last.exam.date ? html` <span class="small mute" style="font-weight:400">· ${last.exam.date}</span>` : ''}</h3>
      <div class="kn-stats">${[
        ...(last.exam.types?.length > 1 ? last.exam.types.map((n, j) => [n + ' puanı', fmt(last.result.scores[j])]) : [['Puan', fmt(last.result.score), diff]]),
        ['Net', fmt(last.result.net)],
        ['Sıra', `${last.result.rank}/${last.count}`],
        ['Sınav ort.', fmt(last.avgScore)]
      ].map(([k, v, df]) => html`<div class="kn-stat"><div class="small mute">${k}</div><b class="mono">${v}${df != null && df !== 0 ? html` <span class=${cls('small', df > 0 ? 'ok' : 'bad')}>${df > 0 ? '▲' : '▼'}${fmt(Math.abs(df))}</span>` : ''}</b></div>`)}</div>
      <div class="kn-secs">${last.exam.sections.map((s, i) => {
        const pv = prev?.exam.sections.indexOf(s);
        const d = prev && pv >= 0 ? last.result.sections[i].net - prev.result.sections[pv].net : null;
        const rs = last.result.sections[i];
        return html`<div class="kn-sec">
          <div class="kn-sec-name">${s}</div>
          <div class="kn-sec-bar"><${Bar} v=${rs.net} max=${Math.max(1, rs.d + rs.y + rs.b)}/></div>
          <div class="kn-sec-val mono"><b>${fmt(rs.net)}</b> ${d != null && d !== 0 ? html`<span class=${d > 0 ? 'ok' : 'bad'}>${d > 0 ? '▲' : '▼'}${fmt(Math.abs(d))}</span>` : ''}<span class="mute"> / ort ${fmt(last.sectionAvg[i])}</span></div>
        </div>`;
      })}</div>
      ${last.weak.length > 0 && html`<div class="card hint"><b class="row">${ic('target')} Önce bu konuları tekrar et</b><div class="chips">${last.weak.slice(0, 8).map(w => html`<span class="chip">${w.k}${w.n > 1 ? html` <b>×${w.n}</b>` : ''}</span>`)}</div>
        ${last.weak.length > 8 && html`<div class="small mute">ve ${last.weak.length - 8} konu daha</div>`}</div>`}
    </div>`}
    ${mediaUrl && html`<${SoruInceleme} history=${history} mediaUrl=${mediaUrl} onKitapcik=${onKitapcik}/>`}
    ${Object.entries(byType).map(([t, hs]) => html`<div class="card stack"><h3 style="margin:0">${TEMPLATES[t]?.label || t} · ${hs.length} deneme</h3>
      <${LineChart} pts=${hs.map(h => ({ v: h.result.score, a: h.avgScore, l: h.exam.name }))}/>
      ${hs.length > 1 && html`<div class="small mute">Turuncu çizgi senin puanın, kesikli çizgi sınav ortalaması.</div>`}
      <div class="tbl-wrap"><table><thead><tr><th>Deneme</th><th>Tarih</th>${hs[0].exam.sections.map(s => html`<th class="n">${s.slice(0, 10)}</th>`)}<th class="n">Net</th><th class="n">Puan</th><th class="n">Sıra</th></tr></thead><tbody>
        ${hs.map(h => html`<tr><td>${h.exam.name}</td><td>${h.exam.date}</td>${h.result.sections.map(s => html`<td class="n">${fmt(s.net)}</td>`)}<td class="n"><b>${fmt(h.result.net)}</b></td><td class="n"><b>${h.exam.types?.length > 1 ? h.result.scores.map((x, j) => `${h.exam.types[j]} ${fmt(x)}`).join(' · ') : fmt(h.result.score)}</b></td><td class="n">${h.result.rank}/${h.count}</td></tr>`)}</tbody></table></div></div>`)}
  </div>`;
}
function PublicKarne({ token }) {
  const [d, , err] = useLoad(() => api('/public/karne/' + token), [token]);
  return d ? html`<${Karne} data=${d} mediaUrl=${mid => `${API}/api/public/karne/${token}/media/${mid}`}/>` : html`<div class="wrap"><${Loading} err=${err}/></div>`;
}
function StudentCards({ org, arg }) {
  const [list, , err] = useLoad(() => api('/students'));
  const selIds = useMemo(() => { if (arg !== 'secili') return null; try { const a = JSON.parse(sessionStorage.getItem('ns-card-ids') || '[]'); return a.length ? new Set(a) : null; } catch { return null; } }, [arg]);
  const src = useMemo(() => { if (arg !== 'secili') return null; try { return JSON.parse(sessionStorage.getItem('ns-card-src') || 'null'); } catch { return null; } }, [arg]);
  const [g, setG] = useState(arg === 'secili' ? '__sel__' : decodeURIComponent(arg || ''));
  if (!list) return html`<div class="wrap"><${Loading} err=${err}/></div>`;
  const clsOf = s => [s.grade, s.branch].filter(Boolean).join('/');
  const nat = (a, b) => a.localeCompare(b, 'tr', { numeric: true });
  const groups = [...new Set(list.map(clsOf).filter(Boolean))].sort(nat);
  const items = list.filter(s => g === '__sel__' && selIds ? selIds.has(s.id) : !g || clsOf(s) === g);
  // Her sınıf/şube kendi sayfasından başlar; aynı sayfada farklı sınıftan öğrenci bulunmaz
  const byCls = new Map();
  for (const s of items) { const k = clsOf(s) || 'Sınıfsız'; (byCls.get(k) || byCls.set(k, []).get(k)).push(s); }
  const pages = [];
  for (const k of [...byCls.keys()].sort(nat)) {
    const arr = byCls.get(k), totalPg = Math.ceil(arr.length / 24);
    for (let i = 0; i < arr.length; i += 24) pages.push({ cls: k, total: arr.length, p: i / 24 + 1, totalPg, rows: arr.slice(i, i + 24) });
  }
  return html`<div>
    <div class="noprint top"><a href=${src?.back || '#/ogrenciler'}>${src ? '← Sonuçlar' : '← Öğrenciler'}</a>
      <select value=${g} onChange=${e => setG(e.target.value)} style="max-width:240px" aria-label="Sınıf">
        ${selIds && html`<option value="__sel__">${src?.label || 'Seçili öğrenciler'} (${selIds.size})</option>`}
        <option value="">Tüm sınıflar (${list.length})</option>
        ${groups.map(x => html`<option value=${x}>${x}</option>`)}</select>
      <span class="grow small mute">${items.length} kart · ${pages.length} sayfa · kalıcı karne QR'ları (her sınavda tekrar basmaya gerek yok)</span>
      <button class="primary" onClick=${() => print()} disabled=${!items.length}>${ic('printer')} Yazdır / PDF</button></div>
    <div class="wrap">${!items.length ? html`<${Empty} icon=${ic('users', 40)} title="Yazdırılacak öğrenci yok"/>` : pages.map(pg => html`<div class="page qr-page">
      <div class="qr-head"><b>${pg.cls}</b><span>${pg.total} öğrenci · Sayfa ${pg.p}/${pg.totalPg}</span><span class="grow"></span><span>${org?.name || 'NetSınav'}</span></div>
      <div class="qr-grid">
      ${pg.rows.map(s => { const url = karneUrl(s.token); const clsTxt = clsOf(s); return html`<div class="qr-card">
        <div class="qr-info">
          <div class="qr-org">${org?.name || 'NetSınav'}</div>
          <div class="qr-name">${s.name}</div>
          <div class="qr-meta">${clsTxt}${clsTxt && s.pin ? ' · ' : ''}${s.pin ? html`PIN <b class="mono">${s.pin}</b>` : ''}</div>
        </div>
        <${QrBox} text=${url} size=${84}/>
      </div>`; })}</div></div>`)}</div>
  </div>`;
}
function StudentPage({ id }) {
  const [d, , err] = useLoad(() => api(`/students/${id}/history`), [id]);
  if (!d) return html`<div class="wrap"><${Loading} err=${err}/></div>`;
  const weak = d.history.at(-1)?.weak || [];
  return html`<div><div class="wrap noprint row" style="padding-bottom:0"><a href="#/ogrenciler">← Öğrenciler</a> · <a href=${'#/karne/' + d.student.token} target="_blank">Herkese açık karne linki</a>
    ${weak.length > 0 && html`<span class="grow"></span><button onClick=${() => kitapcikAc(weak.map(w => w.k), d.student.name + ' — telafi kitapçığı')}>${ic('book')} Eksik konulardan kitapçık</button>`}</div><${Karne} data=${d} mediaUrl=${mid => withT('/api/media/' + mid)} onKitapcik=${k => kitapcikAc([k], `${d.student.name} — ${k}`)}/></div>`;
}

// ---------- kazanım kitapçığı (kurumun tüm soru görsellerinden) ----------
const KK = 'ns-kk';
const kkGet = () => { try { return JSON.parse(sessionStorage.getItem(KK)) || {}; } catch { return {}; } };
const kkSet = v => { try { sessionStorage.setItem(KK, JSON.stringify(v)); } catch {} };
const kNorm = s => String(s || '').trim().toLocaleLowerCase('tr');
function kitapcikAc(sec, title = '') { kkSet({ ...kkGet(), sec, title, zorluk: 'hepsi' }); go('/kazanim-kitapcik'); } // kısayoldan gelince eski filtre kalmasın
const KK_EMPTY = 'Bu kazanım için henüz soru görseli yok. Sınavın Sorular sekmesinden görsel yükleyin ve Cevap anahtarı sekmesinden kazanımları girin.';
const kkTitle = s => s.title || (s.sec?.length === 1 ? s.sec[0] : 'Konu tarama kitapçığı');
const ZORLUK = { hepsi: 'Tüm sorular', orta: 'Başarısı %70 altı olanlar', zor: 'Zor sorular (başarı %50 altı)' };
const SIRA = { kazanim: 'Kazanım sırasıyla', karisik: 'Karışık', kolay: 'Kolaydan zora', zor: 'Zordan kolaya' };
const kkCount = (k, z) => z === 'zor' ? k.zor : z === 'orta' ? k.orta : k.adet;
function KazanimKitapcik() {
  const [pool, , err] = useLoad(() => api('/kazanim/havuz'));
  const [s, setS] = useState(() => { const g = kkGet(); return { cols: 2, per: 0, max: 0, key: true, zorluk: 'hepsi', ...g, sira: g.sira || (g.shuffle ? 'karisik' : 'kazanim'), sec: g.sec || [] }; });
  const [qs, setQ] = useState('');
  if (!pool) return html`<div class="wrap"><${Loading} err=${err}/></div>`;
  const byN = new Map(pool.kazanimlar.map(k => [kNorm(k.kazanim), k]));
  const secN = new Set(s.sec.map(kNorm)), missing = s.sec.filter(k => !byN.has(kNorm(k)));
  const total = pool.kazanimlar.filter(k => secN.has(kNorm(k.kazanim))).reduce((a, k) => a + kkCount(k, s.zorluk), 0);
  const toggle = k => setS({ ...s, sec: secN.has(kNorm(k)) ? s.sec.filter(x => kNorm(x) !== kNorm(k)) : [...s.sec, k] });
  const list = pool.kazanimlar.filter(k => !qs || norm(k.kazanim).includes(norm(qs)));
  const build = () => { kkSet({ ...s, sec: s.sec.filter(k => byN.has(kNorm(k))), seed: Date.now() }); go('/kazanim-kitapcik/yazdir'); };
  return html`<div class="wrap stack" style="max-width:900px">
    <div class="row"><a href="#/sinavlar">← Sınavlar</a></div>
    <div><h1 style="margin:0">Kazanım kitapçığı</h1><p class="mute" style="margin:4px 0 0">Kurumunuzdaki tüm sınavların soru görselleri kazanımlarına göre toplanır. Konu seçin; tek tıkla deneme kitapçığı ve cevap anahtarı hazırlansın, isterseniz online sınav olarak öğrencilere verin.</p></div>
    <details class="card hint" open=${!pool.kazanimlar.length}><summary><b>Nasıl çalışır?</b></summary>
      <ol class="small" style="margin:8px 0 0;padding-left:18px;display:grid;gap:4px">
        <li>Sınavın <b>Sorular</b> sekmesinden soru görsellerini yükleyin (PDF kitapçığınız varsa “PDF'ten soru kırp” ile soruları ayırın).</li>
        <li><b>Cevap anahtarı</b> sekmesinin altındaki <b>Kazanımlar</b> bölümünden her sorunun kazanımını girin. Aynı konuyu farklı sınavlarda aynı adla yazın; LGS sınavlarında MEB listesinden seçebilirsiniz.</li>
        <li>Buradan konuları seçip kitapçığı oluşturun. Sınavlar okutuldukça her sorunun gerçek başarı oranı hesaplanır; “zor sorular” filtresi buna göre çalışır.</li>
        <li>Kitapçığı yazdırabilir ya da <b>online sınav</b> olarak verip sonuçları otomatik alabilirsiniz.</li>
      </ol>
      <p class="small mute" style="margin:8px 0 0">Kopyalanan veya paylaşılan sınavlarda tekrar eden aynı soru görseli kitapçığa bir kez girer.</p></details>
    ${pool.gorselsiz > 0 && html`<div class="card hint small row">${ic('alert')} Kazanımı girilmiş ${pool.gorselsiz} sorunun görseli yok; bu sorular kitapçığa eklenemez. Sınavların Sorular sekmesinden görsel yükleyebilirsiniz.</div>`}
    ${!pool.kazanimlar.length ? html`<${Empty} icon=${ic('book', 40)} title="Henüz görselli soru yok" text=${KK_EMPTY}><a class="btn" href="#/sinavlar">Sınavlara git</a></${Empty}>` : html`
    ${missing.length > 0 && html`<div class="card hint small"><b>${missing.join(', ')}</b> — ${KK_EMPTY}</div>`}
    <div class="card stack">
      <div class="row"><input class="grow" type="search" placeholder="Kazanım ara…" value=${qs} onInput=${e => setQ(e.target.value)} aria-label="Kazanım ara"/>
        <select value=${s.zorluk} onChange=${e => setS({ ...s, zorluk: e.target.value })} style="max-width:260px" aria-label="Zorluk">${Object.entries(ZORLUK).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select>
        <button class="link small" onClick=${() => setS({ ...s, sec: [...new Set([...s.sec, ...list.filter(k => kkCount(k, s.zorluk)).map(k => k.kazanim)])] })}>Listelenenleri seç</button>
        <button class="link small" onClick=${() => setS({ ...s, sec: [] })}>Temizle</button></div>
      <div style="max-height:50vh;overflow:auto">${list.map(k => { const c = kkCount(k, s.zorluk); return html`<label class=${cls('chk', !c && 'mute')} style="margin:6px 0"><input type="checkbox" disabled=${!c && !secN.has(kNorm(k.kazanim))} checked=${secN.has(kNorm(k.kazanim))} onChange=${() => toggle(k.kazanim)}/><span class="grow">${k.kazanim}</span>
        <span class="small mute">${c} soru${s.zorluk !== 'hepsi' ? ` / ${k.adet}` : ''}${k.sinavlar > 1 ? ' · ' + k.sinavlar + ' sınav' : ''}</span></label>`; })}
        ${!list.length && html`<p class="mute small">Aramaya uyan kazanım yok.</p>`}</div>
      <b>${s.sec.length - missing.length} kazanım · ${total} soru seçili</b>
      ${s.zorluk !== 'hepsi' && html`<p class="small mute" style="margin:0">Başarı oranı yalnızca okutulmuş sınavlar için bilinir; henüz okutulmamış sınavların soruları bu filtreye girmez.</p>`}
    </div>
    <div class="card stack">
      <div class="fields"><label>Kitapçık başlığı<input value=${s.title || ''} placeholder=${kkTitle({ sec: s.sec })} onInput=${e => setS({ ...s, title: e.target.value })}/></label>
        <label>Soru sırası<select value=${s.sira} onChange=${e => setS({ ...s, sira: e.target.value })}>${Object.entries(SIRA).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select></label>
        <label>Sütun<select value=${s.cols} onChange=${e => setS({ ...s, cols: +e.target.value })}><option value="1">Tek sütun</option><option value="2">İki sütun</option><option value="3">Üç sütun</option></select></label>
        <label>Sayfa başına soru<select value=${s.per} onChange=${e => setS({ ...s, per: +e.target.value })}><option value="0">Otomatik (sığdığı kadar)</option>${[2, 4, 6, 8, 10, 12, 16, 20].map(n => html`<option value=${n}>${n} soru</option>`)}</select></label>
        <label>En fazla soru<input type="number" min="0" placeholder="Sınırsız" value=${s.max || ''} onInput=${e => setS({ ...s, max: Math.max(0, +e.target.value | 0) })}/></label></div>
      <div class="row"><label class="chk"><input type="checkbox" checked=${s.key} onChange=${e => setS({ ...s, key: e.target.checked })}/> Sona cevap anahtarı ekle</label>
        <span class="grow"></span><button class="primary" disabled=${!total} onClick=${build}>${ic('printer')} Kitapçığı oluştur</button></div>
    </div>`}
  </div>`;
}
function KazanimPrint({ org }) {
  const s = kkGet();
  const [qs, , err] = useLoad(() => s.sec?.length ? api('/kazanim/sorular', { kazanimlar: s.sec }) : Promise.resolve([]));
  const [give, setGive] = useState(null);
  const rawItems = useMemo(() => {
    if (!qs) return [];
    const zf = s.zorluk === 'zor' ? 0.5 : s.zorluk === 'orta' ? 0.7 : null, sira = s.sira || (s.shuffle ? 'karisik' : 'kazanim');
    const rnd = seeded(s.seed || 1);
    const groups = s.sec.map(k => qs.filter(x => kNorm(x.kazanim) === kNorm(k) && (zf == null || (x.p != null && x.p < zf)))).filter(g => g.length);
    for (const g of groups) {
      if (sira === 'karisik') for (let i = g.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [g[i], g[j]] = [g[j], g[i]]; }
      if (sira === 'kolay' || sira === 'zor') g.sort((a, b) => ((b.p ?? 0.5) - (a.p ?? 0.5)) * (sira === 'kolay' ? 1 : -1));
    }
    if (s.max > 0) { const take = groups.map(() => 0); for (let n = 0, gi = 0; n < s.max && take.some((t, i) => t < groups[i].length); gi = (gi + 1) % groups.length) if (take[gi] < groups[gi].length) { take[gi]++; n++; } groups.forEach((g, i) => g.splice(take[i])); }
    return groups.flat().map((x, i) => ({ ...x, n: i + 1, secKey: kNorm(x.kazanim), secName: x.kazanim, src: withT('/api/media/' + x.media_id) }));
  }, [qs, s]);
  const maxSc = 100;
  const [gScale, setGScale] = useState(100);
  const [qScales, setQScales] = useState({});
  const setQScale = (k, v) => setQScales(prev => {
    const next = { ...prev };
    if (v == null || v === gScale) delete next[k];
    else next[k] = clampScale(v, 30, maxSc);
    return next;
  });
  const setPageScale = (pItems, delta) => setQScales(prev => {
    const next = { ...prev };
    for (const it of pItems) {
      const k = it.scaleKey ?? it.q;
      if (k == null) continue;
      if (delta == null) delete next[k];
      else {
        const v = clampScale((next[k] ?? gScale) + delta, 30, maxSc);
        if (v === gScale) delete next[k]; else next[k] = v;
      }
    }
    return next;
  });
  const { dims } = useImgDims(useMemo(() => rawItems.map(x => x.src), [rawItems]), true);
  const items = useMemo(() => rawItems.map(x => ({ ...(dims[x.src] ? { ...x, ...dims[x.src] } : x), scaleKey: x.media_id })), [rawItems, dims]);
  const { pages, metrics } = useMemo(() => paginateBooklet(items, {
    cols: s.cols || 2, per: s.per || 0, margin: 'normal', gap: 'normal', scale: gScale, qScales, secBreak: false, pageNum: true, hasNote: false
  }), [items, s.cols, s.per, gScale, qScales]);
  if (!qs) return html`<div class="wrap"><${Loading} err=${err}/></div>`;
  const zf = s.zorluk === 'zor' ? 0.5 : s.zorluk === 'orta' ? 0.7 : null;
  const create = async e => {
    e.preventDefault();
    try { const r = await api('/kazanim/sinav', { media_ids: items.map(x => x.media_id), title: give.title, online: give.online, duration: give.duration });
      toast(give.online ? 'Online sınav oluşturuldu; kodu öğrencilerle paylaşın' : 'Sınav oluşturuldu'); go(`/sinav/${r.id}/ayar`); } catch (x) { toast(x, 1); }
  };
  const bar = html`<div class="top noprint"><a href="#/kazanim-kitapcik">← Geri</a><span class="grow">Kazanım kitapçığı · ${items.length} soru <span class="small mute">· PDF için yazdırma penceresinde “PDF olarak kaydet”i seçin. Ölçek %100 olmalı.</span></span>
    <span class="bk-scale-bar" style="width:auto">
      <button type="button" class="bk-step" disabled=${gScale <= 40} onClick=${() => setGScale(clampScale(gScale - 5, 40, maxSc))} title="Tüm soruları küçült">−</button>
      <span class="small mono" style="min-width:38px;text-align:center">%${gScale}</span>
      <button type="button" class="bk-step" disabled=${gScale >= maxSc} onClick=${() => setGScale(clampScale(gScale + 5, 40, maxSc))} title="Tüm soruları büyüt">+</button>
    </span>
    ${items.length > 0 && html`<button onClick=${() => setGive({ title: kkTitle(s), online: true, duration: Math.max(10, Math.round(items.length * 1.5)) })}>${ic('monitor')} Online sınav olarak ver</button>`}
    <button class="primary" onClick=${() => print()}>${ic('printer')} Yazdır / PDF</button></div>`;
  if (!items.length) return html`<div>${bar}<div class="wrap"><${Empty} icon=${ic('book', 40)} title="Soru bulunamadı" text=${zf != null ? 'Seçilen zorlukta soru yok. Zorluk filtresini “Tüm sorular” yapmayı deneyin.' : KK_EMPTY}><a class="btn" href="#/kazanim-kitapcik">Kazanım seç</a></${Empty}></div></div>`;
  const titleText = kkTitle(s);
  const head = html`<div class="bk-head">${org?.logo && html`<img src=${org.logo} alt=""/>`}<div class="grow"><b class="bk-title">${titleText}</b><div class="small">${org?.name} · ${items.length} soru</div></div></div>`;
  const totalPages = pages.length + (s.key !== false ? 1 : 0);
  return html`<div>${bar}<div class="wrap">
    <${BookletPages} pages=${pages} metrics=${metrics} head=${head} title=${titleText} orgName=${org?.name} pageNum=${true} totalPages=${totalPages} onScale=${setQScale} onPageScale=${setPageScale}/>
    ${s.key !== false && html`<div class="bk-page bk-key-page" style=${{ '--bk-m': metrics.margin + 'mm' }}>${head}<h3 class="bk-sec">Cevap anahtarı</h3>
      <div class="bk-key-grid" style="grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:6px 10px">${items.map(it => html`<span>${it.n}. <b>${it.key === 'X' ? 'İptal' : it.key ? [it.key, ...it.alt].join('/') : '—'}</b><br/><span class="small" style="color:#666">${it.sinav} · ${it.ders} ${it.no}${it.p != null ? ` · başarı %${Math.round(it.p * 100)}` : ''}</span></span>`)}</div>
      <div class="bk-foot"><span>${org?.name || ''}</span><span>${totalPages} / ${totalPages}</span></div></div>`}
  </div>
  ${give && html`<${Modal} title="Online sınav olarak ver" onClose=${() => setGive(null)}><form class="stack" onSubmit=${create}>
    <p class="small mute" style="margin:0">Bu ${items.length} soruyla yeni bir sınav oluşturulur: cevap anahtarı, kazanımlar ve soru görselleri hazır gelir. Öğrenciler sınav koduyla çözer; sonuçlar, kazanım analizi ve karneler otomatik oluşur. İsterseniz optik formunu yazdırıp kâğıt üzerinde de uygulayabilirsiniz.</p>
    <label>Sınav adı<input value=${give.title} onInput=${e => setGive({ ...give, title: e.target.value })} required/></label>
    <label class="chk"><input type="checkbox" checked=${give.online} onChange=${e => setGive({ ...give, online: e.target.checked })}/> Online sınavı hemen aç</label>
    ${give.online && html`<label style="max-width:240px">Süre (dakika, 0 = sınırsız)<input type="number" min="0" value=${give.duration} onInput=${e => setGive({ ...give, duration: +e.target.value })}/></label>`}
    <p class="small mute" style="margin:0">Puan 100 üzerinden hesaplanır, yanlışlar doğruyu götürmez; sınav ayarlarından değiştirebilirsiniz.</p>
    <div class="row end"><button class="primary">Sınavı oluştur</button></div></form></${Modal}>`}
  </div>`;
}

// ---------- online sınav (öğrenci) ----------
function seeded(seed) { let s = seed % 2147483647 || 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
async function loadPdfjs() {
  if (!globalThis.pdfjsLib) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/pdf.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', location.href).href;
  return pdfjsLib;
}
function PdfPages({ url }) {
  const box = useRef(), [err, setErr] = useState('');
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const doc = await (await loadPdfjs()).getDocument({ url, isEvalSupported: false }).promise;
        for (let i = 1; i <= doc.numPages && !dead; i++) {
          const pg = await doc.getPage(i), vp = pg.getViewport({ scale: Math.min(2, (box.current.clientWidth || 800) / pg.getViewport({ scale: 1 }).width * devicePixelRatio) });
          const c = Object.assign(document.createElement('canvas'), { width: vp.width, height: vp.height }); c.className = 'pdfpage';
          box.current.appendChild(c); await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        }
      } catch (e) { setErr('Kitapçık açılamadı. Sayfayı yenileyin.'); }
    })();
    return () => { dead = true; };
  }, [url]);
  return html`<div ref=${box} class="pdfbox">${err && html`<div class="card bad">${err}</div>`}</div>`;
}
function OnlineExam({ code }) {
  const [info, , err] = useLoad(() => api('/public/exam/' + code), [code]);
  const sk = 'ns-online-' + code;
  const saved = (() => { try { return JSON.parse(localStorage.getItem(sk)); } catch { return null; } })();
  const [s, setS] = useState(saved || { step: 'giris', no: '', name: '', booklet: 'A', marks: {}, start: 0, away: 0, fixedBooklet: false });
  const [now, setNow] = useState(Date.now()), [result, setResult] = useState(null), [pane, setPane] = useState('kitap');
  const device = useMemo(() => { try { let d = localStorage.getItem('ns-device'); if (!d) { d = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('ns-device', d); } return d; } catch { return ''; } }, []);
  useEffect(() => { if (s.step === 'sinav') localStorage.setItem(sk, JSON.stringify(s)); }, [s]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { // sekmeden çıkma sayısı
    if (s.step !== 'sinav') return;
    const f = () => { if (document.hidden) setS(x => ({ ...x, away: (x.away || 0) + 1 })); };
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
  }, [s.step]);
  const left = info?.duration && s.start ? info.duration * 60e3 - (now - s.start) : null;
  const submit = async (auto) => {
    if (!auto && !confirm('Sınavı göndermek istiyor musunuz? Gönderdikten sonra değiştiremezsiniz.')) return;
    const T = info.sections.reduce((a, x) => a + x.count, 0);
    try {
      const r = await api(`/public/exam/${code}/submit`, { no: s.no, name: s.name, booklet: s.booklet, marks: Array.from({ length: T }, (_, i) => s.marks[i] || ' ').join(''), flags: `sekme:${s.away || 0}` });
      localStorage.removeItem(sk); setResult(r); setS({ ...s, step: 'bitti' });
    } catch (e) { toast(e, 1); }
  };
  useEffect(() => { if (left != null && left <= 0 && s.step === 'sinav') submit(true); }, [left != null && left <= 0]);
  if (!info) return html`<div class="wrap narrow"><${Loading} err=${err}/><p><a href="#/">← Ana sayfa</a></p></div>`;
  if (s.step === 'giris') return html`<div class="wrap narrow"><form class="card stack" onSubmit=${async e => {
      e.preventDefault();
      try { const r = await api(`/public/exam/${code}/start`, { no: s.no, name: s.name, device }); setS({ ...s, name: r.name, step: 'sinav', start: r.start, booklet: r.booklet || s.booklet, fixedBooklet: !!r.booklet }); } catch (x) { toast(x, 1); }
    }}>
    <div class="mute small">${info.org}</div><h2 style="margin:0">${info.name}</h2>
    <div class="small mute">${info.sections.map(x => `${x.name} (${x.count})`).join(' · ')}${info.duration ? ` · ${info.duration} dakika` : ''}</div>
    <label>Öğrenci numaran<input class="mono" inputmode="numeric" required value=${s.no} onInput=${e => setS({ ...s, no: e.target.value.trim() })}/></label>
    ${info.guests && html`<label>Adın soyadın (kayıtlı değilsen)<input value=${s.name} onInput=${e => setS({ ...s, name: e.target.value })}/></label>`}
    ${info.booklets > 1 && info.bookletAssign !== 'alt' && html`<label>Kitapçık türün<select value=${s.booklet} onChange=${e => setS({ ...s, booklet: e.target.value })}><option>A</option><option>B</option></select></label>`}
    <p class="small mute" style="margin:0">Sınav sırasında başka sekmeye geçmen öğretmenine bildirilir.</p>
    <button class="primary">Sınava başla</button></form></div>`;
  if (s.step === 'bitti') return html`<div class="wrap narrow"><div class="card stack"><h2 class="row" style="color:var(--ok)">${ic('ok', 28)} Cevapların gönderildi</h2>
    ${result?.result ? html`<div><table><thead><tr><th>Ders</th><th class="n">D</th><th class="n">Y</th><th class="n">Net</th></tr></thead><tbody>
      ${result.result.sections.map(x => html`<tr><td>${x.name}</td><td class="n">${x.d}</td><td class="n">${x.y}</td><td class="n"><b>${fmt(x.net)}</b></td></tr>`)}</tbody></table>
      <p>Toplam net <b>${fmt(result.result.net)}</b>${result.result.score != null ? html` · Puan <b>${fmt(result.result.score)}</b>` : html`<br/><span class="small mute">Puanın tüm katılımcıların sonuçlarına göre hesaplanacak.</span>`}</p></div>` : html`<p class="mute">Sonuçlar öğretmenin tarafından açıklanacak.</p>`}
    ${result?.token && html`<a class="btn" href=${'#/karne/' + result.token}>Karneme git</a>`}</div></div>`;
  const opts = OPTS.slice(0, info.options);
  const img = new Map(info.media.filter(m => m.q >= 0).map(m => [m.q, m])), pdf = info.media.find(m => m.q === -1);
  const answered = Object.values(s.marks).filter(x => x && x !== ' ').length, T = info.sections.reduce((a, x) => a + x.count, 0);
  const mediaUrl = m => `${API}/api/public/exam/${code}/media/${m.id}`;
  let qi = 0;
  const sheet = html`<div>${info.sections.map(sec => {
    const st = qi; qi += sec.count;
    let order = Array.from({ length: sec.count }, (_, k) => k);
    if (info.shuffle && img.size) { const r = seeded(+String(s.no).replace(/\D/g, '') * 31 + st + 1); order = order.map(k => [r(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]); }
    return html`<div class="card" style="margin-bottom:14px"><h3>${sec.name}</h3>
      ${order.map((k, pos) => { const i = st + k, m = img.get(i); return html`<div class=${cls('qrow', m && 'withimg')}>${m && html`<img class="qimg" src=${mediaUrl(m)} alt=${`${pos + 1}. soru`} loading="lazy"/>`}
        <div class="row" style="gap:10px"><span class="qn">${info.shuffle && img.size ? pos + 1 : k + 1}</span>
        ${[...opts].map(o => html`<button type="button" class=${cls('opt', s.marks[i] === o && 'on')} aria-label=${`${k + 1}. soru ${o}`} onClick=${() => setS({ ...s, marks: { ...s.marks, [i]: s.marks[i] === o ? ' ' : o } })}>${o}</button>`)}</div></div>`; })}</div>`; })}
    <button class="accent" style="width:100%;justify-content:center" onClick=${() => submit(false)}>Sınavı gönder</button></div>`;
  return html`<div>
    <div class="timer"><b class="grow">${s.name || s.no}${s.booklet && info.booklets > 1 ? ` · ${s.booklet} kitapçığı` : ''}</b><span class="mute">${answered}/${T}</span>
      ${left != null && html`<b class=${cls('mono', left < 5 * 60e3 && 'bad')}>${String(Math.max(0, Math.floor(left / 60e3))).padStart(2, '0')}:${String(Math.max(0, Math.floor(left / 1e3) % 60)).padStart(2, '0')}</b>`}
      <button class="accent" onClick=${() => submit(false)}>Gönder</button></div>
    ${pdf ? html`<div class="wrap"><div class="seg mob-only" style="margin-bottom:10px">${[['kitap', 'Kitapçık'], ['cevap', 'Cevaplar']].map(([k, t]) => html`<button class=${pane === k ? 'on' : ''} onClick=${() => setPane(k)}>${t}</button>`)}</div>
      <div class="split"><div class=${cls('split-l', pane !== 'kitap' && 'mob-hide')}><${PdfPages} url=${mediaUrl(pdf)}/></div><div class=${cls('split-r', pane !== 'cevap' && 'mob-hide')}>${sheet}</div></div></div>`
      : html`<div class="wrap narrow">${sheet}</div>`}
  </div>`;
}

// ---------- ayarlar ----------
function Plans({ current, onPick, label, sel }) {
  return html`<div class="plans">${Object.entries(PLANS).map(([k, p]) => html`<div class=${cls('card plan', k === 'okul' && 'pop', current === k && 'cur')}>
    ${k === 'okul' && html`<span class="badge acc">Kurumlar için</span>`}
    <h3 style="margin:0">${p.name}</h3>
    <div class="price"><b>${p.price} TL</b>${p.period && html`<span class="mute"> / ${p.period}</span>`}</div>
    <ul>${p.items.map(x => html`<li>${ic('check', 15)} ${x}</li>`)}</ul>
    ${sel === k ? html`<span class="badge acc">Seçildi</span>` : current === k && !sel ? html`<span class="badge ok">Mevcut paketiniz</span>` : onPick && (k !== 'free' || !current) && html`<button class=${k === 'okul' ? 'accent' : 'primary'} onClick=${() => onPick(k)}>${label || (p.price ? 'Satın al' : 'Ücretsiz başla')}</button>`}
  </div>`)}</div>`;
}
const tl = n => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' TL';
const copyText = t => navigator.clipboard?.writeText(t).then(() => toast('Kopyalandı'), () => toast('Kopyalanamadı, elle seçin', 1));
const payLine = (k, v, c) => html`<div class="pay-line"><span class="mute">${k}</span><b>${v}</b>${c && html`<button class="link" onClick=${() => copyText(c)}>Kopyala</button>`}</div>`;
// Lisans satın alma: havale/EFT, sipariş kodu açıklamaya yazılır; kurum öderse gider pusulası (GVK md. 18, %17 stopaj)
function PlanCard({ me, reloadMe }) {
  const pl = me.plan || { key: 'free' }, admin = me.user.role === 'admin';
  const [d, setD] = useState(null), [f, setF] = useState({ plan: 'ogretmen', seats: 1, payer: 'kisi', payerName: '' }), [ok, setOk] = useState([false, false]), [busy, setBusy] = useState(false);
  useEffect(() => { if (admin) api('/pay').then(setD, x => toast(x, 1)); }, []);
  const act = async (path, body, msg) => { setBusy(true); try { setD(await api(path, body)); if (msg) toast(msg); reloadMe?.(); } catch (x) { toast(x, 1); } setBusy(false); };
  const o = d?.order, s = d?.seller, due = o && (o.payer === 'kurum' ? o.net : o.amount), pct = Math.round((d?.stopaj || 0.17) * 100);
  const desc = o && `${o.name} bedeli (NetSınav bilgisayar programı kullanım lisansı, GVK md. 18), sipariş ${o.ref}`;
  return html`<div class="card stack" id="lisans"><h3 style="margin:0">Lisans</h3>
    <div class="row"><b>${PLANS[pl.key].name}</b>${pl.until && html`<span class="mute small">· ${new Date(pl.until).toLocaleDateString('tr-TR')} tarihine kadar${pl.pending ? ' (ödeme onayı bekleniyor)' : ''}${pl.key === 'okul' ? ` · ${pl.seats} şube` : ''}</span>`}
      ${pl.limit ? html`<span class="small">· bu ay ${pl.used}/${pl.limit} okuma</span>` : html`<span class="small ok">· sınırsız okuma</span>`}</div>
    ${!admin ? html`<p class="small mute" style="margin:0">Lisansı kurum yöneticisi satın alabilir.</p>`
    : !d ? html`<p class="small mute" style="margin:0">Yükleniyor…</p>`
    : !d.open && !o ? html`<p class="small" style="margin:0">Online satış yakında açılıyor. Lisans için: ${d.contact}</p>`
    : o ? html`<div class="stack">
        <div class="row"><b class="grow">${o.name}</b><span class=${cls('badge', o.status === 'bildirildi' && 'acc')}>${o.status === 'bildirildi' ? 'Onay bekliyor' : 'Ödeme bekleniyor'}</span></div>
        ${o.status === 'bekliyor' ? html`<ol class="small" style="margin:0;padding-left:20px"><li>Aşağıdaki hesaba <b>${tl(due)}</b> gönderin.</li><li>Havale açıklamasına yalnızca <b>${o.ref}</b> yazın. Bu kod ödemenin size ait olduğunu gösterir.</li><li>Ödemeyi gönderince <b>Ödemeyi yaptım</b> düğmesine basın.</li></ol>`
          : html`<div class="card hint small">${new Date(o.notified).toLocaleDateString('tr-TR')} tarihinde ödeme bildirdiniz. Ödeme hesabımıza geçince lisansınız açılır; genellikle aynı gün içinde.</div>`}
        <div class="pay-box">${payLine('Alıcı', s.name, s.name)}${payLine('IBAN', s.iban, s.iban.replace(/\s/g, ''))}${payLine('Gönderilecek tutar', tl(due))}${payLine('Açıklama', o.ref, o.ref)}</div>
        ${o.payer === 'kurum' && html`<div class="stack"><b>Okul / kurum ödemesi için</b>
          <p class="small" style="margin:0">Satıcı fatura düzenlemez. Bu satış, kendi yazdığımız bilgisayar programının kullanım lisansıdır (Gelir Vergisi Kanunu md. 18). Kurumlara indirimli fiyat: <b>${tl(o.net)}</b>. Ödeme <b>gider pusulası</b> ile yapılır; gider pusulası <b>${tl(o.gross)}</b> olarak düzenlenir: ${tl(o.net)} hesabımıza yatırılır, ${tl(o.stopaj)} gelir vergisi stopajını kurum muhtasar beyannamesiyle vergi dairesine öder.</p>
          <div class="card small" style="border:1.5px solid var(--bad);color:var(--bad);background:transparent"><b>Önemli:</b> Gider pusulasının imzalı örneği ödemeden sonra <b>${d.docDays} gün içinde</b> sisteme yüklenmeli ya da bizimle iletişime geçilmelidir${d.contact ? ` (${d.contact})` : ''}. Belge yüklenmezse lisans askıya alınır.</div>
          <div class="pay-box">${payLine('Satıcı adı soyadı', s.name)}${payLine('T.C. kimlik no', s.tckn || 'Satıcıdan isteyin: ' + d.contact)}${payLine('Adres', s.address || 'Satıcıdan isteyin: ' + d.contact)}${payLine('Gider pusulası brüt tutarı', tl(o.gross))}${payLine(`Stopaj (%${pct})`, tl(o.stopaj))}${payLine('Gider pusulası açıklaması', desc)}</div>
          <div><button onClick=${() => copyText(`Gider pusulası bilgileri\nSatıcı: ${s.name}\nT.C. kimlik no: ${s.tckn || '-'}\nAdres: ${s.address || '-'}\nIBAN: ${s.iban}\nBrüt tutar: ${tl(o.gross)}\nStopaj (%${pct}): ${tl(o.stopaj)}\nÖdenecek net tutar: ${tl(o.net)}\nAçıklama: ${desc}`)}>Tüm bilgileri kopyala (muhasebeye göndermek için)</button></div></div>`}
        ${o.status === 'bekliyor' && html`<div class="row"><button class="primary" disabled=${busy} onClick=${() => confirm(`${tl(due)} tutarındaki ödemeyi ${o.ref} açıklamasıyla gönderdiniz mi?`) && act('/pay/notify', { ref: o.ref }, 'Ödeme bildiriminiz alındı.')}>Ödemeyi yaptım</button>
          <button class="link" disabled=${busy} onClick=${() => confirm('Sipariş iptal edilsin mi?') && act('/pay/cancel', { ref: o.ref })}>Siparişi iptal et</button></div>`}
      </div>`
    : html`<div class="stack">
        <${Plans} current=${pl.key} sel=${f.plan} label="Bunu seç" onPick=${k => k !== 'free' && setF({ ...f, plan: k, seats: 1, payer: k === 'ogretmen' ? 'kisi' : f.payer })}/>
        <div class="fields">
          ${f.plan === 'okul' && html`<label>Şube sayısı (merkez dahil)<input type="number" min="1" max="200" value=${f.seats} onInput=${e => setF({ ...f, seats: Math.max(1, +e.target.value | 0) })}/></label>
          <label>Kim ödeyecek?<select value=${f.payer} onChange=${e => setF({ ...f, payer: e.target.value })}><option value="kisi">Ben ödeyeceğim</option><option value="kurum">Okul / kurum (indirimli)</option></select></label>`}
          <label>${f.plan === 'okul' && f.payer === 'kurum' ? 'Ödemeyi yapacak kurumun adı' : 'Havaleyi gönderecek kişinin adı soyadı'}<input value=${f.payerName} onInput=${e => setF({ ...f, payerName: e.target.value })}/></label>
        </div>
        <div class="card hint"><b>${PLANS[f.plan].name} · toplam: ${tl((f.plan === 'ogretmen' ? d.bireysel : f.payer === 'kurum' ? d.kurumPrice : d.price) * f.seats)} / yıl</b>${f.plan === 'okul' && f.payer === 'kurum' ? html` <span class="small">(kurumlara indirimli; ${f.seats > 1 ? `${f.seats} şube` : 'hesabımıza yatırılır'})</span><div class="small" style="margin-top:6px">Ayrıca kurum, ${tl(Math.round((d.kurumPrice / (1 - d.stopaj) - d.kurumPrice) * f.seats * 100) / 100)} gelir vergisi stopajını vergi dairesine öder; gider pusulası tutarı ${tl(Math.round(d.kurumPrice * f.seats / (1 - d.stopaj) * 100) / 100)} olur.</div>` : html` <span class="small mute">(tüm vergiler dahil)</span>`}</div>
        ${f.plan === 'okul' && f.payer === 'kurum' && html`<div class="card small" style="border:1.5px solid var(--bad);color:var(--bad);background:transparent"><b>Önemli:</b> Gider pusulasının imzalı örneği ödemeden sonra <b>${d.docDays} gün içinde</b> sisteme yüklenmeli ya da bizimle iletişime geçilmelidir${d.contact ? ` (${d.contact})` : ''}. Belge yüklenmezse lisans askıya alınır.</div>`}
        <label class="chk" style="align-items:flex-start"><input type="checkbox" checked=${ok[0]} onChange=${e => setOk([e.target.checked, ok[1]])}/><span class="small"><a href="#/onbilgi" target="_blank">Ön bilgilendirme formu ve lisans koşullarını</a> ve <a href="#/sozlesme" target="_blank">Veri İşleme Sözleşmesi</a>'ni okudum, kabul ediyorum.</span></label>
        <label class="chk" style="align-items:flex-start"><input type="checkbox" checked=${ok[1]} onChange=${e => setOk([ok[0], e.target.checked])}/><span class="small">Lisansın ödemem onaylanınca hemen açılmasını istiyorum. Hemen kullanıma açılan dijital içerikte cayma hakkım olmadığını biliyorum.</span></label>
        <div class="row"><button class="primary" disabled=${busy} onClick=${() => ok[0] && ok[1] ? act('/pay/order', { ...f, payer: f.plan === 'ogretmen' ? 'kisi' : f.payer, consent: d.terms }) : toast('Devam etmek için iki onay kutusunu da işaretleyin.', 1)}>Ödeme bilgilerini göster</button><span class="small mute">Kartla ödeme şu an yok.</span></div>
      </div>`}
    ${(d?.docs || []).map(x => html`<div class="card hint stack"><div class="row"><b class="grow">Gider pusulası bekleniyor</b><span class="badge acc">${x.ref}</span></div>
      <p class="small" style="margin:0">Kurumunuzun bu sipariş için düzenlediği gider pusulasının imzalı örneğini yükleyin (PDF ya da fotoğraf, en fazla 5 MB). ${x.docDue ? html`<b>Son gün: ${new Date(x.docDue).toLocaleDateString('tr-TR')}.</b>` : `Ödeme onaylandıktan sonra ${d.docDays} gün süreniz olur.`} </p><div class="card small" style="border:1.5px solid var(--bad);color:var(--bad);background:transparent"><b>Önemli:</b> Gider pusulasının imzalı örneği ödemeden sonra <b>${d.docDays} gün içinde</b> sisteme yüklenmeli ya da bizimle iletişime geçilmelidir${d.contact ? ` (${d.contact})` : ''}. Belge yüklenmezse lisans askıya alınır.</div>
      <label class="btn primary" style="align-self:flex-start">${ic('file')} Gider pusulasını yükle<input type="file" accept="application/pdf,image/jpeg,image/png" hidden disabled=${busy} onChange=${e => {
        const file = e.target.files[0]; e.target.value = '';
        if (!file) return;
        if (file.size > 5e6) return toast('Dosya 5 MB’tan büyük. Daha küçük bir fotoğraf ya da PDF seçin.', 1);
        const rd = new FileReader();
        rd.onload = () => act('/pay/doc', { ref: x.ref, name: file.name, type: file.type, data: String(rd.result).split(',')[1] }, 'Gider pusulası yüklendi. Teşekkürler.');
        rd.readAsDataURL(file);
      }}/></label></div>`)}
    ${d?.history?.length > 0 && html`<div class="small mute">Ödeme geçmişi: ${d.history.map(h => `${new Date(h.done).toLocaleDateString('tr-TR')} · ${h.name} · ${tl(h.amount)} · ${h.ref}`).join(' | ')}</div>`}
  </div>`;
}
function PayAdmin({ d, reload }) {
  const [st, setSt] = useState(d.settings);
  const OST = { bekliyor: ['Ödeme bekleniyor', ''], bildirildi: ['Ödeme bildirildi', 'acc'], onaylandi: ['Onaylandı', 'ok'], reddedildi: ['Reddedildi', ''], geri_alindi: ['Lisans geri alındı', ''], askida: ['Askıda (gider pusulası)', ''] };
  const late = o => o.payer === 'kurum' && o.status === 'onaylandi' && !o.docAt && o.docDue && o.docDue < Date.now();
  const open = d.orders.filter(o => o.status === 'bekliyor' || o.status === 'bildirildi' || o.status === 'askida' || late(o)), past = d.orders.filter(o => !open.includes(o));
  const ord = async (ref, action) => {
    if (!confirm(action === 'approve' ? `${ref}: ödeme hesaba geçti mi? Lisans 1 yıl uzatılacak.` : `${ref}: ödeme reddedilsin mi? Geçici lisans kapanır.`)) return;
    try { await api('/admin/order', { ref, action }); toast(action === 'approve' ? 'Onaylandı, lisans eklendi' : 'Reddedildi'); reload(); } catch (x) { toast(x, 1); }
  };
  const row = o => html`<tr><td class="small">${new Date(o.notified || o.created).toLocaleString('tr-TR')}</td><td>${o.org}</td><td>${o.name}</td><td class="mono">${o.ref}</td>
    <td class="n">${o.net} TL${o.payer === 'kurum' ? ` (gider pusulası ${o.gross})` : ''}</td><td class="small">${o.payerName}</td><td><span class=${cls('badge', OST[o.status][1])}>${OST[o.status][0]}</span></td>
    <td>${o.payer === 'kurum' && o.status !== 'reddedildi' && (o.docAt ? html`<button class="link" onClick=${() => openDoc(o.ref)}>Gider pusulası</button>` : html`<span class=${cls('small', !late(o) && 'mute')} style=${late(o) ? 'color:var(--bad);font-weight:600' : ''}>Gider pusulası yok${o.docDue ? ` · son gün ${new Date(o.docDue).toLocaleDateString('tr-TR')}` : ''}</span>`)}
      ${(o.status === 'bekliyor' || o.status === 'bildirildi') && html` <button class="small-btn accent" onClick=${() => ord(o.ref, 'approve')}>Para geldi, onayla</button> <button class="link danger" onClick=${() => ord(o.ref, 'reject')}>Reddet</button>`}
      ${late(o) && html` <button class="link danger" onClick=${() => susp(o.ref, 'on')}>Lisansı askıya al</button>`}
      ${o.status === 'askida' && html` <button class="link" onClick=${() => susp(o.ref, 'lift')}>Askıyı kaldır (iletişime geçti)</button>`}</td></tr>`;
  const openDoc = async ref => { try { const j = await api('/admin/doc', { ref }); open(URL.createObjectURL(new Blob([Uint8Array.from(atob(j.data), c => c.charCodeAt(0))], { type: j.type })), '_blank'); } catch (x) { toast(x, 1); } };
  const susp = async (ref, action) => { if (!confirm(action === 'on' ? `${ref}: gider pusulası süresinde yüklenmedi. Lisans askıya alınsın mı? Kurum belgeyi yükleyince askı kendiliğinden kalkar.` : `${ref}: askı kaldırılsın mı?`)) return; try { await api('/admin/suspend', { ref, action }); toast(action === 'on' ? 'Askıya alındı' : 'Askı kaldırıldı'); reload(); } catch (x) { toast(x, 1); } };
  const F = [['seller', 'Satıcı adı soyadı (sözleşmelerde)'], ['email', 'E-posta'], ['contact', 'Telefon'], ['address', 'Açık adres'], ['iban', 'IBAN'], ['iban_name', 'Hesap sahibinin adı soyadı'], ['tckn', 'T.C. kimlik no (gider pusulası için)']];
  return html`<div class="card stack"><h3 style="margin:0">Ödemeler</h3><p class="small mute" style="margin:0">Bankada açıklama kodunu ve tutarı kontrol edip onaylayın; kurumun lisansı 1 yıl uzar. ${!st.iban && html`<b>IBAN girilmeden satış ekranı açılmaz.</b>`}</p>
    <div class="tbl-wrap"><table><thead><tr><th>Tarih</th><th>Kurum</th><th>Paket</th><th>Kod</th><th class="n">Hesaba</th><th>Ödeyen</th><th>Durum</th><th></th></tr></thead>
      <tbody>${open.length ? open.map(row) : html`<tr><td colspan="8" class="mute">Bekleyen ödeme yok.</td></tr>`}</tbody></table></div>
    ${past.length > 0 && html`<details><summary class="small">Geçmiş (${past.length})</summary><div class="tbl-wrap"><table><tbody>${past.map(row)}</tbody></table></div></details>`}
    <details open=${!st.iban}><summary class="small">Satıcı ve ödeme bilgileri</summary><form class="stack" style="margin-top:8px" onSubmit=${async e => { e.preventDefault(); try { await api('/admin/settings', st); toast('Kaydedildi'); reload(); } catch (x) { toast(x, 1); } }}>
      <div class="fields">${F.map(([k, t]) => html`<label>${t}<input value=${st[k] || ''} onInput=${e => setSt({ ...st, [k]: e.target.value })}/></label>`)}
        <label>Kurum ödemesinde gider pusulası yükleme süresi<select value=${st.doc_days || '40'} onChange=${e => setSt({ ...st, doc_days: e.target.value })}><option value="30">30 gün</option><option value="40">40 gün</option><option value="60">60 gün</option></select></label>
        <label>"Ödemeyi yaptım" sonrası geçici açılış<select value=${st.prov_days || '0'} onChange=${e => setSt({ ...st, prov_days: e.target.value })}>${['0', '1', '2', '3'].map(n => html`<option value=${n}>${n === '0' ? 'yok' : n + ' gün'}</option>`)}</select></label></div>
      <div class="row end"><button class="primary">Kaydet</button></div></form></details>
  </div>`;
}
function Yonetim() {
  const [d, reload, err] = useLoad(() => api('/admin/overview'));
  const [qs, setQs] = useState(''), [edit, setEdit] = useState(null);
  if (!d) return html`<div class="wrap"><${Loading} err=${err}/></div>`;
  const day = t => t ? new Date(t).toLocaleDateString('tr-TR') : '—';
  const orgs = d.orgs.filter(o => !qs || norm(o.name + o.owner + o.city).includes(norm(qs)));
  const setPlan = async e => { e.preventDefault(); try { const r = await api('/admin/plan', edit); toast(`${edit.name}: ${PLANS[edit.plan].name}${r.until ? ' · ' + day(r.until) + ' tarihine kadar' : ''}`); setEdit(null); reload(); } catch (x) { toast(x, 1); } };
  return html`<div class="wrap stack"><div class="row"><h1 class="grow" style="margin:0">Site yönetimi</h1><span class="badge ${d.prices ? 'ok' : ''}">${d.prices ? 'Satış açık' : 'Fiyatlar gizli · sınır yok'}</span></div>
    <div class="grid">${[['Kurum', d.totals.orgs], ['Son 7 günde yeni', d.totals.newWeek], ['Öğrenci', d.totals.students], ['Okunan form (toplam)', d.totals.answers], ['Bu ay kamera okuması', d.totals.scansMonth]]
      .map(([k, v]) => html`<div class="card stat"><b>${v}</b><span>${k}</span></div>`)}</div>
    <${PayAdmin} d=${d} reload=${reload}/>
    ${d.requests.length > 0 && html`<div class="card stack"><h3 style="margin:0">Bekleyen paket talepleri (${d.requests.length})</h3><div class="tbl-wrap"><table><thead><tr><th>Tarih</th><th>Kurum</th><th>E-posta</th><th>Paket</th><th class="n">Şube</th><th>Not</th><th></th></tr></thead><tbody>
      ${d.requests.map(r => html`<tr><td class="small">${r.created}</td><td>${r.org}</td><td>${r.email}</td><td>${PLANS[r.plan]?.name}</td><td class="n">${r.seats}</td><td class="small" style="white-space:normal">${r.note}</td>
        <td><button class="small-btn accent" onClick=${() => setEdit({ org_id: r.org_id, name: r.org, plan: r.plan, months: 12, seats: r.seats })}>Ödeme alındı · aç</button>
          <button class="link" onClick=${async () => { await api(`/admin/requests/${r.id}/done`, {}); reload(); }}>Kapat</button></td></tr>`)}</tbody></table></div></div>`}
    <div class="row"><h2 class="grow" style="margin:0">Kurumlar</h2><input placeholder="Ara: kurum, e-posta, il" value=${qs} onInput=${e => setQs(e.target.value)} style="max-width:280px"/></div>
    <div class="tbl-wrap"><table><thead><tr><th>Kurum</th><th>Yönetici</th><th>Kayıt</th><th>Son giriş</th><th class="n">Öğretmen</th><th class="n">Öğrenci</th><th class="n">Sınav</th><th class="n">Bu ay okuma</th><th>Paket</th><th></th></tr></thead><tbody>
      ${orgs.map(o => html`<tr><td><b>${o.name}</b><div class="small mute">${[o.city, o.district].filter(Boolean).join(' / ')}${o.branches ? ` · ${o.branches} şube` : ''}</div></td><td class="small">${o.owner}</td>
        <td class="small">${(o.created || '').slice(0, 10)}</td><td class="small">${day(o.last_login > 0 ? o.last_login : 0)}</td><td class="n">${o.users}</td><td class="n">${o.students}</td><td class="n">${o.exams}</td><td class="n">${o.scans}</td>
        <td><span class=${cls('badge', o.active !== 'free' && 'ok')}>${PLANS[o.active].name}</span>${o.active !== 'free' && html`<div class="small mute">${day(o.plan_until)}${o.active === 'okul' ? ` · ${o.seats} şube` : ''}</div>`}</td>
        <td><button class="link" onClick=${() => setEdit({ org_id: o.id, name: o.name, plan: o.active === 'free' ? 'okul' : o.active, months: 12, seats: o.seats || 1 })}>Paket</button></td></tr>`)}</tbody></table></div>
    ${edit && html`<${Modal} title=${`Paket: ${edit.name}`} onClose=${() => setEdit(null)}><form class="stack" onSubmit=${setPlan}>
      <label>Paket<select value=${edit.plan} onChange=${e => setEdit({ ...edit, plan: e.target.value })}>${Object.entries(PLANS).map(([k, p]) => html`<option value=${k}>${p.name}${p.price ? ` (${p.price} TL)` : ''}</option>`)}</select></label>
      ${edit.plan !== 'free' && html`<div class="fields"><label>Süre (ay) — mevcut süreye eklenir<input type="number" min="1" max="60" value=${edit.months} onInput=${e => setEdit({ ...edit, months: +e.target.value })}/></label>
        ${edit.plan === 'okul' && html`<label>Şube sayısı (merkez dahil)<input type="number" min="1" value=${edit.seats} onInput=${e => setEdit({ ...edit, seats: +e.target.value })}/></label>`}</div>`}
      <div class="row end"><button class="primary">Kaydet</button></div></form></${Modal}>`}
  </div>`;
}
async function switchBranch(id) { try { await api('/branches/switch', { id }); location.hash = '#/panel'; location.reload(); } catch (e) { toast(e, 1); } }
function Branches({ me }) {
  const [list, reload] = useLoad(() => api('/branches'));
  const [f, setF] = useState({ name: '', city: '', district: '' });
  const add = async e => { e.preventDefault(); try { await api('/branches', f); toast('Şube açıldı'); setF({ name: '', city: '', district: '' }); reload(); } catch (x) { toast(x, 1); } };
  return html`<div class="card stack"><h3 style="margin:0">Şubeler</h3>
    <p class="small mute" style="margin:0">Dershane zinciri ya da birden fazla okul için: her şubenin öğrencileri, öğretmenleri ve sınavları ayrıdır. Merkezden şubeler arasında geçebilir, bir sınavı “Şubelere dağıt” ile hepsine gönderip sonuçları karşılaştırabilirsiniz.</p>
    ${list && html`<div class="tbl-wrap"><table><thead><tr><th>Şube</th><th>İl / İlçe</th><th class="n">Öğrenci</th><th class="n">Sınav</th><th></th></tr></thead><tbody>
      ${list.map(b => html`<tr><td><b>${b.name}</b>${!b.parent ? html` <span class="badge">merkez</span>` : ''}</td><td>${[b.city, b.district].filter(Boolean).join(' / ')}</td><td class="n">${b.students}</td><td class="n">${b.exams}</td>
        <td>${b.id !== me.org.id && html`<button class="link" onClick=${() => switchBranch(b.id)}>Geç</button>`}</td></tr>`)}</tbody></table></div>`}
    <form class="fields" onSubmit=${add} style="align-items:end"><label>Yeni şube adı<input required value=${f.name} onInput=${e => setF({ ...f, name: e.target.value })} placeholder="Kadıköy Şubesi"/></label>
      <label>İl<input value=${f.city} onInput=${e => setF({ ...f, city: e.target.value })}/></label><label>İlçe<input value=${f.district} onInput=${e => setF({ ...f, district: e.target.value })}/></label>
      <button class="primary">${ic('plus', 16)} Şube aç</button></form>
  </div>`;
}
const AUDIT_TR = { 'hesap-acildi': 'Kurum hesabı açıldı (KVKK onayıyla)', 'giris': 'Giriş yaptı', 'giris-basarisiz': 'Hatalı şifre denemesi', 'karne-goruntulendi': 'Karne görüntülendi (veli/öğrenci linki)', 'sonuc-sorgulandi': 'Sonuç sorgulandı (PIN ile)' };
function auditText(a) {
  if (AUDIT_TR[a.action]) return AUDIT_TR[a.action];
  const [m, path] = a.action.split(' '), what = (path || '').replace('/api/', '').replace(/\/:\w+/g, '').replace(/\//g, ' › ');
  return ({ GET: 'Görüntüledi', POST: 'Ekledi/işlem yaptı', PUT: 'Değiştirdi', DELETE: 'Sildi' }[m] || m) + ': ' + what;
}
function ScanSummary() {
  const [list,reload,err] = useLoad(() => api('/scan-summary'));
  const channels = {pdf:'PDF',camera:'Kamera',photo:'Fotoğraf'};
  return html`<details class="card stack">
    <summary><b>Optik okuma özeti</b></summary>
    <div class="row"><span class="grow small">Tarih, sınav ve kaynağa göre son 200 özet · Aynı kâğıt tekrar okutulursa yeni deneme sayılır. Bir formda birden fazla sorun olabilir.</span><button onClick=${reload}>Yenile</button></div>
    ${err || !list ? html`<${Loading} err=${err}/>` : !list.length ? 'Henüz okuma özeti yok.' : html`
      <div class="tbl-wrap" style="max-height:450px"><table>
        <thead><tr><th>Tarih / Sınav</th><th>Kaynak</th><th>Deneme</th><th>İnceleme</th><th>Kaydedilen</th><th>Değişen cevap</th></tr></thead>
        <tbody>${list.map(x => html`<tr>
          <td style="white-space:normal;min-width:190px"><details><summary>${x.day.split('-').reverse().join('.')} · ${x.name}</summary>
            <div class="small">Okunamayan form ${x.unreadable} · Tekrar ${x.duplicates} · Başka sınav ${x.wrongExam}<br/>
            Öğrenci kontrolü ${x.identityIssues} · Numara değişimi/seçimi ${x.identityEdits}<br/>
            Kitapçık kontrolü ${x.bookletIssues} · Değişim/seçim ${x.bookletEdits}<br/>
            Şüpheli cevap ${x.suspicious} · Kontrol edilen ${x.confirmed} · Elle girilen ${x.entered}<br/>
            Çıkarılan ${x.removed} · Sunucunun reddettiği ${x.rejected} · Kaydedilmeyen toplam ${x.forms-x.saved}</div>
          </details></td>
          <td>${channels[x.channel]}</td><td>${x.forms}</td><td>${x.issues}</td><td>${x.saved}</td><td>${x.changed}</td>
        </tr>`)}</tbody>
      </table></div>`}
    <div class="small mute">Ayrıntılar için sınava dokunun. Değişen cevap sayısı ilk okumayla son seçim arasındaki farktır. Boş veya okunamayan forma elle girilenler ayrı sayılır. Yalnızca sunucuya ulaşan denemeler görünür.</div>
  </details>`;
}
function AuditLog() {
  const [list] = useLoad(() => api('/audit'));
  return html`<details class="card"><summary><b>Erişim kaydı</b> <span class="mute small">— kim, ne zaman, ne yaptı (son 500 işlem, 1 yıl saklanır)</span></summary>
    ${!list ? html`<${Loading}/>` : html`<div class="tbl-wrap" style="margin-top:10px;max-height:420px"><table><thead><tr><th>Zaman</th><th>Kişi</th><th>İşlem</th><th>Ayrıntı</th><th>IP</th></tr></thead><tbody>
      ${list.map(a => html`<tr class=${a.action === 'giris-basarisiz' ? 'warn' : ''}><td class="small">${new Date(a.at).toLocaleString('tr-TR')}</td><td>${a.user || '—'}</td><td>${auditText(a)}</td><td class="small mute" style="white-space:normal;max-width:260px">${a.detail}</td><td class="small mono">${a.ip}</td></tr>`)}</tbody></table></div>`}
  </details>`;
}
function MyData({ me }) {
  const [conf, setConf] = useState('');
  const exp = async () => { try { const d = await api('/export'); const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify(d, null, 1)], { type: 'application/json' })), download: `netsinav-${me.org.name}-${new Date().toISOString().slice(0, 10)}.json` }); a.click(); } catch (x) { toast(x, 1); } };
  const del = async () => { try { await api('/org', { confirm: conf }, 'DELETE'); setTok(''); toast('Kurum hesabı ve tüm veriler silindi'); location.hash = '#/'; location.reload(); } catch (x) { toast(x, 1); } };
  return html`<details class="card"><summary><b>Verileriniz (KVKK)</b> <span class="mute small">— indirme ve kalıcı silme</span></summary>
    <div class="stack" style="margin-top:10px">
      <div class="row"><button onClick=${exp}>${ic('download')} Tüm verileri indir (JSON)</button><span class="small mute">Öğrenciler, sınavlar, cevaplar ve kullanıcılar (şifreler hariç).</span></div>
      <div class="card" style="border-color:var(--bad)"><b class="bad">Kurum hesabını kalıcı olarak sil</b>
        <p class="small mute">Tüm öğrenciler, sınavlar, cevaplar, soru görselleri, kullanıcılar${me.branches?.length > 1 ? ' ve şubeler' : ''} silinir; geri alınamaz. Yedeklerden de en geç 14 gün içinde kalkar.</p>
        <div class="row"><input placeholder=${`Onay için “${me.org.name}” yazın`} value=${conf} onInput=${e => setConf(e.target.value)} style="max-width:320px"/>
          <button class="danger" disabled=${conf.trim() !== me.org.name} onClick=${del}>Kalıcı olarak sil</button></div></div>
      <p class="small mute" style="margin:0"><a href="#/kvkk" target="_blank">Aydınlatma Metni</a> · <a href="#/sozlesme" target="_blank">Veri İşleme Sözleşmesi</a> — velilere duyurmak için yazdırabilirsiniz.</p>
    </div></details>`;
}
function Settings({ me, reloadMe }) {
  const [users, reload] = useLoad(() => api('/users'));
  const [org, setOrg] = useState(me.org), [nu, setNu] = useState(null), [pw, setPw] = useState({});
  const admin = me.user.role === 'admin';
  return html`<div class="wrap stack" style="max-width:820px"><h1>Ayarlar</h1>
    <div class="card stack"><h3 style="margin:0">Kurum</h3>
      <div class="row">${org.logo ? html`<img src=${org.logo} alt="Kurum logosu" style="height:56px;border-radius:8px;border:1px solid var(--line);background:#fff"/>` : html`<span class="mute small">Logo yok</span>`}
        ${admin && html`<label class="btn">${ic('image')} Logo yükle<input type="file" accept="image/png,image/jpeg" hidden onChange=${async e => { const f = e.target.files[0]; e.target.value = ''; if (f) setOrg({ ...org, logo: await shrink(f, 400) }); }}/></label>
          ${org.logo && html`<button class="link danger" onClick=${() => setOrg({ ...org, logo: '' })}>Kaldır</button>`}`}
        <span class="small mute">Optik formlara, raporlara ve kitapçığa basılır. Kaydet'e basmayı unutmayın.</span></div>
      <div class="fields"><label>Kurum adı<input value=${org.name} disabled=${!admin} onInput=${e => setOrg({ ...org, name: e.target.value })}/></label>
        <label>İl<input value=${org.city} disabled=${!admin} onInput=${e => setOrg({ ...org, city: e.target.value })}/></label><label>İlçe<input value=${org.district} disabled=${!admin} onInput=${e => setOrg({ ...org, district: e.target.value })}/></label></div>
      ${admin && html`<div class="row end"><button class="primary" onClick=${async () => { await api('/org', org, 'PUT'); toast('Kaydedildi'); reloadMe(); }}>Kaydet</button></div>`}</div>
    ${SHOW_PRICES && html`<${PlanCard} me=${me} reloadMe=${reloadMe}/>`}
    ${me.branches?.length > 0 && me.org.id === me.home.id && html`<${Branches} me=${me}/>`}
    <div class="card stack"><div class="row"><h3 class="grow" style="margin:0">Öğretmenler / kullanıcılar${me.org.id !== me.home.id ? ` · ${me.org.name}` : ''}</h3>${admin && html`<button onClick=${() => setNu({ role: 'teacher' })}>+ Kullanıcı</button>`}</div>
      <div class="tbl-wrap"><table><tbody>${(users || []).map(u => html`<tr><td>${u.name}</td><td>${u.email}</td><td><span class="badge">${u.role === 'admin' ? 'yönetici' : 'öğretmen'}</span></td>
        <td>${admin && u.id !== me.user.id && html`<button class="link danger" onClick=${async () => { if (confirm(u.name + ' silinsin mi?')) { await api('/users/' + u.id, undefined, 'DELETE'); reload(); } }}>Sil</button>`}</td></tr>`)}</tbody></table></div></div>
    <form class="card stack" onSubmit=${async e => { e.preventDefault(); try { await api('/me/password', pw, 'PUT'); toast('Şifre değişti'); e.target.reset(); } catch (x) { toast(x, 1); } }}>
      <h3 style="margin:0">Şifre değiştir</h3>
      <div class="fields"><label>Mevcut şifre<input type="password" required onInput=${e => setPw({ ...pw, old: e.target.value })}/></label><label>Yeni şifre<input type="password" minlength="8" required onInput=${e => setPw({ ...pw, password: e.target.value })}/></label></div>
      <div class="row end"><button class="primary">Değiştir</button></div></form>
    <div class="card stack"><h3 style="margin:0">Güvenlik</h3>
      <p class="small mute" style="margin:0">Oturumlar 7 gün sonra kendiliğinden kapanır. Telefonunuzu kaybettiyseniz ya da ortak bir bilgisayarda açık bıraktıysanız tüm oturumlarınızı kapatın.</p>
      <div><button onClick=${async () => { if (!confirm('Tüm cihazlardaki oturumlarınız kapatılsın mı? Bu cihazdan da çıkış yapılır.')) return; await api('/logout-all', {}); setTok(''); location.hash = '#/giris'; location.reload(); }}>${ic('logout')} Tüm cihazlardan çıkış yap</button></div></div>
    ${admin && html`<${ScanSummary}/> <${AuditLog}/>`}
    ${admin && me.org.id === me.home.id && html`<${MyData} me=${me}/>`}
    ${nu && html`<${Modal} title="Yeni kullanıcı" onClose=${() => setNu(null)}><form class="stack" onSubmit=${async e => { e.preventDefault(); try { await api('/users', nu); setNu(null); reload(); toast('Eklendi'); } catch (x) { toast(x, 1); } }}>
      <label>Ad soyad<input required onInput=${e => setNu({ ...nu, name: e.target.value })}/></label><label>E-posta<input type="email" required onInput=${e => setNu({ ...nu, email: e.target.value })}/></label>
      <label>Geçici şifre (en az 8)<input minlength="8" required onInput=${e => setNu({ ...nu, password: e.target.value })}/></label>
      <label>Rol<select onChange=${e => setNu({ ...nu, role: e.target.value })}><option value="teacher">Öğretmen</option><option value="admin">Yönetici</option></select></label>
      <div class="row end"><button class="primary">Ekle</button></div></form></${Modal}>`}
  </div>`;
}

function ScanPick() {
  const [exams] = useLoad(() => api('/exams'));
  return html`<div class="wrap stack narrow"><h1>Hangi sınavı okutacaksınız?</h1>
    ${!exams ? html`<${Loading}/>` : !exams.length ? html`<${Empty} icon=${ic('file', 40)} title="Önce bir sınav oluşturun"><a class="btn accent" href="#/sinav/yeni">+ Yeni sınav</a></${Empty}>`
      : exams.map(e => html`<a class="card row link-card" href=${'#/oku/' + e.id}><div class="grow"><b>${e.name}</b><div class="small mute">${e.n} form okundu${!e.hasKey ? ' · anahtar yok' : ''}</div></div><span style="color:var(--accent)">${ic('camera', 26)}</span></a>`)}
  </div>`;
}

// ---------- kabuk ----------
function useHash() {
  const [h, set] = useState(location.hash.slice(1) || '/');
  useEffect(() => { const f = () => { set(location.hash.slice(1) || '/'); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}
function App() {
  const path = useHash(), p = path.split('/').filter(Boolean);
  const [me, setMe] = useState(undefined);
  const loadMe = () => api('/me').then(setMe, () => setMe(null));
  const [, setCfg] = useState(0);
  useEffect(() => { loadMe(); api('/config').then(c => { Object.assign(OPERATOR, { name: c.seller || OPERATOR.name, email: c.email || OPERATOR.email, address: c.address || OPERATOR.address, contact: c.contact || '', price: c.price, kurumPrice: c.kurumPrice, bireysel: c.bireysel, kurumUsers: c.kurumUsers, stopaj: c.stopaj }); setCfg(1); }, () => {}); }, []);
  if (p[0] === 's') return html`<${OnlineExam} code=${p[1]}/><${Toasts}/>`;
  if (p[0] === 'karne') return html`<${PublicKarne} token=${p[1]}/><${Toasts}/>`;
  if (p[0] === 'kvkk' || p[0] === 'sozlesme' || p[0] === 'onbilgi') return html`<div class="wrap" style="max-width:860px"><div class="row noprint"><a href="#/">← Ana sayfa</a><span class="grow"></span><button onClick=${() => print()}>${ic('printer')} Yazdır / PDF</button></div>${p[0] === 'kvkk' ? html`<${Aydinlatma}/>` : p[0] === 'onbilgi' ? html`<${OnBilgi}/>` : html`<${Sozlesme}/>`}</div><${Toasts}/>`;
  if (me === undefined) return html`<div class="wrap mute">Yükleniyor…</div>`;
  const authed = !!me;
  const needAuth = !['', 'giris', 'kayit'].includes(p[0] || '');
  if (needAuth && !authed) { go('/giris'); return null; }
  if (authed && (!p[0] || p[0] === 'giris' || p[0] === 'kayit')) { go('/panel'); return null; }
  if (p[0] === 'oku') return html`<${ExamLoader} id=${p[1]} render=${e => html`<${Scanner} key=${e.id} exam=${e}/>`}/><${Toasts}/>`;
  if (p[0] === 'ogrenciler' && p[1] === 'kartlar') return html`<${StudentCards} org=${me.org} arg=${p[2] || ''}/><${Toasts}/>`;
  if (p[0] === 'kazanim-kitapcik' && p[1] === 'yazdir') return html`<${KazanimPrint} org=${me.org}/><${Toasts}/>`;
  if (p[0] === 'yazdir') return html`<${ExamLoader} id=${p[1]} render=${e => html`<${PrintView} exam=${e} org=${me.org} mode=${p[2]} arg=${p[3]}/>`}/><${Toasts}/>`;
  const nav = [['panel', 'Panel'], ['sinavlar', 'Sınavlar'], ['ogrenciler', 'Öğrenciler'], ['ayarlar', 'Ayarlar'], ...(me?.user?.super ? [['yonetim', 'Yönetim']] : [])];
  let page;
  if (!authed) page = p[0] === 'giris' || p[0] === 'kayit' ? html`<${Auth} mode=${p[0]} onDone=${loadMe}/>` : html`<${Landing}/>`;
  else if (p[0] === 'panel') page = html`<${Panel} me=${me}/>`;
  else if (p[0] === 'sinavlar') page = html`<${Exams}/>`;
  else if (p[0] === 'sinav' && p[1] === 'yeni') page = html`<${NewExam}/>`;
  else if (p[0] === 'okut') page = html`<${ScanPick}/>`;
  else if (p[0] === 'kazanim-kitapcik') page = html`<${KazanimKitapcik}/>`;
  else if (p[0] === 'paylasilan') page = html`<${Shared}/>`;
  else if (p[0] === 'yonetim' && me.user.super) page = html`<${Yonetim}/>`;
  else if (p[0] === 'sinav') page = html`<${ExamPage} id=${p[1]} tab=${p[2] || 'sonuc'} me=${me}/>`;
  else if (p[0] === 'ogrenciler') page = html`<${Students}/>`;
  else if (p[0] === 'ogrenci') page = html`<${StudentPage} id=${p[1]}/>`;
  else if (p[0] === 'ayarlar') page = html`<${Settings} me=${me} reloadMe=${loadMe}/>`;
  else page = html`<div class="wrap"><h1>Sayfa bulunamadı</h1><a href="#/panel">Panele dön</a></div>`;
  return html`<header class="top"><a class="brand" href="#/"><i></i>NetSınav</a>
      ${authed ? html`<nav class="nav">${nav.map(([k, t]) => html`<a href=${'#/' + k} class=${p[0] === k || (k === 'sinavlar' && p[0] === 'sinav') ? 'on' : ''}>${t}</a>`)}</nav>
        ${me.branches?.length > 1 ? html`<select class="branch-sel" value=${me.org.id} aria-label="Şube" title="Şube değiştir" onChange=${e => switchBranch(+e.target.value)}>
          ${me.branches.map(b => html`<option value=${b.id}>${b.id === me.home.id ? b.name + ' (merkez)' : b.name}</option>`)}</select>` : html`<span class="small mute">${me.org.name}</span>`}
        <button class="link" onClick=${async () => { await api('/logout', {}).catch(() => {}); setTok(''); setMe(null); go('/'); }}>Çıkış</button>`
      : html`<span class="grow"></span><a href="#/giris">Giriş</a><a class="btn primary" href="#/kayit">Kayıt ol</a>`}</header>
    ${authed && me.docs > 0 && p[0] !== 'ayarlar' && html`<div class="wrap" style="padding-bottom:0"><div class="card hint row"><span class="grow">${me.plan?.hold ? 'Lisansınız askıya alındı: kurum ödemesinin gider pusulası süresinde yüklenmedi. Belgeyi yükleyince lisans hemen açılır.' : 'Kurumunuzun ödemesi için düzenlenen gider pusulasının örneği henüz yüklenmedi.'}</span><a class="btn primary" href="#/ayarlar">Şimdi yükle</a></div></div>`}
    ${page}
    ${authed && html`<nav class="tabbar">${[['panel', 'home', 'Panel'], ['sinavlar', 'file', 'Sınavlar'], ['okut', 'camera', 'Okut'], ['ogrenciler', 'users', 'Öğrenciler'], ['ayarlar', 'settings', 'Ayarlar']]
      .map(([k, i, t]) => html`<a href=${'#/' + k} class=${p[0] === k || (k === 'sinavlar' && p[0] === 'sinav') ? 'on' : ''}><span>${ic(i, 22)}</span>${t}</a>`)}</nav>`}
    <${Toasts}/>`;
}
function ExamLoader({ id, render: r }) {
  const [e, , err] = useLoad(() => api('/exams/' + id), [id]);
  return e ? r(e) : html`<div class="wrap"><${Loading} err=${err}/></div>`;
}

pickApi().then(() => render(html`<${App}/>`, document.getElementById('app')));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
