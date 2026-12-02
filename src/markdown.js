'use strict';

const CareerMarkdown = (() => {
  function parseFrontmatter(raw) {
    const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!match) return { meta: {}, body: raw };
    const meta = {};
    for (const line of match[1].split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const colon = trimmed.indexOf(':');
      if (colon === -1) continue;
      const key = trimmed.slice(0, colon).trim();
      const valStr = trimmed.slice(colon + 1).trim();
      if (!valStr) {
        meta[key] = '';
      } else if (valStr.startsWith('[') && valStr.endsWith(']')) {
        try {
          meta[key] = JSON.parse(valStr);
        } catch {
          meta[key] = valStr
            .slice(1, -1)
            .split(',')
            .map(s => s.trim().replace(/^["']|["']$/g, ''))
            .filter(Boolean);
        }
      } else if ((valStr.startsWith('"') && valStr.endsWith('"')) || (valStr.startsWith("'") && valStr.endsWith("'"))) {
        try {
          meta[key] = JSON.parse(valStr.startsWith("'") ? `"${valStr.slice(1, -1).replace(/"/g, '\\"')}"` : valStr);
        } catch {
          meta[key] = valStr.slice(1, -1);
        }
      } else {
        meta[key] = valStr;
      }
    }
    return { meta, body: match[2] };
  }
  
  function parseSections(body) {
    const sections = {};
    let current = null;
    for (const line of body.split(/\r?\n/)) {
      const h2 = line.match(/^##\s+(.+?)\s*$/);
      if (h2) {
        current = h2[1].trim();
        sections[current] = [];
      } else if (current !== null) {
        sections[current].push(line);
      }
    }
    for (const k of Object.keys(sections)) {
      sections[k] = sections[k].join('\n').trim();
    }
    return sections;
  }
  
  function parseBilingualParagraphs(text) {
    if (!text) return { en: '', zh: '' };
    const blocks = text.split(/\r?\n\s*\r?\n/).map(b => b.trim()).filter(Boolean);
    const enList = [];
    const zhList = [];
    for (const block of blocks) {
      const lines = block.split(/\r?\n/);
      const enLines = [];
      const zhLines = [];
      for (const l of lines) {
        const q = l.match(/^\s*>\s?(.*)$/);
        if (q) zhLines.push(q[1].trim());
        else if (l.trim()) enLines.push(l.trim());
      }
      if (enLines.length) {
        enList.push(enLines.join(' '));
        zhList.push(zhLines.join(' '));
      }
    }
    return { en: enList.join('\n\n'), zh: zhList.join('\n\n') };
  }
  
  function parseBilingualList(text) {
    if (!text) return { en: '', zh: '' };
    const enList = [];
    const zhList = [];
    for (const rawLine of text.split(/\r?\n/)) {
      const bullet = rawLine.match(/^\s*-\s+(.*)$/);
      if (bullet) {
        enList.push(bullet[1].trim());
        zhList.push('');
        continue;
      }
      const quote = rawLine.match(/^\s*>\s?(.*)$/);
      if (quote && enList.length > 0) {
        const idx = zhList.length - 1;
        zhList[idx] = zhList[idx] ? `${zhList[idx]} ${quote[1].trim()}` : quote[1].trim();
      }
    }
    return { en: enList.join('\n'), zh: zhList.join('\n') };
  }
  
  function contactLine(p) {
    return [p.location, p.email, p.phone, p.homepage, p.contactOther]
      .map(x => String(x || '').trim())
      .filter(Boolean)
      .join(' | ');
  }
  
  function educationLine(p) {
    return [
      p.school,
      p.faculty,
      p.degree,
      [p.educationStart, p.educationEnd].filter(Boolean).join(' – '),
      p.educationOther
    ]
      .map(x => String(x || '').trim())
      .filter(Boolean)
      .join(' | ');
  }
  
  function setTrans(translations, key, prop, en, zh) {
    if (!zh) return;
    if (!Object.hasOwn(translations, key)) translations[key] = Object.create(null);
    translations[key][prop] = { en: String(en ?? ''), zh: String(zh) };
  }
  
  
  function readMarkdownDir(files, directory) {
    const prefix = directory + '/';
    return Array.from(files.keys()).filter(name => name.startsWith(prefix)).sort().map(name => {
      const file = name.slice(prefix.length);
      const { meta, body } = parseFrontmatter(files.get(name));
      return { file, meta, sections: parseSections(body) };
    });
  }
  
  async function importFolder(selected) {
    const paths = Array.from(selected, file => [file.webkitRelativePath || file.name, file]);
    const roots = paths.filter(([path]) => /(?:^|\/)profile\.md$/i.test(path));
    const preferred = roots.filter(([path]) => /(?:^|\/)career\/profile\.md$/i.test(path));
    const candidates = preferred.length ? preferred : roots;
    if (candidates.length !== 1) throw new Error('Select the Obsidian career folder containing profile.md.');
    const prefix = candidates[0][0].slice(0, -'profile.md'.length);
    const files = new Map();
    for (const [path, file] of paths) {
      if (!path.startsWith(prefix)) continue;
      const name = path.slice(prefix.length);
      if (name.toLowerCase() !== 'profile.md' && !/^(experience|projects|philosophy)\/[^/_][^/]*\.md$/i.test(name)) continue;
      if (file.size > 2097152) throw new Error('A career Markdown file is too large.');
      const content = (await file.text()).replace(/^\uFEFF/, '');
      if (!/^---\r?\n[\s\S]+?\r?\n---(?:\r?\n|$)/.test(content)) throw new Error('Invalid Markdown front matter: ' + name);
      files.set(name.toLowerCase() === 'profile.md' ? 'profile.md' : name, content);
    }
    if (!files.has('profile.md')) throw new Error('profile.md is required.');
    const serialized = JSON.stringify(Array.from(files).sort(([left],[right]) => left.localeCompare(right)));
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized));
    const version = Array.from(new Uint8Array(digest).slice(0, 6), byte => byte.toString(16).padStart(2, '0')).join('');
    return build(files, version);
  }
  
  function build(files, version) {
    const translations = Object.create(null);
    
    // 1. Profile
    const profileRaw = files.get('profile.md');
    const { meta: pm, body: pb } = parseFrontmatter(profileRaw);
    const ps = parseSections(pb);
    
    const summaryBi = parseBilingualParagraphs(ps['Short Summary']);
    const extBi = parseBilingualParagraphs(ps['Extended Professional Profile']);
    const dirBi = parseBilingualParagraphs(ps['Open Directions & Target Roles']);
    const crossBi = parseBilingualParagraphs(ps['Cross-Industry Narrative & Terminology Translation']);
    const boundBi = parseBilingualParagraphs(ps['Boundaries & Deal-Breakers']);
    
    const profile = {
      name: pm.name || '',
      location: pm.location || '',
      email: pm.email || '',
      phone: pm.phone || '',
      homepage: pm.homepage || '',
      contactOther: pm.contactOther || '',
      contact: '',
      school: pm.school || '',
      faculty: pm.faculty || '',
      degree: pm.degree || '',
      educationStart: pm.educationStart || '',
      educationEnd: pm.educationEnd || '',
      educationOther: pm.educationOther || '',
      education: '',
      summary: summaryBi.en,
      extendedSummary: extBi.en,
      skills: pm.skills || '',
      certifications: pm.certifications || '',
      languages: pm.languages || '',
      targetDirections: dirBi.en,
      crossIndustryNarrative: crossBi.en,
      careerBoundaries: boundBi.en
    };
    profile.contact = contactLine(profile);
    profile.education = educationLine(profile);
    
    for (const [prop, zh] of [
      ['name', pm.name_zh],
      ['location', pm.location_zh],
      ['school', pm.school_zh],
      ['faculty', pm.faculty_zh],
      ['degree', pm.degree_zh],
      ['skills', pm.skills_zh],
      ['certifications', pm.certifications_zh],
      ['languages', pm.languages_zh],
      ['summary', summaryBi.zh],
      ['extendedSummary', extBi.zh],
      ['targetDirections', dirBi.zh],
      ['crossIndustryNarrative', crossBi.zh],
      ['careerBoundaries', boundBi.zh]
    ]) {
      setTrans(translations, 'profile', prop, profile[prop], zh);
    }
    
    // 2. Experience
    const experience = readMarkdownDir(files, 'experience').map(({ file, meta, sections }) => {
      const id = meta.id || file.slice(0, -3).replace(/^\d+-/, '');
      const factsBi = parseBilingualList(sections['Facts']);
      const tagsVal = meta.keywords ?? meta.tags ?? '';
      const tagsZh = meta.keywords_zh ?? meta.tags_zh ?? '';
      const record = {
        id,
        sourceFile: file,
        company: meta.company || '',
        department: meta.department || '',
        role: meta.role || '',
        dates: meta.dates || '',
        facts: factsBi.en,
        tags: Array.isArray(tagsVal) ? tagsVal.join(', ') : tagsVal,
        source: meta.source || '',
        projectIds: Array.isArray(meta.projects) ? meta.projects : []
      };
      setTrans(translations, id, 'company', record.company, meta.company_zh);
      setTrans(translations, id, 'department', record.department, meta.department_zh);
      setTrans(translations, id, 'role', record.role, meta.role_zh);
      setTrans(translations, id, 'facts', record.facts, factsBi.zh);
      setTrans(translations, id, 'tags', record.tags, Array.isArray(tagsZh) ? tagsZh.join('、') : tagsZh);
      return record;
    });
    
    // 3. Projects
    const projects = readMarkdownDir(files, 'projects').map(({ file, meta, sections }) => {
      const id = meta.id || file.slice(0, -3).replace(/^\d+-/, '');
      const factsBi = parseBilingualList(sections['Facts']);
      const tagsVal = meta.keywords ?? meta.tags ?? '';
      const tagsZh = meta.keywords_zh ?? meta.tags_zh ?? '';
      const record = {
        id,
        sourceFile: file,
        name: meta.name || '',
        company: meta.company || '',
        facts: factsBi.en,
        tags: Array.isArray(tagsVal) ? tagsVal.join(', ') : tagsVal,
        source: meta.source || ''
      };
      setTrans(translations, id, 'name', record.name, meta.name_zh);
      setTrans(translations, id, 'company', record.company, meta.company_zh);
      setTrans(translations, id, 'facts', record.facts, factsBi.zh);
      setTrans(translations, id, 'tags', record.tags, Array.isArray(tagsZh) ? tagsZh.join('、') : tagsZh);
      return record;
    });
    
    // 4. Philosophy
    const philosophy = readMarkdownDir(files, 'philosophy').map(({ file, meta, sections }) => {
      const id = meta.id || file.slice(0, -3).replace(/^\d+-/, '');
      const pBi = parseBilingualParagraphs(sections['Principle']);
      const aBi = parseBilingualParagraphs(sections['Application']);
      const record = {
        id,
        sourceFile: file,
        name: meta.name || '',
        principle: pBi.en,
        application: aBi.en,
        source: meta.source || ''
      };
      setTrans(translations, id, 'name', record.name, meta.name_zh);
      setTrans(translations, id, 'principle', record.principle, pBi.zh);
      setTrans(translations, id, 'application', record.application, aBi.zh);
      return record;
    });
    
    return {
      version,
      profile,
      experience,
      projects,
      philosophy,
      translations
    };
  }

  function yamlStr(value) {
    return JSON.stringify(String(value ?? '').replace(/\r?\n/g, ' ').trim());
  }

  function yamlList(values) {
    return JSON.stringify((Array.isArray(values) ? values : []).map(v => String(v ?? '').trim()).filter(Boolean));
  }

  function resolveTranslation(translations, key, prop, currentEn, mode = 'single') {
    const entry = translations?.[key]?.[prop];
    if (!entry || !entry.zh) return '';
    const enText = String(currentEn ?? '');
    if (entry.en === enText) return String(entry.zh);
    if (mode === 'list') {
      const oldEn = String(entry.en ?? '').split(/\r?\n/).map(s => s.trim());
      const oldZh = String(entry.zh ?? '').split(/\r?\n/).map(s => s.trim());
      const map = new Map();
      for (let i = 0; i < oldEn.length; i++) {
        if (!oldEn[i]) continue;
        if (!map.has(oldEn[i])) map.set(oldEn[i], []);
        map.get(oldEn[i]).push(oldZh[i] || '');
      }
      return enText.split(/\r?\n/).map(line => {
        const queue = map.get(line.trim());
        return queue && queue.length ? queue.shift() : '';
      }).join('\n');
    }
    if (mode === 'paragraphs') {
      const oldEn = String(entry.en ?? '').split(/\r?\n\s*\r?\n/).map(s => s.trim()).filter(Boolean);
      const oldZh = String(entry.zh ?? '').split(/\r?\n\s*\r?\n/).map(s => s.trim());
      const map = new Map();
      for (let i = 0; i < oldEn.length; i++) {
        if (!map.has(oldEn[i])) map.set(oldEn[i], []);
        map.get(oldEn[i]).push(oldZh[i] || '');
      }
      return enText.split(/\r?\n\s*\r?\n/).map(p => p.trim()).filter(Boolean).map(p => {
        const queue = map.get(p);
        return queue && queue.length ? queue.shift() : '';
      }).join('\n\n');
    }
    return '';
  }

  function formatBilingualParagraphs(en, zh) {
    const enParas = String(en ?? '').split(/\r?\n\s*\r?\n/).map(p => p.trim().replace(/\r?\n/g, ' ')).filter(Boolean);
    const zhParas = String(zh ?? '').split(/\r?\n\s*\r?\n/).map(p => p.trim().replace(/\r?\n/g, ' '));
    return enParas.map((para, idx) => {
      const zhPara = zhParas[idx] || '';
      return zhPara ? `${para}\n> ${zhPara}` : para;
    }).join('\n\n');
  }

  function formatBilingualList(en, zh) {
    const rawEn = String(en ?? '').split(/\r?\n/);
    const rawZh = String(zh ?? '').split(/\r?\n/);
    const items = [];
    for (let i = 0; i < rawEn.length; i++) {
      const line = rawEn[i].trim();
      if (!line) continue;
      const zhLine = (rawZh[i] || '').trim();
      items.push(zhLine ? `- ${line}\n  > ${zhLine}` : `- ${line}`);
    }
    return items.join('\n\n');
  }

  function serializeProfile(profile, translations) {
    const p = profile || {};
    const t = (prop, mode) => resolveTranslation(translations, 'profile', prop, p[prop], mode);
    const nameZh = t('name');
    const fm = [
      '---',
      `name: ${yamlStr(p.name)}`,
      `name_zh: ${yamlStr(nameZh)}`,
      `location: ${yamlStr(p.location)}`,
      `location_zh: ${yamlStr(t('location'))}`,
      `email: ${yamlStr(p.email)}`,
      `phone: ${yamlStr(p.phone)}`,
      `homepage: ${yamlStr(p.homepage)}`,
      `contactOther: ${yamlStr(p.contactOther)}`,
      `school: ${yamlStr(p.school)}`,
      `school_zh: ${yamlStr(t('school'))}`,
      `faculty: ${yamlStr(p.faculty)}`,
      `faculty_zh: ${yamlStr(t('faculty'))}`,
      `degree: ${yamlStr(p.degree)}`,
      `degree_zh: ${yamlStr(t('degree'))}`,
      `educationStart: ${yamlStr(p.educationStart)}`,
      `educationEnd: ${yamlStr(p.educationEnd)}`,
      `educationOther: ${yamlStr(p.educationOther)}`,
      `skills: ${yamlStr(p.skills)}`,
      `skills_zh: ${yamlStr(t('skills'))}`,
      `certifications: ${yamlStr(p.certifications)}`,
      `certifications_zh: ${yamlStr(t('certifications'))}`,
      `languages: ${yamlStr(p.languages)}`,
      `languages_zh: ${yamlStr(t('languages'))}`,
      '---'
    ].join('\n');

    const heading = `# ${(p.name || 'Profile').trim()}${nameZh ? ` (${nameZh})` : ''}`;
    const sections = [
      ['Short Summary', formatBilingualParagraphs(p.summary, t('summary', 'paragraphs'))],
      ['Extended Professional Profile', formatBilingualParagraphs(p.extendedSummary, t('extendedSummary', 'paragraphs'))],
      ['Open Directions & Target Roles', formatBilingualParagraphs(p.targetDirections, t('targetDirections', 'paragraphs'))],
      ['Cross-Industry Narrative & Terminology Translation', formatBilingualParagraphs(p.crossIndustryNarrative, t('crossIndustryNarrative', 'paragraphs'))],
      ['Boundaries & Deal-Breakers', formatBilingualParagraphs(p.careerBoundaries, t('careerBoundaries', 'paragraphs'))]
    ];
    const body = sections.map(([title, content]) => content ? `## ${title}\n\n${content}` : `## ${title}`).join('\n\n');
    return `${fm}\n\n${heading}\n\n${body}\n`;
  }

  function serializeExperience(record, translations) {
    const e = record || {};
    const t = (prop, mode) => resolveTranslation(translations, e.id, prop, e[prop], mode);
    const fm = [
      '---',
      `id: ${yamlStr(e.id)}`,
      `company: ${yamlStr(e.company)}`,
      `company_zh: ${yamlStr(t('company'))}`,
      `department: ${yamlStr(e.department)}`,
      `department_zh: ${yamlStr(t('department'))}`,
      `role: ${yamlStr(e.role)}`,
      `role_zh: ${yamlStr(t('role'))}`,
      `dates: ${yamlStr(e.dates)}`,
      `keywords: ${yamlStr(e.tags)}`,
      `keywords_zh: ${yamlStr(t('tags'))}`,
      `projects: ${yamlList(e.projectIds)}`,
      `source: ${yamlStr(e.source)}`,
      '---'
    ].join('\n');
    const deptRole = [e.department, e.role].map(s => String(s || '').trim()).filter(Boolean).join(' | ');
    const heading = `# ${(e.company || e.id || 'Experience').trim()}${deptRole ? ` — ${deptRole}` : ''}`;
    const facts = formatBilingualList(e.facts, t('facts', 'list'));
    return `${fm}\n\n${heading}\n\n## Facts${facts ? `\n\n${facts}` : ''}\n`;
  }

  function serializeProject(record, translations) {
    const p = record || {};
    const t = (prop, mode) => resolveTranslation(translations, p.id, prop, p[prop], mode);
    const fm = [
      '---',
      `id: ${yamlStr(p.id)}`,
      `name: ${yamlStr(p.name)}`,
      `name_zh: ${yamlStr(t('name'))}`,
      `company: ${yamlStr(p.company)}`,
      `company_zh: ${yamlStr(t('company'))}`,
      `keywords: ${yamlStr(p.tags)}`,
      `keywords_zh: ${yamlStr(t('tags'))}`,
      `source: ${yamlStr(p.source)}`,
      '---'
    ].join('\n');
    const heading = `# ${(p.name || p.id || 'Project').trim()}`;
    const facts = formatBilingualList(p.facts, t('facts', 'list'));
    return `${fm}\n\n${heading}\n\n## Facts${facts ? `\n\n${facts}` : ''}\n`;
  }

  function serializePhilosophy(record, translations) {
    const p = record || {};
    const t = (prop, mode) => resolveTranslation(translations, p.id, prop, p[prop], mode);
    const fm = [
      '---',
      `id: ${yamlStr(p.id)}`,
      `name: ${yamlStr(p.name)}`,
      `name_zh: ${yamlStr(t('name'))}`,
      `source: ${yamlStr(p.source)}`,
      '---'
    ].join('\n');
    const heading = `# ${(p.name || p.id || 'Principle').trim()}`;
    const principle = formatBilingualParagraphs(p.principle, t('principle', 'paragraphs'));
    const application = formatBilingualParagraphs(p.application, t('application', 'paragraphs'));
    return `${fm}\n\n${heading}\n\n## Principle${principle ? `\n\n${principle}` : ''}\n\n## Application${application ? `\n\n${application}` : ''}\n`;
  }

  function slugifyFileName(text, fallbackId = '') {
    const base = String(text ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    if (base) return base;
    const fb = String(fallbackId ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 16);
    return fb || 'record';
  }
  
  return {
    importFolder,
    serializeProfile,
    serializeExperience,
    serializeProject,
    serializePhilosophy,
    slugifyFileName
  };
})();
