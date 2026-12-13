/* Build-time rendered components from bundui/shadcn-ui-kit (MIT).
   Existing page handlers are attached after enhancement, so native form state,
   dataset actions, focus, and browser validation retain their behavior. */
(() => {
  const templates = window.BundUIComponentTemplates;
  const slotFor = {
    card: 'card', cardHeader: 'card-header', cardTitle: 'card-title',
    cardContent: 'card-content', table: 'table', tableHeader: 'table-header',
    tableBody: 'table-body', tableRow: 'table-row', tableHead: 'table-head',
    tableCell: 'table-cell', input: 'input', textarea: 'textarea', label: 'label',
    alert: 'alert', separator: 'separator',
  };
  function markup(name) {
    const t = document.createElement('template');
    t.innerHTML = templates[name];
    const slot = slotFor[name] || name.split('-')[0].replace('link', 'button');
    return t.content.querySelector(`[data-slot="${slot}"]`);
  }
  function componentFor(el) {
    if (el.matches('.ui-tabs button')) {
      el.setAttribute('type', 'button');
      return el.classList.contains('active') ? 'button-secondary' : 'button-ghost';
    }
    if (el.matches('button.ui-button,a.ui-button')) {
      const variant = el.classList.contains('primary') ? 'default' : el.classList.contains('danger') ? 'destructive' : 'outline';
      return (el.tagName === 'A' ? 'link-' : 'button-') + variant;
    }
    if (el.matches('.ui-panel')) return 'card';
    if (el.matches('.ui-panel-head')) return 'cardHeader';
    if (el.matches('.ui-panel-head h2')) return 'cardTitle';
    if (el.matches('.ui-panel-body')) return 'cardContent';
    if (el.matches('input.ui-field')) return 'input';
    if (el.matches('textarea.ui-field')) return 'textarea';
    if (el.matches('label.ui-label')) return 'label';
    if (el.matches('.ui-tag')) return el.classList.contains('rejected') ? 'badge-destructive' : 'badge-outline';
    if (el.matches('.ui-banner')) return 'alert';
    if (el.matches('.page-rule')) return 'separator';
    if (el.matches('.ui-table')) return 'table';
    if (el.matches('.ui-table thead')) return 'tableHeader';
    if (el.matches('.ui-table tbody')) return 'tableBody';
    if (el.matches('.ui-table tr')) return 'tableRow';
    if (el.matches('.ui-table th')) return 'tableHead';
    if (el.matches('.ui-table td')) return 'tableCell';
    return null;
  }
  const selectors = 'button.ui-button,a.ui-button,.ui-tabs button,.ui-panel,.ui-panel-head,.ui-panel-head h2,.ui-panel-body,input.ui-field,textarea.ui-field,label.ui-label,.ui-tag,.ui-banner,.page-rule,.ui-table,.ui-table thead,.ui-table tbody,.ui-table tr,.ui-table th,.ui-table td';
  function enhance(html) {
    const root = document.createElement('template');
    root.innerHTML = html;
    // Bottom-up conversion keeps the already-rendered children intact.
    for (const el of [...root.content.querySelectorAll(selectors)].reverse()) {
      if (el.hasAttribute('data-slot')) continue;
      const name = componentFor(el);
      if (!name) continue;
      const next = markup(name);
      if (!next) throw new Error('Missing BundUI template: ' + name);
      for (const attr of el.attributes) {
        if (attr.name === 'class') next.className += ' ' + attr.value;
        else next.setAttribute(attr.name, attr.value);
      }
      next.append(...el.childNodes);
      el.replaceWith(next);
    }
    return root.innerHTML;
  }
  const paths = {
    '/': '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15M15 6v15"/>',
    '/data-resmi': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    '/kerentanan': '<path d="m10.3 3.8-8.5 14.7A2 2 0 0 0 3.5 21h17a2 2 0 0 0 1.7-2.5L13.7 3.8a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4m0 4h.01"/>',
    '/tentang': '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>',
    '/masuk': '<path d="M9 5H5v14h4m5-14h5v14h-5M7 12h10m-3-3 3 3-3 3"/>',
    '/relawan/lapor': '<path d="M12 8v8m-4-4h8"/><rect x="3" y="3" width="18" height="18" rx="4"/>',
    '/relawan/laporan-saya': '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 14h6M9 18h4"/>',
    '/relawan/rute': '<circle cx="6" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><path d="M6 7v5a4 4 0 0 0 4 4h4a4 4 0 0 0 0-8h-2"/>',
    '/koordinator/verifikasi': '<path d="m9 12 2 2 4-4M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7Z"/>',
    '/koordinator/prioritas': '<path d="M4 19V5m0 14h16M8 15l4-4 4 2 4-7M16 6h4v4"/>',
    '/koordinator/sitrep': '<path d="M12 3v12m-4-4 4 4 4-4M5 16v5h14v-5"/>',
    '/koordinator/fasilitas': '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6m-3-3v6M9 14h.01M15 14h.01M9 18h6"/>',
    '/koordinator/akun': '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 2 4v3"/>',
    '/koordinator/audit': '<path d="M8 6h12M8 12h12M8 18h12M3 6h.01M3 12h.01M3 18h.01"/>',
  };
  function navIcons() {
    ensureNavigation();
    document.querySelectorAll('.rail-link').forEach(a => {
      const path = a.getAttribute('href').slice(1);
      const icon = a.querySelector('.rail-icon');
      if (icon && paths[path]) icon.innerHTML = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[path]}</svg>`;
    });
    window.WorkspaceLayout?.syncRail();
  }
  function ensureNavigation() {
    const rail = document.getElementById('appRail');
    if (!rail) return;
    if (document.getElementById('mobileMenu')) {
      rail.toggleAttribute('inert', innerWidth <= 768 && !document.body.classList.contains('mobile-nav-open'));
      return;
    }
    const menu = document.createElement('button');
    menu.id = 'mobileMenu'; menu.type = 'button';
    menu.setAttribute('aria-label', 'Buka menu navigasi');
    menu.setAttribute('aria-controls', 'appRail');
    menu.setAttribute('aria-expanded', 'false');
    menu.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
    document.querySelector('.topbar').prepend(menu);
    const backdrop = document.createElement('button');
    backdrop.id = 'mobileNavBackdrop'; backdrop.type = 'button';
    backdrop.setAttribute('aria-label', 'Tutup menu navigasi'); backdrop.tabIndex = -1;
    document.body.append(backdrop);
    const setOpen = (open, returnFocus = false) => {
      open = open && innerWidth <= 768;
      document.body.classList.toggle('mobile-nav-open', open);
      menu.setAttribute('aria-expanded', String(open));
      menu.setAttribute('aria-label', open ? 'Tutup menu navigasi' : 'Buka menu navigasi');
      rail.toggleAttribute('inert', innerWidth <= 768 && !open);
      if (open) rail.querySelector('a')?.focus();
      else if (returnFocus) menu.focus();
    };
    menu.onclick = () => setOpen(!document.body.classList.contains('mobile-nav-open'));
    backdrop.onclick = () => setOpen(false, true);
    rail.addEventListener('click', event => { if (event.target.closest('a')) setOpen(false); });
    window.addEventListener('hashchange', () => setOpen(false));
    window.addEventListener('resize', () => setOpen(false));
    document.addEventListener('keydown', event => {
      if (!document.body.classList.contains('mobile-nav-open')) return;
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false, true); }
      if (event.key === 'Tab') {
        const links = [menu, ...rail.querySelectorAll('a[href]')];
        const first = links[0], last = links.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    setOpen(false);
  }
  window.BundUI = { enhance, navIcons };
  document.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    const group = event.target.closest?.('.ui-tabs');
    if (!group || !event.target.matches('button')) return;
    const buttons = [...group.querySelectorAll('button:not(:disabled)')];
    const current = buttons.indexOf(event.target);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (current + (event.key === 'ArrowLeft' ? -1 : 1) + buttons.length) % buttons.length;
    event.preventDefault(); buttons[next].focus(); buttons[next].click();
  });
})();
