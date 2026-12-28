// ==UserScript==
// @name         Overleaf GitHub Import Enhancer
// @namespace    https://github.com/WeLET-chao/overleaf-gh-import-enhancer
// @version      1.2.1
// @description  Enhance Overleaf's Import from GitHub modal with IndexedDB caching, live load diagnostics, multi-term search, owner filtering, org blacklist, pinning, pagination, and 中/EN toggle.
// @homepageURL  https://github.com/WeLET-chao/overleaf-gh-import-enhancer
// @supportURL   https://github.com/WeLET-chao/overleaf-gh-import-enhancer/issues
// @updateURL    https://raw.githubusercontent.com/WeLET-chao/overleaf-gh-import-enhancer/main/overleaf-gh-import-enhancer.user.js
// @downloadURL  https://raw.githubusercontent.com/WeLET-chao/overleaf-gh-import-enhancer/main/overleaf-gh-import-enhancer.user.js
// @match        https://www.overleaf.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  const REPOS_PATH = '/user/github-sync/repos';
  const BYPASS_PARAM = 'ol_gh_bypass';
  const PREFS_KEY = 'ol_gh_enhancer_prefs_v1';
  const DB_NAME = 'ol_gh_enhancer_db';
  const DB_STORE = 'cache';
  const DB_KEY = 'github_repos_v1';
  const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24h
  const PAGE_SIZE = 100;

  const ROOT_ID = 'ol-gh-enhancer-root';
  const LOADING_HINT_ID = 'ol-gh-enhancer-loading-hint';
  const STYLE_ID = 'ol-gh-enhancer-style';
  const log = (...args) => console.info('[ol-gh-enhancer]', ...args);
  const warn = (...args) => console.warn('[ol-gh-enhancer]', ...args);

  const I18N = {
    zh: {
      searchPlaceholder: '搜索 repo 或 owner（空格多词，按 / 聚焦，↑↓ 选择）…',
      sortOptions: [
        ['pinned_name', '置顶 + 仓库名 A→Z'],
        ['owner_name', 'Owner + 仓库名'],
        ['name_asc', '仓库名 A→Z'],
        ['name_desc', '仓库名 Z→A'],
        ['default', 'Overleaf 默认顺序'],
      ],
      allOwners: (n) => `全部 Owner (${n})`,
      hiddenOptgroup: '已隐藏 Org',
      hiddenTag: '[已隐藏]',
      hidePickOwner: '选 Owner 可隐藏',
      hideOrg: '隐藏该 Org',
      unhideOrg: '取消隐藏',
      chipAll: '全部',
      chipPinned: (n) => `★ 置顶 (${n})`,
      chipOnlyOwner: (o) => `只看 ${o}`,
      chipShowHidden: (n) => `显示黑名单 (${n})`,
      chipShowingHidden: (n) => `正显示黑名单 (${n})`,
      status: (f, total, muted, rendered) =>
        `匹配 ${f} / ${total}${muted > 0 ? ` · 已屏蔽黑名单 ${muted}` : ''} · 当前渲染 ${rendered} 行`,
      emptyMuted: (muted) =>
        `未找到匹配仓库（当前已屏蔽 ${muted} 个黑名单仓库，可点击上方「显示黑名单」）`,
      empty: '未找到匹配的 GitHub 仓库',
      pinTitle: '置顶该仓库',
      unpinTitle: '取消置顶',
      ownerBadgeTitle: (o) => `筛选 Owner: ${o}`,
      showMore: (remain) => `显示更多（剩余 ${remain} 个）`,
      showAll: (n) => `全部展开 (${n})`,
      refreshCache: '刷新缓存',
      clearCache: '清空缓存',
      sourceLive: '来源: 实时请求',
      sourceCache: '命中缓存',
      sourceNetwork: '已缓存',
      ageNone: '无缓存',
      ageSec: (s) => `${s} 秒前`,
      ageMin: (m) => `${m} 分钟前`,
      ageHr: (h) => `${h} 小时前`,
      refreshing: (s) => `正在从 GitHub 刷新… ${s}s`,
      refreshedCount: (n) => `已更新 ${n} 个仓库 · 重开弹窗生效`,
      refreshedOk: '已更新缓存 · 重开弹窗生效',
      refreshInvalid: '刷新成功但响应不是有效 JSON',
      refreshFail: (msg) => `刷新失败: ${msg}`,
      cacheCleared: '缓存已清空（下次重开将重新拉取）',
      langBtnLabel: 'EN',
      langBtnTitle: 'Switch UI to English',
    },
    en: {
      searchPlaceholder: 'Search repo or owner (multi-term, / to focus, ↑↓ to pick)…',
      sortOptions: [
        ['pinned_name', 'Pinned + Name A→Z'],
        ['owner_name', 'Owner + Name'],
        ['name_asc', 'Name A→Z'],
        ['name_desc', 'Name Z→A'],
        ['default', 'Overleaf default'],
      ],
      allOwners: (n) => `All Owners (${n})`,
      hiddenOptgroup: 'Hidden Orgs',
      hiddenTag: '[Hidden]',
      hidePickOwner: 'Pick owner to hide',
      hideOrg: 'Hide Org',
      unhideOrg: 'Unhide Org',
      chipAll: 'All',
      chipPinned: (n) => `★ Pinned (${n})`,
      chipOnlyOwner: (o) => `Filter ${o}`,
      chipShowHidden: (n) => `Show hidden (${n})`,
      chipShowingHidden: (n) => `Showing hidden (${n})`,
      status: (f, total, muted, rendered) =>
        `${f} / ${total} matched${muted > 0 ? ` · ${muted} hidden` : ''} · Showing ${rendered}`,
      emptyMuted: (muted) =>
        `No matching repos (${muted} hidden by blacklist — click "Show hidden" above)`,
      empty: 'No matching GitHub repositories',
      pinTitle: 'Pin repository',
      unpinTitle: 'Unpin repository',
      ownerBadgeTitle: (o) => `Filter owner: ${o}`,
      showMore: (remain) => `Show more (${remain} left)`,
      showAll: (n) => `Show all (${n})`,
      refreshCache: 'Refresh cache',
      clearCache: 'Clear cache',
      sourceLive: 'Source: live',
      sourceCache: 'Cache hit',
      sourceNetwork: 'Cached',
      ageNone: 'no cache',
      ageSec: (s) => `${s}s ago`,
      ageMin: (m) => `${m}m ago`,
      ageHr: (h) => `${h}h ago`,
      refreshing: (s) => `Refreshing from GitHub… ${s}s`,
      refreshedCount: (n) => `Updated ${n} repos · reopen modal`,
      refreshedOk: 'Cache updated · reopen modal',
      refreshInvalid: 'Refresh returned invalid JSON',
      refreshFail: (msg) => `Refresh failed: ${msg}`,
      cacheCleared: 'Cache cleared (refetches on reopen)',
      langBtnLabel: '中',
      langBtnTitle: '切换界面为中文',
    },
  };

  // ---------------- Preferences (localStorage) ----------------
  function loadPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
      return {
        hiddenOwners: Array.isArray(raw.hiddenOwners) ? raw.hiddenOwners : [],
        pinnedRepos: Array.isArray(raw.pinnedRepos) ? raw.pinnedRepos : [],
        sortMode: typeof raw.sortMode === 'string' ? raw.sortMode : 'pinned_name',
        lastOwner: typeof raw.lastOwner === 'string' ? raw.lastOwner : '__ALL__',
        cacheEnabled: raw.cacheEnabled !== false,
        lang: raw.lang === 'en' ? 'en' : 'zh',
      };
    } catch {
      return {
        hiddenOwners: [],
        pinnedRepos: [],
        sortMode: 'pinned_name',
        lastOwner: '__ALL__',
        cacheEnabled: true,
        lang: 'zh',
      };
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }

  // ---------------- IndexedDB Cache for /user/github-sync/repos ----------------
  let cacheMeta = {
    source: 'none', // 'cache' | 'network' | 'none'
    cachedAt: 0,
    count: 0,
  };
  let liveLoad = {
    mode: 'idle', // 'idle' | 'cache' | 'network'
    transport: 'none', // 'fetch' | 'xhr' | 'none'
    startedAt: 0,
    count: 0,
  };
  log('script loaded (v1.2.1) at', document.readyState, location.pathname);

  function openDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('No IndexedDB'));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IDB open failed'));
    });
  }

  async function idbGet(key) {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      warn('idbGet failed:', err);
      return null;
    }
  }

  async function idbSet(key, value) {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        const req = tx.objectStore(DB_STORE).put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      log('cache saved:', value && value.count, 'repos,', value && value.bodyText ? value.bodyText.length : 0, 'bytes');
    } catch (err) {
      warn('idbSet failed:', err);
    }
  }

  async function idbDelete(key) {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        const req = tx.objectStore(DB_STORE).delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch {
      // ignore
    }
  }

  function isReposRequest(urlInput, method) {
    if ((method || 'GET').toUpperCase() !== 'GET') return false;
    try {
      const u = new URL(String(urlInput), location.origin);
      if (u.origin !== location.origin) return false;
      if (u.pathname.replace(/\/+$/, '') !== REPOS_PATH) return false;
      if (u.searchParams.has(BYPASS_PARAM)) return false;
      return true;
    } catch {
      return false;
    }
  }

  function countJsonRepos(bodyText) {
    try {
      const data = JSON.parse(bodyText);
      if (Array.isArray(data)) return data.length;
      if (data && typeof data === 'object') {
        if (Array.isArray(data.repos)) return data.repos.length;
        if (Array.isArray(data.repositories)) return data.repositories.length;
        if (Array.isArray(data.githubRepos)) return data.githubRepos.length;
        const arrays = Object.values(data).filter(Array.isArray);
        if (arrays.length > 0) return Math.max(...arrays.map(a => a.length));
      }
      return -1;
    } catch {
      return -1;
    }
  }

  function isCacheFresh(entry) {
    return entry && typeof entry.bodyText === 'string' && entry.bodyText.length > 2
      && typeof entry.ts === 'number' && (Date.now() - entry.ts) < DEFAULT_TTL_MS;
  }

  // Intercept window.fetch
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async function patchedFetch(input, init) {
    const urlStr = typeof input === 'string'
      ? input
      : (input && typeof input === 'object' && 'url' in input ? input.url : String(input));
    const method = (init && init.method) || (input && input.method) || 'GET';
    if (!isReposRequest(urlStr, method)) {
      return nativeFetch(input, init);
    }

    const prefs = loadPrefs();
    if (prefs.cacheEnabled) {
      const entry = await idbGet(DB_KEY);
      if (isCacheFresh(entry)) {
        cacheMeta = { source: 'cache', cachedAt: entry.ts, count: entry.count || 0 };
        liveLoad = { mode: 'cache', transport: 'fetch', startedAt: Date.now(), count: entry.count || 0 };
        log('cache HIT via fetch:', entry.count, 'repos');
        return new Response(entry.bodyText, {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      }
    }

    liveLoad = { mode: 'network', transport: 'fetch', startedAt: Date.now(), count: 0 };
    log('cache MISS via fetch — requesting live', urlStr);
    const resp = await nativeFetch(input, init);
    if (resp.ok) {
      try {
        const cloned = resp.clone();
        const bodyText = await cloned.text();
        const ts = Date.now();
        const count = countJsonRepos(bodyText);
        if (count >= 0) {
          cacheMeta = { source: 'network', cachedAt: ts, count };
          liveLoad.count = count;
          if (prefs.cacheEnabled && bodyText.length > 2) {
            idbSet(DB_KEY, { ts, count, bodyText });
          }
        } else {
          warn('live fetch response was not recognized JSON:', bodyText.slice(0, 120));
        }
      } catch (err) {
        warn('failed to clone/cache fetch response:', err);
      }
    }
    return resp;
  };

  // Intercept XMLHttpRequest (in case Overleaf uses XHR)
  const NativeXHR = window.XMLHttpRequest;
  const origOpen = NativeXHR.prototype.open;
  const origSend = NativeXHR.prototype.send;

  NativeXHR.prototype.open = function patchedOpen(method, url, ...rest) {
    this.__olGhIntercept = isReposRequest(url, method);
    return origOpen.call(this, method, url, ...rest);
  };

  NativeXHR.prototype.send = function patchedSend(body) {
    if (!this.__olGhIntercept) {
      return origSend.call(this, body);
    }

    const xhr = this;
    const prefs = loadPrefs();

    const sendRealAndCache = () => {
      liveLoad = { mode: 'network', transport: 'xhr', startedAt: Date.now(), count: 0 };
      log('cache MISS via XHR — requesting live');
      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const bodyText = xhr.responseType === 'json'
              ? JSON.stringify(xhr.response)
              : String(xhr.responseText || '');
            const ts = Date.now();
            const count = countJsonRepos(bodyText);
            if (count >= 0) {
              cacheMeta = { source: 'network', cachedAt: ts, count };
              liveLoad.count = count;
              if (loadPrefs().cacheEnabled && bodyText.length > 2) {
                idbSet(DB_KEY, { ts, count, bodyText });
              }
            }
          } catch (err) {
            warn('failed to cache XHR response:', err);
          }
        }
      }, { once: true });
      return origSend.call(xhr, body);
    };

    if (!prefs.cacheEnabled) {
      return sendRealAndCache();
    }

    idbGet(DB_KEY).then((entry) => {
      if (!isCacheFresh(entry)) {
        sendRealAndCache();
        return;
      }

      cacheMeta = { source: 'cache', cachedAt: entry.ts, count: entry.count || 0 };
      liveLoad = { mode: 'cache', transport: 'xhr', startedAt: Date.now(), count: entry.count || 0 };
      log('cache HIT via XHR:', entry.count, 'repos');
      const parsed = xhr.responseType === 'json' ? JSON.parse(entry.bodyText) : entry.bodyText;

      const define = (prop, val) => {
        try {
          Object.defineProperty(xhr, prop, { value: val, configurable: true });
        } catch {
          // ignore
        }
      };

      const fire = (type) => {
        try {
          // dispatchEvent already invokes xhr['on' + type] on EventTarget
          xhr.dispatchEvent(new Event(type));
        } catch (err) {
          warn('XHR event dispatch failed:', type, err);
        }
      };

      xhr.getResponseHeader = (name) => {
        return /^content-type$/i.test(name) ? 'application/json; charset=utf-8' : null;
      };
      xhr.getAllResponseHeaders = () => 'content-type: application/json; charset=utf-8\r\n';

      setTimeout(() => {
        define('readyState', 2);
        define('status', 200);
        define('statusText', 'OK');
        fire('readystatechange');

        define('readyState', 3);
        fire('readystatechange');

        define('readyState', 4);
        define('responseText', xhr.responseType === 'json' ? '' : entry.bodyText);
        define('response', parsed);
        fire('readystatechange');
        fire('load');
        fire('loadend');
      }, 0);
    }).catch(() => sendRealAndCache());
  };

  // ---------------- Utilities ----------------
  function formatAge(ts, dict) {
    if (!ts) return dict.ageNone;
    const sec = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (sec < 60) return dict.ageSec(sec);
    const min = Math.round(sec / 60);
    if (min < 60) return dict.ageMin(min);
    const hr = Math.round(min / 60);
    return dict.ageHr(hr);
  }

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function appendHighlighted(parent, text, terms) {
    if (!terms.length || !text) {
      parent.textContent = text;
      return;
    }
    const pattern = new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'ig');
    const parts = text.split(pattern);
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;
      if (i % 2 === 1) {
        const mark = document.createElement('mark');
        mark.className = 'ol-gh-mark';
        mark.textContent = part;
        parent.appendChild(mark);
      } else {
        parent.appendChild(document.createTextNode(part));
      }
    }
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${ROOT_ID} {
        margin-bottom: 12px;
      }
      .ol-gh-toolbar {
        position: sticky;
        top: 0;
        z-index: 15;
        padding: 12px 12px 10px;
        border: 1px solid var(--bs-border-color, rgba(128,128,128,.35));
        border-radius: 8px;
        margin-bottom: 10px;
        box-shadow: 0 2px 10px rgba(0,0,0,.18);
      }
      .ol-gh-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
      }
      .ol-gh-row + .ol-gh-row {
        margin-top: 8px;
      }
      .ol-gh-search {
        flex: 1 1 240px;
        min-width: 180px;
      }
      .ol-gh-select {
        flex: 0 1 220px;
        max-width: 240px;
      }
      .ol-gh-sort {
        flex: 0 1 170px;
        max-width: 190px;
      }
      .ol-gh-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
        flex: 1 1 auto;
      }
      .ol-gh-chip {
        font-size: 12px;
        line-height: 1.2;
        padding: 4px 8px;
        border-radius: 999px;
        border: 1px solid var(--bs-border-color, rgba(128,128,128,.4));
        background: transparent;
        color: inherit;
        cursor: pointer;
        user-select: none;
      }
      .ol-gh-chip:hover {
        border-color: var(--bs-primary, #138a07);
      }
      .ol-gh-chip.active {
        background: var(--bs-primary, #138a07);
        border-color: var(--bs-primary, #138a07);
        color: #fff;
      }
      .ol-gh-chip.hidden-org {
        opacity: .8;
        border-style: dashed;
      }
      .ol-gh-meta {
        font-size: 12px;
        opacity: .85;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
        justify-content: space-between;
      }
      .ol-gh-meta-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        align-items: center;
      }
      .ol-gh-table td {
        vertical-align: middle;
      }
      .ol-gh-row-active > td {
        box-shadow: inset 0 2px 0 var(--bs-primary, #138a07), inset 0 -2px 0 var(--bs-primary, #138a07);
      }
      .ol-gh-row-active > td:first-child {
        box-shadow: inset 2px 2px 0 var(--bs-primary, #138a07), inset 0 -2px 0 var(--bs-primary, #138a07);
      }
      .ol-gh-row-active > td:last-child {
        box-shadow: inset -2px 2px 0 var(--bs-primary, #138a07), inset 0 -2px 0 var(--bs-primary, #138a07);
      }
      .ol-gh-owner-badge {
        display: inline-block;
        font-size: 11px;
        padding: 1px 6px;
        margin-left: 6px;
        border-radius: 4px;
        border: 1px solid var(--bs-border-color, rgba(128,128,128,.35));
        opacity: .8;
        cursor: pointer;
        vertical-align: middle;
      }
      .ol-gh-owner-badge:hover {
        opacity: 1;
        border-color: var(--bs-primary, #138a07);
      }
      .ol-gh-pin-btn {
        border: none;
        background: transparent;
        color: inherit;
        opacity: .45;
        cursor: pointer;
        padding: 0 6px 0 0;
        font-size: 15px;
        line-height: 1;
      }
      .ol-gh-pin-btn:hover,
      .ol-gh-pin-btn.pinned {
        opacity: 1;
        color: #f0b429;
      }
      .ol-gh-mark {
        background: rgba(240, 180, 41, .35);
        color: inherit;
        padding: 0 1px;
        border-radius: 2px;
      }
      .ol-gh-empty {
        padding: 28px 16px;
        text-align: center;
        opacity: .8;
      }
      .ol-gh-footer-bar {
        display: flex;
        gap: 8px;
        justify-content: center;
        align-items: center;
        padding: 12px 0 4px;
      }
    `;
    document.head.appendChild(style);
  }

  // ---------------- Modal Parsing & Enhancement ----------------
  function findGitHubModal() {
    const specific = document.querySelector('.import-project-from-github-modal');
    if (specific) return specific;
    const dialogs = document.querySelectorAll('[role="dialog"]');
    for (const d of dialogs) {
      const title = d.querySelector('.modal-title, h1, h2, h3');
      if (title && /import from github/i.test(title.textContent || '')) {
        return d;
      }
    }
    return null;
  }

  function extractTableAndItems(modal) {
    const body = modal.querySelector('.modal-body');
    if (!body) return null;

    // Locate the original Overleaf repo table (exclude our own proxy table)
    const tables = [...body.querySelectorAll('table')].filter(t => !t.closest(`#${ROOT_ID}`));
    const origTable = tables.find(t => {
      const btn = t.querySelector('tbody button');
      return btn && /import to overleaf/i.test(btn.textContent || '');
    });
    if (!origTable) return null;

    const trs = [...origTable.querySelectorAll('tbody > tr')];
    if (trs.length === 0) return null;

    const items = [];
    for (let i = 0; i < trs.length; i++) {
      const tr = trs[i];
      const origBtn = tr.querySelector('button');
      if (!origBtn) continue;

      const ghLink = tr.querySelector('a[href*="github.com/"]');
      const href = ghLink ? (ghLink.getAttribute('href') || '') : '';
      let fullName = ghLink ? (ghLink.textContent || '').trim() : '';

      if (!fullName.includes('/') && href) {
        const m = href.match(/github\.com\/([^/?#]+\/[^/?#]+)/i);
        if (m) fullName = m[1];
      }
      if (!fullName.includes('/')) {
        const m = (tr.textContent || '').match(/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/);
        if (m) fullName = m[1];
      }

      const owner = fullName.includes('/') ? fullName.split('/')[0] : '(unknown)';
      const name = fullName.includes('/') ? fullName.split('/').slice(1).join('/') : fullName;

      items.push({
        idx: i,
        origBtn,
        href: href || (fullName.includes('/') ? `https://github.com/${fullName}` : ''),
        fullName,
        owner,
        name,
        ownerLower: owner.toLowerCase(),
        nameLower: name.toLowerCase(),
        fullLower: `${fullName} ${name}`.toLowerCase(),
      });
    }

    return { body, origTable, items };
  }

  function enhanceModal(modal) {
    const parsed = extractTableAndItems(modal);
    if (!parsed) {
      updateLoadingHint(modal);
      return;
    }

    clearLoadingHint(modal);
    const { body, origTable, items } = parsed;
    if (modal.dataset.olGhBound === '1' && Number(modal.dataset.olGhCount) === items.length) {
      return;
    }

    // Re-build cleanly if row count changed
    const existingRoot = body.querySelector(`#${ROOT_ID}`);
    if (existingRoot) existingRoot.remove();

    injectStyles();
    modal.dataset.olGhBound = '1';
    modal.dataset.olGhCount = String(items.length);

    const prefs = loadPrefs();
    const hiddenSet = new Set(prefs.hiddenOwners);
    const pinnedSet = new Set(prefs.pinnedRepos);

    // Owner stats sorted by count desc
    const ownerCounts = new Map();
    for (const item of items) {
      ownerCounts.set(item.owner, (ownerCounts.get(item.owner) || 0) + 1);
    }
    const ownersByCount = [...ownerCounts.entries()].sort((a, b) => b[1] - a[1]);

    // State
    let lang = prefs.lang;
    let activeOwner = prefs.lastOwner === '__ALL__' || ownerCounts.has(prefs.lastOwner)
      ? prefs.lastOwner
      : '__ALL__';
    let sortMode = prefs.sortMode;
    let onlyPinned = false;
    let showHidden = false;
    let renderLimit = PAGE_SIZE;
    let activeRowIdx = -1;
    let currentFiltered = [];
    let currentTerms = [];
    let refreshing = false;
    let refreshTimer = 0;
    let cacheStatusMsg = null; // () => string | null

    const t = () => I18N[lang] || I18N.zh;

    // Hide original Overleaf 7000+ row table (never remove/mutate React-owned nodes!)
    origTable.style.display = 'none';

    const root = document.createElement('div');
    root.id = ROOT_ID;

    // Toolbar (matches modal theme automatically via computed bg)
    const toolbar = document.createElement('div');
    toolbar.className = 'ol-gh-toolbar';
    const modalContent = modal.querySelector('.modal-content') || modal;
    const computedBg = getComputedStyle(modalContent).backgroundColor;
    toolbar.style.backgroundColor =
      computedBg && computedBg !== 'rgba(0, 0, 0, 0)' && computedBg !== 'transparent'
        ? computedBg
        : 'var(--bs-modal-bg, var(--bs-body-bg, #22272e))';

    // Row 1: search + owner + sort + hide toggle
    const row1 = document.createElement('div');
    row1.className = 'ol-gh-row';

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'form-control form-control-sm ol-gh-search';
    searchInput.placeholder = t().searchPlaceholder;
    searchInput.autocomplete = 'off';

    const ownerSelect = document.createElement('select');
    ownerSelect.className = 'form-select form-select-sm ol-gh-select';

    const sortSelect = document.createElement('select');
    sortSelect.className = 'form-select form-select-sm ol-gh-sort';

    const hideOwnerBtn = document.createElement('button');
    hideOwnerBtn.type = 'button';
    hideOwnerBtn.className = 'btn btn-sm btn-secondary';

    row1.append(searchInput, ownerSelect, sortSelect, hideOwnerBtn);

    // Row 2: quick filter chips
    const row2 = document.createElement('div');
    row2.className = 'ol-gh-row';
    const chipsBox = document.createElement('div');
    chipsBox.className = 'ol-gh-chips';
    row2.append(chipsBox);

    // Row 3: status + cache controls + language toggle
    const row3 = document.createElement('div');
    row3.className = 'ol-gh-row ol-gh-meta';

    const statusSpan = document.createElement('span');
    const metaActions = document.createElement('div');
    metaActions.className = 'ol-gh-meta-actions';

    const cacheLabel = document.createElement('span');
    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'btn btn-sm btn-outline-secondary';

    const clearCacheBtn = document.createElement('button');
    clearCacheBtn.type = 'button';
    clearCacheBtn.className = 'btn btn-sm btn-outline-secondary';

    const langBtn = document.createElement('button');
    langBtn.type = 'button';
    langBtn.className = 'btn btn-sm btn-outline-secondary ol-gh-lang-btn';

    metaActions.append(cacheLabel, refreshBtn, clearCacheBtn, langBtn);
    row3.append(statusSpan, metaActions);

    toolbar.append(row1, row2, row3);

    // Lightweight proxy table
    const tableWrap = document.createElement('div');
    const proxyTable = document.createElement('table');
    proxyTable.className = 'table table-striped table-hover mb-0 ol-gh-table';
    const proxyBody = document.createElement('tbody');
    proxyTable.appendChild(proxyBody);

    const footerBar = document.createElement('div');
    footerBar.className = 'ol-gh-footer-bar';

    tableWrap.append(proxyTable, footerBar);
    root.append(toolbar, tableWrap);
    origTable.parentNode.insertBefore(root, origTable);

    // Helper: persist prefs
    function persist() {
      savePrefs({
        hiddenOwners: [...hiddenSet],
        pinnedRepos: [...pinnedSet],
        sortMode,
        lastOwner: activeOwner,
        cacheEnabled: true,
        lang,
      });
    }

    function rebuildSortSelect() {
      const prev = sortMode;
      sortSelect.innerHTML = '';
      t().sortOptions.forEach(([val, label]) => sortSelect.add(new Option(label, val)));
      sortSelect.value = prev;
    }

    function updateStaticLabels() {
      const dict = t();
      searchInput.placeholder = dict.searchPlaceholder;
      refreshBtn.textContent = dict.refreshCache;
      clearCacheBtn.textContent = dict.clearCache;
      langBtn.textContent = dict.langBtnLabel;
      langBtn.title = dict.langBtnTitle;
      rebuildSortSelect();
    }

    function updateCacheLabel(msgFn) {
      if (msgFn !== undefined) cacheStatusMsg = msgFn;
      const dict = t();
      if (cacheStatusMsg) {
        cacheLabel.textContent = cacheStatusMsg(dict);
        return;
      }
      if (!cacheMeta.cachedAt) {
        cacheLabel.textContent = dict.sourceLive;
      } else {
        const tag = cacheMeta.source === 'cache' ? dict.sourceCache : dict.sourceNetwork;
        cacheLabel.textContent = `${tag} · ${formatAge(cacheMeta.cachedAt, dict)}`;
      }
    }

    function rebuildOwnerSelect() {
      const dict = t();
      ownerSelect.innerHTML = '';
      ownerSelect.add(new Option(dict.allOwners(items.length), '__ALL__'));
      const visibleOwners = ownersByCount.filter(([o]) => !hiddenSet.has(o));
      const hiddenOwnersList = ownersByCount.filter(([o]) => hiddenSet.has(o));
      for (const [owner, count] of visibleOwners) {
        ownerSelect.add(new Option(`${owner} (${count})`, owner));
      }
      if (hiddenOwnersList.length > 0) {
        const group = document.createElement('optgroup');
        group.label = dict.hiddenOptgroup;
        for (const [owner, count] of hiddenOwnersList) {
          group.appendChild(new Option(`${owner} (${count}) ${dict.hiddenTag}`, owner));
        }
        ownerSelect.appendChild(group);
      }
      ownerSelect.value = ownerCounts.has(activeOwner) ? activeOwner : '__ALL__';
    }

    function rebuildChips() {
      const dict = t();
      chipsBox.innerHTML = '';

      const allChip = document.createElement('button');
      allChip.type = 'button';
      allChip.className = 'ol-gh-chip' + (!onlyPinned && activeOwner === '__ALL__' ? ' active' : '');
      allChip.textContent = dict.chipAll;
      allChip.addEventListener('click', () => {
        onlyPinned = false;
        activeOwner = '__ALL__';
        renderLimit = PAGE_SIZE;
        persist();
        rebuildOwnerSelect();
        applyAndRender();
      });
      chipsBox.appendChild(allChip);

      const pinnedChip = document.createElement('button');
      pinnedChip.type = 'button';
      pinnedChip.className = 'ol-gh-chip' + (onlyPinned ? ' active' : '');
      pinnedChip.textContent = dict.chipPinned(pinnedSet.size);
      pinnedChip.addEventListener('click', () => {
        onlyPinned = !onlyPinned;
        renderLimit = PAGE_SIZE;
        applyAndRender();
      });
      chipsBox.appendChild(pinnedChip);

      // Show up to 5 non-hidden small/active owners as one-click chips
      const quickOwners = ownersByCount
        .filter(([o]) => !hiddenSet.has(o))
        .sort((a, b) => a[1] - b[1])
        .slice(0, 5);
      for (const [owner, count] of quickOwners) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ol-gh-chip' + (!onlyPinned && activeOwner === owner ? ' active' : '');
        chip.textContent = `${owner} (${count})`;
        chip.title = dict.chipOnlyOwner(owner);
        chip.addEventListener('click', () => {
          onlyPinned = false;
          activeOwner = activeOwner === owner ? '__ALL__' : owner;
          renderLimit = PAGE_SIZE;
          persist();
          rebuildOwnerSelect();
          applyAndRender();
        });
        chipsBox.appendChild(chip);
      }

      if (hiddenSet.size > 0) {
        const toggleHiddenChip = document.createElement('button');
        toggleHiddenChip.type = 'button';
        toggleHiddenChip.className = 'ol-gh-chip' + (showHidden ? ' active' : ' hidden-org');
        toggleHiddenChip.textContent = showHidden
          ? dict.chipShowingHidden(hiddenSet.size)
          : dict.chipShowHidden(hiddenSet.size);
        toggleHiddenChip.addEventListener('click', () => {
          showHidden = !showHidden;
          renderLimit = PAGE_SIZE;
          applyAndRender();
        });
        chipsBox.appendChild(toggleHiddenChip);
      }
    }

    function computeFiltered() {
      const terms = searchInput.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      currentTerms = terms;

      let mutedByBlacklist = 0;
      const out = [];

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (onlyPinned && !pinnedSet.has(it.fullName)) continue;

        if (activeOwner !== '__ALL__' && it.owner !== activeOwner) {
          continue;
        }
        if (activeOwner === '__ALL__' && !onlyPinned && hiddenSet.has(it.owner) && !showHidden) {
          mutedByBlacklist++;
          continue;
        }
        if (terms.length > 0 && !terms.every(t => it.fullLower.includes(t))) {
          continue;
        }
        out.push(it);
      }

      if (sortMode !== 'default') {
        out.sort((a, b) => {
          if (sortMode === 'pinned_name') {
            const pa = pinnedSet.has(a.fullName) ? 0 : 1;
            const pb = pinnedSet.has(b.fullName) ? 0 : 1;
            if (pa !== pb) return pa - pb;
            return a.nameLower.localeCompare(b.nameLower) || a.ownerLower.localeCompare(b.ownerLower);
          }
          if (sortMode === 'owner_name') {
            return a.ownerLower.localeCompare(b.ownerLower) || a.nameLower.localeCompare(b.nameLower);
          }
          if (sortMode === 'name_asc') {
            return a.nameLower.localeCompare(b.nameLower);
          }
          if (sortMode === 'name_desc') {
            return b.nameLower.localeCompare(a.nameLower);
          }
          return a.idx - b.idx;
        });
      }

      return { filtered: out, mutedByBlacklist };
    }

    function syncActiveHighlight() {
      const trs = proxyBody.querySelectorAll('tr[data-pos]');
      trs.forEach(tr => {
        const isActive = Number(tr.dataset.pos) === activeRowIdx;
        tr.classList.toggle('ol-gh-row-active', isActive);
        if (isActive) tr.scrollIntoView({ block: 'nearest' });
      });
    }

    function renderRows(filtered, mutedByBlacklist) {
      currentFiltered = filtered;
      if (activeRowIdx >= filtered.length) activeRowIdx = -1;

      const sliceEnd = Math.min(filtered.length, renderLimit);
      const frag = document.createDocumentFragment();

      if (filtered.length === 0) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 2;
        td.className = 'ol-gh-empty';
        td.textContent = mutedByBlacklist > 0
          ? t().emptyMuted(mutedByBlacklist)
          : t().empty;
        tr.appendChild(td);
        frag.appendChild(tr);
      } else {
        for (let pos = 0; pos < sliceEnd; pos++) {
          const item = filtered[pos];
          const isPinned = pinnedSet.has(item.fullName);

          const tr = document.createElement('tr');
          tr.dataset.pos = String(pos);
          if (pos === activeRowIdx) tr.className = 'ol-gh-row-active';

          const tdInfo = document.createElement('td');

          const pinBtn = document.createElement('button');
          pinBtn.type = 'button';
          pinBtn.className = 'ol-gh-pin-btn' + (isPinned ? ' pinned' : '');
          pinBtn.textContent = isPinned ? '★' : '☆';
          pinBtn.title = isPinned ? t().unpinTitle : t().pinTitle;
          pinBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (pinnedSet.has(item.fullName)) pinnedSet.delete(item.fullName);
            else pinnedSet.add(item.fullName);
            persist();
            rebuildChips();
            applyAndRender();
          });

          const titleWrap = document.createElement('span');
          appendHighlighted(titleWrap, item.name, currentTerms);

          const ownerBadge = document.createElement('span');
          ownerBadge.className = 'ol-gh-owner-badge';
          ownerBadge.textContent = item.owner;
          ownerBadge.title = t().ownerBadgeTitle(item.owner);
          ownerBadge.addEventListener('click', (e) => {
            e.stopPropagation();
            onlyPinned = false;
            activeOwner = item.owner;
            renderLimit = PAGE_SIZE;
            persist();
            rebuildOwnerSelect();
            applyAndRender();
          });

          const subDiv = document.createElement('div');
          subDiv.className = 'small';
          const link = document.createElement('a');
          link.href = item.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          appendHighlighted(link, item.fullName, currentTerms);
          subDiv.appendChild(link);

          tdInfo.append(pinBtn, titleWrap, ownerBadge, subDiv);

          const tdAct = document.createElement('td');
          tdAct.className = 'text-end';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'd-inline-grid btn btn-primary';
          const span = document.createElement('span');
          span.className = 'button-content';
          const isOrigLoading = item.origBtn.getAttribute('data-ol-loading') === 'true' || item.origBtn.disabled;
          span.textContent = isOrigLoading ? 'Importing…' : 'Import to Overleaf';
          btn.disabled = isOrigLoading;
          btn.appendChild(span);

          btn.addEventListener('click', () => {
            // Forward straight to Overleaf's real React button
            btn.disabled = true;
            span.textContent = 'Importing…';
            item.origBtn.click();

            // Mirror loading/disabled status back if import fails or finishes without navigation
            const mo = new MutationObserver(() => {
              const loading = item.origBtn.getAttribute('data-ol-loading') === 'true' || item.origBtn.disabled;
              btn.disabled = loading;
              span.textContent = loading ? 'Importing…' : 'Import to Overleaf';
              if (!loading) mo.disconnect();
            });
            mo.observe(item.origBtn, { attributes: true, attributeFilter: ['disabled', 'data-ol-loading'] });
            setTimeout(() => {
              if (!document.body.contains(btn)) mo.disconnect();
            }, 60000);
          });

          tdAct.appendChild(btn);
          tr.append(tdInfo, tdAct);
          frag.appendChild(tr);
        }
      }

      proxyBody.innerHTML = '';
      proxyBody.appendChild(frag);

      // Footer pagination bar
      const dict = t();
      footerBar.innerHTML = '';
      if (sliceEnd < filtered.length) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'btn btn-sm btn-secondary';
        const remain = filtered.length - sliceEnd;
        moreBtn.textContent = dict.showMore(remain);
        moreBtn.addEventListener('click', () => {
          renderLimit += PAGE_SIZE;
          applyAndRender();
        });
        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'btn btn-sm btn-outline-secondary';
        allBtn.textContent = dict.showAll(filtered.length);
        allBtn.addEventListener('click', () => {
          renderLimit = filtered.length;
          applyAndRender();
        });
        footerBar.append(moreBtn, allBtn);
      }

      // Status & hide button label
      statusSpan.textContent = dict.status(filtered.length, items.length, mutedByBlacklist, sliceEnd);

      hideOwnerBtn.disabled = activeOwner === '__ALL__';
      hideOwnerBtn.textContent = activeOwner === '__ALL__'
        ? dict.hidePickOwner
        : (hiddenSet.has(activeOwner) ? dict.unhideOrg : dict.hideOrg);
    }

    let rafId = 0;
    function applyAndRender() {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const { filtered, mutedByBlacklist } = computeFiltered();
        rebuildChips();
        renderRows(filtered, mutedByBlacklist);
      });
    }

    // Event bindings
    searchInput.addEventListener('input', () => {
      renderLimit = PAGE_SIZE;
      activeRowIdx = -1;
      applyAndRender();
    });

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const maxIdx = Math.min(currentFiltered.length, renderLimit) - 1;
        if (maxIdx >= 0) {
          activeRowIdx = activeRowIdx < maxIdx ? activeRowIdx + 1 : 0;
          syncActiveHighlight();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const maxIdx = Math.min(currentFiltered.length, renderLimit) - 1;
        if (maxIdx >= 0) {
          activeRowIdx = activeRowIdx > 0 ? activeRowIdx - 1 : maxIdx;
          syncActiveHighlight();
        }
      } else if (e.key === 'Enter' && activeRowIdx >= 0) {
        e.preventDefault();
        const activeTr = proxyBody.querySelector(`tr[data-pos="${activeRowIdx}"]`);
        const importBtn = activeTr && activeTr.querySelector('td.text-end button');
        if (importBtn && !importBtn.disabled) importBtn.click();
      } else if (e.key === 'Escape' && searchInput.value) {
        e.stopPropagation();
        searchInput.value = '';
        activeRowIdx = -1;
        applyAndRender();
      }
    });

    ownerSelect.addEventListener('change', () => {
      onlyPinned = false;
      activeOwner = ownerSelect.value;
      renderLimit = PAGE_SIZE;
      activeRowIdx = -1;
      persist();
      applyAndRender();
    });

    sortSelect.addEventListener('change', () => {
      sortMode = sortSelect.value;
      persist();
      applyAndRender();
    });

    hideOwnerBtn.addEventListener('click', () => {
      if (activeOwner === '__ALL__') return;
      if (hiddenSet.has(activeOwner)) hiddenSet.delete(activeOwner);
      else hiddenSet.add(activeOwner);
      persist();
      rebuildOwnerSelect();
      applyAndRender();
    });

    refreshBtn.addEventListener('click', async () => {
      if (refreshing) return;
      refreshing = true;
      refreshBtn.disabled = true;
      const startTs = Date.now();
      updateCacheLabel((d) => d.refreshing(0));
      refreshTimer = setInterval(() => {
        const sec = Math.floor((Date.now() - startTs) / 1000);
        updateCacheLabel((d) => d.refreshing(sec));
      }, 1000);

      try {
        const resp = await nativeFetch(REPOS_PATH, {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const bodyText = await resp.text();
        const ts = Date.now();
        const count = countJsonRepos(bodyText);
        if (count >= 0 && bodyText.length > 2) {
          await idbSet(DB_KEY, { ts, count, bodyText });
          cacheMeta = { source: 'network', cachedAt: ts, count };
          updateCacheLabel(count > 0 ? (d) => d.refreshedCount(count) : (d) => d.refreshedOk);
        } else {
          updateCacheLabel((d) => d.refreshInvalid);
        }
      } catch (err) {
        const msg = err && err.message ? err.message : 'network error';
        updateCacheLabel((d) => d.refreshFail(msg));
      } finally {
        clearInterval(refreshTimer);
        refreshing = false;
        refreshBtn.disabled = false;
      }
    });

    clearCacheBtn.addEventListener('click', async () => {
      await idbDelete(DB_KEY);
      cacheMeta = { source: 'none', cachedAt: 0, count: 0 };
      updateCacheLabel((d) => d.cacheCleared);
    });

    langBtn.addEventListener('click', () => {
      lang = lang === 'zh' ? 'en' : 'zh';
      persist();
      updateStaticLabels();
      rebuildOwnerSelect();
      updateCacheLabel();
      applyAndRender();
    });

    // Global "/" shortcut inside modal to jump to search
    if (!modal.dataset.olGhKeyBound) {
      modal.dataset.olGhKeyBound = '1';
      modal.addEventListener('keydown', (e) => {
        if (e.key === '/' && document.activeElement !== searchInput && e.target.tagName !== 'INPUT') {
          e.preventDefault();
          searchInput.focus();
          searchInput.select();
        }
      });
    }

    // Apply URL query preset if present (?ol_gh_q=...)
    const presetQ = new URLSearchParams(location.search).get('ol_gh_q');
    if (presetQ) searchInput.value = presetQ;

    // Initial render
    updateStaticLabels();
    rebuildOwnerSelect();
    updateCacheLabel(null);
    applyAndRender();
    setTimeout(() => {
      if (document.body.contains(searchInput)) searchInput.focus();
    }, 60);
  }

  // ---------------- Loading State Diagnostic Banner ----------------
  let loadingHintTimer = 0;

  function formatLoadingHintText() {
    const isEn = loadPrefs().lang === 'en';
    const sec = liveLoad.startedAt ? Math.max(0, Math.floor((Date.now() - liveLoad.startedAt) / 1000)) : 0;
    if (liveLoad.mode === 'cache') {
      return isEn
        ? `[GH Enhancer] Cache hit (${liveLoad.count} repos via ${liveLoad.transport}), rendering…`
        : `[GH Enhancer] 命中本地缓存（${liveLoad.count} 个仓库，${liveLoad.transport}），正在渲染…`;
    }
    if (liveLoad.mode === 'network') {
      return isEn
        ? `[GH Enhancer] No cache yet — fetching live (${liveLoad.transport}) · ${sec}s elapsed (cached for 24h after done)`
        : `[GH Enhancer] 暂无缓存，正在实时拉取（${liveLoad.transport}）· 已等待 ${sec}s（完成后 24h 内秒开）`;
    }
    return isEn
      ? '[GH Enhancer] Script active, no /user/github-sync/repos request captured yet (check F12 → Network / Console).'
      : '[GH Enhancer] 脚本已注入，暂未捕获到 /user/github-sync/repos（可按 F12 看 Network / Console）。';
  }

  function updateLoadingHint(modal) {
    const body = modal.querySelector('.modal-body');
    if (!body || body.querySelector(`#${ROOT_ID}`)) return;
    let hint = body.querySelector(`#${LOADING_HINT_ID}`);
    if (!hint) {
      hint = document.createElement('div');
      hint.id = LOADING_HINT_ID;
      hint.style.cssText = 'margin-top:8px;font-size:12px;opacity:.78;';
      body.appendChild(hint);
    }
    hint.textContent = formatLoadingHintText();
    if (!loadingHintTimer) {
      loadingHintTimer = setInterval(() => {
        const activeModal = findGitHubModal();
        const el = activeModal && activeModal.querySelector(`#${LOADING_HINT_ID}`);
        if (!el || activeModal.querySelector(`#${ROOT_ID}`)) {
          clearInterval(loadingHintTimer);
          loadingHintTimer = 0;
          return;
        }
        el.textContent = formatLoadingHintText();
      }, 1000);
    }
  }

  function clearLoadingHint(modal) {
    const hint = modal.querySelector(`#${LOADING_HINT_ID}`);
    if (hint) hint.remove();
    if (loadingHintTimer) {
      clearInterval(loadingHintTimer);
      loadingHintTimer = 0;
    }
  }

  // ---------------- Observer ----------------
  let scanTimer = 0;
  function scan() {
    const modal = findGitHubModal();
    if (modal) enhanceModal(modal);
  }

  function startObserver() {
    new MutationObserver(() => {
      if (scanTimer) return;
      scanTimer = setTimeout(() => {
        scanTimer = 0;
        scan();
      }, 150);
    }).observe(document.documentElement, { childList: true, subtree: true });
    scan();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  } else {
    startObserver();
  }
})();
