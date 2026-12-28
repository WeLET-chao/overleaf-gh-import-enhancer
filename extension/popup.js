(() => {
  'use strict';

  const LANG_KEY = 'ol_gh_ext_lang';
  const I18N = {
    zh: {
      desc: '已在 overleaf.com 自动生效：缓存列表、多词搜索、Owner 筛选、黑名单与置顶。',
      placeholder: '输入仓库名或关键词…',
      go: '打开并搜索',
      openOl: '打开 Overleaf 项目页',
      langBtn: 'EN',
    },
    en: {
      desc: 'Active on overleaf.com: IndexedDB cache, search, owner filter, blacklist & pinning.',
      placeholder: 'Search repo & open Overleaf…',
      go: 'Open',
      openOl: 'Open Overleaf Projects',
      langBtn: '中',
    },
  };

  let lang = localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'zh';
  const descEl = document.getElementById('desc');
  const inputEl = document.getElementById('q');
  const goBtn = document.getElementById('go-btn');
  const openOlEl = document.getElementById('open-ol');
  const langBtn = document.getElementById('lang-btn');
  const formEl = document.getElementById('search-form');

  function render() {
    const t = I18N[lang];
    descEl.textContent = t.desc;
    inputEl.placeholder = t.placeholder;
    goBtn.textContent = t.go;
    openOlEl.textContent = t.openOl;
    langBtn.textContent = t.langBtn;
  }

  langBtn.addEventListener('click', () => {
    lang = lang === 'zh' ? 'en' : 'zh';
    localStorage.setItem(LANG_KEY, lang);
    render();
  });

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = inputEl.value.trim();
    const url = q
      ? `https://www.overleaf.com/project?ol_gh_q=${encodeURIComponent(q)}`
      : 'https://www.overleaf.com/project';
    chrome.tabs.create({ url });
    window.close();
  });

  render();
  inputEl.focus();
})();
