/* Report text defaults, tokens, offline wording tidy, and optional AI wording (Claude). */
const Report = {
  DEFAULTS: {
    intro: `At the request of {client}, Projex Partners Pty Ltd carried out a visual inspection of {building}{at_address} on {date}. The inspection was undertaken to record the existing condition of the building prior to the commencement of construction works at {site}.

This report records the condition of the building elements observed at the time of the inspection. It includes photographic records of the areas inspected and a qualitative description of the defects observed. The location and direction of each photograph are shown on the photo location plans in Appendix A, and the photographs are presented in Appendix B.`,
    purpose: `This report is a record of the condition of the building at a point in time and provides a reference against which any change in condition during or after the adjacent construction works can be assessed. It is intended to be read as a dilapidation (condition) record and does not provide an assessment of the causes of defects or the means of rectification.`,
    scope: `The inspection was a non-invasive visual inspection of the building elements that were readily accessible on the day of the inspection. External areas were inspected from ground level or from the floor level of the areas to which access was available. Internal areas were inspected where access was provided by the owner or occupant at the time of the inspection.`,
    assumptions: `The inspection was limited to a visual inspection only. No destructive or non-destructive testing was undertaken.
External inspections were conducted from ground level or accessible floor levels only.
Internal areas were inspected only where access was available on the day of the inspection.
Not all defects observed were photographed where they were repetitive in nature; representative examples have been recorded.
No comment is made on the possible causes of the defects observed or on methods of rectification.
Crack widths noted are approximate and were estimated visually or with a crack width gauge where practical.`,
    limitations: `Projex Partners has exercised due skill, care and attention in preparing this report and considers the extent of the inspection to be reasonable having regard to its defined purpose. The inspection does not cover defects in areas that were inaccessible or concealed by finishes, furniture, stored goods or vegetation, or defects that were not reasonably discoverable by visual inspection.

This report has been prepared solely for the use of {client}. Projex Partners does not accept any legal liability or responsibility for the use of this report for any purpose other than that for which it was commissioned. Any third party wishing to rely on material within this report should first contact Projex Partners for advice that takes into account that party's particular circumstances.`,
    description: `{Building} is located{at_address}{adjacent}.{construction_sentence} Details of the construction and age of the building have been inferred from visual observation and available drawing information only.`,
    conclusions: `The areas of {building} included in this inspection generally exhibited defects that would be classed as minor and that are consistent with a building of its age and type of construction. The defects identified during the inspection are recorded in the photographic record in Appendix B. No significant structural defects were observed in the areas inspected on the day of the inspection.

This report is a record of the condition of the building at a point in time and provides a reference for future comparison in qualitative terms. Monitoring of the defects recorded, in particular existing cracking adjacent to the construction site, is recommended for the duration of the adjacent works.`
  },
  ELEMENTS: ['Wall', 'Floor / slab', 'Ceiling / soffit', 'Column', 'Beam', 'Facade', 'Window / glazing', 'Roof', 'Stair', 'Balustrade', 'Paving / footpath', 'Kerb / road', 'Retaining wall', 'Fence / boundary', 'Services', 'General view'],
  CONDITIONS: ['Good', 'Reasonable', 'Minor defect', 'Moderate defect', 'Major defect', 'NA'],
  CONSTRUCTION: ['Domestic timber frame with lightweight cladding', 'Brick veneer (timber frame)', 'Double brick', 'Concrete block masonry', 'Reinforced concrete frame with masonry infill', 'Reinforced concrete frame with precast panels', 'Reinforced concrete frame with lightweight cladding', 'Steel portal frame', 'Timber frame on suspended timber floor', 'Concrete slab on ground with timber frame'],
  AGES: ['Pre-1950', '1950s to 1970s', '1980s to 1990s', '2000s', '2010s', 'Less than 10 years', 'Less than 5 years', 'New (under construction)'],
  WEATHER: ['Fine', 'Sunny', 'Overcast', 'Showers', 'Rain', 'Windy', 'Humid', 'Hot'],
  // "2 Storey Residential House" reads as "the 2 Storey Residential House"; street-address names and names already starting with "The" are left alone.
  theName(n) {
    n = String(n || '').trim(); if (!n) return 'the building';
    if (/^the\s/i.test(n) || /\b(st|street|rd|road|ave|avenue|tce|terrace|dr|drive|ct|court|pde|parade|lane|ln|pl|place|cres|crescent|hwy|highway|bvd|blvd|boulevard|way|close|cl|esp|esplanade)\.?$/i.test(n)) return n;
    return 'the ' + n;
  },
  cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; },
  // Only a dilapidation report sits next to a separate development site; a building condition report of the site itself has no "adjacent to".
  adjacentTo(project, building) {
    const norm = x => String(x || '').toLowerCase().replace(/\bstreet\b/g, 'st').replace(/\broad\b/g, 'rd').replace(/[^a-z0-9]/g, '');
    const site = project.site || project.name || '', addr = building.address || project.address || '';
    if (!site || /^building condition/i.test(project.reportType || 'Building Condition Report')) return '';
    const a = norm(addr), t = norm(site);
    if (t && a && (t === a || a.startsWith(t) || t.startsWith(a))) return '';
    return site;
  },
  constructionSentence(c) {
    c = String(c || '').trim().replace(/\.$/, ''); if (!c) return '';
    if (!/^[A-Z]{2}/.test(c)) c = c.charAt(0).toLowerCase() + c.slice(1);
    return ` The building construction was observed to be ${c}.`;
  },
  tokens(project, building, levels, photos) {
    const addr = building.address || project.address || '';
    return {
      client: project.client || 'the client', building: this.theName(building.name), Building: this.cap(this.theName(building.name)), address: addr, at_address: addr ? ` at ${addr}` : '',
      adjacent: this.adjacentTo(project, building) ? `, adjacent to ${this.adjacentTo(project, building)}` : '',
      construction: building.construction || '', construction_sentence: this.constructionSentence(building.construction),
      site: project.site || project.name || 'the development site', date: fmtDate(project.inspectionDate) || 'the date of inspection',
      company: 'Projex Partners Pty Ltd', levels: levels.map(l => l.name).join(', '), photos: String(photos.length)
    };
  },
  fill(s, T) { return String(s || '').replace(/\{(\w+)\}/g, (m, k) => k in T ? T[k] : m); },
  autoObservations(building, levels, photos) {
    if (!photos.length) return 'No observations recorded.';
    const out = [];
    const lv = levels.filter(l => photos.some(p => p.levelId === l.id));
    out.push(`A total of ${photos.length} photographs were recorded across ${lv.length} area${lv.length === 1 ? '' : 's'} of ${this.theName(building.name)} (${lv.map(l => l.name).join(', ')}). The observations for each area are summarised below and the individual defects are described in the schedule of photographs.`);
    for (const l of lv) {
      const ps = photos.filter(p => p.levelId === l.id);
      const byCond = {}; ps.forEach(p => { const c = p.condition || 'Not rated'; if (c === 'NA') return; byCond[c] = (byCond[c] || 0) + 1; });
      const els = [...new Set(ps.flatMap(p => String(p.element || '').split(/\s*,\s*/)).filter(Boolean))];
      const sig = ps.filter(p => /Major|Significant|Moderate/.test(p.condition || ''));
      let t = `${l.name}: ${ps.length} photograph${ps.length === 1 ? ' was' : 's were'} recorded`;
      if (els.length) t += `, covering ${els.map(e => e.toLowerCase()).join(', ')}`;
      t += '.';
      const cs = Object.entries(byCond).filter(([c]) => c !== 'Not rated').map(([c, n]) => `${n} ${c.toLowerCase()}${n > 1 && c !== 'Good' ? 's' : ''}`);
      if (cs.length) t += ` Recorded condition: ${cs.join(', ')}.`;
      if (sig.length) t += ` Refer to Photo${sig.length > 1 ? 's' : ''} ${sig.map(p => p.num).join(', ')} for the more notable defects.`;
      out.push(t);
    }
    return out.join('\n\n');
  }
};

const Wording = {
  // Offline clean-up of dictated text into report style.
  tidy(t) {
    let s = ' ' + String(t || '').replace(/\s+/g, ' ').trim() + ' ';
    const rep = [
      [/\b(um+|uh+|erm|ah)\b,?/gi, ''], [/\byou know,?\s*/gi, ''], [/\b(sort of|kind of)\s+/gi, ''], [/\bbasically,?\s*/gi, ''],
      [/\b(i can see|i see|we can see|we have got|we've got|i've got|there's|there is|there are|i think|i reckon|we have|looks like)\s+/gi, ''],
      [/\bpoint (\w+)/gi, (m, w) => { const n = NUM[w.toLowerCase()]; return n != null ? '.' + n : m; }],
      [/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|hundred)\b(?=\s*(mm|mil|millimet|metre|meter|m\b|%|percent|deg))/gi, w => NUM[w.toLowerCase()]],
      [/(\d)\s*\.\s*(\d)/g, '$1.$2'], [/(^|\s)\.(\d)/g, '$10.$2'],
      [/(\d)\s*(mils?|millimet(?:re|er)s?)\b/gi, '$1 mm'], [/(\d)\s*(met(?:re|er)s?)\b/gi, '$1 m'], [/(\d)\s*(percent|per cent)\b/gi, '$1%'],
      [/(\d)\s*(degrees?)\b/gi, '$1°'], [/\bapprox\.?\s/gi, 'approximately '],
      [/\bsoffet\b/gi, 'soffit'], [/\bspalding\b/gi, 'spalling'], [/\befflorescents\b/gi, 'efflorescence'], [/\bre-?bar\b/gi, 'reinforcement'],
      [/\bcolumbs?\b/gi, 'column'], [/\bfacade\b/gi, 'façade'], [/\bhair ?line\b/gi, 'hairline']
    ];
    for (const [a, b] of rep) s = s.replace(a, b);
    s = s.replace(/\s+([,.;:])/g, '$1').replace(/\s+/g, ' ').trim();
    s = s.replace(/(^|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase());
    if (s && !/[.!?]$/.test(s)) s += '.';
    return s;
  },
  key() { try { return localStorage.getItem('pp_api_key') || ''; } catch (e) { return ''; } },
  enabled() { return !!this.key() && navigator.onLine !== false; },
  async client() {
    if (this._c && this._ck === this.key()) return this._c;
    const mod = await import('https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.17.0/+esm');
    const Anthropic = mod.default || mod.Anthropic;
    this._c = new Anthropic({ apiKey: this.key(), dangerouslyAllowBrowser: true }); this._ck = this.key();
    return this._c;
  },
  STYLE: `You write for Projex Partners, a Brisbane structural engineering consultancy, in the voice of a senior structural engineer preparing a building condition (dilapidation) report. Write in Australian English, third person, past tense for the inspection ("was observed"), concise and factual. Use standard terminology (e.g. hairline cracking, spalling, efflorescence, delamination, corrosion staining, displacement, trip hazard, shrinkage cracking, construction joint). Give approximate crack widths in mm and lengths in m where the note states them. Record only what the note states; never add defects, causes, locations or numbers that are not in the note, and do not recommend repairs.`,
  async _ask(system, user, schema, effort = 'low') {
    const c = await this.client();
    const req = {
      model: 'claude-opus-5-5', max_tokens: 16000, output_config: { effort },
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      system, messages: [{ role: 'user', content: user }]
    };
    if (schema) req.output_config.format = { type: 'json_schema', schema };
    const res = await c.beta.messages.create(req);
    if (res.stop_reason === 'refusal') throw new Error('The wording service declined this text.');
    const txt = res.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
    return schema ? JSON.parse(txt) : txt;
  },
  async polish(text, ctx = {}) {
    const t = this.tidy(text);
    if (!this.enabled() || !t) return t;
    const user = `Rewrite this dictated site note as one photo caption of at most two sentences. Output only the caption.\nArea: ${ctx.level || '-'}${ctx.element ? '\nElement: ' + ctx.element : ''}${ctx.condition ? '\nCondition rating: ' + ctx.condition : ''}\nNote: ${text}`;
    return await this._ask(this.STYLE, user);
  },
  async harmonise(items) {
    // items: [{id, num, text, level}] -> {id: text}
    const schema = { type: 'object', properties: { captions: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, caption: { type: 'string' } }, required: ['id', 'caption'], additionalProperties: false } } }, required: ['captions'], additionalProperties: false };
    const user = `These photo captions were written by different inspectors for one report. Rewrite every caption so they read as if one engineer wrote them all: the same tense, terminology, units and sentence pattern (element and location first, then the defect and its extent). Keep each caption's facts exactly; keep them short. Return every id.\n\n${JSON.stringify(items.map(i => ({ id: i.id, photo: i.num, area: i.level, caption: i.text })))}`;
    const out = await this._ask(this.STYLE, user, schema, 'medium');
    const m = {}; (out.captions || []).forEach(c => { m[c.id] = c.caption; }); return m;
  },
  async draftSections(building, project, levels, photos) {
    const schema = { type: 'object', properties: { description: { type: 'string' }, observations: { type: 'string' }, conclusions: { type: 'string' } }, required: ['description', 'observations', 'conclusions'], additionalProperties: false };
    const user = `Draft three sections of the building condition report for ${building.name}${building.address ? ' at ' + building.address : ''}, next to the development site at ${project.site || project.name}. Inspection date: ${fmtDate(project.inspectionDate) || 'not given'}.
Known building facts (may be blank): storeys ${building.storeys || '?'}, age ${building.age || '?'}, construction ${building.construction || '?'}, notes: ${building.notes || '-'}.
Photo captions by area:
${levels.map(l => { const ps = photos.filter(p => p.levelId === l.id); return ps.length ? `${l.name}:\n` + ps.map(p => `  Photo ${p.num}${p.element ? ' [' + p.element + ']' : ''}${p.condition ? ' (' + p.condition + ')' : ''}: ${p.description || ''}`).join('\n') : ''; }).filter(Boolean).join('\n')}

description: one paragraph describing the building from the facts above only; say details are inferred from visual observation.
observations: one paragraph per area, summarising the defects recorded with photo numbers in brackets, e.g. "(Photos 4 to 7)". Separate paragraphs with a blank line.
conclusions: two short paragraphs: overall condition and whether any significant structural defects were observed, then a statement that the report is a point-in-time record and monitoring of recorded defects is recommended during the adjacent works.
Model the tone on this earlier report: "The building exhibited mainly minor defects and minor cracking, typically characteristic of a building of its age. Cracking generally observed within the building structure was in the order of 0.1 - 0.3 mm in width with no significant structural defects observed."`;
    return await this._ask(this.STYLE, user, schema, 'medium');
  }
};
const NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100 };
