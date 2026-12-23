// Sunucu ve tarayıcı ortak: şablonlar, puanlama, rapor, optik form yerleşimi.

// Kaynaklar: ÖSYM 2026-YKS Kılavuzu Tablo 1B (soru sayıları), 1C (TYT ağırlıkları), 1E (SAY/EA/SÖZ/DİL ağırlıkları);
// MEB 2026 LGS Başvuru ve Uygulama Kılavuzu Tablo-1 ve Tablo-2; ÖSYM 2026-KPSS Lisans Kılavuzu Tablo-1/Tablo-2.
// Bölüm: [ad, soru, katsayı (yaklaşık yöntem), resmi ağırlık, test grubu]. Yaklaşık katsayı = puan aralığı × ağırlık / soru sayısı.
const k = (range, w, n) => Math.round(range * w / n * 1000) / 1000;
export const TEMPLATES = {
  LGS: { label: 'LGS (8. sınıf)', options: 4, wrongRatio: 3, base: 100, top: 500, scale: 'minmax',
    src: 'MEB 2026 LGS Kılavuzu: Tablo-1 soru sayıları, Tablo-2 katsayılar (4-4-4-1-1-1), ham puan = D − Y/3, puan 100–500',
    sections: [['Türkçe', 20, k(400, 4, 270), 4], ['T.C. İnkılap Tarihi', 10, k(400, 1, 270), 1], ['Din Kültürü', 10, k(400, 1, 270), 1],
      ['Yabancı Dil', 10, k(400, 1, 270), 1], ['Matematik', 20, k(400, 4, 270), 4], ['Fen Bilimleri', 20, k(400, 4, 270), 4]] },
  TYT: { label: 'TYT', options: 5, wrongRatio: 4, base: 100, top: 500, scale: 'minmax',
    src: 'ÖSYM 2026-YKS Kılavuzu: Tablo 1B soru sayıları, Tablo 1C ağırlıklar (%33-17-33-17), ham puan = D − Y/4, puan 100–500',
    sections: [['Türkçe', 40, k(400, .33, 40), 33], ['Sosyal Bilimler', 20, k(400, .17, 20), 17], ['Temel Matematik', 40, k(400, .33, 40), 33], ['Fen Bilimleri', 20, k(400, .17, 20), 17]] },
  AYT_SAY: { label: 'AYT Sayısal (SAY)', options: 5, wrongRatio: 4, base: 100, top: 500, scale: 'minmax', linkW: 40,
    src: 'ÖSYM 2026-YKS Kılavuzu Tablo 1E: SAY = TYT %40 + Matematik %30 + Fizik %10 + Kimya %10 + Biyoloji %10',
    sections: [['Matematik', 40, k(400, .30, 40), 30], ['Fizik', 14, k(400, .10, 14), 10], ['Kimya', 13, k(400, .10, 13), 10], ['Biyoloji', 13, k(400, .10, 13), 10]] },
  AYT_EA: { label: 'AYT Eşit Ağırlık (EA)', options: 5, wrongRatio: 4, base: 100, top: 500, scale: 'minmax', linkW: 40,
    src: 'ÖSYM 2026-YKS Kılavuzu Tablo 1E: EA = TYT %40 + Matematik %30 + Edebiyat %18 + Tarih-1 %7 + Coğrafya-1 %5',
    sections: [['Türk Dili ve Edebiyatı', 24, k(400, .18, 24), 18], ['Tarih-1', 10, k(400, .07, 10), 7], ['Coğrafya-1', 6, k(400, .05, 6), 5], ['Matematik', 40, k(400, .30, 40), 30]] },
  AYT_SOZ: { label: 'AYT Sözel (SÖZ)', options: 5, wrongRatio: 4, base: 100, top: 500, scale: 'minmax', linkW: 40,
    src: 'ÖSYM 2026-YKS Kılavuzu Tablo 1E: SÖZ = TYT %40 + Edebiyat %18 + Tarih-1 %7 + Coğrafya-1 %5 + Tarih-2 %8 + Coğrafya-2 %8 + Felsefe Grubu %9 + Din Kültürü/İlave Felsefe %5',
    sections: [['Türk Dili ve Edebiyatı', 24, k(400, .18, 24), 18], ['Tarih-1', 10, k(400, .07, 10), 7], ['Coğrafya-1', 6, k(400, .05, 6), 5], ['Tarih-2', 11, k(400, .08, 11), 8],
      ['Coğrafya-2', 11, k(400, .08, 11), 8], ['Felsefe Grubu', 12, k(400, .09, 12), 9], ['Din Kültürü / İlave Felsefe', 6, k(400, .05, 6), 5]] },
  YDT: { label: 'YDT (Yabancı Dil, DİL)', options: 5, wrongRatio: 4, base: 100, top: 500, scale: 'minmax', linkW: 40,
    src: 'ÖSYM 2026-YKS Kılavuzu: Tablo 1B YDT 80 soru, Tablo 1E DİL = TYT %40 + YDT %60',
    sections: [['Yabancı Dil', 80, k(400, .60, 80), 60]] },
  AYT: { label: 'AYT (tüm testler · SAY/EA/SÖZ)', options: 5, wrongRatio: 4, base: 100, top: 500, scale: 'minmax', linkW: 40,
    src: 'ÖSYM 2026-YKS Kılavuzu: Tablo 1B AYT testleri ve soru sayıları (160 soru, tek kitapçık), Tablo 1E SAY/EA/SÖZ ağırlıkları (her birinde TYT %40). Aynı formdan üç puan türü hesaplanır.',
    sections: [['Türk Dili ve Edebiyatı', 24], ['Tarih-1', 10], ['Coğrafya-1', 6], ['Tarih-2', 11], ['Coğrafya-2', 11], ['Felsefe Grubu', 12], ['Din Kültürü / İlave Felsefe', 6],
      ['Matematik', 40], ['Fizik', 14], ['Kimya', 13], ['Biyoloji', 13]],
    types: [['SAY', [0, 0, 0, 0, 0, 0, 0, 30, 10, 10, 10]], ['EA', [18, 7, 5, 0, 0, 0, 0, 30, 0, 0, 0]], ['SÖZ', [18, 7, 5, 8, 8, 9, 5, 0, 0, 0, 0]]] },
  KPSS: { label: 'KPSS Lisans GY-GK (P1/P2/P3)', options: 5, wrongRatio: 4, base: 0, top: 100, scale: 'kpss',
    src: 'ÖSYM 2026-KPSS Lisans Kılavuzu: Genel Yetenek 60 + Genel Kültür 60 soru, KPSSP1 = GY 0,70 + GK 0,30; KPSSP2 = 0,60 + 0,40; KPSSP3 = 0,50 + 0,50; ham puan = D − Y/4, puan = 70 + 30[2(ASP−X)−S]/[2(B−X)−S]. Ders dağılımı kılavuzda yer almaz, düzenlenebilir.',
    sections: [['Türkçe', 30, k(100, .5, 60), 25, 'Genel Yetenek'], ['Matematik', 30, k(100, .5, 60), 25, 'Genel Yetenek'], ['Tarih', 27, k(100, .5, 60), 22.5, 'Genel Kültür'],
      ['Coğrafya', 18, k(100, .5, 60), 15, 'Genel Kültür'], ['Vatandaşlık', 9, k(100, .5, 60), 7.5, 'Genel Kültür'], ['Güncel Bilgiler', 6, k(100, .5, 60), 5, 'Genel Kültür']],
    types: [['P3', null, [50, 50]], ['P1', null, [70, 30]], ['P2', null, [60, 40]]] },
  ARA: { label: 'Ara sınıf / Yazılı (özel)', options: 4, wrongRatio: 0, base: 0, top: 100, scale: 'minmax', src: '', sections: [['Test', 20, 5, 1]] },
};

export const OPTS = 'ABCDE';

// Satış açık mı? false iken fiyatlar gizlenir ve hiçbir sınır uygulanmaz (deneme/tanıtım dönemi).
export const SHOW_PRICES = true;

// Paketler (fiyatlar TL, tüm vergiler dahil; buradan değiştirilir). "okuma" = kamera/fotoğrafla optik okuma.
export const PLANS = {
  free: { name: 'Ücretsiz', price: 0, scans: 100, users: 1, branches: false,
    items: ['Ayda 100 optik okuma', 'Tüm sınav türleri, resmi puan', 'Analiz, karne, online sınav', '1 öğretmen'] },
  ogretmen: { name: 'Bireysel', price: 400, period: 'yıl', scans: Infinity, users: 1, branches: false,
    items: ['Sınırsız optik okuma', 'Tüm özellikler', 'Tek öğretmen için', 'Öğretmenin kendi ödemesi'] },
  okul: { name: 'Kurum', price: 800, kurumNet: 720, period: 'yıl · şube başına', scans: Infinity, users: 10, branches: true,
    items: ['Sınırsız optik okuma', 'Şube başına 10 öğretmen hesabı', 'Şubeler ve kurum geneli rapor', 'Okul ödemesinde indirimli: 720 TL'] },
};

export function fromTemplate(key) {
  const t = TEMPLATES[key];
  const sections = t.sections.map(([name, count, coef, w, test]) => ({ name, count, coef: coef ?? 0, w: w ?? 0, test: test || '' }));
  const range = (t.top - t.base) / 100;
  // Tür ağırlıkları: ders başına yüzde ya da test grubu başına yüzde (KPSS: [GY, GK])
  const types = t.types?.map(([name, ws, groups]) => {
    let w = ws;
    if (groups) { const g = [...new Set(sections.map(s => s.test))], tot = g.map(x => sections.filter(s => s.test === x).reduce((a, s) => a + s.count, 0));
      w = sections.map(s => { const gi = g.indexOf(s.test); return Math.round(groups[gi] * s.count / tot[gi] * 1000) / 1000; }); }
    return { name, base: t.base, top: t.top, scale: t.scale, linkW: t.linkW || 0, w, coef: sections.map((s, i) => Math.round(range * w[i] / s.count * 1000) / 1000) };
  });
  if (types) sections.forEach((s, i) => { s.coef = types[0].coef[i]; s.w = types[0].w[i]; });
  return { type: key, options: t.options, wrongRatio: t.wrongRatio, base: t.base, top: t.top, scale: t.scale, method: 'yaklasik', linkW: t.linkW || 0, link: null, sections, ...(types && { types }) };
}

export const totalQ = exam => exam.sections.reduce((s, x) => s + (+x.count || 0), 0);

// B kitapçığındaki i. sorunun A'daki indeksini verir.
function toA(exam, booklet, i) {
  if (booklet === 'B' && exam.bmap && exam.bmap[i]) return exam.bmap[i] - 1;
  return i;
}

const r2 = x => Math.round(x * 100) / 100;

// Puan türleri: exam.types yoksa bölüm katsayılarından tek tür
export function typesOf(exam) {
  if (exam.types?.length) return exam.types;
  return [{ name: 'Puan', base: exam.base, top: exam.top, scale: exam.scale, linkW: exam.linkW, coef: exam.sections.map(s => s.coef), w: exam.sections.map(s => s.w) }];
}
export function viewOf(exam, t = 0) {
  if (!exam.types?.length) return exam;
  const T = exam.types[t] || exam.types[0];
  return { ...exam, base: T.base ?? exam.base, top: T.top ?? exam.top, scale: T.scale ?? exam.scale, linkW: T.linkW ?? exam.linkW,
    sections: exam.sections.map((s, i) => ({ ...s, coef: T.coef?.[i] ?? 0, w: T.w?.[i] ?? 0 })) };
}
// Kabul edilen cevaplar: anahtar + (varsa) ek doğru seçenekler (exam.multi[kitapçık][soru] = "BD")
export const isRight = (q, m) => !!m && m !== ' ' && m !== '*' && (m === q.key || (q.alt || '').includes(m));
const accepts = (exam, booklet, i, c, m) => m !== ' ' && m !== '*' && (m === c || (exam.multi?.[booklet]?.[i] || '').includes(m));

export function score(exam0, ans, t = 0) {
  const exam = viewOf(exam0, t);
  const booklet = exam.booklets > 1 && ans.booklet === 'B' ? 'B' : 'A';
  const key = (exam.key?.[booklet] || exam.key?.A || '').toUpperCase();
  const marks = ans.marks || '';
  const aMarks = [];
  const sections = [];
  const perQ = exam.method === 'soru', k = +exam.wrongRatio || 0;
  let i = 0, D = 0, Y = 0, B = 0, sc = +exam.base || 0, NET = 0;
  for (const s of exam.sections) {
    let d = 0, y = 0, b = 0;
    for (let q = 0; q < s.count; q++, i++) {
      const m = marks[i] || ' ', c = key[i] || ' ';
      const a = toA(exam, booklet, i), pt = perQ ? (exam.qp?.[a] ?? 1) : 0;
      aMarks[a] = m;
      if (!OPTS.includes(c)) continue; // anahtarı boş/iptal: değerlendirme dışı
      if (accepts(exam, booklet, i, c, m)) { d++; sc += pt; } else if (m === ' ') b++; else { y++; if (k) sc -= pt / k; }
    }
    const net = k > 0 ? d - y / k : d;
    sections.push({ d, y, b, net: r2(net) });
    D += d; Y += y; B += b; NET += net; if (!perQ) sc += net * (+s.coef || 0);
  }
  return { booklet, sections, d: D, y: Y, b: B, net: r2(NET), score: r2(Math.max(0, sc)), aMarks };
}

// A kitapçığı sırasına göre doğru cevap
function aKey(exam) {
  const key = (exam.key?.A || '').toUpperCase();
  return Array.from({ length: totalQ(exam) }, (_, i) => key[i] || ' ');
}

export function report(exam, answers, students = [], linked = null, t = 0) {
  const byId = new Map(students.map(s => [s.id, s]));
  const types = typesOf(exam);
  t = Math.min(Math.max(0, +t || 0), types.length - 1);
  // Her puan türü ayrı hesaplanır; sıralama seçili türe göre
  const all = types.map((_, tt) => {
    const rr = answers.map(a => ({ student_id: a.student_id, no: a.student_no, ...score(exam, a, tt) }));
    finalScores(viewOf(exam, tt), rr, linked);
    return rr;
  });
  const rows = answers.map((a, i) => {
    const st = byId.get(a.student_id);
    return { id: a.id, student_id: a.student_id, no: a.student_no, name: st?.name || a.name || '—', phone: st?.phone || '', flags: a.flags || '',
      grade: st?.grade || '', branch: st?.branch || '', source: a.source, token: st?.token, pin: st?.pin, ...all[t][i], scores: all.map(x => x[i].score) };
  });
  rows.sort((x, y) => y.score - x.score || y.net - x.net);
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].score === r.score ? rows[i - 1].rank : i + 1; });
  const groups = {};
  for (const r of rows) (groups[[r.grade, r.branch].filter(Boolean).join('/') || 'Şubesiz'] ??= []).push(r);
  for (const g of Object.values(groups)) g.forEach((r, i) => { r.branchRank = i && g[i - 1].score === r.score ? g[i - 1].branchRank : i + 1; });

  const n = rows.length, avg = f => n ? r2(rows.reduce((s, r) => s + f(r), 0) / n) : 0;
  const key = aKey(exam), T = key.length;
  // Ayırt edicilik: üst %27 ile alt %27 grubun doğru oranı farkı
  const g = Math.max(1, Math.round(n * 0.27)), upper = rows.slice(0, g), lower = rows.slice(-g);
  const ok = (r, q) => accepts(exam, 'A', q, key[q], r.aMarks[q] || ' ');
  const secOf = []; let qi = 0;
  exam.sections.forEach((s, si) => { for (let k = 0; k < s.count; k++) secOf[qi++] = [si, k + 1]; });
  const questions = Array.from({ length: T }, (_, q) => {
    const dist = {};
    for (const r of rows) { const m = r.aMarks[q] || ' '; dist[m] = (dist[m] || 0) + 1; }
    const p = n ? rows.filter(r => ok(r, q)).length / n : 0;
    const disc = n >= 4 ? upper.filter(r => ok(r, q)).length / g - lower.filter(r => ok(r, q)).length / g : null;
    return { q, section: secOf[q][0], qn: secOf[q][1], key: key[q], alt: exam.multi?.A?.[q] || '', p: r2(p), disc: disc == null ? null : r2(disc), dist, kaz: exam.kaz?.[q] || '' };
  });
  const kmap = {};
  for (const x of questions) if (x.kaz && OPTS.includes(x.key)) (kmap[x.kaz] ??= []).push(x);
  const kazanim = Object.entries(kmap).map(([name, qs]) => ({ name, count: qs.length,
    qs: qs.map(x => `${exam.sections[x.section].name} ${x.qn}`), p: r2(qs.reduce((s, x) => s + x.p, 0) / qs.length) }))
    .sort((a, b) => a.p - b.p);
  const branches = Object.entries(groups).map(([name, g]) => ({ name, count: g.length,
    avgScore: r2(g.reduce((s, r) => s + r.score, 0) / g.length), avgNet: r2(g.reduce((s, r) => s + r.net, 0) / g.length),
    sections: exam.sections.map((_, si) => r2(g.reduce((s, r) => s + r.sections[si].net, 0) / g.length)) }))
    .sort((a, b) => b.avgScore - a.avgScore);
  const avgS = avg(x => x.score), avgN = avg(r => r.net);
  const sd = n ? r2(Math.sqrt(rows.reduce((s, r) => s + (r.score - avgS) ** 2, 0) / n)) : 0;
  const netSd = n ? r2(Math.sqrt(rows.reduce((s, r) => s + (r.net - avgN) ** 2, 0) / n)) : 0;
  const range = n ? r2(rows[0].score - rows[n - 1].score) : 0;
  const cv = n && avgN > 0 ? r2(netSd / avgN * 100) : null;
  return { types: types.map(x => x.name), t, rows, questions, kazanim, branches, count: n, avgScore: avgS, avgNet: avgN, sd, netSd, range, cv,
    max: n ? rows[0].score : 0, min: n ? rows[n - 1].score : 0,
    sectionAvg: exam.sections.map((s, si) => ({ name: s.name, count: s.count,
      d: avg(r => r.sections[si].d), y: avg(r => r.sections[si].y), b: avg(r => r.sections[si].b), net: avg(r => r.sections[si].net) })) };
}

// ---- Resmi yöntem: testlere göre standart puan (ort. 50, ss 10), ağırlıklı toplam, ölçekleme ----
const meanSd = xs => { const n = xs.length, m = n ? xs.reduce((a, b) => a + b, 0) / n : 0; return [m, n ? Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / n) : 0]; };
// Her satır için {asp, norm}: norm = ağırlıklı ortalama standart puan (bağlı sınavda kullanılır)
// Ağırlık girilmemiş eski sınavlarda ağırlık = katsayı × soru sayısı
export function officialASP(exam, rows) {
  const tests = {};
  exam.sections.forEach((s, i) => { const t = s.test || s.name; (tests[t] ??= { w: 0, idx: [] }).w += s.w != null ? +s.w || 0 : (+s.coef || 0) * s.count; tests[t].idx.push(i); });
  const T = Object.values(tests).filter(t => t.w > 0), W = T.reduce((a, t) => a + t.w, 0) || 1;
  const sums = T.map(t => rows.map(r => t.idx.reduce((a, i) => a + r.sections[i].net, 0)));
  const ms = sums.map(meanSd);
  return rows.map((_, ri) => { const asp = T.reduce((a, t, ti) => a + t.w * (ms[ti][1] ? 50 + 10 * (sums[ti][ri] - ms[ti][0]) / ms[ti][1] : 50), 0); return { asp, norm: asp / W }; });
}
const keyOf = r => r.student_id ? 'i' + r.student_id : 'n' + r.no;
function linkedInfo(linked) {
  if (!linked?.exam) return null;
  const rows = linked.answers.map(a => ({ student_id: a.student_id, no: a.student_no, ...score(linked.exam, a) }));
  const off = officialASP(linked.exam, rows), m = new Map();
  rows.forEach((r, i) => m.set(keyOf(r), { score: r.score, norm: off[i].norm }));
  return { m, base: +linked.exam.base || 0 };
}
function finalScores(exam, rows, linked) {
  const L = exam.link && +exam.linkW ? linkedInfo(linked) : null, lw = +exam.linkW || 0;
  for (const r of rows) { const l = L?.m.get(keyOf(r)); r.linked = !!l; }
  if (exam.method !== 'resmi') {
    if (L) for (const r of rows) { const l = L.m.get(keyOf(r)); if (l) r.score = r2(r.score + lw / 100 * (l.score - L.base)); }
    return;
  }
  const off = officialASP(exam, rows);
  const asp = rows.map((r, i) => off[i].asp + (L ? lw * (L.m.get(keyOf(r))?.norm ?? 50) : 0));
  if (!rows.length) return;
  if (exam.scale === 'kpss') {
    const [X, S] = meanSd(asp), B = Math.max(...asp), d = 2 * (B - X) - S;
    rows.forEach((r, i) => { r.score = r2(d ? 70 + 30 * (2 * (asp[i] - X) - S) / d : 70); });
  } else {
    const lo = Math.min(...asp), hi = Math.max(...asp), b = +exam.base || 0, t = +exam.top || 500;
    rows.forEach((r, i) => { r.score = r2(hi > lo ? b + (t - b) * (asp[i] - lo) / (hi - lo) : (b + t) / 2); });
  }
}

// ---- Optik form yerleşimi (mm, A4). Basım ve okuma aynı fonksiyonu kullanır. ----
export const PAGE = { w: 210, h: 297, marker: 8 };
export const MARKERS = [[12, 12], [198, 12], [12, 285], [198, 285]]; // merkezler: SolÜ, SağÜ, SolA, SağA
export const ID_DIGITS = 8;

export function layout(exam) {
  const r = 1.9, row = 5, opts = OPTS.slice(0, exam.options || 5);
  const L = { r, opts, qr: { x: 18, y: 22, s: 32 }, id: [], booklet: [], questions: [], labels: [] };
  for (let c = 0; c < ID_DIGITS; c++)
    L.id.push(Array.from({ length: 10 }, (_, d) => ({ x: 152 + c * 5, y: 38 + d * 4.6 })));
  if (exam.booklets > 1) L.booklet = ['A', 'B'].map((b, i) => ({ b, x: 128 + i * 8, y: 40 }));
  const top = 92, rows = 37, colW = 9 + opts.length * 5 + 2, x0 = 18;
  const cols = Math.floor((192 - x0 - 9 - (opts.length - 1) * 5) / colW) + 1;
  // Önce dersleri yeni sütunda başlatmayı dene; sığmazsa sıkışık yerleşime geç
  for (const tidy of [true, false]) {
    let col = 0, rr = 0;
    const place = () => ({ x: x0 + col * colW, y: top + rr * row });
    L.questions = []; L.labels = [];
    for (const s of exam.sections) {
      if (rr + 2 > rows || (tidy && rr > 0 && rr + s.count + 1 > rows && s.count + 1 <= rows)) { col++; rr = 0; }
      L.labels.push({ ...place(), text: s.name });
      rr++;
      for (let k = 1; k <= s.count; k++) {
        if (rr >= rows) { col++; rr = 0; L.labels.push({ ...place(), text: s.name + ' (devam)' }); rr++; }
        const p = place();
        L.questions.push({ n: k, x: p.x, y: p.y, opts: [...opts].map((o, j) => ({ o, x: p.x + 9 + j * 5, y: p.y })) });
        rr++;
      }
    }
    if (col < cols) return L;
  }
  throw new Error(`Sorular tek forma sığmıyor (en fazla ~${cols * (rows - 1)} soru).`);
}

// Numaraya göre kitapçık: tek A, çift B (sunucu da aynı kuralı kullanır)
export const assignBooklet = no => +String(no).replace(/\D/g, '') % 2 ? 'A' : 'B';
export const qrText = (examId, studentId = 0) => `NS:${examId}:${studentId}`;
export const parseQr = t => { const m = /^NS:(\d+):(\d+)$/.exec(t || ''); return m && { examId: +m[1], studentId: +m[2] }; };

// ---------- Kitapçık A4 sayfalama motoru ----------
export const BOOK_MARGINS = { dar: 10, normal: 13, genis: 17 };
export const BOOK_GAPS = { siki: 3, normal: 5, ferah: 8 };
export const BOOK_DEFAULTS = { cols: 2, secCols: {}, trim: true, per: 0, margin: 'normal', gap: 'normal', scale: 100, qScales: {}, secBreak: true, pageNum: true, title: '', note: '', key: true, form: false };
export const clampScale = (v, min = 30, max = 100) => Math.max(min, Math.min(max, Math.round(+v || 100)));

// Sırayı koruyarak soruları `cols` sütuna en düşük toplam yükseklikle böler (sürekli akışta sonraki derse yer açar)
function balanceColumns(items, cols, qgap, rawH) {
  if (cols <= 1 || items.length <= 1) return [items];
  const hs = items.map(rawH);
  let lo = Math.max(...hs), hi = hs.reduce((a, b) => a + b, 0) + qgap * Math.max(0, items.length - 1);
  const split = limit => {
    const out = Array.from({ length: cols }, () => []);
    let c = 0, ch = 0;
    for (let i = 0; i < items.length; i++) {
      const add = out[c].length ? qgap + hs[i] : hs[i];
      if (out[c].length && ch + add > limit) {
        c++;
        if (c >= cols) return null;
        ch = hs[i];
      } else ch += add;
      out[c].push(items[i]);
    }
    return out;
  };
  for (let k = 0; k < 14; k++) {
    const mid = (lo + hi) / 2;
    if (split(mid)) hi = mid; else lo = mid;
  }
  return split(hi + 0.5) || [items];
}

// Soruları gerçek A4 (210×297 mm) sayfalara böler; taşma, kesilme ve yetim başlık oluşmaz.
export function paginateBooklet(items, opts = {}) {
  const defCols = [1, 2, 3].includes(+opts.cols) ? +opts.cols : 2;
  const secCols = opts.secCols && typeof opts.secCols === 'object' ? opts.secCols : null;
  const per = Math.max(0, +opts.per | 0);
  const margin = BOOK_MARGINS[opts.margin] ?? BOOK_MARGINS.normal;
  const qgap = BOOK_GAPS[opts.gap] ?? BOOK_GAPS.normal;
  const gScale = clampScale(opts.scale ?? 100, 40, 100);
  const qScales = opts.qScales && typeof opts.qScales === 'object' ? opts.qScales : null;
  const secBreak = opts.secBreak !== false;
  const pageNum = opts.pageNum !== false;
  const contentW = 210 - 2 * margin;
  const contentH = 297 - 2 * margin;
  const firstHeadH = opts.hasNote ? 27 : 20;
  const miniHeadH = 8;
  const footH = pageNum ? 7 : 0;
  const secH = 9.5;
  const safe = 3;
  // Sütun sayısına göre geometri (ders bazında farklı sütun olabilir; aynı sayfada karışmaz)
  const geo = cols => {
    const cgap = cols === 3 ? 6 : 8;
    const colW = (contentW - (cols - 1) * cgap) / cols;
    return { cols, cgap, colW, imgW: Math.max(20, colW - 8) };
  };
  const colsOf = g => {
    const v = secCols && g.secKey !== '' ? +secCols[g.secKey] : 0;
    return [1, 2, 3].includes(v) ? v : defCols;
  };
  const scaleOf = it => {
    const k = it.scaleKey ?? it.q;
    const v = qScales && k != null ? qScales[k] : null;
    return v != null ? clampScale(v, 30, 100) : gScale;
  };
  const hasCustom = it => {
    const k = it.scaleKey ?? it.q;
    return !!(qScales && k != null && qScales[k] != null);
  };

  // Ardışık ders/kazanım grupları
  const groups = [];
  for (const it of items) {
    const k = it.secKey ?? '';
    if (!groups.length || groups.at(-1).secKey !== k) groups.push({ secKey: k, secName: it.secName || '', list: [it] });
    else groups.at(-1).list.push(it);
  }

  const pages = [];
  const newPage = (secName, G) => {
    const pi = pages.length;
    const avail = Math.max(40, contentH - (pi === 0 ? firstHeadH : miniHeadH) - footH - safe);
    const p = { index: pi, blocks: [], usedH: 0, avail, qCount: 0, secName: secName || '', cols: G.cols, cgap: G.cgap };
    pages.push(p);
    return p;
  };

  const base = geo(defCols);
  const metrics = { margin, qgap, cgap: base.cgap, cols: base.cols, colW: base.colW, imgW: base.imgW };
  if (!groups.length) return { pages: [], metrics };

  let page = null;
  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    const G = geo(colsOf(g));
    const rawH = it => {
      const w = G.imgW * (scaleOf(it) / 100);
      return Math.max(8, it.w > 0 && it.h > 0 ? w * (it.h / it.w) : w * 0.62);
    };
    const hasNext = gi < groups.length - 1;
    if (!page) page = newPage(g.secName, G);
    else if (page.blocks.length && (secBreak || page.cols !== G.cols)) page = newPage(g.secName, G);
    else if (page.blocks.length) {
      const topGap = 4;
      const firstH = Math.min(rawH(g.list[0]), page.avail - secH);
      if (page.avail - page.usedH < topGap + secH + firstH || (per > 0 && page.qCount >= per)) {
        page = newPage(g.secName, G);
      }
    }

    let idx = 0;
    while (idx < g.list.length) {
      if (per > 0 && page.qCount >= per) page = newPage(g.secName, G);
      const showTitle = idx === 0 && !!g.secName;
      const titleH = showTitle ? secH : 0;
      const topGap = page.blocks.length ? 4 : 0;
      const slotH = page.avail - page.usedH - topGap - titleH;
      const needFirst = Math.min(rawH(g.list[idx]), Math.max(20, page.avail - titleH));
      if (page.blocks.length && slotH < needFirst) {
        page = newPage(g.secName, G);
        continue;
      }

      const cols = G.cols;
      const colItems = Array.from({ length: cols }, () => []);
      const colH = Array(cols).fill(0);
      let c = 0;
      while (idx < g.list.length) {
        if (per > 0 && page.qCount >= per) break;
        const it = g.list[idx];
        const h = rawH(it);
        const addH = colItems[c].length ? qgap + h : h;
        if (colH[c] + addH <= slotH) {
          colItems[c].push({ ...it, scale: scaleOf(it), customScale: hasCustom(it), maxH: null });
          colH[c] += addH;
          idx++;
          page.qCount++;
        } else if (colItems[c].length === 0) {
          if (page.blocks.length > 0) break;
          const cap = Math.max(20, Math.floor(slotH * 10) / 10);
          colItems[c].push({ ...it, scale: scaleOf(it), customScale: hasCustom(it), maxH: cap });
          colH[c] = cap;
          idx++;
          page.qCount++;
          c++;
          if (c >= cols) break;
        } else {
          c++;
          if (c >= cols) break;
        }
      }

      let finalCols = colItems;
      let blockH = Math.max(0, ...colH);
      // Sürekli akışta ders bittiyse ve başka ders geliyorsa sütunları dengele ki altta yer açılsın
      if (!secBreak && idx === g.list.length && hasNext && cols > 1) {
        const flat = colItems.flat();
        if (flat.length > 1) {
          const bal = balanceColumns(flat, cols, qgap, rawH);
          const balH = Math.max(...bal.map(col => col.reduce((a, x, i) => a + rawH(x) + (i ? qgap : 0), 0)));
          if (balH <= slotH) { finalCols = bal; blockH = balH; }
        }
      }

      if (finalCols.some(col => col.length)) {
        page.blocks.push({ title: showTitle ? g.secName : '', cols: finalCols, topGap });
        page.usedH += topGap + titleH + blockH;
        if (!page.secName && g.secName) page.secName = g.secName;
      }
      if (idx < g.list.length) page = newPage(g.secName, G);
    }
  }

  return { pages, metrics };
}
