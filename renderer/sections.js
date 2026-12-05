'use strict';
// One category of settings on screen at a time. The controls stay where they are in the document; the
// categories that are not selected are simply not displayed, so ids, listeners and values are untouched.
(function (root) {
  const groups = [];
  let sequence = 0;
  const dictionary = (key) => (typeof t === 'function' ? t(key) : key);

  function remember(name, index) {
    try { const k = 'waveframe.section.' + name; if (localStorage.getItem(k) !== String(index)) localStorage.setItem(k, String(index)); } catch { /* storage unavailable */ }
  }
  function recall(name, count) {
    try { const n = Number(localStorage.getItem('waveframe.section.' + name)); return Number.isInteger(n) && n >= 0 && n < count ? n : 0; } catch { return 0; }
  }

  // items: [{ key: 'dictionary.key', elements: [Element, ...], onShow? }]. The tab row is placed before the first element.
  function mount(name, items) {
    const list = items.map((item) => ({ key: item.key, onShow: item.onShow, elements: item.elements.filter(Boolean) })).filter((item) => item.elements.length);
    if (list.length < 2) return null;
    const first = list[0].elements[0];
    const flat = (rows) => rows.flatMap((item) => item.elements);
    const old = groups.find((g) => g.name === name);
    if (old && old.nav.isConnected && flat(old.list).length === flat(list).length && flat(old.list).every((element, i) => element === flat(list)[i])) return old;
    // a rebuilt panel replaces its earlier tab row
    for (let i = groups.length - 1; i >= 0; i--) if (!groups[i].nav.isConnected || groups[i].name === name) { groups[i].nav.remove(); groups.splice(i, 1); }
    const nav = document.createElement('div');
    nav.className = 'sec-nav'; nav.setAttribute('role', 'tablist'); nav.dataset.sections = name;
    const group = { name, nav, list, tabs: [], selected: 0 };
    const select = (index) => {
      group.selected = index;
      list.forEach((item, j) => {
        const on = j === index;
        for (const element of item.elements) { element.classList.toggle('sec-off', !on); if (on && element.tagName === 'DETAILS') element.open = true; }
        if (on && item.onShow) item.onShow();
        group.tabs[j].setAttribute('aria-selected', String(on)); group.tabs[j].tabIndex = on ? 0 : -1; group.tabs[j].classList.toggle('active', on);
      });
    };
    group.select = (index) => { select(index); remember(name, index); };
    list.forEach((item, index) => {
      const tab = document.createElement('button');
      tab.type = 'button'; tab.className = 'sec-tab'; tab.setAttribute('role', 'tab'); tab.id = 'secTab' + (++sequence);
      tab.setAttribute('data-i18n', item.key); tab.textContent = dictionary(item.key);
      for (const element of item.elements) { element.classList.add('sec-panel'); element.dataset.section = name; }
      tab.addEventListener('click', () => group.select(index));
      group.tabs.push(tab); nav.append(tab);
    });
    nav.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      let next = step ? (group.selected + step + list.length) % list.length : event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault(); event.stopPropagation(); group.select(next); group.tabs[next].focus();
    });
    first.parentNode.insertBefore(nav, first);
    groups.push(group);
    select(recall(name, list.length));
    return group;
  }

  // Select every category on the way to an element, so that search results and shortcuts can show it.
  function reveal(target) {
    if (!target) return false;
    let found = false;
    for (const group of groups) {
      if (!group.nav.isConnected) continue;
      const index = group.list.findIndex((item) => item.elements.some((element) => element === target || element.contains(target)));
      if (index >= 0) { group.select(index); found = true; }
    }
    return found;
  }

  root.OpsisSections = { mount, reveal };
})(typeof window !== 'undefined' ? window : globalThis);
