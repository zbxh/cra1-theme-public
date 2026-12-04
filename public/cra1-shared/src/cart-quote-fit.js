/* Measure the rendered price panel. Detail rows stay mounted during a requote. */
(function (Vue) {
  'use strict';
  if (!Vue || !Vue.directive) return;
  const panels = new WeakMap();

  function mount(panel) {
    if (panel.tagName === 'DIALOG') return;
    const owned = panel.matches('aside.cq-summary');
    const desktop = window.matchMedia(owned ? '(min-width:1025px)' : '(min-width:768px)');
    const toolbar = panel.closest('main')?.querySelector(':scope > .cq-page-toolbar, :scope > .cgs-heading');
    let frame = 0, list = null, button = null, expanded = false, active = false;
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const size = window.ResizeObserver && new ResizeObserver(schedule);
    const changes = new MutationObserver(schedule);

    function clearList() {
      if (!list) return;
      list.removeAttribute('data-cra1-fee-view');
      list.style.removeProperty('--cra1-fee-height');
      list.removeAttribute('tabindex');
      for (const row of list.querySelectorAll('[data-cra1-fee-hidden]')) row.removeAttribute('data-cra1-fee-hidden');
    }
    function measure() {
      frame = 0;
      if (!active || !panel.isConnected || !panel.getClientRects().length) return;
      const inset = toolbar && getComputedStyle(toolbar).position === 'sticky'
        ? Math.ceil((parseFloat(getComputedStyle(toolbar).top) || 0) + toolbar.getBoundingClientRect().height + 12) : null;
      if (inset !== null) panel.style.setProperty('--cra1-quote-top', inset + 'px');
      else panel.style.removeProperty('--cra1-quote-top');
      const stickyTop = parseFloat(getComputedStyle(panel).top) || 0;
      const bounds = panel.getBoundingClientRect();
      const viewport = document.documentElement.clientHeight;
      const stickyRoom = Math.max(1, viewport - stickyTop);
      const room = Math.max(0, viewport - Math.max(stickyTop, bounds.top));
      panel.style.setProperty('--cra1-quote-room', stickyRoom + 'px');

      const next = panel.querySelector('[data-cra1-fee-list]');
      if (next !== list) {
        changes.disconnect();
        clearList();
        list = next;
        expanded = false;
        if (list) changes.observe(list, {childList:true, characterData:true, subtree:true});
      }
      button = panel.querySelector('[data-cra1-fee-toggle]');
      // scrollHeight also measures a panel whose fixed controls alone exceed the viewport.
      const panelHeight = Math.max(bounds.height, panel.scrollHeight + bounds.height - panel.clientHeight);
      const listHeight = list ? list.getBoundingClientRect().height : 0;
      const toggleHeight = button && !button.hidden ? button.offsetHeight : 0;
      const fixed = panelHeight - listHeight - toggleHeight;
      const rows = list ? Array.from(list.children) : [];
      const full = list ? Math.max(listHeight, list.scrollHeight + list.offsetHeight - list.clientHeight) : 0;
      const overflow = !!button && rows.length > 0 && fixed + full > room + 1;
      if (button) button.hidden = !overflow;
      if (!overflow) {
        expanded = false;
        clearList();
        panel.toggleAttribute('data-cra1-short-rail', fixed + full > stickyRoom + 1);
        return;
      }

      const remaining = Math.max(0, room - fixed - button.offsetHeight);
      // On very short screens the controls may themselves need scrolling. Use
      // one scroll area there, so keyboard users can reach both fees and checkout.
      const style = getComputedStyle(list);
      const minimum = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + list.offsetHeight - list.clientHeight;
      const shortRail = fixed + button.offsetHeight + Math.max(minimum, expanded ? Math.min(full, 84) : 0) > stickyRoom;
      panel.toggleAttribute('data-cra1-short-rail', shortRail);
      const top = list.getBoundingClientRect().top - list.scrollTop;
      const ends = rows.map(row => row.getBoundingClientRect().bottom - top);
      const visible = expanded ? rows.length : ends.filter(end => end <= remaining + 0.5).length;
      const height = expanded ? (shortRail ? full : Math.max(Math.min(full, 84), remaining)) : (visible ? ends[visible-1] : 0);
      list.style.setProperty('--cra1-fee-height', (expanded ? Math.floor(height) : Math.ceil(height)) + 'px');
      list.dataset.cra1FeeView = expanded ? 'open' : 'preview';
      if (expanded && height < full) list.tabIndex = 0;
      else list.removeAttribute('tabindex');
      rows.forEach((row, index) => row.toggleAttribute('data-cra1-fee-hidden', index >= visible));
      const label = expanded ? '收起明细' : '查看全部 ' + rows.length + ' 项';
      if (button.textContent !== label) button.textContent = label;
      button.setAttribute('aria-expanded', String(expanded));
    }
    function toggle(event) {
      if (button && event.target.closest('[data-cra1-fee-toggle]') === button) {
        expanded = !expanded;
        if (list) list.scrollTop = 0;
        schedule();
      }
    }
    function stop() {
      if (!active) return;
      active = false;
      cancelAnimationFrame(frame);
      frame = 0;
      size?.disconnect();
      changes.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      panel.removeEventListener('click', toggle);
      clearList();
      if (button) button.hidden = true;
      list = button = null;
      expanded = false;
      panel.removeAttribute('data-cra1-fit-quote');
      panel.removeAttribute('data-cra1-short-rail');
      panel.style.removeProperty('--cra1-quote-top');
      panel.style.removeProperty('--cra1-quote-room');
    }
    function resizeMode() {
      if (!desktop.matches) { stop(); return; }
      active = true;
      panel.setAttribute('data-cra1-fit-quote', '');
      size?.observe(panel);
      if (toolbar) size?.observe(toolbar);
      window.addEventListener('scroll', schedule, {passive:true});
      window.addEventListener('resize', schedule);
      panel.addEventListener('click', toggle);
      schedule();
    }
    desktop.addListener(resizeMode);
    resizeMode();
    panels.set(panel, {
      update() { if (active) schedule(); },
      dispose() { desktop.removeListener(resizeMode); stop(); }
    });
  }

  Vue.directive('cra1-quote-fit', {
    inserted: mount,
    componentUpdated(panel) { panels.get(panel)?.update(); },
    unbind(panel) { panels.get(panel)?.dispose(); panels.delete(panel); }
  });
})(window.Vue);
