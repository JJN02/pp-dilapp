/* Word report built on the Projex Partners template (template.docx) with JSZip. */
const Docx = (() => {
  const EMU = 360000; // per cm
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function run(text, o = {}) {
    let rpr = '';
    if (o.bold) rpr += '<w:b/>';
    if (o.italic) rpr += '<w:i/>';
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

  function cell(content, w, o = {}) {
    let tcpr = `<w:tcW w:w="${w}" w:type="dxa"/>`;
    if (o.fill) tcpr += `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>`;
    if (o.vAlign) tcpr += `<w:vAlign w:val="${o.vAlign}"/>`;
    return `<w:tc><w:tcPr>${tcpr}</w:tcPr>${content || '<w:p/>'}</w:tc>`;
  }
  function table(widths, rows, o = {}) {
    const borders = o.noBorders
      ? '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>'
      : '<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:left w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:right w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="A6A6A6"/></w:tblBorders>';
    const tw = widths.reduce((a, b) => a + b, 0);
    let x = `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${tw}" w:type="dxa"/>${borders}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
    rows.forEach((r, i) => {
      const hdr = o.header && i === 0;
      x += `<w:tr><w:trPr><w:cantSplit/>${hdr ? '<w:tblHeader/>' : ''}</w:trPr>${r.map((c, j) => hdr
        ? cell(para(run(c), { style: 'TableTitle0' }), widths[j], { fill: '005DAA' })
        : cell(typeof c === 'string' && c.startsWith('<w:') ? c : para(run(c, { size: 9 }), { spacing: [20, 20], align: 'left' }), widths[j], { vAlign: o.vAlign })).join('')}</w:tr>`;
    });
    return x + '</w:tbl>';
  }

  class Pkg {
    constructor(zip) { this.zip = zip; this.n = 0; this.rels = []; }
    image(bytes, ext, wcm, hcm) {
      this.n++;
      const name = `pp_img${this.n}.${ext}`, rid = `rIdPP${this.n}`;
      this.zip.file('word/media/' + name, bytes);
      this.rels.push(`<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${name}"/>`);
      const cx = Math.round(wcm * EMU), cy = Math.round(hcm * EMU), id = 9000 + this.n;
      return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
    }
  }
  function fitBox(w, h, bw, bh) { const k = Math.min(bw / w, bh / h); return [w * k, h * k]; }

  async function build(job, building, opts = {}) {
    const { project } = job;
    const progress = opts.progress || (() => {});
    const [tplBuf, parts] = await Promise.all([
      fetch('template.docx').then(r => r.arrayBuffer()),
      fetch('tpl-parts.json').then(r => r.json())
    ]);
    const zip = await JSZip.loadAsync(tplBuf);
    const pkg = new Pkg(zip);
    const levels = job.levels.filter(l => l.buildingId === building.id).sort((a, b) => a.order - b.order);
    const photosAll = job.photos.filter(p => p.buildingId === building.id && p.include !== false).sort((a, b) => a.num - b.num);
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
      const rows = [['Photo', 'Location', 'Element', 'Observation', 'Condition']];
      for (const p of photosAll) {
        const lv = levels.find(l => l.id === p.levelId);
        rows.push([String(p.num), lv ? lv.name : '', p.element || '', p.description || '', p.condition || '']);
      }
      body += table([800, 1700, 1500, 4900, 1300], rows, { header: true });
    }
    body += H(1, 'Conclusions') + paras(fill(building.conclusions || project.conclusions || Report.DEFAULTS.conclusions));
    body += B('');
    body += B('Prepared by:', { keepNext: true }) + B(project.author || '', { bold: true, keepNext: true }) + B(project.authorTitle || '', { keepNext: true }) + B('Projex Partners Pty Ltd');

    // ---------- appendices ----------
    const appx = [];
    let figs = '';
    let fi = 0;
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
    appx.push({ title: 'Photo Location Plans', content: figs });

    let rec = '';
    const perRow = opts.perRow || project.perRow || 2;
    const TW = 10205, colW = Math.floor(TW / perRow);
    const boxW = perRow === 1 ? 15.5 : 8.6, boxH = perRow === 1 ? 11.5 : 7.0;
    let first = true, done = 0;
    for (const l of levels) {
      const lp = photosAll.filter(p => p.levelId === l.id);
      if (!lp.length) continue;
      rec += para(run(`${building.name} - ${l.name}`, { bold: true, color: '005DAA', size: 11 }), { keepNext: true, pageBreakBefore: !first, spacing: [0, 120] });
      first = false;
      const rows = [];
      for (let i = 0; i < lp.length; i += perRow) {
        const row = [];
        for (let j = 0; j < perRow; j++) {
          const p = lp[i + j];
          if (!p) { row.push('<w:p/>'); continue; }
          done++; progress(`Adding photo ${done} of ${photosAll.length}`);
          let im = '';
          if (p.blob) {
            const [w, h] = fitBox(p.w || 4, p.h || 3, boxW, boxH);
            im = para(pkg.image(new Uint8Array(await p.blob.arrayBuffer()), 'jpeg', w, h), { align: 'center', keepNext: true, spacing: [60, 40] });
          }
          const meta = [l.name, p.element, p.condition, p.dir != null && job.plans.find(x => x.id === Maps.photoPlanId(p, l)) ? 'looking ' + Maps.compassName(Maps.bearingFromScreen(job.plans.find(x => x.id === Maps.photoPlanId(p, l)), p.dir)).replace(/^N$/, 'north').replace(/^S$/, 'south').replace(/^E$/, 'east').replace(/^W$/, 'west') : ''].filter(Boolean).join('  |  ');
          const cap = para(run(`Photo ${p.num}`, { bold: true, color: 'D62828', size: 9 }) + run(p.description ? `  ${p.description}` : '', { size: 9 }), { spacing: [0, 0], align: 'left' })
            + para(run(meta, { size: 7.5, color: '6D7278' }), { spacing: [0, 160], align: 'left' });
          row.push(im + cap);
        }
        rows.push(row);
      }
      rec += table(Array(perRow).fill(colW), rows, { noBorders: true, vAlign: 'top' });
    }
    if (!rec) rec = B('No photographs recorded.');
    appx.push({ title: 'Photographic Record', content: rec });

    const letters = 'ABCDEFGH';
    const appxXml = appx.map((a, i) => {
      const hd = parts.appxHeading.replace(/<w:bookmark(Start|End)[^>]*\/>/g, '').replace(/>Appendix A</, `>Appendix ${letters[i]}<`);
      let sub = parts.appxSub.replace(/<w:bookmark(Start|End)[^>]*\/>/g, '').replace(/<w:r(?: [^>]*)?>(?:(?!<\/w:r>).)*<\/w:r>/gs, '');
      sub = sub.replace(/<\/w:p>$/, `${run(a.title)}</w:p>`);
      return hd + sub + a.content;
    }).join('');
    const appxList = appx.map((a, i) => para(run(`Appendix ${letters[i]}\t${a.title}`), { style: 'BodyText' })).join('');

    // ---------- assemble ----------
    const MARK = n => new RegExp(`<w:p>(?:(?!<w:p>).)*?\\{\\{${n}\\}\\}(?:(?!<w:p>).)*?</w:p>`, 's');
    let doc = await zip.file('word/document.xml').async('string');
    doc = doc.replace(MARK('BODY'), () => body).replace(MARK('APPENDICES'), () => appxXml).replace(MARK('APPX_LIST'), () => appxList);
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
      AUTHOR: initials(project.author), CHECKED: initials(project.checked), APPROVED: initials(project.approved)
    };
    V.REV = (building.rev || project.rev || 'A');
    const rep = s => s.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => k in V ? esc(V[k]) : m);
    // REV on cover/footer shows "Rev X"; in the issue table it shows the code alone
    doc = doc.replace('{{REV}}', esc('Rev ' + V.REV));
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
    zip.file('[Content_Types].xml', ct);
    progress('Compressing');
    return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE', compressionOptions: { level: 3 } });
  }
  function initials(n) { return String(n || '').split(/\s+/).filter(Boolean).map(s => s[0].toUpperCase()).join(''); }
  return { build };
})();
