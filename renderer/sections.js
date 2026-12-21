'use strict';
// One category of settings on screen at a time. The controls stay where they are in the document; the
// categories that are not selected are simply not displayed, so ids, listeners and values are untouched.
(function (root) {
  const groups = [];
  let sequence = 0;
  const dictionary = (key) => (typeof t === 'function' ? t(key) : key);

  function remember(name, index) {
    const k='waveframe.section.'+name;
    if(typeof WaveframeBackup!=='undefined')WaveframeBackup.persist(localStorage,k,String(index));
    else try{if(localStorage.getItem(k)!==String(index))localStorage.setItem(k,String(index));}catch{}
  }
  function recall(name, count) {
    try { const n = Number(localStorage.getItem('waveframe.section.' + name)); return Number.isInteger(n) && n >= 0 && n < count ? n : 0; } catch { return 0; }
  }

  // items: [{ key: 'dictionary.key', elements: [Element, ...], onShow? }]. The tab row is placed before the first element.
  function mount(name, items) {
    const list = items.map((item) => ({ key: item.key, onShow: item.onShow, elements: item.elements.filter(Boolean) })).filter((item) => item.elements.length);
    const old = groups.find((g) => g.name === name);
    const selectedKey = old?.list[old.selected]?.key;
    const same = old && old.nav.isConnected && old.list.length === list.length &&
      old.list.every((item, i) => item.key === list[i].key && item.onShow === list[i].onShow &&
        item.elements.length === list[i].elements.length &&
        item.elements.every((element, j) => element === list[i].elements[j]));
    if (same) return old;
    // Retire the old row and release only the panels it owned. A removed
    // category must not remain hidden or lose its original details summary.
    for (let i = groups.length - 1; i >= 0; i--) {
      const group = groups[i];
      if (group.nav.isConnected && group.name !== name) continue;
      for (const item of group.list) for (const element of item.elements) {
        if (element.dataset.section !== group.name) continue;
        element.classList.remove('sec-off', 'sec-panel');
        delete element.dataset.section;
        if (element.dataset.sectionGeneratedId === group.name) {
          element.removeAttribute('id'); delete element.dataset.sectionGeneratedId;
        }
      }
      group.nav.remove();
      groups.splice(i, 1);
    }
    if (list.length < 2) return null;
    const first = list[0].elements[0];
    const nav = document.createElement('div');
    nav.className = 'sec-nav'; nav.setAttribute('role', 'tablist'); nav.dataset.sections = name;
    const group = { name, nav, list, tabs: [], selected: 0, overview: null };
    const select = (index) => {
      group.selected = index;
      list.forEach((item, j) => {
        const on = group.overview ? group.overview.has(item.key) : j === index;
        for (const element of item.elements) { element.classList.toggle('sec-off', !on); if (on && element.tagName === 'DETAILS') element.open = true; }
        const selected=j===index;
        group.tabs[j].setAttribute('aria-selected', String(selected)); group.tabs[j].tabIndex = selected&&!group.overview ? 0 : -1; group.tabs[j].classList.toggle('active', selected);
      });
      if(!group.overview&&list[index].onShow)list[index].onShow();
    };
    group.select = (index) => {
      if (!Number.isInteger(index) || index < 0 || index >= list.length || !group.nav.isConnected || group.overview) return;
      select(index); remember(name, index);
    };
    // Overview is a presentation mode over existing elements, not a second
    // set of controls. It preserves the selected advanced category.
    group.setOverview = keys => {
      if(!group.nav.isConnected)return false;
      if(keys!==null&&(!Array.isArray(keys)||!keys.length||keys.some(key=>!list.some(item=>item.key===key))))return false;
      group.overview=keys===null?null:new Set(keys);
      group.nav.hidden=!!group.overview;
      select(group.selected);
      return true;
    };
    group.containsOverviewTarget = target => !!(target&&group.overview&&list.some(item=>group.overview.has(item.key)&&item.elements.some(element=>element===target||element.contains(target))));
    list.forEach((item, index) => {
      const tab = document.createElement('button');
      tab.type = 'button'; tab.className = 'sec-tab'; tab.setAttribute('role', 'tab'); tab.id = 'secTab' + (++sequence);
      tab.setAttribute('data-i18n', item.key); tab.textContent = dictionary(item.key);
      for (const element of item.elements) {
        element.classList.add('sec-panel'); element.dataset.section = name;
        if (!element.id) { element.id='secPanel'+(++sequence); element.dataset.sectionGeneratedId=name; }
      }
      tab.setAttribute('aria-controls',item.elements.map(element=>element.id).join(' '));
      tab.addEventListener('click', () => group.select(index));
      group.tabs.push(tab); nav.append(tab);
    });
    nav.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      let next = step ? (group.selected + step + list.length) % list.length : event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault(); event.stopPropagation(); group.select(next); group.tabs[next].focus(); group.tabs[next].scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'instant'});
    });
    first.parentNode.insertBefore(nav, first);
    groups.push(group);
    const retained = list.findIndex((item) => item.key === selectedKey);
    group.select(retained >= 0 ? retained : old ? 0 : recall(name, list.length));
    return group;
  }

  // Select every category on the way to an element, so that search results and shortcuts can show it.
  function reveal(target) {
    if (!target) return false;
    let found = false;
    for (const group of groups) {
      if (!group.nav.isConnected) continue;
      const index = group.list.findIndex((item) => item.elements.some((element) => element === target || element.contains(target)));
      if (index >= 0) {
        if(group.overview){if(group.containsOverviewTarget(target))found=true;continue;}
        group.select(index); found = true;
      }
    }
    return found;
  }

  root.OpsisSections = { mount, reveal };
})(typeof window !== 'undefined' ? window : globalThis);
