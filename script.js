/* ================================================
   ROBLOXTECHWIKI — script.js
   Auth + Article creation + Search + UI
   ================================================ */

// Apply saved theme before paint
(function () {
  const saved = localStorage.getItem('rtw-theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
})();

/* ================================================
   UTILITIES
   ================================================ */
function escHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function escRx(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function genId()  { return 'ua-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function simpleHash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
  return (h >>> 0).toString(36);
}

/* ================================================
   AUTH
   ================================================ */
function getUsers()   { return JSON.parse(localStorage.getItem('rtw_users')  || '[]'); }
function saveUsers(u) { localStorage.setItem('rtw_users', JSON.stringify(u)); }
function getSession() { return JSON.parse(localStorage.getItem('rtw_session') || 'null'); }
function isLoggedIn() { return !!getSession(); }

function register(username, email, password) {
  const users = getUsers();
  if (users.find(u => u.username.toLowerCase() === username.toLowerCase()))
    return { ok: false, msg: 'Username already taken.' };
  if (users.find(u => u.email.toLowerCase() === email.toLowerCase()))
    return { ok: false, msg: 'An account with that email already exists.' };
  if (username.length < 3)  return { ok: false, msg: 'Username must be at least 3 characters.' };
  if (password.length < 6)  return { ok: false, msg: 'Password must be at least 6 characters.' };
  const user = {
    id: genId(), username, email,
    passwordHash: simpleHash(password),
    created: new Date().toISOString().slice(0, 10),
    articlesCount: 0,
  };
  users.push(user);
  saveUsers(users);
  return { ok: true, user };
}

function login(username, password) {
  const users = getUsers();
  const user  = users.find(u => u.username.toLowerCase() === username.toLowerCase());
  if (!user) return { ok: false, msg: 'Username not found.' };
  if (user.passwordHash !== simpleHash(password)) return { ok: false, msg: 'Incorrect password.' };
  const session = { userId: user.id, username: user.username, loginTime: Date.now() };
  localStorage.setItem('rtw_session', JSON.stringify(session));
  return { ok: true, session };
}

function logout() {
  localStorage.removeItem('rtw_session');
}

/* ================================================
   ARTICLES (user-created, stored in localStorage)
   ================================================ */
function getArticles() {
  return JSON.parse(localStorage.getItem('rtw_articles') || '[]');
}
function saveArticles(arr) { localStorage.setItem('rtw_articles', JSON.stringify(arr)); }

function saveArticle(article) {
  const articles = getArticles();
  const existing = articles.findIndex(a => a.id === article.id);
  if (existing >= 0) articles[existing] = { ...articles[existing], ...article, updated: new Date().toISOString().slice(0, 10) };
  else articles.unshift(article);
  saveArticles(articles);
  return article;
}

function getArticleById(id) {
  return getArticles().find(a => a.id === id) || null;
}

function deleteArticle(id) {
  saveArticles(getArticles().filter(a => a.id !== id));
}

function incrementViews(id) {
  const articles = getArticles();
  const a = articles.find(x => x.id === id);
  if (a) { a.views = (a.views || 0) + 1; saveArticles(articles); }
}

/* ---- Remove legacy sample article if present ---- */
function seedSampleArticles() {
  deleteArticle('ua-sample-001');
  localStorage.removeItem('rtw_seeded');
}

/* ================================================
   SIMPLE MARKDOWN RENDERER
   ================================================ */
function renderMarkdown(text) {
  if (!text) return '';
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let html = '';
  let inList = false;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    // Headings
    if (/^### /.test(line)) {
      if (inList) { html += '</ul>'; inList = false; }
      const id = line.slice(4).trim().toLowerCase().replace(/[^\w\s]/g, '').replace(/\s+/g, '-');
      html += `<h3 id="${id}">${inlineFormat(line.slice(4).trim())}</h3>`;
      continue;
    }
    if (/^## /.test(line)) {
      if (inList) { html += '</ul>'; inList = false; }
      const id = line.slice(3).trim().toLowerCase().replace(/[^\w\s]/g, '').replace(/\s+/g, '-');
      html += `<h2 id="${id}">${inlineFormat(line.slice(3).trim())}</h2>`;
      continue;
    }
    if (/^# /.test(line)) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<h2 id="${line.slice(2).trim().toLowerCase().replace(/\s+/g,'-')}">${inlineFormat(line.slice(2).trim())}</h2>`;
      continue;
    }
    // Unordered list
    if (/^- /.test(line)) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${inlineFormat(line.slice(2).trim())}</li>`;
      continue;
    }
    // Ordered list
    if (/^\d+\. /.test(line)) {
      if (!inList) { html += '<ol>'; inList = 'ol'; }
      html += `<li>${inlineFormat(line.replace(/^\d+\. /, '').trim())}</li>`;
      continue;
    }
    // Horizontal rule
    if (/^---+$/.test(line.trim())) {
      if (inList) { html += inList === 'ol' ? '</ol>' : '</ul>'; inList = false; }
      html += '<hr class="divider">';
      continue;
    }
    // Empty line — close list or add paragraph spacing
    if (!line.trim()) {
      if (inList) { html += inList === 'ol' ? '</ol>' : '</ul>'; inList = false; }
      html += '';
      continue;
    }
    // Normal paragraph
    if (inList) { html += inList === 'ol' ? '</ol>' : '</ul>'; inList = false; }
    html += `<p>${inlineFormat(line)}</p>`;
  }
  if (inList) html += inList === 'ol' ? '</ol>' : '</ul>';
  return html;
}

function inlineFormat(text) {
  // Images (must come before links)
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" class="article-img">');
  // Code blocks (backtick)
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Italic
  text = text.replace(/_([^_]+)_/g, '<em>$1</em>');
  text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // Links
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" class="wiki-link">$1</a>');
  return text;
}

/* ================================================
   IMAGE COMPRESSION (client-side, for editor uploads)
   ================================================ */
function compressImage(file, maxWidth = 900, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = ev => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        let w = img.width, h = img.height;
        if (w > maxWidth) { h = Math.round(h * maxWidth / w); w = maxWidth; }
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

/* ================================================
   STATIC ARTICLE DATABASE (for search)
   ================================================ */
const STATIC_ARTICLES = [
  { title: 'RobloxTechWiki — Main Page', url: 'index.html', excerpt: 'Welcome to RobloxTechWiki, the public knowledge base and tutorial hub for Roblox and Roblox-related technology.', category: 'Wiki', date: '2025-05-01' },
  { title: 'Roblox Studio: Complete Overview', url: 'studio.html', excerpt: 'Roblox Studio is the official game-development environment for creating experiences on the Roblox platform. Learn to download, install and master it.', category: 'Studio', date: '2025-04-28' },
  { title: 'AI & Tech Tools for Roblox Developers', url: 'ai-tools.html', excerpt: 'Explore cutting-edge AI tools for Roblox developers — Lemonade AI for game creation, Pishi.ai for Scratch/block-based coding, and more.', category: 'AI Tools', date: '2025-04-30' },
  { title: 'Scripting Basics in Roblox Studio', url: 'article.html', excerpt: 'Learn Lua scripting fundamentals in Roblox Studio — variables, functions, events, RemoteEvents, and the Roblox API.', category: 'Scripting', date: '2025-04-20' },
  { title: 'Roblox Guides Hub', url: 'guides.html', excerpt: 'Browse guides for all skill levels — from setting up Studio to advanced game-loop patterns.', category: 'Guides', date: '2025-04-25' },
  { title: 'Getting Started with Roblox Development', url: 'guides.html', excerpt: "A beginner's complete guide to the Roblox platform, Studio setup, and your first place.", category: 'Beginner', date: '2025-04-10' },
  { title: 'Lemonade AI — Roblox AI Generator', url: 'ai-tools.html#lemonade', excerpt: 'Lemonade AI uses generative AI to help Roblox developers write scripts, build assets, and design game logic faster.', category: 'AI Tools', date: '2025-04-30' },
  { title: 'Pishi.ai — Scratch & Block-Code Assistant', url: 'ai-tools.html#pishi', excerpt: 'Pishi.ai is an AI coding assistant for Scratch and block-based programming, useful for Roblox educators and young developers.', category: 'AI Tools', date: '2025-04-29' },
  { title: 'Advanced Lua Scripting Techniques', url: 'guides.html', excerpt: 'Take your Roblox scripting to the next level — metatables, coroutines, bindable events, and performance tips.', category: 'Advanced', date: '2025-04-18' },
  { title: 'About RobloxTechWiki', url: 'about.html', excerpt: 'Our mission: free, high-quality knowledge resources for the global Roblox development community.', category: 'Wiki', date: '2025-01-01' },
];

function getAllArticles() {
  const user = getArticles().map(a => ({
    title:    a.title,
    url:      `user-article.html?id=${a.id}`,
    excerpt:  a.excerpt,
    category: a.category,
    date:     a.updated || a.created,
    isUser:   true,
    id:       a.id,
  }));
  return [...user, ...STATIC_ARTICLES];
}

/* ================================================
   SEARCH
   ================================================ */
function doSearch(q) {
  if (q.trim()) window.location.href = 'search.html?q=' + encodeURIComponent(q.trim());
}

function highlightTerms(text, terms) {
  let r = text;
  terms.forEach(t => { r = r.replace(new RegExp('(' + escRx(t) + ')', 'gi'), '<mark class="search-hl">$1</mark>'); });
  return r;
}

function initSearchPage() {
  const params    = new URLSearchParams(window.location.search);
  const query     = params.get('q') || '';
  const $input    = document.getElementById('search-input');
  const $btn      = document.getElementById('search-submit');
  const $results  = document.getElementById('search-results');
  const $count    = document.getElementById('result-count');
  const $qdisplay = document.getElementById('query-display');

  if ($input)    $input.value = query;
  if ($qdisplay) $qdisplay.textContent = query ? `"${query}"` : '';

  function run(q) {
    if (!$results) return;
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) {
      $results.innerHTML = '<div class="no-results"><p>Enter a search term to find articles.</p></div>';
      if ($count) $count.textContent = '';
      return;
    }
    const pool = getAllArticles();
    const hits = pool
      .filter(a => {
        const blob = (a.title + ' ' + a.excerpt + ' ' + a.category).toLowerCase();
        return terms.every(t => blob.includes(t));
      })
      .map(a => {
        const s = terms.reduce((n, t) =>
          n + (a.title.toLowerCase().includes(t) ? 3 : 0)
            + (a.excerpt.toLowerCase().includes(t) ? 1 : 0), 0);
        return { ...a, score: s };
      })
      .sort((a, b) => b.score - a.score);

    if ($count) $count.textContent = hits.length ? `${hits.length} result${hits.length !== 1 ? 's' : ''}` : '';

    if (!hits.length) {
      $results.innerHTML = `<div class="no-results">
        <p style="font-size:1.05rem;margin-bottom:.5rem">No results for <strong>${escHtml(q)}</strong></p>
        <p>Try different keywords or browse the <a href="guides.html">Guides</a> section.</p>
      </div>`;
      return;
    }
    $results.innerHTML = hits.map(a => `
      <li class="result-item">
        <div class="result-title">
          <a href="${a.url}">${highlightTerms(escHtml(a.title), terms)}</a>
          ${a.isUser ? '<span class="community-badge">Community</span>' : ''}
        </div>
        <div class="result-excerpt">${highlightTerms(escHtml(a.excerpt), terms)}</div>
        <div class="result-meta"><span>📁 ${a.category}</span><span>📅 ${a.date}</span></div>
      </li>`).join('');
  }

  function updateAndRun(q, pushHistory) {
    const url = new URL(window.location);
    url.searchParams.set('q', q);
    if (pushHistory) window.history.pushState({}, '', url);
    else             window.history.replaceState({}, '', url);
    if ($qdisplay) $qdisplay.textContent = q ? `"${q}"` : '';
    run(q);
  }

  run(query);

  // Live results as you type
  if ($input) $input.addEventListener('input', () => updateAndRun($input.value, false));

  // Button / Enter still work
  if ($btn)   $btn.addEventListener('click',   () => updateAndRun($input ? $input.value : '', true));
  if ($input) $input.addEventListener('keypress', e => { if (e.key === 'Enter') updateAndRun($input.value, true); });
}

/* ================================================
   AUTO TOC
   ================================================ */
function buildTOC() {
  const body  = document.querySelector('.content-body');
  const list  = document.getElementById('toc-list');
  if (!body || !list || list.children.length > 0) return;
  const headings = body.querySelectorAll('h2, h3');
  if (headings.length < 2) { const p = document.getElementById('toc-panel'); if (p) p.style.display = 'none'; return; }
  let h2 = 0, h3 = 0;
  list.innerHTML = Array.from(headings).map(h => {
    if (!h.id) h.id = h.textContent.trim().toLowerCase().replace(/[^\w\s-]/g,'').replace(/\s+/g,'-');
    let num;
    if (h.tagName === 'H2') { h2++; h3 = 0; num = `${h2}`; }
    else { h3++; num = `${h2}.${h3}`; }
    return `<li><a href="#${h.id}" class="${h.tagName === 'H3' ? 'toc-h3' : ''}">
      <span style="color:var(--text2);font-size:10.5px;margin-right:4px">${num}</span>${escHtml(h.textContent)}
    </a></li>`;
  }).join('');
}

/* ================================================
   NAV: USER STATE
   ================================================ */
function updateNavUser() {
  const session   = getSession();
  const loginLink = document.querySelector('.nav-login');
  if (!loginLink) return;

  if (session) {
    const wrapper = document.createElement('div');
    wrapper.className = 'nav-user-wrap';
    wrapper.innerHTML = `
      <button class="nav-user-btn" id="nav-user-btn">
        <span class="nav-user-avatar">${session.username.charAt(0).toUpperCase()}</span>
        ${escHtml(session.username)} <span class="nav-user-caret">▾</span>
      </button>
      <div class="nav-user-dropdown" id="nav-user-dropdown">
        <div class="nav-user-header">Signed in as <strong>${escHtml(session.username)}</strong></div>
        <a href="create-article.html">✏️ Create Article</a>
        <a href="user-article.html?mine=1">📄 My Articles</a>
        <div class="nav-user-div"></div>
        <button id="nav-logout-btn" class="nav-logout-btn">🚪 Log out</button>
      </div>`;
    loginLink.replaceWith(wrapper);

    const $userBtn   = wrapper.querySelector('#nav-user-btn');
    const $userDD    = wrapper.querySelector('#nav-user-dropdown');
    const $logoutBtn = wrapper.querySelector('#nav-logout-btn');

    if ($userBtn) {
      $userBtn.addEventListener('click', e => {
        e.stopPropagation();
        if ($userDD) $userDD.classList.toggle('open');
      });
    }
    document.addEventListener('click', () => {
      if ($userDD) $userDD.classList.remove('open');
    });
    if ($logoutBtn) {
      $logoutBtn.addEventListener('click', () => {
        logout();
        window.location.reload();
      });
    }
  } else {
    loginLink.href = 'login.html';
    loginLink.textContent = '👤 Log in';
  }
}

function updateSidebarCreateLink() {
  const sb = document.querySelector('.wiki-sidebar');
  if (!sb || !isLoggedIn()) return;
  const existing = sb.querySelector('.sb-create-link');
  if (existing) return;
  const link = document.createElement('a');
  link.href = 'create-article.html';
  link.className = 'sb-create-article-btn';
  link.innerHTML = '✏️ Create Article';
  sb.prepend(link);
}

/* ================================================
   USER ARTICLES ON GUIDES PAGE
   ================================================ */
function injectUserArticlesInGuides() {
  const grid = document.querySelector('.guides-grid');
  if (!grid) return;
  const articles = getArticles();
  if (!articles.length) return;

  const section = document.createElement('div');
  section.style.cssText = 'grid-column:1/-1;margin-bottom:.5rem';
  section.innerHTML = `<h2 class="sec-head" style="margin-bottom:.75rem">🌐 Community Articles</h2>`;
  grid.prepend(section);

  articles.forEach(a => {
    const card = document.createElement('a');
    card.href = `user-article.html?id=${a.id}`;
    card.className = 'guide-card';
    card.dataset.category = a.category.toLowerCase().replace(/\s+/g, '-');
    card.innerHTML = `
      <span class="guide-level" style="background:rgba(168,139,250,.2);color:#c4b5fd">${escHtml(a.category)}</span>
      <div class="guide-title">${escHtml(a.title)}</div>
      <div class="guide-desc">${escHtml(a.excerpt)}</div>
      <div class="guide-meta">
        <span>✍️ ${escHtml(a.author)}</span>
        <span>📅 ${a.updated || a.created}</span>
        <span class="community-badge">Community</span>
      </div>`;
    grid.appendChild(card);
  });
}

/* ================================================
   USER ARTICLE VIEWER
   ================================================ */
function initUserArticleViewer() {
  const params = new URLSearchParams(window.location.search);
  const id     = params.get('id');
  const mine   = params.get('mine');

  if (mine) {
    renderMyArticles();
    return;
  }
  if (!id) { window.location.href = 'guides.html'; return; }

  const article = getArticleById(id);
  if (!article) {
    document.getElementById('ua-content').innerHTML = `
      <div class="no-results" style="padding:3rem 0">
        <p style="font-size:1.1rem;margin-bottom:.75rem">Article not found.</p>
        <a href="guides.html" class="btn-edit">← Back to Guides</a>
      </div>`;
    return;
  }

  incrementViews(id);
  const session = getSession();
  const isAuthor = session && session.username === article.author;

  document.title = `${article.title} — RobloxTechWiki`;

  // Breadcrumb
  const bc = document.getElementById('ua-breadcrumb');
  if (bc) bc.innerHTML = `<a href="index.html">Home</a> <span class="bc-sep">›</span> <a href="guides.html">Guides</a> <span class="bc-sep">›</span> <span>${escHtml(article.title)}</span>`;

  // Page tabs
  const tabs = document.getElementById('ua-tabs-right');
  if (tabs && isAuthor) {
    tabs.innerHTML = `
      <a href="create-article.html?edit=${id}" class="ptab">✏️ Edit</a>
      <button class="ptab" id="ua-delete-btn" style="cursor:pointer;background:rgba(239,68,68,.15);border-color:rgba(239,68,68,.3);color:#f87171">🗑️ Delete</button>`;
    document.getElementById('ua-delete-btn')?.addEventListener('click', () => {
      if (confirm('Delete this article permanently?')) { deleteArticle(id); window.location.href = 'guides.html'; }
    });
  }

  // Article content
  const container = document.getElementById('ua-content');
  if (!container) return;

  const tags = (article.tags || []).map(t => `<a href="search.html?q=${encodeURIComponent(t)}" class="cat-tag">${escHtml(t)}</a>`).join('');

  container.innerHTML = `
    <h1 class="article-title">${escHtml(article.title)}</h1>
    <p class="article-sub">${escHtml(article.excerpt)}</p>
    <div class="article-meta">
      <span>📁 ${escHtml(article.category)}</span>
      <span>✍️ by <strong>${escHtml(article.author)}</strong></span>
      <span>📅 ${article.created}</span>
      <span>👁️ ${article.views || 0} views</span>
      <span class="community-badge">Community Article</span>
    </div>
    <div class="content-body ua-rendered">${renderMarkdown(article.content)}</div>
    <div class="article-cats"><span class="cats-label">Tags:</span>${tags || '<span class="text-muted">No tags</span>'}</div>
    <div class="article-foot">
      <span class="article-ts">📅 Last updated <strong>${article.updated || article.created}</strong> by ${escHtml(article.author)}</span>
      ${isAuthor ? `<a href="create-article.html?edit=${id}" class="btn-edit">✏️ Edit Article</a>` : ''}
    </div>`;
}

function renderMyArticles() {
  const session = getSession();
  if (!session) { window.location.href = 'login.html'; return; }
  const mine = getArticles().filter(a => a.author === session.username);
  const container = document.getElementById('ua-content');
  if (!container) return;
  document.title = `My Articles — RobloxTechWiki`;
  const bc = document.getElementById('ua-breadcrumb');
  if (bc) bc.innerHTML = `<a href="index.html">Home</a> <span class="bc-sep">›</span> <span>My Articles</span>`;

  if (!mine.length) {
    container.innerHTML = `
      <h1 class="article-title">My Articles</h1>
      <div class="no-results" style="padding:2rem 0">
        <p style="margin-bottom:.75rem">You haven't created any articles yet.</p>
        <a href="create-article.html" class="btn-edit">✏️ Create Your First Article</a>
      </div>`;
    return;
  }
  container.innerHTML = `
    <h1 class="article-title">My Articles</h1>
    <p class="article-sub">${mine.length} article${mine.length !== 1 ? 's' : ''} by ${escHtml(session.username)}</p>
    <div class="guides-grid" style="margin-top:1rem">
      ${mine.map(a => `
        <a href="user-article.html?id=${a.id}" class="guide-card">
          <span class="guide-level" style="background:rgba(168,139,250,.2);color:#c4b5fd">${escHtml(a.category)}</span>
          <div class="guide-title">${escHtml(a.title)}</div>
          <div class="guide-desc">${escHtml(a.excerpt)}</div>
          <div class="guide-meta"><span>📅 ${a.updated || a.created}</span><span>👁️ ${a.views || 0} views</span></div>
        </a>`).join('')}
    </div>`;
}

/* ================================================
   ARTICLE EDITOR (create-article.html)
   ================================================ */
function initArticleEditor() {
  const params     = new URLSearchParams(window.location.search);
  const editId     = params.get('edit');
  const session    = getSession();

  const $banner    = document.getElementById('auth-status-banner');
  const $form      = document.getElementById('article-form');
  const $title     = document.getElementById('a-title');
  const $cat       = document.getElementById('a-category');
  const $tags      = document.getElementById('a-tags');
  const $excerpt   = document.getElementById('a-excerpt');
  const $content   = document.getElementById('a-content');
  const $writeWrap = document.getElementById('editor-write-wrap');
  const $preview   = document.getElementById('a-preview');
  const $tabEdit   = document.getElementById('tab-edit');
  const $tabPrev   = document.getElementById('tab-preview');
  const $error     = document.getElementById('editor-error');
  const $success   = document.getElementById('editor-success');
  const $pageLabel = document.getElementById('editor-page-label');
  const $pageTitle = document.getElementById('editor-page-title');
  const $submitBtn = document.getElementById('editor-submit');
  const $saving    = document.getElementById('saving-indicator');

  // Show auth banner but keep form visible (don't redirect)
  if (!session) {
    if ($banner) {
      $banner.innerHTML = `<div class="notice" style="margin-bottom:1rem">
        ⚠️ You must be <a href="login.html?next=create-article.html" class="wiki-link"><strong>logged in</strong></a>
        to publish articles. <a href="register.html" class="wiki-link">Create an account</a> — it's free.
      </div>`;
    }
  }

  let currentId = editId || null;

  // Load article for editing
  if (editId) {
    const a = getArticleById(editId);
    if (a && session && a.author === session.username) {
      if ($title)   $title.value   = a.title;
      if ($cat)     $cat.value     = a.category;
      if ($tags)    $tags.value    = (a.tags || []).join(', ');
      if ($excerpt) $excerpt.value = a.excerpt;
      if ($content) $content.value = a.content;
      if ($pageLabel) $pageLabel.textContent = 'Edit Article';
      if ($pageTitle) $pageTitle.textContent = 'Edit Article';
      if ($submitBtn) $submitBtn.textContent = '💾 Save Changes';
      document.title = `Edit: ${a.title} — RobloxTechWiki`;
    }
  }

  // Toolbar buttons (data-wrap / data-insert)
  document.querySelectorAll('.editor-btn[data-wrap], .editor-btn[data-insert]').forEach(btn => {
    btn.addEventListener('click', () => {
      const wrap = btn.dataset.wrap;
      const ins  = btn.dataset.insert;
      const area = $content;
      if (!area) return;
      const s = area.selectionStart, e = area.selectionEnd;
      const sel = area.value.slice(s, e);
      if (wrap) {
        area.value = area.value.slice(0, s) + wrap + sel + wrap + area.value.slice(e);
        area.selectionStart = s + wrap.length;
        area.selectionEnd   = e + wrap.length;
      } else if (ins) {
        area.value = area.value.slice(0, s) + ins + area.value.slice(e);
        area.selectionStart = area.selectionEnd = s + ins.length;
      }
      area.focus();
    });
  });

  // Image upload button
  const $imgBtn   = document.getElementById('img-upload-btn');
  const $imgInput = document.getElementById('img-file-input');
  if ($imgBtn && $imgInput && $content) {
    $imgBtn.addEventListener('click', () => $imgInput.click());
    $imgInput.addEventListener('change', async () => {
      const file = $imgInput.files[0];
      if (!file) return;
      if (file.size > 8 * 1024 * 1024) { showErr('Image must be under 8 MB.'); $imgInput.value = ''; return; }
      const origLabel = $imgBtn.innerHTML;
      $imgBtn.textContent = '⏳ …';
      $imgBtn.disabled = true;
      try {
        const dataUrl = await compressImage(file);
        const alt = file.name.replace(/\.[^.]+$/, '') || 'image';
        const s = $content.selectionStart;
        const snippet = `\n![${alt}](${dataUrl})\n`;
        $content.value = $content.value.slice(0, s) + snippet + $content.value.slice(s);
        $content.selectionStart = $content.selectionEnd = s + snippet.length;
        $content.dispatchEvent(new Event('input'));
        $content.focus();
      } catch {
        showErr('Could not process the image. Please try a different file.');
      } finally {
        $imgBtn.innerHTML = origLabel;
        $imgBtn.disabled = false;
        $imgInput.value = '';
      }
    });
  }

  // Write / Preview tabs
  if ($tabEdit && $tabPrev && $preview && $content) {
    $tabEdit.addEventListener('click', () => {
      $tabEdit.classList.add('active'); $tabPrev.classList.remove('active');
      if ($writeWrap) $writeWrap.style.display = 'block';
      $preview.style.display = 'none';
    });
    $tabPrev.addEventListener('click', () => {
      $tabPrev.classList.add('active'); $tabEdit.classList.remove('active');
      if ($writeWrap) $writeWrap.style.display = 'none';
      $preview.style.display = 'block';
      $preview.innerHTML = `<div class="content-body">${renderMarkdown($content.value)}</div>`;
    });
  }

  // Character count
  if ($content) {
    const $charCount = document.getElementById('char-count');
    $content.addEventListener('input', () => {
      if ($charCount) $charCount.textContent = `${$content.value.length} chars`;
    });
  }

  // Submit
  if ($form) {
    $form.addEventListener('submit', e => {
      e.preventDefault();
      if ($error)   { $error.style.display   = 'none'; $error.textContent = ''; }
      if ($success) { $success.style.display = 'none'; $success.innerHTML  = ''; }

      // Re-read session at submit time (user might have logged in after page load)
      const currentSession = getSession();
      if (!currentSession) {
        showErr('You must be logged in to publish an article. Please log in or create an account.');
        return;
      }

      const title   = ($title?.value || '').trim();
      const cat     = $cat?.value || '';
      const tags    = ($tags?.value || '').split(',').map(t => t.trim()).filter(Boolean);
      const excerpt = ($excerpt?.value || '').trim();
      const content = ($content?.value || '').trim();

      if (title.length < 3)     { showErr('Title must be at least 3 characters.'); return; }
      if (!cat)                  { showErr('Please select a category.'); return; }
      if (excerpt.length < 10)   { showErr('Short description must be at least 10 characters.'); return; }
      if (content.length < 20)   { showErr('Article content must be at least 20 characters.'); return; }

      if ($saving) $saving.style.display = 'inline';
      if ($submitBtn) $submitBtn.disabled = true;

      try {
        const article = {
          id:       currentId || genId(),
          title, category: cat, tags, excerpt, content,
          author:   currentSession.username,
          authorId: currentSession.userId,
          created:  currentId ? (getArticleById(currentId)?.created || new Date().toISOString().slice(0, 10)) : new Date().toISOString().slice(0, 10),
          updated:  new Date().toISOString().slice(0, 10),
          views:    currentId ? (getArticleById(currentId)?.views || 0) : 0,
        };
        saveArticle(article);
        currentId = article.id;

        if ($success) {
          $success.innerHTML = `✅ Article published! <a href="user-article.html?id=${article.id}" class="wiki-link">View it →</a>`;
          $success.style.display = 'block';
          $success.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } catch (err) {
        showErr('Failed to save article. Your browser storage may be full. Try removing large images.');
      } finally {
        if ($saving) $saving.style.display = 'none';
        if ($submitBtn) $submitBtn.disabled = false;
      }
    });
  }

  function showErr(msg) {
    if ($error) {
      $error.textContent = msg;
      $error.style.display = 'block';
      $error.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }
}

/* ================================================
   LOGIN PAGE
   ================================================ */
function initLoginPage() {
  const $form  = document.getElementById('login-form');
  const $error = document.getElementById('login-error');
  const params = new URLSearchParams(window.location.search);
  const next   = params.get('next') || 'index.html';

  if (isLoggedIn()) { window.location.href = next; return; }

  if ($form) {
    $form.addEventListener('submit', e => {
      e.preventDefault();
      const username = document.getElementById('l-username')?.value.trim();
      const password = document.getElementById('l-password')?.value;
      const result = login(username, password);
      if (result.ok) {
        window.location.href = next;
      } else {
        if ($error) { $error.textContent = result.msg; $error.style.display = 'block'; }
      }
    });
  }
}

/* ================================================
   REGISTER PAGE
   ================================================ */
function initRegisterPage() {
  const $form  = document.getElementById('register-form');
  const $error = document.getElementById('reg-error');
  const $ok    = document.getElementById('reg-success');

  if (isLoggedIn()) { window.location.href = 'index.html'; return; }

  if ($form) {
    $form.addEventListener('submit', e => {
      e.preventDefault();
      const username = document.getElementById('r-username')?.value.trim();
      const email    = document.getElementById('r-email')?.value.trim();
      const password = document.getElementById('r-password')?.value;
      const confirm  = document.getElementById('r-confirm')?.value;
      if (password !== confirm) {
        if ($error) { $error.textContent = 'Passwords do not match.'; $error.style.display = 'block'; }
        return;
      }
      const result = register(username, email, password);
      if (result.ok) {
        login(username, password);
        if ($ok) { $ok.style.display = 'block'; }
        setTimeout(() => { window.location.href = 'index.html'; }, 1200);
      } else {
        if ($error) { $error.textContent = result.msg; $error.style.display = 'block'; }
      }
    });
  }
}

/* ================================================
   SEARCH AUTOCOMPLETE
   ================================================ */
const CAT_ICON = {
  'Game Guide':   '🎮', 'Beginner':    '📗', 'Advanced':  '📕',
  'Studio':       '🔵', 'Scripting':   '💻', 'AI Tools':  '🤖',
  'Tips & Tricks':'💡', 'Wiki':        '📖', 'Guides':    '📚',
  'Meta':         '📋', 'Community':   '🌐',
};
function catIcon(cat) { return CAT_ICON[cat] || '📄'; }

function fmtSuggestTitle(title, term) {
  const idx = title.toLowerCase().indexOf(term.toLowerCase());
  if (idx === -1) return `<strong>${escHtml(title)}</strong>`;
  const pre   = escHtml(title.slice(0, idx + term.length));
  const after = escHtml(title.slice(idx + term.length));
  return after ? `${pre}<strong>${after}</strong>` : pre;
}

function attachAutocomplete($input, $wrap) {
  const $box = document.createElement('div');
  $box.className = 'search-suggestions';
  document.body.appendChild($box);

  let activeIdx = -1;
  function getItems() { return Array.from($box.querySelectorAll('.ss-item')); }

  function reposition() {
    const r = $wrap.getBoundingClientRect();
    $box.style.top   = (r.bottom + 5) + 'px';
    $box.style.left  = r.left + 'px';
    $box.style.width = r.width + 'px';
  }

  function render(q) {
    const term = q.trim();
    if (!term) { hide(); return; }
    const lc = term.toLowerCase();

    const matches = getAllArticles()
      .map(a => {
        const titleHit   = a.title.toLowerCase().includes(lc);
        const catHit     = a.category.toLowerCase().includes(lc);
        const excerptHit = (a.excerpt || '').toLowerCase().includes(lc);
        if (!titleHit && !catHit && !excerptHit) return null;
        return { ...a, score: (titleHit ? 3 : 0) + (catHit ? 1 : 0) + (excerptHit ? 1 : 0) };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);

    activeIdx = -1;

    if (!matches.length) {
      $box.innerHTML = `<div class="ss-empty">No results for "<strong>${escHtml(term)}</strong>"</div>`;
      reposition();
      $box.classList.add('open');
      return;
    }

    $box.innerHTML = matches.map((a, i) =>
      `<a class="ss-item" href="${escHtml(a.url)}" data-idx="${i}">
        <div class="ss-item-icon">${catIcon(a.category)}</div>
        <div class="ss-item-body">
          <div class="ss-item-title">${fmtSuggestTitle(a.title, term)}</div>
          <div class="ss-item-sub">${escHtml(a.category)}</div>
        </div>
        <span class="ss-item-badge">Page</span>
      </a>`
    ).join('');
    reposition();
    $box.classList.add('open');
  }

  function hide() { $box.classList.remove('open'); activeIdx = -1; }

  function setActive(idx) {
    const els = getItems();
    activeIdx = Math.max(-1, Math.min(idx, els.length - 1));
    els.forEach((el, i) => el.classList.toggle('ss-active', i === activeIdx));
  }

  $input.addEventListener('input',  () => render($input.value));
  $input.addEventListener('focus',  () => { if ($input.value.trim()) render($input.value); });
  $input.addEventListener('keydown', e => {
    const els = getItems();
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(activeIdx + 1); }
    else if (e.key === 'ArrowUp')  { e.preventDefault(); setActive(activeIdx - 1); }
    else if (e.key === 'Enter' && activeIdx >= 0 && els[activeIdx]) {
      e.preventDefault(); window.location.href = els[activeIdx].href;
    } else if (e.key === 'Escape') { hide(); $input.blur(); }
  });
  window.addEventListener('resize', () => { if ($box.classList.contains('open')) reposition(); });
  document.addEventListener('click', e => {
    if (!$wrap.contains(e.target) && !$box.contains(e.target)) hide();
  });
}

function initSearchAutocomplete() {
  // Nav bar (every page)
  const $navInput = document.getElementById('nav-search-input');
  if ($navInput) {
    const $wrap = $navInput.closest('.nav-search');
    if ($wrap) attachAutocomplete($navInput, $wrap);
  }
  // Hero search bar on index.html
  const $heroInput = document.getElementById('hero-search-input');
  if ($heroInput) {
    const $wrap = $heroInput.closest('.hero-search');
    if ($wrap) attachAutocomplete($heroInput, $wrap);
  }
  // Big search bar on search.html
  const $pageInput = document.getElementById('search-input');
  if ($pageInput) {
    const $wrap = $pageInput.closest('.search-bar-lg');
    if ($wrap) attachAutocomplete($pageInput, $wrap);
  }
}

/* ================================================
   DOM READY
   ================================================ */
document.addEventListener('DOMContentLoaded', () => {

  seedSampleArticles();

  /* Theme toggle */
  const $toggle = document.getElementById('dark-mode-btn');
  function updateToggle() {
    if (!$toggle) return;
    const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
    $toggle.innerHTML = isDark ? '☀️ Light mode' : '🌙 Dark mode';
  }
  updateToggle();
  if ($toggle) {
    $toggle.addEventListener('click', () => {
      const curr = document.documentElement.getAttribute('data-theme');
      const next = curr === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('rtw-theme', next);
      updateToggle();
    });
  }

  /* Mobile sidebar */
  const $ham     = document.getElementById('hamburger');
  const $sidebar = document.querySelector('.wiki-sidebar');
  const $overlay = document.getElementById('sb-overlay');
  function closeSidebar() { $sidebar?.classList.remove('open'); $overlay?.classList.remove('on'); }
  if ($ham) $ham.addEventListener('click', () => { $sidebar?.classList.toggle('open'); $overlay?.classList.toggle('on'); });
  if ($overlay) $overlay.addEventListener('click', closeSidebar);

  /* Nav search */
  const $ns  = document.getElementById('nav-search-input');
  const $nsb = document.getElementById('nav-search-btn');
  const $hs  = document.getElementById('hero-search-input');
  const $hsb = document.getElementById('hero-search-btn');
  if ($ns)  $ns.addEventListener('keypress',  e => e.key === 'Enter' && doSearch($ns.value));
  if ($nsb) $nsb.addEventListener('click', () => $ns && doSearch($ns.value));
  if ($hs)  $hs.addEventListener('keypress',  e => e.key === 'Enter' && doSearch($hs.value));
  if ($hsb) $hsb.addEventListener('click', () => $hs && doSearch($hs.value));

  /* TOC toggle */
  const $tocBtn  = document.getElementById('toc-toggle');
  const $tocList = document.getElementById('toc-list');
  if ($tocBtn && $tocList) {
    $tocBtn.addEventListener('click', () => {
      const hidden = $tocList.style.display === 'none';
      $tocList.style.display = hidden ? '' : 'none';
      $tocBtn.textContent = hidden ? '[hide]' : '[show]';
    });
  }

  /* Active nav */
  const page = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.sb-nav a').forEach(a => { if (a.getAttribute('href') === page) a.classList.add('active'); });
  document.querySelectorAll('.nav-link').forEach(a => { if (a.getAttribute('href') === page) a.classList.add('active'); });

  /* Guides filter */
  const $fbtns = document.querySelectorAll('.filter-btn');
  const $gcards = document.querySelectorAll('.guide-card');
  $fbtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.filter;
      $fbtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      $gcards.forEach(c => { c.style.display = (f === 'all' || c.dataset.category === f) ? '' : 'none'; });
    });
  });

  /* Page-specific inits — each in its own try-catch so one failure never blocks another */
  try { initSearchAutocomplete(); } catch(e) { console.error('autocomplete:', e); }
  try { updateNavUser(); }          catch(e) { console.error('updateNavUser:', e); }
  try { updateSidebarCreateLink(); } catch(e) {}
  try { buildTOC(); }               catch(e) {}

  if (document.getElementById('search-results'))  try { initSearchPage(); }       catch(e) { console.error('initSearchPage:', e); }
  if (document.getElementById('ua-content'))      try { initUserArticleViewer(); } catch(e) { console.error('initUserArticleViewer:', e); }
  if (document.getElementById('article-form'))    try { initArticleEditor(); }     catch(e) { console.error('initArticleEditor:', e); }
  if (document.getElementById('login-form'))      try { initLoginPage(); }         catch(e) { console.error('initLoginPage:', e); }
  if (document.getElementById('register-form'))   try { initRegisterPage(); }      catch(e) { console.error('initRegisterPage:', e); }
  if (document.querySelector('.guides-grid'))     try { injectUserArticlesInGuides(); } catch(e) {}
});
