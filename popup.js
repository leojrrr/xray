(() => {
  const STATS = {
    replies:   { label: 'Replies',   sample: '12',
      icon: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z"/>' },
    reposts:   { label: 'Reposts',   sample: '4',
      icon: '<path d="M7 4 4 7l3 3"/><path d="M4 7h11a3 3 0 0 1 3 3v2"/><path d="m17 20 3-3-3-3"/><path d="M20 17H9a3 3 0 0 1-3-3v-2"/>' },
    likes:     { label: 'Likes',     sample: '87',
      icon: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>' },
    views:     { label: 'Views',     sample: '2.4K',
      icon: '<path d="M5 20v-7"/><path d="M10 20V4"/><path d="M15 20v-6"/><path d="M20 20V9"/>' },
    grok:      { label: 'Grok',      compact: true,
      icon: '<path d="M12 3c.6 4.4 2.6 6.4 7 7-4.4.6-6.4 2.6-7 7-.6-4.4-2.6-6.4-7-7 4.4-.6 6.4-2.6 7-7z"/>' },
    bookmarks: { label: 'Bookmarks', compact: true,
      icon: '<path d="M6.5 3.5h11v17l-5.5-4-5.5 4z"/>' },
  };
  const SHARE_ICON = '<path d="M12 15V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13"/>';
  const DEFAULT = ['replies', 'reposts', 'likes', 'views', 'grok', 'bookmarks'].map((key) => ({ key, on: true }));

  const svg = (paths) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const GRIP = '<svg viewBox="0 0 14 14" fill="currentColor" aria-hidden="true"><circle cx="4.5" cy="3" r="1.3"/><circle cx="9.5" cy="3" r="1.3"/><circle cx="4.5" cy="7" r="1.3"/><circle cx="9.5" cy="7" r="1.3"/><circle cx="4.5" cy="11" r="1.3"/><circle cx="9.5" cy="11" r="1.3"/></svg>';

  // chrome.storage when running as the extension popup; localStorage for local preview.
  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync;
  const store = {
    get: () => new Promise((res) => {
      if (hasChrome) chrome.storage.sync.get('settings', (r) => res(r.settings));
      else { try { res(JSON.parse(localStorage.getItem('settings'))); } catch { res(null); } }
    }),
    set: (settings) => hasChrome
      ? chrome.storage.sync.set({ settings })
      : localStorage.setItem('settings', JSON.stringify(settings)),
  };

  // Keep only known keys, add any missing ones (e.g. after an update), preserve order.
  function normalize(items) {
    const out = [];
    const seen = new Set();
    for (const it of Array.isArray(items) ? items : []) {
      if (STATS[it.key] && !seen.has(it.key)) { out.push({ key: it.key, on: !!it.on }); seen.add(it.key); }
    }
    for (const d of DEFAULT) if (!seen.has(d.key)) out.push({ ...d });
    return out;
  }

  const listEl = document.getElementById('list');
  const previewEl = document.getElementById('preview');
  const savedEl = document.getElementById('saved');
  let items = DEFAULT.map((d) => ({ ...d }));
  const INDICATORS = {
    banger:  { label: 'Banger bar',  desc: 'Engagement: flop → viral → banger', sample: 0.82,
      gradient: 'linear-gradient(90deg,#3d4a56 0%,#1d9bf0 31%,#7856ff 40%,#f91880 56%,#ff7a00 66%,#ffd400 100%)',
      icon: '<path d="M12 3c1 3.5 4.5 5 4.5 9.5a4.5 4.5 0 0 1-9 0c0-2 1-3.3 2-4.3.3 1.6 1 2.6 2.2 3C11 8.6 11 5.6 12 3z"/>' },
    legit:   { label: 'Legit check', desc: 'Trust heuristic: fake → normal → legit', sample: 0.7,
      gradient: 'linear-gradient(90deg,#f4212e 0%,#ff6a1f 28%,#ffad1f 40%,#c8b560 55%,#3fcf8e 70%,#00e5a0 100%)',
      icon: '<path d="M12 3 5 6v5c0 4.4 3 8.2 7 9.5 4-1.3 7-5.1 7-9.5V6z"/><path d="m9 12 2 2 4-4"/>' },
    outlier: { label: 'Outlier',     desc: 'Beating its expected reach: below → on track → outlier', sample: 0.9,
      gradient: 'linear-gradient(90deg,#3d4a56 0%,#4a6fa5 36%,#00c2ff 48%,#00f0d0 62%,#9dff3b 76%,#f2ff8a 100%)',
      icon: '<path d="M4 17 10 11l4 4 6-7"/><path d="M15 8h5v5"/>' },
  };
  const IND_ORDER = ['banger', 'legit', 'outlier'];
  let indicators = { banger: true, legit: false, outlier: false };
  const indList = document.getElementById('indicators');
  const lanesEl = document.getElementById('preview-lanes');

  function renderIndicators() {
    indList.innerHTML = '';
    for (const key of IND_ORDER) {
      const d = INDICATORS[key];
      const li = document.createElement('li');
      li.className = 'item ind extra' + (indicators[key] ? '' : ' off');
      li.innerHTML = `
        <span class="icon">${svg(d.icon)}</span>
        <span class="label">${d.label}<small>${d.desc}</small></span>
        <span class="swatch" style="background:${d.gradient}"></span>
        <label class="switch">
          <input type="checkbox" ${indicators[key] ? 'checked' : ''} aria-label="Show ${d.label}">
          <span class="track"></span>
        </label>`;
      li.querySelector('input').addEventListener('change', (e) => {
        indicators[key] = e.target.checked;
        li.classList.toggle('off', !indicators[key]);
        save();
      });
      indList.appendChild(li);
    }
  }

  function renderLanes() {
    lanesEl.innerHTML = IND_ORDER.filter((k) => indicators[k]).map((k) =>
      `<div class="lane"><div class="fill" style="--p:${INDICATORS[k].sample};background:${INDICATORS[k].gradient}"></div></div>`).join('');
  }

  let savedTimer;

  function save() {
    store.set({ items, indicators });
    savedEl.textContent = 'Saved';
    savedEl.style.opacity = 1;
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => (savedEl.style.opacity = 0), 1200);
    renderPreview();
  }

  function renderPreview() {
    const on = items.filter((i) => i.on);
    const cells = on.map(({ key }) => {
      const s = STATS[key];
      return `<span class="pv${s.compact ? ' compact' : ''}" title="${s.label}">${svg(s.icon)}${s.sample ? `<span>${s.sample}</span>` : ''}</span>`;
    });
    cells.push(`<span class="pv compact share" title="Share">${svg(SHARE_ICON)}</span>`);
    previewEl.innerHTML = cells.join('');
    renderLanes();
  }

  function renderList() {
    listEl.innerHTML = '';
    items.forEach((it, idx) => {
      const s = STATS[it.key];
      const li = document.createElement('li');
      li.className = 'item' + (it.on ? '' : ' off');
      li.dataset.key = it.key;
      li.innerHTML = `
        <button type="button" class="handle" aria-label="Reorder ${s.label} (use arrow keys)">${GRIP}</button>
        <span class="icon">${svg(s.icon)}</span>
        <span class="label">${s.label}</span>
        <label class="switch">
          <input type="checkbox" ${it.on ? 'checked' : ''} aria-label="Show ${s.label}">
          <span class="track"></span>
        </label>`;
      li.querySelector('input').addEventListener('change', (e) => {
        it.on = e.target.checked;
        li.classList.toggle('off', !it.on);
        save();
      });
      const handle = li.querySelector('.handle');
      handle.addEventListener('pointerdown', (e) => startDrag(e, li));
      handle.addEventListener('keydown', (e) => {
        const dir = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        const to = idx + dir;
        if (!dir || to < 0 || to >= items.length) return;
        e.preventDefault();
        items.splice(to, 0, items.splice(idx, 1)[0]);
        renderList();
        listEl.querySelector(`[data-key="${it.key}"] .handle`).focus();
        save();
      });
      listEl.appendChild(li);
    });
  }

  // Pointer-based drag so it feels smooth (HTML5 DnD shows a ghost image and is clunky in popups).
  function startDrag(e, li) {
    e.preventDefault();
    const rows = [...listEl.children];
    const startY = e.clientY;
    const rects = rows.map((r) => r.getBoundingClientRect());
    const from = rows.indexOf(li);
    const step = rects.length > 1 ? rects[1].top - rects[0].top : rects[0].height;
    let to = from;
    li.classList.add('dragging');
    rows.forEach((r) => { if (r !== li) r.style.transition = 'transform .15s'; });

    const move = (ev) => {
      const dy = ev.clientY - startY;
      li.style.transform = `translateY(${dy}px)`;
      to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / step)));
      rows.forEach((r, i) => {
        if (r === li) return;
        let shift = 0;
        if (from < to && i > from && i <= to) shift = -step;
        if (from > to && i < from && i >= to) shift = step;
        r.style.transform = shift ? `translateY(${shift}px)` : '';
      });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      rows.forEach((r) => { r.style.transform = ''; r.style.transition = ''; });
      li.classList.remove('dragging');
      if (to !== from) {
        items.splice(to, 0, items.splice(from, 1)[0]);
        renderList();
        save();
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  document.getElementById('reset').addEventListener('click', () => {
    items = DEFAULT.map((d) => ({ ...d }));
    indicators = { banger: true, legit: false, outlier: false };
    renderIndicators();
    renderList();
    save();
  });

  store.get().then((s) => {
    items = normalize(s && s.items);
    if (s && s.indicators) indicators = { ...indicators, ...s.indicators };
    else if (s) {
      const mode = s.barMode || (s.bangerBar === false ? 'off' : 'banger');
      indicators = { banger: mode === 'banger', legit: mode === 'legit', outlier: false };
    }
    renderIndicators();
    renderList();
    renderPreview();
  });
})();
