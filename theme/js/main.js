const SLIDER_DEFAULTS = {
  testimonial: [1, 1, 1, 1, 1],
  feature: [3, 3, 3, 2, 1],
  logo: [6, 5, 4, 3, 2]
};

const SLIDER_TIERS = ['desktop', 'largeLaptop', 'laptop', 'tablet', 'mobile'];

const getSlideCounts = (el, mode) => {
  const defaults = SLIDER_DEFAULTS[mode] || SLIDER_DEFAULTS.feature;
  return SLIDER_TIERS.map((tier, index) => {
    const key = `slides${tier.charAt(0).toUpperCase()}${tier.slice(1)}`;
    const value = parseFloat(el.dataset[key]);
    return Number.isFinite(value) && value > 0 ? value : defaults[index];
  });
};

const setVisibleSlidesFocusable = (swiper) => swiper.slides.forEach((slide) => { slide.inert = !slide.classList.contains('swiper-slide-visible'); });

const initSliders = (root = document) => {
  if (typeof Swiper === 'undefined') return;
  root.querySelectorAll('[data-slider]').forEach((el) => {
    if (el.dataset.sliderInit === 'true') return;
    const mode = el.dataset.slider || 'feature';
    const scope = el.closest('[data-slider-scope]') || el.parentElement;
    const slideCount = el.querySelectorAll('.swiper-slide').length;
    const [desktop, largeLaptop, laptop, tablet, mobile] = getSlideCounts(el, mode);
    const gap = parseFloat(getComputedStyle(el).getPropertyValue('--grid-gap')) || 0;
    const tierOptions = (perView) => ({ slidesPerView: perView, loop: slideCount > perView });
    const options = {
      watchOverflow: true,
      spaceBetween: gap,
      a11y: { enabled: true },
      watchSlidesProgress: true,
      on: { init: setVisibleSlidesFocusable, slideChange: setVisibleSlidesFocusable, transitionEnd: setVisibleSlidesFocusable, breakpoint: setVisibleSlidesFocusable, resize: setVisibleSlidesFocusable },
      speed: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300,
      ...tierOptions(mobile),
      breakpoints: {
        768: tierOptions(tablet),
        992: tierOptions(laptop),
        1201: tierOptions(largeLaptop),
        1367: tierOptions(desktop)
      }
    };
    const nextEl = scope.querySelector('[data-slider-next]');
    const prevEl = scope.querySelector('[data-slider-prev]');
    const paginationEl = scope.querySelector('[data-slider-pagination]');
    if (nextEl && prevEl) options.navigation = { nextEl, prevEl };
    if (paginationEl) options.pagination = { el: paginationEl, clickable: true };
    new Swiper(el, options);
    el.dataset.sliderInit = 'true';
  });
};

initSliders();

let resizeTimer = null;

const initSiteHeader = (root = document) => {
  root.querySelectorAll('[data-site-header]').forEach((header) => {
    if (header.dataset.siteHeaderInit === 'true') return;
    header.dataset.siteHeaderInit = 'true';

    const wrap = header.closest('.site-header-wrap');
    const isSticky = header.hasAttribute('data-sticky');
    if (isSticky && wrap) {
      wrap.classList.add('is-sticky');
      const setHeight = () => {
        if (header.classList.contains('is-nav-open')) return;
        document.documentElement.style.setProperty('--site-header-height', `${header.offsetHeight}px`);
      };
      setHeight();
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(setHeight).observe(header);
      else window.addEventListener('resize', setHeight);
    }

    const mobileQuery = window.matchMedia('(max-width: 991.98px)');
    const navToggle = header.querySelector('[data-header-toggle]');
    const searchToggle = header.querySelector('[data-header-search-toggle]');
    const searchPanel = header.querySelector('[data-header-search]');
    if (searchToggle && searchPanel) {
      const setSearch = (open) => {
        searchPanel.hidden = !open;
        searchToggle.setAttribute('aria-expanded', String(open));
        if (open) searchPanel.querySelector('input').focus();
      };
      searchToggle.addEventListener('click', () => setSearch(searchPanel.hidden));
      header.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || searchPanel.hidden) return;
        setSearch(false);
        searchToggle.focus();
      });
      document.addEventListener('click', (event) => {
        if (!searchPanel.hidden && !header.contains(event.target)) setSearch(false);
      });
    }
    const items = Array.from(header.querySelectorAll('[data-header-item]'));
    const timers = new Map();
    let animTimer = null;
    const SUB_INTENT = 150;

    const clearTimer = (item) => {
      clearTimeout(timers.get(item));
      timers.delete(item);
    };

    const setTimer = (item, fn, ms) => {
      clearTimer(item);
      timers.set(item, setTimeout(() => { timers.delete(item); fn(); }, ms));
    };

    const getSubToggle = (item) => item.querySelector(':scope > :is(.site-header-item-row, .site-header-subitem-row) [data-header-sub-toggle]');
    const isMega = header.hasAttribute('data-mega');
    const isSubItem = (item) => item.classList.contains('site-header-subitem');

    const syncMega = () => {
      header.classList.toggle('is-mega-open', isMega && !mobileQuery.matches && items.some((item) => !isSubItem(item) && item.classList.contains('is-open')));
    };

    const placeFlyout = (item) => {
      const flyout = item.querySelector(':scope > .site-header-flyout');
      const flip = !mobileQuery.matches && !!flyout && item.getBoundingClientRect().right + flyout.offsetWidth > document.documentElement.clientWidth;
      if (!flyout || item.classList.contains('is-flip') === flip) return;
      flyout.style.transition = 'none';
      item.classList.toggle('is-flip', flip);
      void getComputedStyle(flyout).transform;
      flyout.style.transition = '';
    };

    const placeDropdown = (item) => {
      const dropdown = item.querySelector(':scope > .site-header-dropdown');
      if (!dropdown || isMega) return;
      dropdown.style.marginLeft = '';
      if (mobileQuery.matches) return;
      const edge = (item.closest('.container') || document.documentElement).getBoundingClientRect().right;
      const overflow = dropdown.getBoundingClientRect().right - Math.min(edge, document.documentElement.clientWidth);
      if (overflow > 0) dropdown.style.marginLeft = -Math.ceil(overflow) + 'px';
    };

    const setItemOpen = (item, open) => {
      const toggle = getSubToggle(item);
      if (open && isSubItem(item)) placeFlyout(item);
      if (open && !isSubItem(item)) placeDropdown(item);
      item.classList.toggle('is-open', open);
      if (toggle) toggle.setAttribute('aria-expanded', String(open));
      if (!open) {
        delete item.dataset.hoverOpen;
        items.forEach((child) => {
          if (child === item || !item.contains(child)) return;
          clearTimer(child);
          if (child.classList.contains('is-open')) setItemOpen(child, false);
        });
      }
      syncMega();
    };

    const openSiblings = (item) => (item.parentElement ? Array.from(item.parentElement.children).filter((li) => li !== item && li.classList.contains('is-open')) : []);

    const markSwitch = (item) => {
      const siblings = openSiblings(item);
      if (!siblings.length || mobileQuery.matches) return;
      siblings.forEach((li) => li.classList.add('is-instant'));
      requestAnimationFrame(() => requestAnimationFrame(() => siblings.forEach((li) => li.classList.remove('is-instant'))));
    };

    const openFromHover = (item) => {
      markSwitch(item);
      closeItems(item);
      if (!item.classList.contains('is-open')) {
        setItemOpen(item, true);
        item.dataset.hoverOpen = 'true';
      }
    };

    const closeItems = (except) => {
      items.forEach((item) => {
        if (item !== except && !(except && item.contains(except)) && item.classList.contains('is-open')) setItemOpen(item, false);
      });
    };

    const setPanelTop = () => {
      header.style.setProperty('--site-header-bottom', `${Math.max(0, Math.round(header.getBoundingClientRect().bottom))}px`);
    };

    const setNavOpen = (open, animate = true) => {
      if (!navToggle) return;
      navToggle.setAttribute('aria-expanded', String(open));
      clearTimeout(animTimer);
      header.classList.toggle('is-nav-animating', animate);
      if (animate) animTimer = setTimeout(() => header.classList.remove('is-nav-animating'), 450);
      header.classList.toggle('is-nav-open', open);
      document.documentElement.classList.toggle('is-scroll-locked', open);
      if (open) setPanelTop();
      if (!open) closeItems();
    };

    if (navToggle) {
      navToggle.addEventListener('click', () => setNavOpen(navToggle.getAttribute('aria-expanded') !== 'true'));
    }

    items.forEach((item) => {
      const toggle = getSubToggle(item);
      if (!toggle) return;

      const label = item.querySelector(':scope > :is(.site-header-item-row, .site-header-subitem-row) > .is-label');
      if (label) label.addEventListener('click', () => toggle.click());

      toggle.addEventListener('click', () => {
        if (item.dataset.hoverOpen === 'true') {
          delete item.dataset.hoverOpen;
          return;
        }
        const open = !item.classList.contains('is-open');
        clearTimer(item);
        if (open) markSwitch(item);
        closeItems(item);
        setItemOpen(item, open);
      });

      item.addEventListener('mouseenter', () => {
        if (mobileQuery.matches) return;
        clearTimer(item);
        if (!isSubItem(item)) return;
        if (item.classList.contains('is-open')) return;
        openSiblings(item).forEach(clearTimer);
        setTimer(item, () => openFromHover(item), SUB_INTENT);
      });

      const row = isSubItem(item) ? null : item.querySelector(':scope > .site-header-item-row');
      if (row) row.addEventListener('mouseenter', () => {
        if (mobileQuery.matches) return;
        clearTimer(item);
        openFromHover(item);
      });

      item.addEventListener('mouseleave', () => {
        if (mobileQuery.matches) return;
        clearTimer(item);
        if (!item.classList.contains('is-open')) {
          if (isSubItem(item)) openSiblings(item).forEach((li) => { if (!li.matches(':hover')) setTimer(li, () => setItemOpen(li, false), SUB_INTENT); });
          return;
        }
        setTimer(item, () => setItemOpen(item, false), isSubItem(item) ? SUB_INTENT : 200);
      });

      item.addEventListener('focusout', (event) => {
        if (mobileQuery.matches || item.contains(event.relatedTarget)) return;
        setItemOpen(item, false);
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      const focusInside = header.contains(document.activeElement);
      const openItems = items.filter((item) => item.classList.contains('is-open'));
      const openItem = openItems.find((item) => !openItems.some((other) => other !== item && item.contains(other)));
      if (openItem) {
        setItemOpen(openItem, false);
        const toggle = getSubToggle(openItem);
        if (focusInside && toggle) toggle.focus();
        return;
      }
      if (header.classList.contains('is-nav-open')) {
        setNavOpen(false);
        if (focusInside) navToggle.focus();
      }
    });

    document.addEventListener('click', (event) => {
      if (header.contains(event.target)) return;
      closeItems();
      if (header.classList.contains('is-nav-open')) setNavOpen(false);
    });

    mobileQuery.addEventListener('change', () => {
      setNavOpen(false, false);
      syncMega();
    });
    window.addEventListener('resize', () => {
      document.documentElement.classList.add('is-resizing');
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => document.documentElement.classList.remove('is-resizing'), 150);
      if (header.classList.contains('is-nav-open')) setPanelTop();
    });
  });
};

initSiteHeader();

const initMediaText = (root = document) => {
  root.querySelectorAll('[data-media-text]').forEach((section) => {
    if (section.dataset.mediaTextInit === 'true') return;
    section.dataset.mediaTextInit = 'true';
    section.querySelectorAll('[data-video]').forEach((frame) => {
      const button = frame.querySelector('[data-video-play]');
      const src = frame.dataset.videoSrc;
      if (!button || !src) return;
      button.addEventListener('click', () => {
        let player;
        if (frame.dataset.videoType === 'file') {
          player = document.createElement('video');
          player.controls = true;
          player.autoplay = true;
          player.playsInline = true;
          player.src = src;
        } else {
          player = document.createElement('iframe');
          player.src = src;
          player.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
          player.allowFullscreen = true;
        }
        player.title = frame.dataset.videoTitle || 'Video';
        frame.replaceChildren(player);
        player.focus();
      });
    });
  });
};

initMediaText();

const initBlogToc = (root = document) => {
  root.querySelectorAll('[data-blog-post]').forEach((layout) => {
    if (layout.dataset.blogTocInit === 'true') return;
    layout.dataset.blogTocInit = 'true';
    const toc = layout.querySelector('[data-blog-toc]');
    const list = layout.querySelector('[data-blog-toc-list]');
    const heads = [...layout.querySelectorAll('[data-blog-body] :is(h2, h3)')].filter((h) => h.textContent.trim());
    if (!toc || !list || heads.length < 2) return;
    const used = new Set();
    heads.forEach((h) => {
      let id = h.id || h.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
      let n = 2;
      const base = id;
      while (used.has(id) || (document.getElementById(id) && document.getElementById(id) !== h)) id = `${base}-${n++}`;
      used.add(id);
      h.id = id;
      const li = document.createElement('li');
      if (h.tagName === 'H3') li.className = 'is-sub';
      const a = document.createElement('a');
      a.href = `#${id}`;
      a.textContent = h.textContent.trim();
      li.append(a);
      list.append(li);
    });
    toc.hidden = false;
    layout.classList.add('has-toc');
    if (!('IntersectionObserver' in window)) return;
    const links = [...list.querySelectorAll('a')];
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((a) => a.classList.toggle('is-active', a.hash === `#${entry.target.id}`));
      });
    }, { rootMargin: '0px 0px -70% 0px' });
    heads.forEach((h) => observer.observe(h));
  });
};

initBlogToc();
