/* ==========================================================================
   Return to India (R2I) 2026 Playbook — Interactive Enhancements
   Zero external dependencies. Implements Modern Web Guidance patterns & fallbacks.
   ========================================================================== */

(() => {
  'use strict';

  /* ------------------------------------------------------------------------
     1. Two-State Dark / Light Mode Toggle (Modern Web Guidance spec)
        Stores override only when diverging from current OS preference;
        removes storage key when reverting to OS preference.
     ------------------------------------------------------------------------ */
  const colorMeta = document.querySelector('meta[name="color-scheme"]');
  const themeBtn = document.getElementById('theme-toggle');
  const darkMql = window.matchMedia('(prefers-color-scheme: dark)');

  function applyColorScheme(value) {
    if (!colorMeta) return;
    colorMeta.content = value || 'light dark';
  }

  function getStoredScheme() {
    try {
      return localStorage.getItem('color-scheme');
    } catch {
      return null;
    }
  }

  function setStoredScheme(value) {
    try {
      if (value) localStorage.setItem('color-scheme', value);
      else localStorage.removeItem('color-scheme');
    } catch {
      // Storage blocked; visual override still applies for session
    }
  }

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const systemScheme = darkMql.matches ? 'dark' : 'light';
      const currentRendered = getStoredScheme() || systemScheme;
      const target = currentRendered === 'dark' ? 'light' : 'dark';

      if (target === systemScheme) {
        setStoredScheme(null);
        applyColorScheme('light dark');
      } else {
        setStoredScheme(target);
        applyColorScheme(target);
      }
    });
  }

  window.addEventListener('storage', (event) => {
    if (event.key === 'color-scheme') {
      applyColorScheme(event.newValue || 'light dark');
    }
  });

  /* ------------------------------------------------------------------------
     2. Scroll Progress Bar Fallback (only when animation-timeline unsupported)
     ------------------------------------------------------------------------ */
  const progressBar = document.getElementById('scroll-progress');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (progressBar && !reducedMotion && !CSS.supports('animation-timeline', 'scroll()')) {
    let ticking = false;
    const updateScrollBar = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      progressBar.style.transform = `scaleX(${ratio})`;
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) {
        requestAnimationFrame(updateScrollBar);
        ticking = true;
      }
    }, { passive: true });
    updateScrollBar();
  }

  /* ------------------------------------------------------------------------
     3. Scrollspy TOC (Native scroll-target-group + IntersectionObserver fallback)
     ------------------------------------------------------------------------ */
  const tocLinks = Array.from(document.querySelectorAll('.toc-nav a'));
  const chapters = Array.from(document.querySelectorAll('main section.chapter[id]'));

  if (CSS.supports('scroll-target-group: auto')) {
    const syncAriaCurrent = () => {
      const current = document.querySelector('.toc-sidebar .toc-nav a:target-current');
      const currentHref = current ? current.getAttribute('href') : null;
      tocLinks.forEach((link) => {
        const match = currentHref && link.getAttribute('href') === currentHref;
        link.setAttribute('aria-current', match ? 'true' : 'false');
      });
    };
    syncAriaCurrent();
    document.addEventListener('scrollend', syncAriaCurrent, { passive: true });
  } else if (chapters.length > 0) {
    const setActiveHref = (id) => {
      tocLinks.forEach((link) => {
        const isActive = link.getAttribute('href') === `#${id}`;
        link.classList.toggle('target-current', isActive);
        link.setAttribute('aria-current', isActive ? 'true' : 'false');
      });
    };
    const spyObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length > 0) {
          setActiveHref(visible[0].target.id);
        }
      },
      { rootMargin: '-25% 0px -65% 0px', threshold: 0 }
    );
    chapters.forEach((sec) => spyObserver.observe(sec));
    setActiveHref(chapters[0].id);
  }

  /* ------------------------------------------------------------------------
     4. Swipeable Modal Mobile Navigation Drawer (<dialog> pattern + fallbacks)
     ------------------------------------------------------------------------ */
  const drawer = document.getElementById('mobile-drawer');
  const openDrawerBtn = document.getElementById('drawer-open');
  const closeDrawerBtn = document.getElementById('drawer-close');

  if (drawer && openDrawerBtn && closeDrawerBtn) {
    const scroller = drawer.querySelector('.drawer-scroller');
    const sheet = drawer.querySelector('.drawer-sheet');

    async function openDrawer() {
      drawer.showModal();
      if (!CSS.supports('scroll-initial-target', 'nearest')) {
        scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      scroller.scrollTo({ left: 0, behavior: 'auto' });
    }

    function closeDrawer() {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
    }

    if (!CSS.supports('animation-timeline', 'scroll()')) {
      scroller.addEventListener('scroll', () => {
        const ratio = sheet.offsetWidth > 0 ? Math.max(0, Math.min(1, 1 - scroller.scrollLeft / sheet.offsetWidth)) : 0;
        drawer.style.setProperty('--drawer-backdrop', String(ratio));
      }, { passive: true });
    }

    const visibleThreshold = Math.max(0.001, 1 / Math.max(320, window.innerWidth));
    const drawerObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!drawer.open) return;
        if (entry.intersectionRatio < visibleThreshold) {
          drawer.close();
          openDrawerBtn.setAttribute('aria-expanded', 'false');
        } else if (entry.intersectionRatio >= 0.99) {
          openDrawerBtn.setAttribute('aria-expanded', 'true');
        }
      },
      { root: drawer, threshold: [visibleThreshold, 0.99] }
    );
    drawerObserver.observe(sheet);

    openDrawerBtn.addEventListener('click', openDrawer);
    closeDrawerBtn.addEventListener('click', closeDrawer);

    drawer.addEventListener('click', (event) => {
      if (!sheet.contains(event.target)) closeDrawer();
    });

    drawer.addEventListener('cancel', (event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeDrawer();
      }
    });

    drawer.querySelectorAll('a[href^="#"]').forEach((anchor) => {
      anchor.addEventListener('click', () => {
        closeDrawer();
      });
    });
  }

  /* ------------------------------------------------------------------------
     5. Expand All / Collapse All (Per-group & Global Skim/Deep-Read Switch)
     ------------------------------------------------------------------------ */
  function syncToggleButton(btn, items) {
    const allOpen = items.length > 0 && items.every((d) => d.open);
    btn.setAttribute('aria-expanded', String(allOpen));
  }

  document.querySelectorAll('.toggle-all-btn[data-target-group]').forEach((btn) => {
    const groupEl = document.getElementById(btn.dataset.targetGroup);
    if (!groupEl) return;
    const getItems = () => Array.from(groupEl.querySelectorAll(':scope > details'));

    btn.addEventListener('click', () => {
      const items = getItems();
      const expand = btn.getAttribute('aria-expanded') !== 'true';
      items.forEach((d) => { d.open = expand; });
      syncToggleButton(btn, items);
    });

    groupEl.addEventListener('toggle', () => {
      syncToggleButton(btn, getItems());
    }, { capture: true });

    syncToggleButton(btn, getItems());
  });

  const expandAllGlobal = document.getElementById('expand-all-global');
  const collapseAllGlobal = document.getElementById('collapse-all-global');
  const printBtn = document.getElementById('print-guide');

  if (expandAllGlobal) {
    expandAllGlobal.addEventListener('click', () => {
      document.querySelectorAll('main details').forEach((d) => { d.open = true; });
    });
  }
  if (collapseAllGlobal) {
    collapseAllGlobal.addEventListener('click', () => {
      document.querySelectorAll('main details').forEach((d) => { d.open = false; });
    });
  }
  if (printBtn) {
    printBtn.addEventListener('click', () => {
      document.querySelectorAll('main details').forEach((d) => { d.open = true; });
      window.print();
    });
  }

  /* ------------------------------------------------------------------------
     6. Reader Profile Filter (All / H-1B Indian Citizen / US Citizen-GC / Mixed)
     ------------------------------------------------------------------------ */
  const profileButtons = Array.from(document.querySelectorAll('.pill-btn[data-profile-choice]'));
  const profileHint = document.getElementById('profile-hint');
  const hintMap = {
    all: 'Showing all tracks equally.',
    h1b: 'Highlighting H-1B / Indian Citizen (NRA) wins — Ireland UCITS, 0%/0% RNOR reset & 40-credit SS.',
    'us-citizen': 'Highlighting US Citizen / GC rules — PFIC red lines, FBAR/FATCA, OCI & Exit Tax.',
    mixed: 'Highlighting Mixed-Citizenship Family rules — parent-owned child funds & PFIC firewalls.'
  };

  profileButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const choice = btn.dataset.profileChoice;
      document.body.dataset.profile = choice;
      profileButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      if (profileHint) profileHint.textContent = hintMap[choice] || hintMap.all;
    });
  });

  /* ------------------------------------------------------------------------
     7. Live Instant Search (Auto-opens matching <details> + highlights)
     ------------------------------------------------------------------------ */
  const searchInput = document.getElementById('guide-search');
  const searchCount = document.getElementById('search-count');
  const searchClear = document.getElementById('search-clear');
  const searchKbd = document.getElementById('search-kbd');
  const searchEmpty = document.getElementById('search-empty');

  const searchableChapters = chapters;

  function runSearch(rawQuery) {
    const q = rawQuery.trim().toLowerCase();

    if (!q) {
      searchableChapters.forEach((sec) => { sec.hidden = false; });
      if (searchCount) searchCount.textContent = '';
      if (searchClear) searchClear.hidden = true;
      if (searchKbd) searchKbd.hidden = false;
      if (searchEmpty) searchEmpty.hidden = true;
      return;
    }

    if (searchClear) searchClear.hidden = false;
    if (searchKbd) searchKbd.hidden = true;

    let visibleChapters = 0;
    let openMatches = 0;

    searchableChapters.forEach((sec) => {
      const text = sec.textContent.toLowerCase();
      const matched = text.includes(q);
      sec.hidden = !matched;
      if (matched) {
        visibleChapters += 1;
        sec.querySelectorAll('details').forEach((d) => {
          if (d.textContent.toLowerCase().includes(q)) {
            d.open = true;
            openMatches += 1;
          }
        });
      }
    });

    if (searchCount) {
      searchCount.textContent = visibleChapters > 0
        ? `${visibleChapters} sec${visibleChapters === 1 ? '' : 's'}`
        : '0';
    }
    if (searchEmpty) searchEmpty.hidden = visibleChapters > 0;
  }

  if (searchInput) {
    let debounceTimer = null;
    searchInput.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => runSearch(searchInput.value), 120);
    });

    if (searchClear) {
      searchClear.addEventListener('click', () => {
        searchInput.value = '';
        runSearch('');
        searchInput.focus();
      });
    }

    document.addEventListener('keydown', (event) => {
      if (event.key === '/' && document.activeElement !== searchInput && !event.metaKey && !event.ctrlKey) {
        const tag = document.activeElement?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          event.preventDefault();
          searchInput.focus();
          searchInput.select();
        }
      } else if (event.key === 'Escape' && document.activeElement === searchInput && searchInput.value) {
        searchInput.value = '';
        runSearch('');
      }
    });
  }

  /* ------------------------------------------------------------------------
     8. Persistent Interactive Checklists (localStorage)
     ------------------------------------------------------------------------ */
  const STORAGE_KEY = 'r2i-2026-checklist-v1';
  const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"][data-check-id]'));
  const headerProgress = document.getElementById('header-progress-count');
  const checklistCounter = document.getElementById('checklist-counter');
  const checklistFill = document.getElementById('checklist-meter-fill');
  const resetChecklistBtn = document.getElementById('reset-checklist');

  function loadCheckedState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function saveCheckedState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage restrictions
    }
  }

  function updateChecklistProgress() {
    const total = checkboxes.length;
    const done = checkboxes.filter((cb) => cb.checked).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    if (headerProgress) headerProgress.textContent = `${done}/${total}`;
    if (checklistCounter) checklistCounter.textContent = `${done} of ${total} reviewed (${pct}%)`;
    if (checklistFill) checklistFill.style.inlineSize = `${pct}%`;
  }

  const saved = loadCheckedState();
  checkboxes.forEach((cb) => {
    if (saved[cb.dataset.checkId]) cb.checked = true;
    cb.addEventListener('change', () => {
      const next = loadCheckedState();
      if (cb.checked) next[cb.dataset.checkId] = true;
      else delete next[cb.dataset.checkId];
      saveCheckedState(next);
      updateChecklistProgress();
    });
  });

  if (resetChecklistBtn) {
    resetChecklistBtn.addEventListener('click', () => {
      checkboxes.forEach((cb) => { cb.checked = false; });
      saveCheckedState({});
      updateChecklistProgress();
    });
  }

  updateChecklistProgress();
})();
