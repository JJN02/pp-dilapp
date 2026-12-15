/* Word report built on the Projex Partners template (template.docx) with JSZip. */
const Docx = (() => {
  const EMU = 360000; // per cm
  // Photos go into the report at up to 1200 px (sharp at print size, about a third of the file size); originals stay on the phone.
  const REPORT_PX = 1200, REPORT_Q = 0.8;
  async function reportJpeg(blob) {
    try {
      const url = URL.createObjectURL(blob);
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const k = Math.min(1, REPORT_PX / Math.max(img.naturalWidth, img.naturalHeight));
      if (k >= 1 && blob.size < 400000) { URL.revokeObjectURL(url); return new Uint8Array(await blob.arrayBuffer()); }
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      const out = await new Promise(r => c.toBlob(r, 'image/jpeg', REPORT_Q)); c.width = c.height = 0;
      return new Uint8Array(await (out || blob).arrayBuffer());
    } catch (e) { try { return new Uint8Array(await blob.arrayBuffer()); } catch (e2) { return null; } }
  }
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function run(text, o = {}) {
    let rpr = '';
    if (o.bold) rpr += '<w:b/>';
    if (o.italic) rpr += '<w:i/>';
    if (o.underline) rpr += '<w:u w:val="single"/>';
    if (o.color) rpr += `<w:color w:val="${o.color}"/>`;
    if (o.size) rpr += `<w:sz w:val="${o.size * 2}"/><w:szCs w:val="${o.size * 2}"/>`;
    const parts = String(text ?? '').split('\n');
    return parts.map((t, i) => `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`).join('');
  }
  function para(content, o = {}) {
    let ppr = '';
    if (o.style) ppr += `<w:pStyle w:val="${o.style}"/>`;
    if (o.keepNext) ppr += '<w:keepNext/>';
    if (o.pageBreakBefore) ppr += '<w:pageBreakBefore/>';
    if (o.spacing) ppr += `<w:spacing w:before="${o.spacing[0]}" w:after="${o.spacing[1]}"/>`;
    if (o.align) ppr += `<w:jc w:val="${o.align}"/>`;
    const body = typeof content === 'string' && !content.startsWith('<w:') ? run(content, o) : content;
    return `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${body}</w:p>`;
  }
  const H = (lvl, t) => para(run(t), { style: 'Heading' + lvl });
  const B = (t, o = {}) => para(run(t, o), { style: 'BodyText', ...o });
  const Bul = t => para(run(t), { style: 'BulletList1' });
  function paras(text) { return String(text || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean).map(s => B(s)).join(''); }

  // internal links (bookmarks) between the schedule of photographs and Appendix B; they also work in a PDF saved from Word
  let bmId = 9000;
  function bookmark(name, xml) { const id = ++bmId; return `<w:bookmarkStart w:id="${id}" w:name="${name}"/>${xml}<w:bookmarkEnd w:id="${id}"/>`; }
  function link(anchor, runXml) { return `<w:hyperlink w:anchor="${anchor}" w:history="1">${runXml}</w:hyperlink>`; }
  function cell(content, w, o = {}) {
    let tcpr = `<w:tcW w:w="${w}" w:type="dxa"/>`;
    if (o.fill) tcpr += `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>`;
    if (o.span) tcpr += `<w:gridSpan w:val="${o.span}"/>`;
    if (o.vAlign) tcpr += `<w:vAlign w:val="${o.vAlign}"/>`;
    return `<w:tc><w:tcPr>${tcpr}</w:tcPr>${content || '<w:p/>'}</w:tc>`;
  }
  function table(widths, rows, o = {}) {
    const borders = o.noBorders
      ? '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>'
      : '<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:left w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:right w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/></w:tblBorders>';
    const tw = widths.reduce((a, b) => a + b, 0);
    const lr = o.cellLR ?? 80;
    let x = `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${tw}" w:type="dxa"/>${o.indent ? `<w:tblInd w:w="${o.indent}" w:type="dxa"/>` : ''}${borders}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="${lr}" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="${lr}" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
    rows.forEach((r, i) => {
      const hdr = o.header && i === 0;
      if (r && r.spanRow) { x += `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(r.xml, tw, { span: widths.length })}</w:tr>`; return; }
      x += `<w:tr><w:trPr><w:cantSplit/>${hdr ? '<w:tblHeader/>' : ''}</w:trPr>${r.map((c, j) => hdr
        ? cell(para(run(c), { style: 'TableTitle0' }), widths[j], { fill: '005DAA' })
        : (c && typeof c === 'object') ? cell(c.xml || para(run(c.text, { size: 9, bold: c.bold, color: c.color }), { spacing: [20, 20], align: c.align || 'left' }), widths[j], { vAlign: o.vAlign, fill: c.fill })
        : cell(typeof c === 'string' && c.startsWith('<w:') ? c : para(run(c, { size: 9 }), { spacing: [20, 20], align: 'left' }), widths[j], { vAlign: o.vAlign })).join('')}</w:tr>`;
    });
    return x + '</w:tbl>';
  }

  class Pkg {
    constructor(zip) { this.zip = zip; this.n = 0; this.rels = []; this.ct = []; }
    blankHF() {
      if (this.hf) return this.hf;
      const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
      this.zip.file('word/header_pp_a3.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${ns}><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p></w:hdr>`);
      this.zip.file('word/footer_pp_a3.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${ns}><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p></w:ftr>`);
      this.rels.push('<Relationship Id="rIdPPA3H" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header_pp_a3.xml"/>');
      this.rels.push('<Relationship Id="rIdPPA3F" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer_pp_a3.xml"/>');
      this.ct.push('<Override PartName="/word/header_pp_a3.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>');
      this.ct.push('<Override PartName="/word/footer_pp_a3.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>');
      return (this.hf = ['rIdPPA3H', 'rIdPPA3F']);
    }
    image(bytes, ext, wcm, hcm) {
      this.n++;
      const name = `pp_img${this.n}.${ext}`, rid = `rIdPP${this.n}`;
      this.zip.file('word/media/' + name, bytes);
      this.rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/>`);
      const cx = Math.round(wcm * EMU), cy = Math.round(hcm * EMU), id = 9000 + this.n;
      return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    }
  }
  // traffic-light rating for the schedule: Good green, Reasonable pale green, Minor yellow, Moderate amber, Major red
  const RATINGS = [
    { key: 'good', label: 'Good', fill: 'C6E8C2', ink: '1B5E20', action: 'No action required' },
    { key: 'reasonable', label: 'Reasonable', fill: 'E6F2C8', ink: '3E5A12', action: 'No action required' },
    { key: 'minor', label: 'Minor', fill: 'FFF2A8', ink: '6D5A00', action: 'Monitor' },
    { key: 'moderate', label: 'Moderate', fill: 'FFC98A', ink: '7A3E00', action: 'Action required' },
    { key: 'major', label: 'Major', fill: 'F4A6A6', ink: '8B0000', action: 'Action required' },
    { key: 'na', label: 'NA', fill: 'EDEFF2', ink: '4A4F55', action: 'Not applicable' }];
  function rating(c) { let k = String(c || '').trim().split(/\s+/)[0].toLowerCase(); if (k === 'significant') k = 'major'; if (k === 'n/a') k = 'na'; return RATINGS.find(r => r.key === k) || null; }
  function fitBox(w, h, bw, bh) { const k = Math.min(bw / w, bh / h); return [w * k, h * k]; }

  // A3 landscape, no margins, blank header and footer (the sheet carries its own title block and border)
  function a3Sect(pkg) {
    const [h, f] = pkg.blankHF();
    return `<w:sectPr><w:headerReference w:type="default" r:id="${h}"/><w:footerReference w:type="default" r:id="${f}"/><w:headerReference w:type="first" r:id="${h}"/><w:footerReference w:type="first" r:id="${f}"/><w:type w:val="nextPage"/><w:pgSz w:w="23811" w:h="16838" w:orient="landscape" w:code="8"/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/><w:cols w:space="720"/><w:docGrid w:linePitch="286"/></w:sectPr>`;
  }
  async function build(job, building, opts = {}) {
    const { project } = job;
    const progress = opts.progress || (() => {});
    const [tplBuf, parts] = await Promise.all([
      fetch('template.docx').then(r => r.arrayBuffer()),
      fetch('tpl-parts.json').then(r => r.json())
    ]);
    const zip = await JSZip.loadAsync(tplBuf);
    const pkg = new Pkg(zip);
    const levels = job.levels.filter(l => l.buildingId === building.id && !l.noReport).sort((a, b) => a.order - b.order); // unticked "In report" levels are left out
    const photosAll = job.photos.filter(p => p.buildingId === building.id && p.include !== false && !(job.levels.find(l => l.id === p.levelId) || {}).noReport).sort((a, b) => a.num - b.num);
    const T = Report.tokens(project, building, levels, photosAll);
    const fill = s => Report.fill(s, T);

    // ---------- body ----------
    let body = '';
    body += H(1, 'Introduction') + paras(fill(building.intro || project.intro || Report.DEFAULTS.intro));
    body += H(2, 'Purpose of this report') + paras(fill(project.purpose || Report.DEFAULTS.purpose));
    body += H(1, 'Scope and Limitations');
    body += H(2, 'Scope of inspection') + paras(fill(project.scope || Report.DEFAULTS.scope));
    const areas = levels.filter(l => photosAll.some(p => p.levelId === l.id));
    if (areas.length) { body += B('The following areas were inspected:', { keepNext: true }); body += areas.map(l => Bul(`${l.name} (${photosAll.filter(p => p.levelId === l.id).length} photographs)`)).join(''); }
    body += H(2, 'Assumptions') + (project.assumptions || Report.DEFAULTS.assumptions).split('\n').map(s => s.trim()).filter(Boolean).map(s => Bul(fill(s))).join('');
    body += H(2, 'Limitations of the report') + paras(fill(project.limitations || Report.DEFAULTS.limitations));
    body += H(1, 'Building Description') + paras(fill(building.description || Report.DEFAULTS.description));
    const facts = [['Building', building.name], ['Address', building.address || project.address], ['Storeys', building.storeys], ['Approximate age', building.age], ['Construction', building.construction], ['Inspection date', fmtDate(project.inspectionDate)], ['Inspected by', project.author], ['Weather', project.weather]].filter(r => r[1]);
    if (facts.length) body += table([3000, 7200], facts.map(([k, v]) => [para(run(k, { bold: true, size: 9 }), { spacing: [20, 20] }), String(v)]));
    body += H(1, 'Observations');
    body += paras(fill(building.observations || Report.autoObservations(building, levels, photosAll)));
    // summary of recorded items
    if (photosAll.length) {
      body += H(2, 'Schedule of photographs');
      body += B(`Table ${'1'}: Photographic record key. Photo locations and directions are shown on the photo location plans in Appendix A, and the photographs are in Appendix B.`, { keepNext: true });
      const rows = [['Photo', 'Location', 'Element', 'Observation', 'Condition', 'Action']];
      for (const p of photosAll) {
        const lv = levels.find(l => l.id === p.levelId), r = rating(p.condition);
        const numXml = para(bookmark(`tbl_${p.num}`, link(`ph_${p.num}`, run(String(p.num), { size: 9, color: '0563C1', underline: true }))), { spacing: [20, 20], align: 'center' });
        rows.push([{ xml: numXml }, lv ? lv.name : '', p.element || 'General', p.description || 'No description recorded.',
          { text: r ? r.label : 'Not rated', fill: r ? r.fill : 'F2F2F2', bold: !!r, color: r ? r.ink : '6D7278', align: 'center' },
          { text: r ? r.action : 'To be rated', align: 'left', color: r ? undefined : '6D7278' }]);
      }
      body += table([780, 1450, 1250, 3975, 1250, 1500], rows, { header: true });
      body += B('Condition ratings: Good and Reasonable, no action required. Minor, monitor at the next inspection. Moderate and Major, action required (repair or further investigation). NA, general view, not rated. Click a photo number to go to the photograph, and click the photo number under a photograph to come back to this table.', { italic: true, size: 8 });
    }
    body += H(1, 'Conclusions') + paras(fill(building.conclusions || project.conclusions || Report.DEFAULTS.conclusions));
    body += B('');
    // sign-off: the author's signature from the PP staff file (loaded on the phone), name and title as on PP fee proposals
    const sig = window.Staff && Staff.signature(project.author);
    let sigXml = '';
    if (sig && sig.png) { try { const bin = atob(sig.png.split(',').pop()), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const wcm = sig.wcm || 3.6; sigXml = para(pkg.image(u, 'png', wcm, wcm * (sig.h || 558) / (sig.w || 792)), { keepNext: true, spacing: [60, 0] }); } catch (e) { console.warn('signature', e); } }
    const aTitle = project.authorTitle || (window.Staff && Staff.title(project.author)) || '';
    body += B('Prepared by:', { keepNext: true }) + sigXml + B(sig ? String(project.author || '').toUpperCase() : (project.author || ''), { bold: true, keepNext: true }) + ((project.authorQuals != null ? project.authorQuals : (window.Staff && Staff.quals(project.author))) ? B(project.authorQuals != null ? project.authorQuals : Staff.quals(project.author), { keepNext: true, size: 9 }) : '') + B(aTitle, { keepNext: true }) + B('Projex Partners Pty Ltd');

    // ---------- appendices ----------
    const appx = [];
    let figs = '', a3 = null;
    let fi = 0;
    // Appendix A: the A3 title-blocked photo location plan sheets (same as the PDF set), each on its own A3 landscape page
    const sheets = [];
    for (const l of levels) for (const sh of Maps.levelSheets(job, l, photosAll.filter(p => p.levelId === l.id))) sheets.push({ building, ...sh });
    if (sheets.length) {
      try {
        progress('Drawing A3 photo plans');
        Maps.applyScales(building, sheets);
        const bytes = await Maps.buildPdf(job, sheets, { title: building.name, date: (project.reportDate ? new Date(project.reportDate) : new Date()).toLocaleDateString('en-AU') });
        a3 = await Maps.pdfToJpegs(bytes, 250, progress);
      } catch (e) { console.warn('A3 sheets failed, using figures', e); a3 = null; }
    }
    if (a3 && a3.length) {
      // the appendix sub-heading already ends its own section, so the sheets follow as an A3 landscape section with no margins, header or footer,
      // so each sheet prints at 100% like the PDF (the drawing scale stays true)
      a3.forEach((im, i) => {
        const last = i === a3.length - 1;
        const pic = pkg.image(im.bytes, 'jpeg', 41.9, 41.9 * im.h / im.w);
        figs += `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/>${i ? '<w:pageBreakBefore/>' : ''}${last ? a3Sect(pkg) : ''}</w:pPr>${pic}</w:p>`;
      });
    } else {
    for (const l of levels) {
      for (const sh of Maps.levelSheets(job, l, photosAll.filter(p => p.levelId === l.id))) {
      const { plan, photos: lp } = sh, lname = sh.level.name;
      fi++;
      progress(`Drawing plan ${lname}`);
      const c = await Maps.renderCanvas(plan, lp, { maxW: 2400, fade: 0.8 });
      const blob = await canvasBlob(c, 'image/jpeg', 0.88);
      const [w, h] = fitBox(c.width, c.height, 18.0, 22.0);
      figs += para(pkg.image(new Uint8Array(await blob.arrayBuffer()), 'jpeg', w, h), { align: 'center', keepNext: true, pageBreakBefore: fi > 1 });
      figs += para(run(`Figure A${fi}: ${building.name}, ${lname} - photo locations and directions`, { bold: true, size: 9 }), { align: 'center', spacing: [80, 200] });
      }
    }
    if (!fi) figs = B('No photo location plans recorded.');
    else figs += B('Each numbered marker shows where a photograph was taken and the arrow shows the direction of view. An editable PDF of these plans is issued with this report.', { italic: true, size: 8 });
    }
    appx.push({ title: 'Photo Location Plans', content: figs });

    let rec = '';
    const perRow = opts.perRow || project.perRow || 2;
    // 2 per row: the photo table reaches 6 mm into each side margin and the cells have thin padding, so photos are as large as a
    // 2 x 2 page allows (landscape about 9.5 cm wide, portrait up to 9.8 cm tall)
    const OUT = perRow === 1 ? 0 : 340, TW = 10205 + 2 * OUT, colW = Math.floor(TW / perRow), LR = perRow === 1 ? 80 : 40;
    const boxW = perRow === 1 ? 15.5 : (colW - 2 * LR) / 567 - 0.05, boxH = perRow === 1 ? 11.5 : 9.8;
    let first = true, done = 0;
    for (const l of levels) {
      const lp = photosAll.filter(p => p.levelId === l.id);
      if (!lp.length) continue;
      // the level heading starts each level on a new page; it sits above the table (not in an extra empty paragraph), so it takes no extra
      // height and cannot leave a blank page between levels
      rec += para(run(`${building.name} - ${l.name}`, { bold: true, color: '005DAA', size: 11 }), { keepNext: true, pageBreakBefore: !first, spacing: [0, 200] });
      first = false;
      const rows = [];
      for (let i = 0; i < lp.length; i += perRow) {
        const row = [];
        for (let j = 0; j < perRow; j++) {
          const p = lp[i + j];
          if (!p) { row.push('<w:p/>'); continue; }
          done++; progress(`Adding photo ${done} of ${photosAll.length}`);
          let im = '';
          const pb = window.photoBlob ? await window.photoBlob(p) : p.blob;
          if (pb) {
            const [w, h] = fitBox(p.w || 4, p.h || 3, boxW, boxH);
            const jb = await reportJpeg(pb);
            im = jb ? para(pkg.image(jb, 'jpeg', w, h), { align: 'center', keepNext: true, spacing: [0, 60] }) : para(run('[Image not available on this device]', { size: 9, color: 'D62828' }), { align: 'center', keepNext: true, spacing: [600, 600] });
          }
          const meta = [l.name, p.element, /^n\/?a$/i.test(p.condition || '') ? '' : String(p.condition || '').replace(/^Significant/i, 'Major'), p.dir != null && job.plans.find(x => x.id === Maps.photoPlanId(p, l)) ? 'looking ' + Maps.compassName(Maps.bearingFromScreen(job.plans.find(x => x.id === Maps.photoPlanId(p, l)), p.dir)).replace(/^N$/, 'north').replace(/^S$/, 'south').replace(/^E$/, 'east').replace(/^W$/, 'west') : ''].filter(Boolean).join('  |  ');
          const cap = para(bookmark(`ph_${p.num}`, link(`tbl_${p.num}`, run(`Photo ${p.num}`, { bold: true, color: 'D62828', size: 9 }))) + run((p.caption || p.description) ? `: ${p.caption || p.description}` : '', { size: 9 }), { spacing: [0, 20], align: 'center' })
            + para(run(meta, { size: 7.5, color: '6D7278' }), { spacing: [0, 240], align: 'center' });
          row.push(im + cap);
        }
        rows.push(row);
      }
      rec += table(Array(perRow).fill(colW), rows, { noBorders: true, vAlign: 'top', indent: -OUT, cellLR: LR });
    }
    if (!rec) rec = B('No photographs recorded.');
    appx.push({ title: 'Photographic Record', content: rec });

    const letters = 'ABCDEFGH';
    const appxXml = appx.map((a, i) => {
      const hd = parts.appxHeading.replace(/<w:bookmark(Start|End)[^>]*\/>/g, '').replace(/>Appendix A</, `>Appendix ${letters[i]}<`);
      let sub = parts.appxSub.replace(/<w:bookmark(Start|End)[^>]*\/>/g, '').replace(/<w:r(?: [^>]*)?>(?:(?!<\/w:r>).)*<\/w:r>/gs, '');
      sub = sub.replace(/<\/w:p>$/, `${run(a.title)}</w:p>`);
      if (a3 && a3.length) sub = sub.replace(/(<w:sectPr[^>]*>)/, '$1<w:headerReference w:type="default" r:id="rId21"/>'); // not the blank A3 header
      return hd + sub + a.content;
    }).join('');
    const appxList = appx.map((a, i) => para(run(`Appendix ${letters[i]}\t${a.title}`), { style: 'BodyText' })).join('');

    // ---------- assemble ----------
    const MARK = n => new RegExp(`<w:p>(?:(?!<w:p>).)*?\\{\\{${n}\\}\\}(?:(?!<w:p>).)*?</w:p>`, 's');
    let doc = await zip.file('word/document.xml').async('string');
    doc = doc.replace(MARK('BODY'), () => body).replace(MARK('APPENDICES'), () => appxXml).replace(MARK('APPX_LIST'), () => appxList);
    if (a3 && a3.length) { // the A3 section has blank headers: the last section names the appendix header and footer again so it does not inherit them
      const k = doc.lastIndexOf('<w:sectPr'), e = doc.indexOf('>', k) + 1;
      doc = doc.slice(0, e) + '<w:headerReference w:type="default" r:id="rId21"/><w:footerReference w:type="default" r:id="rId22"/>' + doc.slice(e);
    }
    const today = new Date();
    const V = {
      REPORT_DESC: project.reportType || 'Building Condition Report',
      PROJECT_NAME: [building.name, building.address || project.address].filter(Boolean).join(', '),
      CLIENT_REF: building.clientRef || project.clientRef || '',
      CLIENT: project.client || '',
      MONTH_YEAR: (project.reportDate ? new Date(project.reportDate) : today).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' }),
      REV: 'Rev ' + (building.rev || project.rev || 'A'),
      PROJECT_NO: building.reportNo || project.projectNo || '',
      REV_DATE: (project.reportDate ? new Date(project.reportDate) : today).toLocaleDateString('en-AU'),
      REV_DETAILS: project.revDetails || (building.rev || project.rev || 'A') === 'A' ? (project.revDetails || 'Issued for information') : project.revDetails,
      AUTHOR: ini(project.author), CHECKED: ini(project.checked), APPROVED: ini(project.approved)
    };
    V.REV = (building.rev || project.rev || 'A');
    const rep = s => s.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => k in V ? esc(V[k]) : m);
    // REV on cover/footer shows "Rev X"; in the issue table it shows the code alone
    doc = doc.replace('{{REV}}', esc('Rev ' + V.REV));
    // cover: building name on one line, then the whole address on its own line
    { const nm = building.name || '', ad = building.address || project.address || ''; if (nm && ad) {
      // the cover box is linked to the document properties, which hold one line only: unlink it so Word keeps the line break
      const k = doc.indexOf('<w:alias w:val="PROJECT NAME"/>'), e = k < 0 ? -1 : doc.indexOf('</w:sdtPr>', k);
      if (e > 0) doc = doc.slice(0, k) + doc.slice(k, e).replace(/<w:dataBinding[^>]*\/>/, '').replace('<w:text/>', '<w:text w:multiLine="1"/>') + doc.slice(e);
      doc = doc.replace('<w:t>{{PROJECT_NAME}}</w:t>', () => `<w:t>${esc(nm)}</w:t><w:br/><w:t>${esc(ad)}</w:t>`);
    } }
    zip.file('word/document.xml', rep(doc));
    for (const f of Object.keys(zip.files)) {
      if (/^word\/footer\d+\.xml$/.test(f)) { const x = await zip.file(f).async('string'); zip.file(f, rep(x.replace(/\{\{REV\}\}/g, 'Rev {{REV}}'))); }
    }
    const item1 = await zip.file('customXml/item1.xml').async('string');
    zip.file('customXml/item1.xml', rep(item1.replace('{{REV}}', 'Rev {{REV}}')));
    const core = await zip.file('docProps/core.xml').async('string');
    zip.file('docProps/core.xml', rep(core));
    let rels = await zip.file('word/_rels/document.xml.rels').async('string');
    rels = rels.replace('</Relationships>', pkg.rels.join('') + '</Relationships>');
    zip.file('word/_rels/document.xml.rels', rels);
    let ct = await zip.file('[Content_Types].xml').async('string');
    if (!/Extension="jpeg"/i.test(ct)) ct = ct.replace('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">', '$&<Default Extension="jpeg" ContentType="image/jpeg"/>');
    ct = ct.replace('</Types>', pkg.ct.join('') + '</Types>');
    if (!/Extension="png"/i.test(ct)) ct = ct.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>');
    zip.file('[Content_Types].xml', ct);
    progress('Compressing');
    return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE', compressionOptions: { level: 3 } });
  }
  function ini(n) { return (window.Staff && Staff.initials(n)) || initials(n); }
  function initials(n) { return String(n || '').split(/\s+/).filter(Boolean).map(s => s[0].toUpperCase()).join(''); }
  return { build };
})();
