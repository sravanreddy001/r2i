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

  /* ------------------------------------------------------------------------
     9. US vs. India Reality Tradeoff Diverging Chart (2D: Edge x Age Stage)
     ------------------------------------------------------------------------ */
  const AGE_STAGES = {
    all: {
      label: 'All Ages',
      colHead: 'Age Trend',
      title: 'All Ages (Equal Weight) — How Priorities Shift Across Decades',
      text: 'Notice the structural pattern: every India win (services, healthcare, roots, mild winters) grows more valuable with age, while career & K–12 US wins fade after your 40’s. Only AQI & civic order stay high-priority across every decade.'
    },
    '30s': {
      label: "30's",
      colHead: "Priority in 30's",
      title: "30's — Career Growth, Compounding & Clean Lifestyle",
      text: 'Peak USD earnings, senior product scope, effortless 401(k)/ETF compounding, clean air & lifestyle goods weigh heaviest — while healthcare speed and full-time household help still feel optional.'
    },
    '40s': {
      label: "40's",
      colHead: "Priority in 40's",
      title: "40's — The Classic R2I Inflection Decade",
      text: 'K–12 private school costs & air quality pull toward the US, while aging parents, daily household help & reclaiming 15–20 hours/week pull just as hard toward India.'
    },
    '50s': {
      label: "50's",
      colHead: "Priority in 50's",
      title: "50's — Empty Nest, Health & Time Freedom",
      text: 'As kids leave K–12 and career urgency eases, fast specialist healthcare, full-time help & proximity to aging parents tip the overall scale toward India — just protect indoor air quality & walkability.'
    },
    '60s': {
      label: "60's+",
      colHead: "Priority in 60's+",
      title: "60's+ — Assisted Living Dignity, Care & Community",
      text: 'Affordable in-home help (cook, driver, caretaker), instant medical care & vibrant daily community dwarf US career/school perks — provided you live in a clean-air, walkable gated community.'
    }
  };

  const WEIGHT_META = {
    4: { short: 'Crit', long: 'Critical', badge: 'warn' },
    3: { short: 'High', long: 'High', badge: 'teal' },
    2: { short: 'Med', long: 'Medium', badge: 'info' },
    1: { short: 'Low', long: 'Low', badge: 'info' },
    0: { short: 'N/A', long: 'Minimal / N/A', badge: 'info' }
  };

  const TRADEOFF_ITEMS = [
    {
      id: 'services',
      label: 'Personal Services & Help',
      cat: 'life',
      score: 92,
      tag: 'Huge India Win',
      badgeClass: 'good',
      trend: '↑ Rises',
      trendClass: 'trend-up',
      weights: { '30s': 2, '40s': 4, '50s': 4, '60s': 4 },
      note: 'Full-time maids, cooks, drivers, 10-min grocery delivery & home lab pickups cost a fraction of US prices — freeing 15–20 hours/week.',
      ageNotes: {
        all: 'Value climbs sharply with age — from a nice convenience in your 30’s to a massive dignity & independence advantage in your 60’s+.',
        '30s': 'Helpful with toddlers and busy workweeks, though DIY errands & cooking still feel easy in the US.',
        '40s': 'Game-changer during peak dual-career + kids’ activities + aging-parent years; instantly buys back weekends.',
        '50s': 'Removes daily chore fatigue and frees energy for health, travel, and family.',
        '60s': 'Huge retirement edge: full-time cook, driver & in-home caretaker in India vs. $6k–$10k+/mo US assisted-living costs.'
      }
    },
    {
      id: 'healthcare',
      label: 'Healthcare Access & Speed',
      cat: 'life',
      score: 68,
      tag: 'Strong India Win',
      badgeClass: 'good',
      trend: '↑ Rises',
      trendClass: 'trend-up',
      weights: { '30s': 2, '40s': 3, '50s': 4, '60s': 4 },
      note: 'Same-day specialists, walk-in diagnostics & affordable private hospitals vs. US deductibles and waitlists (buy personal India health insurance 12–15 months early!).',
      ageNotes: {
        all: 'Becomes one of the top two deciding factors from your 50’s onward; lock in personal Indian health cover while healthy in your 30’s/40’s.',
        '30s': 'Mostly routine checkups & maternity — strong US employer plans feel seamless at this stage.',
        '40s': 'Preventive screenings start rising, and navigating parents’ hospital visits makes fast local specialists hugely valuable.',
        '50s': 'Chronic care & diagnostic speed matter every year; zero 3-month US specialist waitlists or surprise out-of-network bills.',
        '60s': 'Walk-in labs, home blood draws, affordable surgeries & zero US Medicare/LTC cost anxiety (just keep strong insurance + medical buffer!).'
      }
    },
    {
      id: 'family',
      label: 'Family, Roots & Community',
      cat: 'life',
      score: 48,
      tag: 'India Tilt (Personal)',
      badgeClass: 'teal',
      trend: '↑ Rises',
      trendClass: 'trend-up',
      weights: { '30s': 2, '40s': 4, '50s': 4, '60s': 4 },
      note: 'Close to parents, festivals & grandparents for kids — though rebuilding an adult peer friend circle after 10+ years away sits in the middle ground.',
      ageNotes: {
        all: 'Shifts from optional in your 30’s to deeply urgent in your 40’s–60’s as parents age and suburban isolation grows.',
        '30s': 'Parents are usually still healthy and mobile; US peer circles & work friendships feel energetic.',
        '40s': 'Peak pull: aging parents need closer presence, and kids are still young enough to build lasting memories with grandparents.',
        '50s': 'Critical decade for elderly parents’ twilight years and re-anchoring deep community roots before retirement.',
        '60s': 'Combats US empty-nest & suburban senior loneliness with daily neighborhood warmth, festivals & extended family.'
      }
    },
    {
      id: 'weather',
      label: 'Weather & Seasons',
      cat: 'life',
      score: 18,
      tag: 'Middle / Mild South',
      badgeClass: 'teal',
      trend: '↑ Rises',
      trendClass: 'trend-up',
      weights: { '30s': 1, '40s': 2, '50s': 3, '60s': 3 },
      note: 'No snow-shoveling or brutal winters in South India & sunny months year-round — offset by intense Apr–May heat and monsoon humidity.',
      ageNotes: {
        all: 'Easy to shrug off harsh US winters in your 30’s, much harder on joints, mobility, and winter mood in your 50’s–60’s+.',
        '30s': 'Low priority — young families adapt easily to both US snow and Indian summer heat.',
        '40s': 'Affects kids’ outdoor sports and daily commutes; AC homes & cars make Indian summers manageable.',
        '50s': 'Escaping dark 4 PM sunsets, snow shoveling & winter gloom starts improving daily energy noticeably.',
        '60s': 'No icy sidewalks or winter slip-and-fall risk in South/West India; easy to travel away during peak Apr–May summer.'
      }
    },
    {
      id: 'investments',
      label: 'Investment Access',
      cat: 'money',
      score: -28,
      tag: 'Slight US Edge',
      badgeClass: 'info',
      trend: '↓ Fades',
      trendClass: 'trend-down',
      weights: { '30s': 4, '40s': 3, '50s': 2, '60s': 1 },
      note: 'US has effortless 401(k)/IRA/low-fee ETF ecosystems; India offers strong domestic equity growth & FDs, and FEMA Section 6(4) lets returnees keep existing US portfolios!',
      ageNotes: {
        all: 'Matters most during peak accumulation (30’s–40’s) and fades once your portfolio shifts to simple SWPs & fixed income.',
        '30s': 'Critical compounding decade: maxing US 401(k), Mega Backdoor Roth, HSA & low-fee index funds accelerates FI dramatically.',
        '40s': 'High focus on cross-border tax optimization: RNOR capital-gains reset, Ireland UCITS estate-tax shield & clean US/India split.',
        '50s': 'Focus shifts from exotic products to steady preservation, Indian SWPs, FDs/RBI bonds & maintaining existing US holdings.',
        '60s': 'Low friction — simple predictable income (SCSS, FDs, SWPs, US Social Security / 401(k) draws) requires zero complex trading.'
      }
    },
    {
      id: 'jobs',
      label: 'Senior Tech Jobs & Comp',
      cat: 'money',
      score: -42,
      tag: 'Moderate US Edge',
      badgeClass: 'info',
      trend: '↓ Fades',
      trendClass: 'trend-down',
      weights: { '30s': 4, '40s': 3, '50s': 1, '60s': 0 },
      note: 'US HQ roles still lead on USD comp & core product ownership — though booming India GCCs & startup equity have narrowed the purchasing-power gap dramatically.',
      ageNotes: {
        all: 'Dominant driver in your 30’s, transitional in your 40’s, and effectively disappears once you reach financial independence or retirement.',
        '30s': 'Highest career leverage in the US: fastest promotions, HQ visibility, USD equity grants & Social Security credit building.',
        '40s': 'Still meaningful, though senior India GCC roles deliver comparable purchasing power once your core USD nest egg is built.',
        '50s': 'Many R2I families shift to optional work, coasting, or semi-retirement — US HQ comp ceilings matter far less.',
        '60s': 'Minimal / N/A — retired or working purely by choice, removing one of the US’s biggest structural advantages.'
      }
    },
    {
      id: 'education',
      label: 'K–12 School Value',
      cat: 'money',
      score: -66,
      tag: 'Expensive in India',
      badgeClass: 'warn',
      trend: '▲ 40s Peak',
      trendClass: 'trend-peak',
      weights: { '30s': 3, '40s': 4, '50s': 1, '60s': 0 },
      note: 'Strong US suburban public schools are funded via property tax; comparable Indian IB/IGCSE private schools run ₹5L–₹12L+/yr with ~10% annual inflation.',
      ageNotes: {
        all: 'Sharply concentrated in your late 30’s and 40’s — then drops straight to zero once kids enter college!',
        '30s': 'High relevance as preschool & elementary school districts drive housing choices (and US daycare itself is pricey!).',
        '40s': 'Peak pressure decade: elementary/middle/high school tuition, IB vs. CBSE choices & 2nd-language transitions peak right here.',
        '50s': 'Fades rapidly as children graduate high school and head to university (US, Indian, or global).',
        '60s': 'Minimal / N/A — K–12 tuition is completely behind you.'
      }
    },
    {
      id: 'imports',
      label: 'Cars, Tech & Imported Goods',
      cat: 'money',
      score: -72,
      tag: 'Strong US Edge',
      badgeClass: 'warn',
      trend: '↓ Fades',
      trendClass: 'trend-down',
      weights: { '30s': 3, '40s': 2, '50s': 1, '60s': 0 },
      note: '25%–100%+ Indian import duties make luxury cars, Apple electronics, niche skincare & global brands noticeably pricier than in the US.',
      ageNotes: {
        all: 'Stings most in your 30’s when buying gadgets & cars frequently, then shrinks steadily as priorities shift from stuff to time & health.',
        '30s': 'Noticeable gap when upgrading phones, laptops, cars, audio gear & niche brands frequently.',
        '40s': 'Moderate — one pragmatic family car + periodic US trips easily cover most Apple/personal-care needs.',
        '50s': 'Low priority — spending naturally shifts toward travel, wellness & experiences rather than imported gadgets.',
        '60s': 'Minimal / N/A — luxury imports & car duties barely register in day-to-day happiness.'
      }
    },
    {
      id: 'civic',
      label: 'Civic Sense, Parks & Traffic',
      cat: 'life',
      score: -82,
      tag: 'Strong US Win',
      badgeClass: 'bad',
      trend: '↔ Steady',
      trendClass: '',
      weights: { '30s': 3, '40s': 3, '50s': 3, '60s': 3 },
      note: 'Structured driving, quiet sidewalks, trails & predictable bureaucracy are missed most — returnees buffer this via gated communities and short commutes.',
      ageNotes: {
        all: 'Stays consistently high across all 4 decades — choosing a walkable gated community and a full-time driver is the #1 buffer.',
        '30s': 'Missed during daily office commutes, weekend hikes & quiet neighborhood runs.',
        '40s': 'Felt on school runs & kids’ biking safety — solved heavily by large gated villa/apartment townships.',
        '50s': 'Calm morning walks, quiet green spaces & low-stress errands matter more as patience for traffic drops.',
        '60s': 'Safe flat sidewalks & zero driving stress matter deeply — hiring a driver + picking a green gated community neutralizes most friction.'
      }
    },
    {
      id: 'aqi',
      label: 'Air Quality (AQI) & Dust',
      cat: 'life',
      score: -88,
      tag: 'Biggest US Win',
      badgeClass: 'bad',
      trend: '↑ Rises',
      trendClass: 'trend-up',
      weights: { '30s': 3, '40s': 3, '50s': 3, '60s': 4 },
      note: 'Construction dust & seasonal AQI spikes are the #1 physical shock vs. clean US air — mitigate with home HEPA air purifiers or ERV filtration.',
      ageNotes: {
        all: 'The one US advantage that NEVER fades with age — budget for HEPA/ERV home filtration and clean-air city pockets.',
        '30s': 'High concern for active outdoor workouts and young kids’ developing lungs.',
        '40s': 'Important for whole-family energy & allergies; indoor HEPA purifiers + keeping windows sealed during dust spikes help greatly.',
        '50s': 'Cardiovascular & respiratory protection becomes non-negotiable — air filtration & greenery belong at the top of your housing checklist.',
        '60s': 'Critical for senior lung & heart longevity; pair home ERV/HEPA filtration with lower-AQI neighborhoods or hill-station escapes in winter.'
      }
    }
  ];

  const tradeoffBarsEl = document.getElementById('tradeoff-bars');
  const tradeoffTitle = document.getElementById('tradeoff-detail-title');
  const tradeoffBadge = document.getElementById('tradeoff-detail-badge');
  const tradeoffWeightBadge = document.getElementById('tradeoff-detail-weight');
  const tradeoffNote = document.getElementById('tradeoff-detail-note');
  const tradeoffAgeNote = document.getElementById('tradeoff-detail-age-note');
  const tradeoffWeightColHead = document.getElementById('tradeoff-weight-col-head');
  const ageSummaryTitle = document.getElementById('age-summary-title');
  const ageSummaryText = document.getElementById('age-summary-text');
  const ageMeterVerdict = document.getElementById('age-meter-verdict');
  const ageMeterFill = document.getElementById('age-meter-fill');
  const tradeoffSortToggle = document.getElementById('tradeoff-sort-toggle');
  const tradeoffFilters = Array.from(document.querySelectorAll('.tradeoff-filter[data-tradeoff-cat]'));
  const ageButtons = Array.from(document.querySelectorAll('[data-tradeoff-age]'));

  if (tradeoffBarsEl) {
    let activeTradeoffCat = 'all';
    let activeAgeStage = '40s';
    let sortByPriority = true;
    let selectedTradeoffId = 'services';

    const getWeight = (item, stage) => (stage === 'all' ? 3 : item.weights[stage]);

    const computeWeightedBalance = (stage) => {
      let num = 0;
      let den = 0;
      TRADEOFF_ITEMS.forEach((item) => {
        const w = stage === 'all' ? 1 : item.weights[stage];
        num += item.score * w;
        den += w;
      });
      return den > 0 ? num / den : 0;
    };

    const renderAgeSummary = () => {
      const stageMeta = AGE_STAGES[activeAgeStage];
      if (ageSummaryTitle) ageSummaryTitle.textContent = stageMeta.title;
      if (ageSummaryText) ageSummaryText.textContent = stageMeta.text;
      if (tradeoffWeightColHead) tradeoffWeightColHead.textContent = stageMeta.colHead;

      const net = computeWeightedBalance(activeAgeStage);
      let verdict = 'Balanced';
      if (activeAgeStage === 'all') verdict = 'Depends on Age';
      else if (net <= -20) verdict = 'Tilts US';
      else if (net < -4) verdict = 'Close Call (Slight US)';
      else if (net <= 8) verdict = 'Shifts to India';
      else verdict = 'Clearer India Tilt';

      if (ageMeterVerdict) ageMeterVerdict.textContent = verdict;

      if (ageMeterFill) {
        // Scale net score (roughly -35 to +35) onto 50% left/right track
        const pct = Math.min(48, Math.max(4, Math.abs(net) * 1.45));
        if (net < 0) {
          ageMeterFill.style.insetInlineStart = `${50 - pct}%`;
          ageMeterFill.style.inlineSize = `${pct}%`;
          ageMeterFill.style.background = 'var(--info)';
        } else {
          ageMeterFill.style.insetInlineStart = '50%';
          ageMeterFill.style.inlineSize = `${pct}%`;
          ageMeterFill.style.background = 'linear-gradient(90deg, var(--accent), var(--saffron))';
        }
      }

      if (tradeoffSortToggle) {
        tradeoffSortToggle.hidden = activeAgeStage === 'all';
        tradeoffSortToggle.setAttribute('aria-pressed', String(sortByPriority));
        tradeoffSortToggle.textContent = sortByPriority ? 'Sorted: Priority First' : 'Sorted: US ↔ India';
      }
    };

    const renderTradeoffDetail = () => {
      const item = TRADEOFF_ITEMS.find((i) => i.id === selectedTradeoffId) || TRADEOFF_ITEMS[0];
      if (tradeoffTitle) tradeoffTitle.textContent = item.label;
      if (tradeoffBadge) {
        tradeoffBadge.textContent = item.tag;
        tradeoffBadge.className = `badge ${item.badgeClass}`;
      }
      if (tradeoffWeightBadge) {
        if (activeAgeStage === 'all') {
          tradeoffWeightBadge.textContent = `Age Trend: ${item.trend}`;
          tradeoffWeightBadge.className = 'badge teal';
        } else {
          const w = item.weights[activeAgeStage];
          const wm = WEIGHT_META[w];
          tradeoffWeightBadge.textContent = `${wm.long} in ${AGE_STAGES[activeAgeStage].label}`;
          tradeoffWeightBadge.className = `badge ${wm.badge}`;
        }
      }
      if (tradeoffNote) tradeoffNote.textContent = item.note;
      if (tradeoffAgeNote) {
        const prefix = activeAgeStage === 'all'
          ? 'Across decades: '
          : `In your ${AGE_STAGES[activeAgeStage].label}: `;
        tradeoffAgeNote.innerHTML = '';
        const strong = document.createElement('strong');
        strong.textContent = prefix;
        tradeoffAgeNote.appendChild(strong);
        tradeoffAgeNote.appendChild(document.createTextNode(item.ageNotes[activeAgeStage]));
      }
    };

    const renderTradeoffBars = () => {
      let visible = activeTradeoffCat === 'all'
        ? [...TRADEOFF_ITEMS]
        : TRADEOFF_ITEMS.filter((i) => i.cat === activeTradeoffCat);

      if (activeAgeStage !== 'all' && sortByPriority) {
        visible.sort((a, b) => {
          const diff = b.weights[activeAgeStage] - a.weights[activeAgeStage];
          if (diff !== 0) return diff;
          return b.score - a.score;
        });
      }

      if (!visible.some((i) => i.id === selectedTradeoffId) && visible.length) {
        selectedTradeoffId = visible[0].id;
      }

      tradeoffBarsEl.innerHTML = '';
      visible.forEach((item) => {
        const isSelected = item.id === selectedTradeoffId;
        const w = getWeight(item, activeAgeStage);
        const isLow = activeAgeStage !== 'all' && w <= 1;

        const row = document.createElement('button');
        row.type = 'button';
        row.className = `tradeoff-row${isLow ? ' is-low-priority' : ''}`;
        row.setAttribute('aria-pressed', String(isSelected));

        const label = document.createElement('span');
        label.className = 'tradeoff-label';
        label.textContent = item.label;

        const prioCell = document.createElement('span');
        prioCell.className = 'priority-cell';

        if (activeAgeStage === 'all') {
          const chip = document.createElement('span');
          chip.className = `trend-chip ${item.trendClass}`;
          chip.textContent = item.trend;
          prioCell.appendChild(chip);
        } else {
          const dots = document.createElement('span');
          dots.className = 'priority-dots';
          dots.setAttribute('aria-hidden', 'true');
          for (let d = 1; d <= 4; d += 1) {
            const dot = document.createElement('span');
            dot.className = `p-dot${d <= w ? ` filled lvl-${w}` : ''}`;
            dots.appendChild(dot);
          }
          const word = document.createElement('span');
          word.className = `priority-word lvl-${w}`;
          word.textContent = WEIGHT_META[w].short;
          prioCell.appendChild(dots);
          prioCell.appendChild(word);
        }

        const track = document.createElement('span');
        track.className = 'tradeoff-track';
        track.setAttribute('aria-hidden', 'true');

        const left = document.createElement('span');
        left.className = 'tradeoff-half-left';

        const right = document.createElement('span');
        right.className = 'tradeoff-half-right';

        const bar = document.createElement('span');
        const wClass = activeAgeStage === 'all' ? 'w-3' : `w-${w}`;
        bar.className = `tradeoff-bar ${item.score < 0 ? 'is-us' : 'is-in'} ${wClass}`;
        bar.style.inlineSize = `${Math.abs(item.score)}%`;
        bar.style.opacity = isSelected ? '1' : (isLow ? '0.55' : '0.84');

        if (item.score < 0) left.appendChild(bar);
        else right.appendChild(bar);

        track.appendChild(left);
        track.appendChild(right);
        row.appendChild(label);
        row.appendChild(prioCell);
        row.appendChild(track);

        row.addEventListener('click', () => {
          selectedTradeoffId = item.id;
          renderTradeoffBars();
          renderTradeoffDetail();
        });

        tradeoffBarsEl.appendChild(row);
      });

      renderAgeSummary();
      renderTradeoffDetail();
    };

    ageButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeAgeStage = btn.dataset.tradeoffAge;
        ageButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        renderTradeoffBars();
      });
    });

    tradeoffFilters.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTradeoffCat = btn.dataset.tradeoffCat;
        tradeoffFilters.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
        renderTradeoffBars();
      });
    });

    if (tradeoffSortToggle) {
      tradeoffSortToggle.addEventListener('click', () => {
        sortByPriority = !sortByPriority;
        renderTradeoffBars();
      });
    }

    renderTradeoffBars();
  }
})();
