(() => {
  'use strict';
  const MARK = 'xvfId';

  const fmt = (n) => {
    if (n < 1000) return String(n);
    const units = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    for (const [v, s] of units) {
      if (n >= v) {
        const x = n / v;
        return (x >= 100 ? Math.floor(x) : Math.floor(x * 10) / 10) + s;
      }
    }
  };

  // ---- Data access ----
  // Old X: the fiber prop `tweet` is the raw legacy object. New X (Relay): it's a fragment
  // reference, and the data lives in the Relay store, so we rebuild a legacy-shaped object.
  const fiberOf = (el) => { const k = Object.keys(el).find((x) => x.startsWith('__reactFiber')); return k && el[k]; };
  let relayEnv = null;
  function findEnv(fiber) {
    for (let f = fiber, i = 0; f && i < 60; i++, f = f.return) {
      for (let c = f.dependencies && f.dependencies.firstContext; c; c = c.next) {
        const v = c.memoizedValue;
        if (v && v.environment && typeof v.environment.getStore === 'function') return v.environment;
      }
    }
    return null;
  }

  function fromRelay(src, rec, depth = 0) {
    if (!rec || depth > 2) return null;
    const g = (r) => (r && r.__ref ? src.get(r.__ref) : r) || null;
    const counts = g(rec.counts) || {};
    const details = g(rec.details) || {};
    const views = g(rec.views);
    const legacy = g(rec.legacy) || {};
    const note = g(g(g(rec.note_tweet) && g(rec.note_tweet).note_tweet_results) && g(g(rec.note_tweet).note_tweet_results).result);
    const replyTo = g(rec.reply_to_results);
    const rtRes = g(legacy.retweeted_status_results);
    const rt = rtRes && g(rtRes.result);
    const ur = g(g(rec.core) && g(rec.core).user_results);
    const u = ur && g(ur.result);
    let user = null;
    if (u) {
      const core = g(u.core) || {}, rel = g(u.relationship_counts) || {}, ver = g(u.verification) || {};
      const bio = g(u.profile_bio), avatar = g(u.avatar), label = g(u.identity_profile_labels_highlighted_label);
      const labelInner = label && g(label.label);
      user = {
        id_str: u.rest_id,
        screen_name: core.screen_name,
        followers_count: rel.followers,
        friends_count: rel.following,
        statuses_count: (g(u.tweet_counts) || {}).tweets,
        is_blue_verified: !!ver.is_blue_verified,
        verified_type: ver.verified_type,
        highlightedLabel: labelInner ? { badge: true } : null,
        parody_commentary_fan_label: u.parody_commentary_fan_label,
        profile_image_url_https: avatar ? avatar.image_url : undefined,
        description: bio ? bio.description : undefined,
        // Not in the timeline data anymore; null-out so accountDelta skips these signals.
        created_at: core.created_at || u.created_at || null,
      };
    }
    const n = (x) => (x == null ? undefined : Number(x));
    return {
      id_str: rec.rest_id,
      views: views && views.count != null ? { count: views.count } : null,
      favorite_count: n(counts.favorite_count),
      retweet_count: n(counts.retweet_count),
      reply_count: n(counts.reply_count),
      quote_count: n(counts.quote_count),
      bookmark_count: n(counts.bookmark_count),
      created_at: details.created_at_ms ? new Date(details.created_at_ms).toUTCString() : undefined,
      full_text: details.full_text,
      note_tweet: note && note.text ? { text: note.text } : null,
      in_reply_to_status_id_str: replyTo ? replyTo.rest_id : null,
      birdwatch_pivot: rec.birdwatch_pivot ? true : null,
      retweeted_status: rt ? fromRelay(src, rt, depth + 1) : null,
      user,
    };
  }

  function getTweet(article) {
    let f = fiberOf(article);
    for (let i = 0; f && i < 40; i++, f = f.return) {
      const t = f.memoizedProps && f.memoizedProps.tweet;
      if (!t || typeof t !== 'object') continue;
      if (t.id_str || (t.rest_id && t.legacy)) return t;          // old X
      if (t.__id) {                                                 // new X (Relay)
        if (!relayEnv) relayEnv = findEnv(f);
        if (!relayEnv) return null;
        const src = relayEnv.getStore().getSource();
        return fromRelay(src, src.get(t.__id));
      }
    }
    return null;
  }

  // Posts: any <article> that resolves to a tweet (new X has no data-testids, and the focal
  // post on a status page isn't wrapped in [role=article] like the timeline ones are).
  const ARTICLES = 'article';

  // Action bar buttons. Old X had data-testids; new X has none, so go by position:
  // reply, repost, like first; bookmark and share last; anything between is Grok.
  const BY_TESTID = {
    reply: 'replies', retweet: 'reposts', unretweet: 'reposts',
    like: 'likes', unlike: 'likes', bookmark: 'bookmarks', removeBookmark: 'bookmarks',
  };
  // The action bar. Not simply the first [role=group]: new X's video player is also a
  // role=group (aria-label "Video") and comes first in posts with video. Pick the group that
  // belongs to this post (not a quoted one) and holds the engagement buttons, falling back to the last.
  function actionBarOf(article) {
    const groups = [...article.querySelectorAll('[role="group"]')]
      .filter((g) => g.closest('article') === article && !g.querySelector('video'));
    return groups.find((g) => g.querySelector('.x-engagement-button, [data-testid="reply"]'))
      || groups[groups.length - 1] || null;
  }

  function buttonsOf(group) {
    const out = {};
    const btns = [...group.querySelectorAll('button, [role="button"]')].filter((b) => !b.closest('.xvf-views'));
    const byTid = btns.filter((b) => BY_TESTID[b.dataset.testid]);
    if (byTid.length) {
      btns.forEach((b) => { const k = BY_TESTID[b.dataset.testid]; if (k) out[k] = b; });
      return out;
    }
    if (btns.length < 5) return out;
    [out.replies, out.reposts, out.likes] = btns;
    out.share = btns[btns.length - 1];
    out.bookmarks = btns[btns.length - 2];
    out.grok = btns.slice(3, -2);
    return out;
  }

  function viewsOf(tweet) {
    const src = tweet.retweeted_status && tweet.retweeted_status.views ? tweet.retweeted_status : tweet;
    const v = src.views;
    if (!v || v.count == null) return null;
    const n = Number(v.count);
    return Number.isFinite(n) ? n : null;
  }

  const ICON =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z"/></svg>';

  const PATH = 'M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z';
  const cellOf = (el, group) => {
    while (el && el.parentElement !== group) el = el.parentElement;
    return el;
  };
  const textLeaf = (btn) =>
    [...btn.querySelectorAll('span')].find((s) => !s.children.length && s.textContent.trim());

  // A clean clone of a native stat cell (reply/repost/like) that has a count, so our
  // views cell uses X's exact markup and lines up pixel-perfectly at any zoom/DPR.
  let template = null;
  function findTemplate(group) {
    const b = buttonsOf(group);
    for (const btn of [b.replies, b.reposts, b.likes]) {
      if (!btn || !btn.querySelector('svg') || !textLeaf(btn)) continue;
      const cell = cellOf(btn, group);
      if (!cell || cell.querySelectorAll('button, [role="button"]').length !== 1) continue;
      const clone = cell.cloneNode(true);
      clone.removeAttribute('data-xvf-key');
      clone.querySelectorAll('[data-testid]').forEach((e) => e.removeAttribute('data-testid'));
      clone.querySelectorAll('[aria-label]').forEach((e) => e.removeAttribute('aria-label'));
      clone.querySelectorAll('[tabindex]').forEach((e) => e.removeAttribute('tabindex'));
      clone.querySelectorAll('[role="button"],button').forEach((e) => {
        e.removeAttribute('role');
        e.setAttribute('tabindex', '-1');
        e.style.cursor = 'default';
      });
      // Drop hover tints (e.g. like's pink) so the views cell stays neutral.
      clone.querySelectorAll('[class]').forEach((e) => {
        const cls = [...e.classList].filter((c) => /^(hover:|group-hover:|before:bg-)/.test(c));
        cls.forEach((c) => e.classList.remove(c));
      });
      const svg = clone.querySelector('svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'currentColor');
      svg.innerHTML = `<g><path d="${PATH}"></path></g>`;
      return clone;
    }
    return null;
  }

  function buildFallback(group) {
    const ref = buttonsOf(group).replies || group.querySelector('button');
    const color = ref ? getComputedStyle(ref.querySelector('svg') || ref).color : 'rgb(113,118,123)';
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;align-items:center;flex:1 1 0;justify-content:flex-start;';
    const el = document.createElement('div');
    el.className = 'xvf-fallback';
    el.style.color = color;
    el.innerHTML = ICON + '<span class="xvf-outer"><span class="xvf-num"></span></span>';
    wrap.appendChild(el);
    return wrap;
  }

  function render(article) {
    const group = actionBarOf(article);
    if (!group) return;
    const tweet = getTweet(article);
    if (!tweet) return;
    const id = tweet.id_str || tweet.rest_id;
    const existing = group.querySelector('.xvf-views');
    // X recycles <article> nodes while scrolling, so re-check the id.
    if (existing && article.dataset[MARK] === id) return;
    if (existing) existing.remove();

    const n = viewsOf(tweet);
    article.dataset[MARK] = id;
    if (n == null) return;

    if (!template) template = findTemplate(group);
    let cell, leaf;
    if (template) {
      cell = template.cloneNode(true);
      leaf = textLeaf(cell);
    } else {
      cell = buildFallback(group);
      leaf = cell.querySelector('.xvf-num');
    }
    cell.classList.add('xvf-views');
    leaf.textContent = fmt(n);
    const label = n.toLocaleString() + ' views';
    cell.title = label;
    (cell.querySelector('[aria-label]') || cell).setAttribute('aria-label', label);

    // Put it after the like button (where views used to live), before bookmark/share.
    const anchor = cellOf(buttonsOf(group).likes, group);
    if (anchor) anchor.after(cell);
    else group.appendChild(cell);
  }

  // ---- Bookmark count: X has the number but never renders it ----
  // Reuse the text box of the cloned stat template so it looks identical to the others.
  function textBoxOf(root) {
    const leaf = textLeaf(root);
    const svg = root.querySelector('svg');
    if (!leaf || !svg) return null;
    let e = leaf;
    while (e.parentElement && !e.parentElement.contains(svg)) e = e.parentElement;
    return e.parentElement ? e : null;
  }

  function renderBookmarkCount(article, tweet) {
    const group = actionBarOf(article);
    const btn = group && buttonsOf(group).bookmarks;
    if (!btn || !btn.firstElementChild) return;
    const row = btn.firstElementChild;
    // New X sizes the icon-only pill as a fixed square; let it grow when it has a number.
    const fit = (on) => {
      if (!/\bw-9\b/.test(row.className)) return;
      row.style.width = on ? 'auto' : '';
      row.style.paddingInline = on ? '10px' : '';
    };
    const src = tweet.retweeted_status && tweet.retweeted_status.bookmark_count != null ? tweet.retweeted_status : tweet;
    const n = Number(src.bookmark_count) || 0;
    let box = row.querySelector(':scope > .xvf-bm');
    // X renders the count itself on a post's own page: don't add a second one.
    const native = [...row.children].some((c) => !c.classList.contains('xvf-bm') && /\d/.test(c.textContent));
    if (!n || native) { if (box) { box.remove(); fit(false); } return; }   // like X: no number when it's 0
    if (!box) {
      if (!template) return;
      const tb = textBoxOf(template);
      if (!tb) return;
      box = tb.cloneNode(true);
      box.classList.add('xvf-bm');
      row.appendChild(box);
    }
    fit(true);
    const leaf = textLeaf(box) || box;
    const text = fmt(n);
    if (leaf.textContent !== text) leaf.textContent = text;
    // Follow the icon's color (blue when bookmarked, gray otherwise; hover too).
    box.style.color = 'inherit';
    leaf.style.color = 'inherit';
  }

  // ---- Banger bar: the post's bottom border becomes an engagement thermometer ----
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const logScale = (v, lo, hi) => clamp01((Math.log10(Math.max(v, 1e-9)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)));

  function bangerScore(tweet) {
    const t = tweet.retweeted_status && tweet.retweeted_status.views ? tweet.retweeted_status : tweet;
    const V = viewsOf(t);
    if (V == null) return null;
    const L = +t.favorite_count || 0, R = +t.retweet_count || 0, Q = +t.quote_count || 0;
    const C = +t.reply_count || 0, B = +t.bookmark_count || 0;
    const user = t.user || {};
    const F = Math.max(+user.followers_count || 0, 100);
    const created = Date.parse(t.created_at);
    const ageH = Number.isFinite(created) ? Math.max((Date.now() - created) / 36e5, 0.25) : 24;

    const engagement = L + 2 * R + 2 * Q + 1.5 * C + 2 * B;
    const reach = logScale(V, 200, 5e5);                       // absolute views
    const relative = logScale(V / F, 0.1, 10);                 // views vs. audience size
    const confidence = clamp01(Math.log10(V + 1) / 4);         // rates on tiny view counts are noise
    const rate = logScale(engagement / Math.max(V, 1), 0.005, 0.08) * confidence;
    const velocity = logScale(V / ageH, 50, 1e5);              // views per hour
    return clamp01(0.35 * reach + 0.3 * relative + 0.15 * rate + 0.2 * velocity);
  }

  // ---- Legit bar: a rough "is this real?" heuristic. It can't know, it only weighs signals. ----
  const DAY = 864e5;
  const median = (arr) => { const a = [...arr].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

  // Account-level signals, as a delta from neutral. Used for authors and for repliers.
  function accountDelta(u) {
    let d = 0;
    const ageD = u.created_at ? (Date.now() - Date.parse(u.created_at)) / DAY : NaN;
    if (Number.isFinite(ageD)) {
      if (ageD < 30) d -= 0.25;
      else if (ageD < 180) d -= 0.12;
      else if (ageD < 365) d -= 0.05;
      else if (ageD > 8 * 365) d += 0.12;
      else if (ageD > 3 * 365) d += 0.08;
    }
    const vt = u.verified_type || (u.verification_info && u.verification_info.verified_type);
    if (vt === 'Government' || vt === 'Business') d += 0.2;
    if (u.verified) d += 0.1;                                    // legacy verification
    if (u.highlightedLabel && u.highlightedLabel.badge) d += 0.08; // org affiliate badge
    if (u.is_blue_verified) d += 0.02;
    if (u.parody_commentary_fan_label && u.parody_commentary_fan_label !== 'None') d -= 0.15;

    if (!u.profile_image_url_https || /default_profile_images/.test(u.profile_image_url_https)) d -= 0.15;
    if (u.profile_banner_url === null || (u.profile_banner_url === undefined && 'profile_banner_url' in u)) d -= 0.05;
    if (u.description !== undefined && !u.description) d -= 0.05;
    if (/\d{5,}$/.test(u.screen_name || '')) d -= 0.1;          // auto-generated looking handle

    const followers = +u.followers_count || 0, following = +u.friends_count || 0;
    if (followers < 50) d -= 0.1;
    else if (followers > 1e6) d += 0.1;
    else if (followers > 1e4) d += 0.05;
    if (following > 1000 && following > 5 * followers) d -= 0.1; // follow-farming

    // Posting rate (spam/bot cadence). Newsrooms and big orgs post constantly, so skip them.
    // (needs account age, which new X no longer sends in the timeline)
    if (Number.isFinite(ageD)) {
      const perDay = (+u.statuses_count || 0) / Math.max(ageD, 1);
      const isOrg = vt === 'Government' || vt === 'Business' || followers > 1e6;
      if (!isOrg && perDay > 150) d -= 0.15;
      else if (!isOrg && perDay > 60) d -= 0.07;
    }
    return d;
  }
  const accountScore = (u) => clamp01(0.5 + accountDelta(u));

  // ---- Memory: author baselines + reply audits, kept in x.com's localStorage ----
  const DB_KEY = 'xvf-legit-db-v1';
  const db = (() => {
    try { const d = JSON.parse(localStorage.getItem(DB_KEY)); if (d && d.authors && d.audits) return d; } catch (e) { /* fresh */ }
    return { authors: {}, audits: {} };
  })();
  let dbTimer = null;
  function saveDb() {
    if (dbTimer) return;
    dbTimer = setTimeout(() => {
      dbTimer = null;
      // Prune: 1500 most recently seen authors, 30 posts each; 800 newest audits.
      const authors = Object.entries(db.authors).sort((x, y) => y[1].seen - x[1].seen).slice(0, 1500);
      db.authors = Object.fromEntries(authors);
      const audits = Object.entries(db.audits).sort((x, y) => y[1].ts - x[1].ts).slice(0, 800);
      db.audits = Object.fromEntries(audits);
      try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* quota: skip */ }
    }, 2000);
  }

  // Record this post's engagement shape under its author.
  function recordForBaseline(t) {
    const u = t.user, V = viewsOf(t);
    if (!u || !u.id_str || V == null || V < 100) return;
    const L = +t.favorite_count || 0, R = +t.retweet_count || 0;
    const F = Math.max(+u.followers_count || 0, 1);
    const a = db.authors[u.id_str] || (db.authors[u.id_str] = { seen: 0, posts: {} });
    const rec = [+(L / V).toFixed(5), +(V / F).toFixed(4), +((R + 1) / (L + 1)).toFixed(4)];
    const prev = a.posts[t.id_str];
    a.seen = Date.now();
    if (!prev || prev.join() !== rec.join()) {
      a.posts[t.id_str] = rec;
      const ids = Object.keys(a.posts);
      if (ids.length > 30) ids.sort().slice(0, ids.length - 30).forEach((id) => delete a.posts[id]);
      saveDb();
    }
  }

  // Compare this post with the author's other posts. Returns a delta.
  function baselineDelta(t) {
    const u = t.user, V = viewsOf(t);
    const a = u && db.authors[u.id_str];
    if (!a || V == null || V < 500) return 0;
    const others = Object.entries(a.posts).filter(([id]) => id !== t.id_str).map(([, r]) => r);
    if (others.length < 4) return 0;
    const L = +t.favorite_count || 0, R = +t.retweet_count || 0;
    const F = Math.max(+u.followers_count || 0, 1);
    const lpv = L / V, vpf = V / F, rpl = (R + 1) / (L + 1);
    const mLpv = Math.max(median(others.map((r) => r[0])), 1e-4);
    const mVpf = Math.max(median(others.map((r) => r[1])), 1e-4);
    const mRpl = Math.max(median(others.map((r) => r[2])), 1e-3);
    let d = 0;
    if (lpv > 4 * mLpv && lpv > 0.03) d -= 0.12;                 // likes inflated vs. their norm
    if (vpf > 20 * mVpf && lpv < 0.3 * mLpv) d -= 0.1;           // views spiked, engagement didn't
    if (rpl > 5 * mRpl && R > 20) d -= 0.08;                     // reposts out of proportion
    if (d === 0 && others.length >= 6) d += 0.04;                // consistent with their history
    return d;
  }

  // Reply audit: runs on a post's page, using the replies X already loaded.
  const normText = (txt) => (txt || '')
    .replace(/^(\s*@\w+)+/, '')
    .replace(/https?:\/\/\S+/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const isEmojiOnly = (txt) => {
    const rest = (txt || '').replace(/^(\s*@\w+)+/, '').replace(/https?:\/\/\S+/g, '').trim();
    return rest.length > 0 && !/[\p{L}\p{N}]/u.test(rest);
  };

  function auditReplies() {
    const m = location.pathname.match(/\/status\/(\d+)/);
    if (!m) return;
    const focalId = m[1];
    const authorId = (() => {
      for (const a of document.querySelectorAll(ARTICLES)) {
        const t = getTweet(a);
        if (t && t.id_str === focalId) return t.user && t.user.id_str;
      }
      return null;
    })();
    if (!authorId) return;
    const audit = db.audits[focalId] || { ts: 0, replies: {} };
    let changed = false;
    for (const a of document.querySelectorAll(ARTICLES)) {
      const t = getTweet(a);
      if (!t || t.in_reply_to_status_id_str !== focalId || !t.user || t.user.id_str === authorId) continue;
      if (audit.replies[t.id_str]) continue;
      audit.replies[t.id_str] = {
        u: t.user.id_str,
        bot: accountScore(t.user) < 0.35 ? 1 : 0,
        txt: normText((t.note_tweet && t.note_tweet.text) || t.full_text || t.text).slice(0, 80),
        emo: isEmojiOnly(t.full_text || t.text) ? 1 : 0,
      };
      changed = true;
    }
    if (changed) {
      const ids = Object.keys(audit.replies);
      if (ids.length > 150) ids.slice(0, ids.length - 150).forEach((id) => delete audit.replies[id]);
      audit.ts = Date.now();
      db.audits[focalId] = audit;
      saveDb();
    }
  }

  function auditDelta(tweetId) {
    const audit = db.audits[tweetId];
    if (!audit) return 0;
    const byUser = new Map();
    for (const r of Object.values(audit.replies)) if (!byUser.has(r.u)) byUser.set(r.u, r);
    const rs = [...byUser.values()];
    if (rs.length < 6) return 0;
    const botShare = rs.filter((r) => r.bot).length / rs.length;
    const counts = {};
    rs.forEach((r) => { if (r.txt) counts[r.txt] = (counts[r.txt] || 0) + 1; });
    const lowEffort = rs.filter((r) => r.emo || (r.txt && counts[r.txt] >= 2)).length / rs.length;
    let d = 0;
    if (botShare > 0.5) d -= 0.2;
    else if (botShare > 0.3) d -= 0.1;
    if (lowEffort > 0.5) d -= 0.15;                               // copy-paste / emoji reply farm
    else if (lowEffort > 0.3) d -= 0.08;
    if (d === 0 && rs.length >= 15 && botShare < 0.1 && lowEffort < 0.15) d += 0.05; // organic replies
    return d;
  }

  function legitScore(tweet, article) {
    const t = tweet.retweeted_status || tweet;
    const u = t.user;
    if (!u) return null;
    let s = 0.5 + accountDelta(u);

    // Community note on the post (rendered in the DOM)
    if (t.birdwatch_pivot || t.has_birdwatch_notes ||
        (article && article.querySelector('[data-testid="birdwatch-pivot"], [data-testid*="birdwatch"], [data-testid*="communityNote"]'))) s -= 0.4;

    // Engagement anomalies (only meaningful with some reach)
    const V = viewsOf(t) || 0, L = +t.favorite_count || 0, R = +t.retweet_count || 0, C = +t.reply_count || 0;
    if (V >= 1000) {
      if (L / V > 0.15) s -= 0.1;                // likes way above what views support
      if (R > 20 && R > 1.5 * L) s -= 0.12;      // reposts outrunning likes: amplification
      if (C >= 20 && C > L) s -= 0.08;           // ratioed: people are disputing it
    }

    // Engagement vs. the author's own history, and the reply audit (if the post was opened)
    s += baselineDelta(t);
    s += auditDelta(t.id_str);

    // Clickbait text
    const text = (t.note_tweet && t.note_tweet.text) || t.full_text || t.text || '';
    if (/^\s*(🚨|‼️|BREAKING|JUST IN|URGENT)/i.test(text)) s -= 0.06;
    const letters = text.replace(/[^A-Za-z]/g, '');
    if (letters.length > 20 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.6) s -= 0.06;
    if ((text.match(/!/g) || []).length > 3) s -= 0.03;

    return clamp01(s);
  }

  // ---- Outlier: is this post beating what's expected of it? (early sign of going viral) ----
  // Expected views per follower shrink as accounts get bigger.
  const priorVpf = (F) => Math.min(1.5, 0.6 * Math.pow(Math.max(F, 100) / 1000, -0.35));
  const priorLpv = (F) => 0.02 * Math.pow(Math.max(F, 100) / 1000, -0.2); // like rate drops with size too
  const growth = (ageH) => 1 - Math.exp(-ageH / 8);          // most views land in the first day
  const samples = new Map();                                  // id -> [{t, v}] while on screen

  function sampleViews(id, V) {
    const now = Date.now();
    const arr = samples.get(id) || [];
    const last = arr[arr.length - 1];
    if (!last || (now - last.t > 15000 && V !== last.v)) {
      arr.push({ t: now, v: V });
      if (arr.length > 20) arr.shift();
      samples.set(id, arr);
      if (samples.size > 500) samples.delete(samples.keys().next().value);
    }
    return arr;
  }

  function outlierScore(tweet) {
    const t = tweet.retweeted_status && tweet.retweeted_status.views ? tweet.retweeted_status : tweet;
    const V = viewsOf(t);
    const u = t.user;
    if (V == null || !u || V < 50) return null;
    const F = Math.max(+u.followers_count || 0, 100);
    const L = +t.favorite_count || 0;
    const created = Date.parse(t.created_at);
    const ageH = Number.isFinite(created) ? Math.max((Date.now() - created) / 36e5, 0.1) : 24;

    // Expected reach: prior blended with the author's own history when we have it.
    let vpf = priorVpf(F), lpvNorm = priorLpv(F);
    const hist = u.id_str && db.authors[u.id_str];
    const others = hist ? Object.entries(hist.posts).filter(([id]) => id !== t.id_str).map(([, r]) => r) : [];
    if (others.length >= 4) {
      vpf = Math.sqrt(vpf * Math.max(median(others.map((r) => r[1])), 1e-4)); // geometric blend
      lpvNorm = Math.sqrt(lpvNorm * Math.max(median(others.map((r) => r[0])), 1e-4));
    }
    const expected = Math.max(F * vpf * growth(ageH) / growth(48), 20);
    const viewScore = logScale(V / expected, 0.2, 12);       // 1× expected ≈ on track, ~4× ≈ outlier
    const engScore = logScale((L / V) / lpvNorm, 0.25, 4) * clamp01(Math.log10(V + 1) / 3.5); // 1× norm = 0.5

    // Acceleration: recent views/hour vs. lifetime average (needs a few minutes on screen).
    const arr = sampleViews(t.id_str, V);
    let accel = null;
    if (arr.length >= 2) {
      const first = arr[0], last = arr[arr.length - 1];
      const spanH = (last.t - first.t) / 36e5;
      if (spanH >= 2 / 60) accel = logScale(((last.v - first.v) / spanH) / (V / ageH), 0.5, 3);
    }
    const score = accel == null
      ? (0.6 * viewScore + 0.25 * engScore) / 0.85
      : 0.6 * viewScore + 0.25 * engScore + 0.15 * accel;
    return clamp01(score);
  }

  const BARS = {
    banger:  { score: (t) => bangerScore(t),     stage: (s) => (s >= 0.6 ? 'banger' : s >= 0.35 ? 'viral' : 'flop') },
    legit:   { score: (t, a) => legitScore(t, a), stage: (s) => (s >= 0.65 ? 'legit' : s >= 0.35 ? 'normal' : 'fake') },
    outlier: { score: (t) => outlierScore(t),    stage: (s) => (s >= 0.65 ? 'outlier' : s >= 0.4 ? 'ontrack' : 'below') },
  };
  const BAR_ORDER = ['banger', 'legit', 'outlier'];             // bottom lane first
  let enabledBars = ['banger'];

  // The divider is a bottom border on one of the article's ancestors.
  function borderHostOf(article) {
    let e = article.parentElement;
    for (let i = 0; e && i < 3; i++, e = e.parentElement) {
      if (e.classList.contains('xvf-bb-host')) return e;
      const cs = getComputedStyle(e);
      if (parseFloat(cs.borderBottomWidth) > 0) {
        e.style.setProperty('--xvf-track', cs.borderBottomColor);
        e.classList.add('xvf-bb-host');
        return e;
      }
    }
    return null;
  }

  function renderBars(article, tweet) {
    const host = borderHostOf(article);
    if (!host) return;
    let lanes = host.querySelector(':scope > .xvf-bars');
    if (!lanes) {
      lanes = document.createElement('div');
      lanes.className = 'xvf-bars';
      lanes.setAttribute('aria-hidden', 'true');
      host.appendChild(lanes);
    }
    let any = false;
    for (const mode of BAR_ORDER) {
      let bar = lanes.querySelector(`:scope > [data-mode="${mode}"]`);
      const score = enabledBars.includes(mode) ? BARS[mode].score(tweet, article) : null;
      if (score == null) { if (bar) bar.remove(); continue; }
      any = true;
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'xvf-bb';
        bar.dataset.mode = mode;
        bar.style.order = String(BAR_ORDER.indexOf(mode));
        bar.innerHTML = '<div class="xvf-bb-glow"><div class="xvf-bb-fill"></div></div>';
        bar.style.setProperty('--p', '0');
        lanes.appendChild(bar);
        bar.getBoundingClientRect(); // commit the empty state so the fill animates in
      }
      const p = score.toFixed(3);
      if (bar.style.getPropertyValue('--p') !== p) bar.style.setProperty('--p', p);
      const stage = BARS[mode].stage(score);
      if (bar.dataset.stage !== stage) bar.dataset.stage = stage;
    }
    host.classList.toggle('xvf-bb-active', any);
  }

  // ---- Action bar layout (show/hide + order), driven by the popup settings ----
  const DEFAULT_ITEMS = ['replies', 'reposts', 'likes', 'views', 'grok', 'bookmarks'].map((key) => ({ key, on: true }));

  // Label each action-bar item with a stable key. An item is the group's direct child that
  // holds the button; new X bundles Grok/bookmark/share in one wrapper, which we flatten
  // (display: contents) so each button can be ordered on its own.
  function tagCells(group) {
    const set = (el, key) => { if (el && el.dataset.xvfKey !== key) el.dataset.xvfKey = key; };
    const itemOf = (btn) => {
      let cell = cellOf(btn, group);
      if (!cell) return null;
      if (cell.querySelectorAll('button, [role="button"]').length > 1) {
        if (!cell.hasAttribute('data-xvf-wrap')) cell.setAttribute('data-xvf-wrap', '');
        let e = btn;
        while (e.parentElement && e.parentElement !== cell) e = e.parentElement;
        return e;
      }
      return cell;
    };
    const views = group.querySelector('.xvf-views');
    if (views) set(views, 'views');
    const b = buttonsOf(group);
    for (const key of ['replies', 'reposts', 'likes', 'bookmarks', 'share']) if (b[key]) set(itemOf(b[key]), key);
    const grok = Array.isArray(b.grok) ? b.grok : [];
    // Old X: Grok has no testid; it's any untagged cell that isn't the last (share).
    if (!b.share) {
      const unknown = [...group.children].filter((c) => !c.dataset.xvfKey);
      unknown.forEach((c, i) => set(c, i === unknown.length - 1 ? 'share' : 'grok'));
    }
    grok.forEach((btn) => set(itemOf(btn), 'grok'));
  }

  const styleEl = document.createElement('style');
  styleEl.id = 'xvf-layout';
  (document.head || document.documentElement).appendChild(styleEl);

  const safeParse = (str) => { try { return JSON.parse(str); } catch (e) { return null; } };

  function applySettings(raw) {
    let items = DEFAULT_ITEMS;
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (parsed && Array.isArray(parsed.items)) items = parsed.items;
    } catch (e) { /* keep defaults */ }
    const sel = (k) => `article [role="group"] [data-xvf-key="${k}"]`;
    const css = items.map((it, i) =>
      it.on ? `${sel(it.key)}{order:${i + 1}}` : `${sel(it.key)}{display:none!important}`);
    css.push(`${sel('share')}{order:99}`);
    css.push('article [role="group"] [data-xvf-wrap]{display:contents!important}');
    styleEl.textContent = css.join('\n');
    const parsed = (typeof raw === 'string' ? safeParse(raw) : raw) || {};
    // indicators: { banger, legit, outlier }. Older versions stored barMode / bangerBar.
    let ind = parsed.indicators;
    if (!ind) {
      const mode = parsed.barMode || (parsed.bangerBar === false ? 'off' : 'banger');
      ind = { banger: mode === 'banger', legit: mode === 'legit', outlier: false };
    }
    enabledBars = BAR_ORDER.filter((k) => ind[k]);
    requestAnimationFrame(() => scan());
  }

  // Settings arrive from bridge.js (isolated world, has chrome.storage) via a DOM attribute + event.
  applySettings(document.documentElement.dataset.xvfSettings);
  window.addEventListener('xvf-settings', () => applySettings(document.documentElement.dataset.xvfSettings));

  let scheduled = false;
  function scan() {
    scheduled = false;
    try { auditReplies(); } catch (e) { /* ignore */ }
    document.querySelectorAll(ARTICLES).forEach((a) => {
      try { render(a); } catch (e) { /* ignore individual failures */ }
      try {
        const t = getTweet(a);
        if (t) {
          recordForBaseline(t.retweeted_status || t);
          // Quoted posts (embedded cards) have no action bar: no metrics or bars on them.
          const group = actionBarOf(a);
          if (group) {
            renderBookmarkCount(a, t);
            renderBars(a, t);
            tagCells(group);
          }
        }
      } catch (e) { /* ignore */ }
    });
  }
  const schedule = () => {
    if (!scheduled) { scheduled = true; requestAnimationFrame(scan); }
  };

  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  schedule();
})();
