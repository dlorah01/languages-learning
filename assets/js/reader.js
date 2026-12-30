/* Reader for the lesson sites: sidebar, outline, search, progress, review cards, diagrams and
   link previews. It works on the rendered lesson HTML, so lessons stay plain Markdown.
   The same file serves languages-learning (several courses, one folder each) and
   english-learning (a single course): _config.yml > reader says which. State is per browser. */
{
  const $ = id => document.getElementById(id);
  const all = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const el = (tag, cls, html = '') => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    e.innerHTML = html;
    return e;
  };
  const { base, v, track, path, single, prefix, fs: defaultSize } = document.body.dataset;
  const lang = document.documentElement.lang; // language of the lessons; the reader itself speaks Spanish
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(prefix + k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(prefix + k, JSON.stringify(v)); } catch { /* storage off */ } },
  };

  const article = document.querySelector('article');
  const trackOf = p => single ? 'curso' : p.split('/')[0];
  const course = track || (single ? 'curso' : ''); // whose lessons the sidebar lists; the home of a single course has one too
  const fileOf = p => p.split('/').pop();
  const groupOf = p => (p.match(/phase-0*(\d+)/) || [])[1]; // english-learning keeps units in phase folders
  const urlOf = p => base + p.replace(/index$/, '') + (/(^|\/)index$/.test(p) ? '' : '.html');
  const plain = s => s.replace(/[`*]/g, '').replace(/\\(.)/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const norm = s => plain(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const squash = s => norm(s).replace(/[^\p{L}\p{N}]/gu, '');

  /* ---------- Lesson index ---------- */
  const shortTitle = t => plain(t).replace(/^(Lesson|Unidad)\s+\w+\s*[—–:-]\s*/, '');
  const numOf = p => (fileOf(p).match(/^(?:Lesson-|unit-)?(\d+)(?=[_-]|$)/) || [, ''])[1];
  const isLesson = p => +numOf(p) > 0;
  const orderOf = ({ p }) => +numOf(p) || 0; // the roadmap goes first
  const ready = fetch(`${base}assets/nav.json?v=${v}`).then(r => r.json()).then(list => {
    const pages = list.map(x => ({ ...x, t: x.t || x.p }));
    const of = t => pages.filter(x => trackOf(x.p) === t && fileOf(x.p) !== 'index').sort((a, b) => orderOf(a) - orderOf(b));
    return { pages, of, by: new Map(pages.map(x => [x.p, x])) };
  });

  let done = store.get('done', {});
  const progress = lessons => {
    const ls = lessons.filter(x => isLesson(x.p));
    return { n: ls.filter(x => done[x.p]).length, total: ls.length };
  };
  const meter = ({ n, total }, color) => `<span class="meter"><i style="width:${total ? n / total * 100 : 0}%${color ? `;--c:${color}` : ''}"></i></span>`;

  /* ---------- Sidebar, previous/next, completed ---------- */
  const paintTrack = ({ of }) => {
    const lessons = of(course);
    const pr = progress(lessons);
    $('progress').innerHTML = `${meter(pr)}${pr.n} de ${pr.total} completadas`;
    $('lessons').innerHTML = lessons.map((x, i) =>
      `${groupOf(x.p) && groupOf(x.p) !== groupOf(lessons[i - 1]?.p || '') ? `<h3 lang="es">Fase ${groupOf(x.p)}</h3>` : ''}<a href="${urlOf(x.p)}" class="${x.p === path ? 'on' : ''} ${done[x.p] ? 'done' : ''}"${x.p === path ? ' aria-current="page"' : ''}><small><span>${numOf(x.p).replace(/^0+/, '')}</span></small><span>${esc(shortTitle(x.t))}</span></a>`).join('');
    markLinks();
  };
  const buildEnd = ({ of }) => {
    const lessons = of(course);
    const i = lessons.findIndex(x => x.p === path);
    if (i < 0) return;
    const link = (x, label, cls) => x ? `<a class="${cls}" href="${urlOf(x.p)}"><small>${label}</small><span lang="${lang}">${esc(shortTitle(x.t))}</span></a>` : '';
    $('end').innerHTML = `${isLesson(path) ? '<button id="done"></button>' : ''}<div class="pn">${link(lessons[i - 1], 'Anterior', 'prev')}${link(lessons[i + 1], 'Siguiente', 'next')}</div>`;
  };
  const paintDone = () => {
    if (!$('done')) return;
    $('done').textContent = done[path] ? 'Completada. Pulsa para desmarcar' : 'Marcar como completada';
    $('done').classList.toggle('on', !!done[path]);
  };
  const pathOfLink = a => {
    if (a.origin !== location.origin || !a.pathname.startsWith(base)) return null;
    const p = decodeURIComponent(a.pathname.slice(base.length)).replace(/\.html$/, '');
    return !p || p.endsWith('/') ? p + 'index' : p;
  };
  const markLinks = () => all('a[href]', article).forEach(a => a.classList.toggle('done', !!done[pathOfLink(a)]));

  if (course) {
    ready.then(nav => {
      paintTrack(nav);
      if (track) buildEnd(nav);
      paintDone();
      const on = document.querySelector('#lessons .on');
      if (on) $('nav').scrollTop = on.offsetTop - $('nav').clientHeight / 3;
      if ($('done')) $('done').onclick = () => {
        done = store.get('done', {});
        if (done[path]) delete done[path]; else done[path] = 1;
        store.set('done', done);
        paintDone();
        paintTrack(nav);
      };
    });
    $('burger').onclick = () => $('burger').setAttribute('aria-expanded', $('nav').classList.toggle('open'));
    $('content').addEventListener('click', () => { $('nav').classList.remove('open'); $('burger').setAttribute('aria-expanded', false); });
  }

  /* ---------- Answers at the end of the lesson become review cards ----------
     The key is a "## Answer Key" or "## Solutions" section. Each group in it (### Ejercicio 2,
     **Mini Quiz**, **A.**) is matched with its questions. Same number of items: one card per
     question. Otherwise: one card for the group. What can't be matched stays in the key, folded. */
  const isHead = e => /^H[1-6]$/.test(e.tagName);
  const until = (list, i, stop) => { const out = []; for (let k = i + 1; k < list.length && !stop(list[k]); k++) out.push(list[k]); return out; };
  const labelOf = e => e.tagName === 'H3' ? e.textContent.trim()
    : e.tagName === 'P' && e.firstChild?.nodeName === 'STRONG' ? e.firstChild.textContent.trim() : '';
  const letterOf = s => (s.match(/^([A-Z])\.(?=\s|$)/) || [])[1];
  const itemsOf = nodes => nodes.filter(n => n.tagName === 'OL').flatMap(o => [...o.children]);
  const answerBox = nodes => {
    const d = el('details', '', '<summary lang="es">Respuesta</summary>');
    d.append(...nodes);
    return d;
  };
  const pairAnswers = root => {
    // "(Respuestas: …)" printed right under a warm-up
    for (const p of all(':scope > p', root).filter(p => /^\(?\s*Respuestas?:/.test(p.textContent) && p.textContent.trim().startsWith('('))) {
      const d = answerBox([]);
      p.replaceWith(d);
      d.append(p);
    }
    // Guided practice: "Frase 1: … / Pista: … / Respuesta: …" in one paragraph
    for (const p of all(':scope > p', root)) {
      const at = [...p.childNodes].find(n => n.nodeType === 3 && /^\s*Respuesta:/.test(n.data));
      if (!at || at === p.firstChild) continue;
      const a = el('p');
      a.append(...[...p.childNodes].slice([...p.childNodes].indexOf(at)));
      at.data = at.data.replace(/^\s*Respuesta:\s*/, '');
      if (p.lastChild.nodeName === 'BR') p.lastChild.remove();
      const d = answerBox([a]);
      d.question = { nodes: [p], start: p, section: p.textContent.trim().replace(/\s+/g, ' ').slice(0, 180) };
      p.after(d);
    }
    const kids = [...root.children];
    const at = kids.findIndex(e => e.tagName === 'H2' && /^([\d.]+\s*)?(answer key|solutions|soluciones)/i.test(e.textContent.trim()));
    if (at < 0) return;
    const key = kids[at], before = kids.slice(0, at);
    const section = i => until(before, i, e => /^H[12]$/.test(e.tagName)).filter(e => e.tagName !== 'HR');
    const bySection = re => { const i = before.findLastIndex(e => e.tagName === 'H2' && re.test(e.textContent)); return i < 0 ? [] : section(i); };
    const groups = [];
    for (const e of until(kids, at, e => /^H[12]$/.test(e.tagName))) {
      if (e.tagName === 'HR') continue;
      const label = labelOf(e);
      const starts = /^(Exercises?|Mini Quiz|Ejercicio \d+)/i.test(label) || letterOf(label);
      if (starts || !groups.length) groups.push({ label: starts ? label : '', nodes: [] });
      const g = groups.at(-1);
      if (starts) {
        g.head = e;
        // "**A.** 1 b; 2 a" carries its answers in the label's own paragraph
        if (e.tagName === 'P' && e.textContent.trim() !== label) g.nodes.push(e);
      } else g.nodes.push(e);
    }
    const questionsFor = label => {
      const n = (label.match(/^Ejercicio (\d+)/) || [])[1], letter = letterOf(label);
      if (n) {
        const i = before.findLastIndex(e => e.tagName === 'H3' && new RegExp(`^Ejercicio ${n}(?!\\d)`).test(e.textContent.trim()));
        if (i < 0) return [];
        const body = until(before, i, isHead).filter(e => e.tagName !== 'HR');
        return body.length ? body : [before[i]]; // the heading is the whole task
      }
      if (letter) {
        const s = bySection(/\bExercises?\b/i), i = s.findIndex(e => letterOf(labelOf(e)) === letter);
        return i < 0 ? [] : [s[i], ...until(s, i, e => letterOf(labelOf(e)))];
      }
      if (label) return bySection(new RegExp(`\\b${label.match(/^[a-z ]+/i)[0].trim()}\\b`, 'i'));
      const i = before.findLastIndex((e, k) => e.tagName === 'H2' && itemsOf(section(k)).length);
      return i < 0 ? [] : section(i);
    };
    for (const g of groups) {
      const q = questionsFor(g.label).filter(e => !/^\W*answers? (at|are at) the end/i.test(e.textContent) || (e.remove(), false));
      if (!q.length || !g.nodes.length) continue;
      const qi = itemsOf(q), ai = itemsOf(g.nodes);
      const head = g.head?.tagName === 'H3' || !g.nodes.includes(g.head) ? g.head : null;
      if (ai.length && ai.length === qi.length && g.nodes.every(n => n.tagName === 'OL')) {
        qi.forEach((li, i) => li.append(answerBox([...ai[i].childNodes])));
        g.nodes.forEach(n => n.remove());
      } else {
        const d = answerBox(g.nodes);
        q.at(-1).after(d);
        const h = before.slice(0, before.indexOf(q[0])).findLast(isHead);
        d.question = { nodes: q, start: q[0], section: letterOf(g.label) || isHead(q[0]) ? q[0].textContent.trim() : h ? h.textContent.trim() : '' };
      }
      head?.remove();
      g.done = true;
    }
    const rest = groups.filter(g => !g.done).flatMap(g => [g.head, ...g.nodes]).filter((e, i, a) => e && a.indexOf(e) === i);
    if (rest.length) {
      const d = el('details', '', `<summary>${groups.some(g => g.done) ? 'Otras notas de la clave' : 'Respuestas'}</summary>`);
      key.after(d);
      d.append(...rest);
    } else {
      if (key.nextElementSibling?.tagName === 'HR') key.nextElementSibling.remove();
      key.remove();
    }
  };
  if (track) pairAnswers(article);

  /* ---------- Outline, reading bar, last position ---------- */
  const heads = all('h2[id]', article).filter(h => !h.closest('details'));
  if (track && heads.length > 1) {
    $('toc').innerHTML = '<h2>En esta página</h2>' + heads.map(h => `<a lang="${lang}" href="#${encodeURIComponent(h.id)}">${esc(h.textContent)}</a>`).join('');
  }
  let current = null, saveTimer;
  const title = article.querySelector('h1')?.textContent || document.title;
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    $('bar').style.width = track && max > 0 ? Math.min(100, scrollY / max * 100) + '%' : 0;
    if (pop) pop.hidden = true;
    let c = null;
    for (const h of heads) { if (h.getBoundingClientRect().top < 140) c = h; else break; }
    if (c !== current) {
      current = c;
      all('#toc a').forEach((a, i) => {
        const on = heads[i] === c;
        a.classList.toggle('on', on);
        if (on) { const box = a.closest('aside'); box.scrollTop = a.offsetTop - box.clientHeight / 2; }
      });
    }
    clearTimeout(saveTimer);
    if (track && isLesson(path)) saveTimer = setTimeout(() => store.set('last', { p: path, t: title, id: current?.id || '', s: current?.textContent || '' }), 300);
  };

  /* ---------- Text size ---------- */
  let fs = store.get('fs', +defaultSize);
  const size = d => {
    fs = Math.min(27, Math.max(14, fs + d));
    document.documentElement.style.setProperty('--fs', fs + 'px');
    store.set('fs', fs);
  };
  $('less').onclick = () => size(-1);
  $('more').onclick = () => size(1);

  /* ---------- Dark or light ---------- */
  const root = document.documentElement;
  const paintTheme = () => {
    const light = root.dataset.theme === 'light';
    $('theme').textContent = light ? 'Oscuro' : 'Claro';
    document.querySelector('meta[name="theme-color"]').content = light ? '#fbf7ef' : '#161310';
  };
  $('theme').onclick = () => {
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    store.set('theme', root.dataset.theme);
    paintTheme();
    drawDiagrams(diagrams);
  };
  paintTheme();

  /* ---------- Text blocks ---------- */

  const enhanceCode = root => {
    const blocks = [
      ...all('div.highlighter-rouge', root),
      ...all('pre > code[class*="language-"]', root).filter(c => !c.closest('.highlighter-rouge')).map(c => c.parentElement),
    ].filter(b => !b.closest('.box') && !b.matches('.language-mermaid') && !b.querySelector('.language-mermaid'));
    for (const b of blocks) {
      const code = b.querySelector('code');
      const lang = ((b.className + ' ' + code.className).match(/language-([\w-]+)/) || [])[1];
      const src = code.textContent.replace(/\n$/, '');
      if (!lang || /^(text|plaintext)$/.test(lang)) { // dialogues and readings, not code
        const d = el('pre', lang ? 'passage' : 'passage mono');
        d.textContent = src;
        b.replaceWith(d);
        continue;
      }
      const box = el('div', 'box', `<div class="tools" lang="es"><span>${esc(lang)}</span><button class="copy">Copiar</button></div>`);
      b.replaceWith(box);
      box.append(b);
      const copy = box.querySelector('.copy');
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(src); copy.textContent = 'Copiado'; } catch { copy.textContent = 'No se pudo copiar'; }
        setTimeout(() => { copy.textContent = 'Copiar'; }, 1500);
      };
    }
  };

  /* ---------- Mermaid diagrams ---------- */
  let mermaidLib;
  const loadMermaid = () => mermaidLib ??= import('https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs').then(m => m.default);
  const DARK = {
    bg: '#1e1a15', ink: '#e6dccb', dim: '#b0a593', edge: '#6b6052', soft: '#231f19', up: '#29241d', third: '#221e18',
    amber: '#e0a05f', amberBg: '#33271a', active: '#4a3a26', teal: '#74c0b1', tealBg: '#1b2f2a', number: '#161310',
  };
  const LIGHT = {
    bg: '#f3ecdf', ink: '#3a3127', dim: '#6b5f4f', edge: '#a3957d', soft: '#ece3d3', up: '#e8dfce', third: '#f8f3e9',
    amber: '#96591b', amberBg: '#f8e6cd', active: '#efcfa3', teal: '#1f6f62', tealBg: '#dcebe3', number: '#fbf7ef',
  };
  const diagramConfig = () => {
    const light = root.dataset.theme === 'light', c = light ? LIGHT : DARK;
    return {
      startOnLoad: false, theme: 'base', fontFamily: 'IBM Plex Sans, sans-serif',
      themeVariables: {
        darkMode: !light, background: c.bg, fontSize: '15px',
        primaryColor: c.amberBg, primaryBorderColor: c.amber, primaryTextColor: c.ink,
        secondaryColor: c.tealBg, secondaryBorderColor: c.teal, secondaryTextColor: c.ink,
        tertiaryColor: c.third, tertiaryBorderColor: c.edge, tertiaryTextColor: c.ink,
        lineColor: c.dim, textColor: c.ink, edgeLabelBackground: c.up,
        clusterBkg: c.soft, clusterBorder: c.edge, titleColor: c.ink,
        noteBkgColor: c.tealBg, noteBorderColor: c.teal, noteTextColor: c.ink,
        actorBkg: c.amberBg, actorBorder: c.amber, actorTextColor: c.ink, actorLineColor: c.edge,
        signalColor: c.dim, signalTextColor: c.ink, labelBoxBkgColor: c.up, labelBoxBorderColor: c.edge,
        labelTextColor: c.ink, loopTextColor: c.ink, activationBkgColor: c.active, activationBorderColor: c.amber,
        sequenceNumberColor: c.number,
        attributeBackgroundColorOdd: c.soft, attributeBackgroundColorEven: c.up, rowOdd: c.soft, rowEven: c.up,
      },
    };
  };
  const diagrams = []; // every diagram on the page, redrawn when the theme changes
  let diagramId = 0;
  const enhanceDiagrams = async root => {
    const found = all('.language-mermaid', root).filter(e => !e.parentElement.closest('.language-mermaid'));
    if (!found.length) return;
    const boxes = found.map(e => {
      const src = e.textContent.trim();
      const box = el('div', 'box', '<div class="tools" lang="es"><span>Diagrama</span><button>Ampliar</button></div><div class="dia"></div>');
      (e.tagName === 'CODE' ? e.parentElement : e).replaceWith(box);
      box.querySelector('button').onclick = () => openZoom(box.querySelector('svg'));
      return { src, box, dia: box.querySelector('.dia') };
    });
    diagrams.push(...boxes);
    await drawDiagrams(boxes);
  };
  const drawDiagrams = async boxes => {
    if (!boxes.length) return;
    const fallback = b => {
      if (diagrams.includes(b)) diagrams.splice(diagrams.indexOf(b), 1);
      b.dia.replaceWith(Object.assign(el('pre'), { textContent: b.src }));
      b.box.querySelector('button')?.remove();
    };
    let m;
    try { m = await loadMermaid(); await document.fonts?.ready; } catch { [...boxes].forEach(fallback); return; }
    for (const b of [...boxes]) {
      const theme = root.dataset.theme, id = `diagram-${++diagramId}`;
      if (b.theme === theme) continue;
      try {
        m.initialize(diagramConfig());
        const { svg } = await m.render(id, b.src);
        if (root.dataset.theme === theme) { b.dia.innerHTML = svg; b.theme = theme; } // else a newer pass redraws it
      } catch (e) { console.error('Mermaid', e); $('d' + id)?.remove(); if (diagrams.includes(b)) fallback(b); }
    }
  };

  let view = { z: 1, x: 0, y: 0 };
  const openZoom = svg => {
    if (!svg) return;
    let d = $('zoom');
    if (!d) {
      d = el('dialog', '', '<div class="tools"><span>Diagrama</span><button class="sq" aria-label="Alejar">−</button><button class="sq" aria-label="Acercar">+</button><button>Cerrar</button></div><div id="stage"></div>');
      d.id = 'zoom';
      d.lang = 'es';
      document.body.append(d);
      const stage = $('stage'), move = () => { stage.firstElementChild.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`; };
      const zoom = f => { view.z = Math.min(8, Math.max(0.5, view.z * f)); move(); };
      const [out, inn, close] = all('button', d);
      out.onclick = () => zoom(1 / 1.3);
      inn.onclick = () => zoom(1.3);
      close.onclick = () => d.close();
      stage.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.004)); }, { passive: false });
      let drag = null;
      stage.onpointerdown = e => { drag = [e.clientX - view.x, e.clientY - view.y]; stage.setPointerCapture(e.pointerId); };
      stage.onpointermove = e => { if (drag) { view.x = e.clientX - drag[0]; view.y = e.clientY - drag[1]; move(); } };
      stage.onpointerup = stage.onpointercancel = () => { drag = null; };
      closeOutside(d);
    }
    view = { z: 1, x: 0, y: 0 };
    $('stage').replaceChildren(svg.cloneNode(true));
    d.showModal();
  };
  const closeOutside = d => d.addEventListener('click', e => { if (e.target === d) d.close(); });

  /* ---------- Review cards: collapsibles that hold answers ---------- */
  const isAnswer = s => /answer|solution|respuesta/i.test(s);
  const cardsIn = root => all('details', root).filter(d => !d.parentElement.closest('details') && isAnswer(d.querySelector('summary')?.textContent || ''));
  // Inside a list item, the question is that item. Otherwise it is whatever sits between
  // the previous heading (or collapsible) and the answer.
  const questionOf = d => {
    if (d.question) return d.question;
    const li = d.parentElement.closest('li');
    if (li) {
      const q = el('div');
      q.append(...[...li.cloneNode(true).childNodes].filter(n => n.nodeName !== 'DETAILS'));
      return { nodes: [q], start: li, section: q.textContent.trim().replace(/\s+/g, ' ').slice(0, 180) };
    }
    const nodes = [];
    let e = d.previousElementSibling;
    while (e && !/^(H[1-6]|HR|DETAILS)$/.test(e.tagName)) { nodes.unshift(e); e = e.previousElementSibling; }
    while (e && !/^H[1-6]$/.test(e.tagName)) e = e.previousElementSibling;
    return { nodes, start: nodes[0] || d, section: e ? e.textContent.trim() : '' };
  };
  const where = p => single ? '' : esc(trackOf(p)) + ' · ';
  let marks = store.get('marks', {});
  const setMark = (key, val) => {
    marks = store.get('marks', {});
    if (val) marks[key] = val; else delete marks[key];
    store.set('marks', marks);
  };
  const enhanceCards = () => cardsIn(article).forEach((d, i) => {
    const key = `${path}#${i}`;
    d.id ||= `repaso-${i}`;
    const { section } = questionOf(d);
    const bar = el('div', 'marks', '<button class="y">Lo sabía</button><button class="n">A repasar</button>');
    bar.lang = 'es';
    const paint = () => all('button', bar).forEach(b => {
      const on = marks[key]?.v === b.classList[0];
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
    all('button', bar).forEach(b => b.onclick = () => {
      const val = b.classList[0];
      setMark(key, marks[key]?.v === val ? null : { v: val, s: section, t: title });
      paint();
    });
    d.append(bar);
    paint();
  });

  const paintReview = () => {
    const pending = Object.entries(marks).filter(([, m]) => m.v === 'n');
    $('review').innerHTML = pending.length ? `<h2>A repasar (${pending.length})</h2>` : '';
    for (const [key, m] of pending) {
      const [p, i] = key.split('#');
      const d = el('details', '', `<summary><span lang="${lang}">${esc(m.s || m.t)}</span><small lang="${lang}">${where(p)}${esc(m.t)}</small></summary><div class="q" lang="${lang}"></div><div class="marks"><button>Ya lo sé</button><a href="${urlOf(p)}#repaso-${esc(i)}">Ir a la lección</a></div>`);
      d.querySelector('button').onclick = () => { setMark(key, { ...m, v: 'y' }); paintReview(); };
      d.addEventListener('toggle', async () => {
        const q = d.querySelector(':scope > .q');
        if (!d.open || q.dataset.loaded) return;
        q.dataset.loaded = 1;
        q.textContent = 'Cargando…';
        try {
          const res = await fetch(urlOf(p));
          if (!res.ok) throw new Error(res.status);
          const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
          pairAnswers(doc.querySelector('article'));
          const card = cardsIn(doc.querySelector('article'))[+i];
          const { nodes } = questionOf(card);
          all('a[href]', doc).forEach(a => a.setAttribute('href', new URL(a.getAttribute('href'), new URL(urlOf(p), location.href)).href));
          q.replaceChildren(...nodes, card);
          enhanceCode(q);
          enhanceDiagrams(q);
        } catch { delete q.dataset.loaded; q.textContent = 'No se pudo cargar la pregunta. Ábrela desde la lección.'; }
      });
      $('review').append(d);
    }
  };

  /* ---------- Hub ---------- */
  if (!track) {
    const resume = el('div'), review = el('section');
    Object.assign(resume, { id: 'resume', lang: 'es' });
    Object.assign(review, { id: 'review', lang: 'es' });
    const grid = article.querySelector('.lang-grid'), intro = article.querySelector('h1 + p') || article.querySelector('h1');
    if (grid) grid.before(resume, review); else if (intro) intro.after(resume, review); else article.prepend(resume, review);
    const last = store.get('last', null);
    if (last) resume.innerHTML = `<a href="${urlOf(last.p)}${last.id ? '#' + encodeURIComponent(last.id) : ''}"><span>Continuar donde lo dejaste<b lang="${lang}">${esc(last.t)}</b><span lang="${lang}">${single ? esc(last.s) : esc(trackOf(last.p)) + (last.s ? ' · ' + esc(last.s) : '')}</span></span><span aria-hidden="true">→</span></a>`;
    paintReview();
    if (single) ready.then(({ of }) => {
      const lessons = of('curso'), pr = progress(lessons), first = lessons.find(x => isLesson(x.p));
      if (!last && first) resume.innerHTML = `<a href="${urlOf(first.p)}"><span>Empieza aquí<b lang="${lang}">${esc(plain(first.t))}</b></span><span aria-hidden="true">→</span></a>`;
      resume.insertAdjacentHTML('beforeend', `<p>${meter(pr)}${pr.n} de ${pr.total} unidades completadas</p>`);
    });
    ready.then(({ of }) => all('.lang-card[href]').forEach(card => {
      const pr = progress(of(card.getAttribute('href').replace(/\/$/, '')));
      if (!pr.total) return;
      card.insertAdjacentHTML('beforeend', `${meter(pr)}<span class="count" lang="es">${pr.n} de ${pr.total}</span>`);
    }));
    addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); // progress may have changed
  }

  /* ---------- Search ---------- */
  let hits = [], sel = 0, items;
  const palette = () => {
    if ($('pal')) return $('pal');
    const d = el('dialog', '', '<input id="q" placeholder="Buscar lecciones y secciones" aria-label="Buscar" autocomplete="off" spellcheck="false"><div id="res"></div>');
    d.id = 'pal';
    d.lang = 'es';
    document.body.append(d);
    closeOutside(d);
    $('q').oninput = search;
    $('q').onkeydown = e => {
      if (e.key === 'Enter') { all('#res a')[sel]?.click(); }
      else if (/^Arrow(Up|Down)$/.test(e.key) && hits.length) {
        e.preventDefault();
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length;
        all('#res a').forEach((a, i) => { a.classList.toggle('on', i === sel); if (i === sel) a.scrollIntoView({ block: 'nearest' }); });
      }
    };
    $('res').onclick = e => { if (e.target.closest('a') && !e.metaKey && !e.ctrlKey) d.close(); };
    return d;
  };
  const search = () => {
    if (!items) return;
    const q = norm($('q').value).trim(), terms = q.split(/\s+/);
    hits = [];
    for (const it of items) {
      if (!terms.every(t => it.k.includes(t))) continue;
      // Titles before sections, exact phrases first, current track first
      const score = (it.sec ? 0 : 4) + (it.main.startsWith(q) ? 3 : it.main.includes(q) ? 2 : 0) + (it.tr === track ? 1.5 : 0);
      if (q || (!it.sec && it.tr === (track || it.tr))) hits.push([score, it]);
    }
    hits = hits.sort((a, b) => b[0] - a[0]).slice(0, 40).map(h => h[1]);
    sel = 0;
    $('res').innerHTML = hits.map((h, i) => `<a href="${esc(h.url)}" class="${i ? '' : 'on'}"><span lang="${lang}">${esc(h.label)}</span><small lang="${lang}">${esc(h.sub)}</small></a>`).join('') || '<p>Sin resultados. Busca por título o sección.</p>';
  };
  const openSearch = async () => {
    const d = palette();
    if (document.querySelector('dialog[open]')) return;
    $('q').value = '';
    d.showModal();
    try {
      const { pages } = await ready;
      items ??= pages.flatMap(x => {
        const tr = trackOf(x.p), n = numOf(x.p), t = shortTitle(x.t), where = `${single ? (n ? 'Unidad' : 'Curso') : tr}${+n ? ' ' + +n : ''}`;
        const make = (label, sub, url, sec) => ({ label, sub, url, sec, tr, main: norm(label), k: norm(`${label} ${sub}`) });
        return [make(t, where, urlOf(x.p), false), ...x.h.map(h => make(plain(h), `${where} · ${t}`, `${urlOf(x.p)}#s=${encodeURIComponent(squash(h))}`, true))];
      });
      search();
    } catch { $('res').innerHTML = '<p>No se pudo cargar el índice. Recarga la página.</p>'; }
  };
  $('find').onclick = openSearch;
  if (!/Mac|iP(hone|ad)/.test(navigator.platform)) document.querySelector('#find kbd').textContent = 'Ctrl K';
  addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); } });

  /* ---------- Link previews ---------- */
  let pop = null, popTimer;
  if (matchMedia('(hover: hover)').matches) {
    pop = el('div');
    pop.id = 'pop';
    pop.hidden = true;
    document.body.append(pop);
    const hide = () => { clearTimeout(popTimer); pop.hidden = true; };
    article.addEventListener('mouseover', e => {
      const a = e.target.closest('a[href]:not(.lang-card)');
      const p = a && pathOfLink(a);
      if (!p || p === path) return;
      clearTimeout(popTimer);
      popTimer = setTimeout(async () => {
        const x = (await ready).by.get(p);
        if (!x || !a.matches(':hover')) return;
        pop.innerHTML = `<b>${esc(shortTitle(x.t))}</b>${esc(single ? 'Unidad' : trackOf(p))} ${esc(numOf(p).replace(/^0+/, ''))}${x.h.length ? `<ul>${x.h.slice(0, 5).map(h => `<li>${esc(plain(h))}</li>`).join('')}</ul>` : ''}`;
        pop.hidden = false;
        const r = a.getBoundingClientRect();
        const below = r.bottom + pop.offsetHeight + 16 < innerHeight;
        pop.style.left = Math.max(12, Math.min(r.left, innerWidth - pop.offsetWidth - 12)) + 'px';
        pop.style.top = (below ? r.bottom + 8 : r.top - pop.offsetHeight - 8) + scrollY + 'px';
      }, 250);
    });
    article.addEventListener('mouseout', e => { if (e.target.closest('a[href]')) hide(); });
  }

  /* ---------- Arriving from search (#s=…) or from the review list (#repaso-N) ---------- */
  const jump = e => e?.scrollIntoView({ behavior: 'instant' });
  const land = () => {
    const h = location.hash;
    if (h.startsWith('#s=')) {
      const want = decodeURIComponent(h.slice(3));
      const target = heads.find(x => squash(x.textContent) === want);
      if (target) { history.replaceState(null, '', '#' + encodeURIComponent(target.id)); jump(target); }
    } else if (h.startsWith('#repaso-')) {
      const d = $(h.slice(1));
      if (d) { d.open = true; jump(questionOf(d).start); }
    }
  };

  enhanceCode(article);
  if (track) enhanceCards();
  // Diagrams and web fonts change the page height, so land again after them, unless the reader has moved
  let moved = false;
  for (const ev of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(ev, () => { moved = true; }, { once: true, passive: true });
  const arrive = location.hash;
  land();
  const loaded = new Promise(r => document.readyState === 'complete' ? r() : addEventListener('load', r)).then(() => document.fonts?.ready);
  Promise.all([enhanceDiagrams(article), loaded]).then(() => {
    if (!arrive || moved) return;
    if (arrive.startsWith('#repaso-')) land();
    else jump($(decodeURIComponent(location.hash.slice(1))));
  });
  addEventListener('hashchange', land);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}
