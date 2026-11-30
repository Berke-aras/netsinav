import { layout, MARKERS, PAGE, ID_DIGITS, qrText } from './core.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function qrSvg(text, x, y, s) {
  const q = globalThis.qrcode(0, 'M');
  q.addData(text); q.make();
  const n = q.getModuleCount(), m = s / (n + 2);
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++)
    if (q.isDark(r, c)) d += `M${(x + (c + 1) * m).toFixed(3)} ${(y + (r + 1) * m).toFixed(3)}h${m.toFixed(3)}v${m.toFixed(3)}h-${m.toFixed(3)}z`;
  return `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="#fff"/><path d="${d}" fill="#000"/>`;
}

// student: {id,no,name,grade,branch,booklet} veya null (boş form)
export function formSVG(exam, org, student) {
  const L = layout(exam), r = L.r, mk = PAGE.marker;
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" class="sheet" width="210mm" height="297mm" viewBox="0 0 210 297" font-family="Arial,Helvetica,sans-serif">`);
  o.push(`<rect width="210" height="297" fill="#fff"/>`);
  for (const [x, y] of MARKERS) o.push(`<rect x="${x - mk / 2}" y="${y - mk / 2}" width="${mk}" height="${mk}" fill="#000"/>`);
  o.push(qrSvg(qrText(exam.id, student?.id || 0), L.qr.x, L.qr.y, L.qr.s));
  o.push(`<text x="56" y="27" font-size="5" font-weight="700">${esc(exam.name)}</text>`);
  o.push(`<text x="56" y="33" font-size="3.2" fill="#444">${esc(org?.name || '')}${exam.date ? ' · ' + esc(exam.date) : ''}</text>`);
  if (exam.formTitle) o.push(`<text x="56" y="37.6" font-size="2.8" fill="#333">${esc(exam.formTitle)}</text>`);
  if (org?.logo && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(org.logo)) o.push(`<image href="${org.logo}" x="120" y="50" width="26" height="20" preserveAspectRatio="xMidYMid meet"/>`);
  o.push(`<text x="56" y="42" font-size="3">Ad Soyad</text><rect x="56" y="43.5" width="64" height="8" fill="none" stroke="#000" stroke-width=".3"/>`);
  if (student) o.push(`<text x="58" y="49.3" font-size="4.2" font-weight="700">${esc(student.name)}</text>`);
  o.push(`<text x="56" y="58" font-size="3">Sınıf / Şube</text><rect x="56" y="59.5" width="30" height="7" fill="none" stroke="#000" stroke-width=".3"/>`);
  if (student) o.push(`<text x="58" y="64.6" font-size="3.8">${esc([student.grade, student.branch].filter(Boolean).join(' / '))}</text>`);
  o.push(`<text x="56" y="74" font-size="2.6" fill="#555">Kurşun kalemle yuvarlakları tamamen doldurun. Formu katlamayın.</text>`);
  o.push(`<text x="56" y="78" font-size="2.6" fill="#555">Telefonla okutmak için 4 siyah köşe kareyi kadraja alın.</text>`);
  if (L.booklet.length) {
    o.push(`<text x="124" y="34" font-size="3">Kitapçık</text>`);
    for (const b of L.booklet) {
      const fill = student?.booklet === b.b ? '#000' : 'none';
      o.push(`<circle cx="${b.x}" cy="${b.y}" r="${r}" fill="${fill}" stroke="#000" stroke-width=".25"/><text x="${b.x}" y="${b.y + 5}" font-size="3" text-anchor="middle">${b.b}</text>`);
    }
  }
  o.push(`<text x="150" y="29" font-size="3">Öğrenci No</text>`);
  const no = student ? String(student.no).slice(0, ID_DIGITS) : '';
  L.id.forEach((col, c) => {
    o.push(`<rect x="${col[0].x - 2.3}" y="30.5" width="4.6" height="4.6" fill="none" stroke="#000" stroke-width=".25"/>`);
    if (no[c]) o.push(`<text x="${col[0].x}" y="34.2" font-size="3.4" text-anchor="middle">${no[c]}</text>`);
    col.forEach((p, d) => {
      const f = no[c] === String(d);
      o.push(`<circle cx="${p.x}" cy="${p.y}" r="${r * .9}" fill="${f ? '#000' : 'none'}" stroke="#000" stroke-width=".22"/>`);
      if (!f) o.push(`<text x="${p.x}" y="${p.y + 1}" font-size="2.4" fill="#aaa" text-anchor="middle">${d}</text>`);
    });
  });
  o.push(`<line x1="16" y1="86" x2="194" y2="86" stroke="#000" stroke-width=".3"/>`);
  for (const l of L.labels) o.push(`<text x="${l.x}" y="${l.y + 1.2}" font-size="3" font-weight="700">${esc(l.text.slice(0, 22))}</text>`);
  for (const q of L.questions) {
    o.push(`<text x="${q.x + 6}" y="${q.y + 1.1}" font-size="2.9" text-anchor="end">${q.n}</text>`);
    for (const b of q.opts)
      o.push(`<circle cx="${b.x}" cy="${b.y}" r="${r}" fill="none" stroke="#000" stroke-width=".25"/><text x="${b.x}" y="${b.y + 1}" font-size="2.6" fill="#aaa" text-anchor="middle">${b.o}</text>`);
  }
  o.push(`<text x="105" y="292" font-size="2.4" fill="#888" text-anchor="middle">NetSınav · Sınav #${exam.id}${student ? ' · ' + esc(student.no) : ''}</text>`);
  o.push('</svg>');
  return o.join('');
}
