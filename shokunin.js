'use strict';

const themeSwitch = document.querySelector('.theme-switch');
if (themeSwitch) {
  const root = document.documentElement;
  const chromeColor = document.querySelector('meta[name="theme-color"]');
  function applyTheme() {
    const theme = themeChoice || 'light';
    const changed = theme !== root.dataset.theme;
    root.dataset.theme = theme;
    themeSwitch.setAttribute('aria-pressed', String(theme === 'dark'));
    themeSwitch.title = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    chromeColor.content = getComputedStyle(root).getPropertyValue('--paper').trim();
    if (changed) document.dispatchEvent(new Event('themechange'));
  }
  let themeTransition;
  let pendingTheme;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Keep the old snapshot intact while the new palette expands over it.
  const transitionStyle = document.createElement('style');
  transitionStyle.textContent = `
    ::view-transition-group(root) { animation-duration: 550ms; }
    ::view-transition-old(root), ::view-transition-new(root) {
      animation: none;
      mix-blend-mode: normal;
    }
    ::view-transition-new(root) { z-index: 1; }
  `;
  document.head.append(transitionStyle);
  themeSwitch.addEventListener('click', event => {
    const nextTheme = (pendingTheme || root.dataset.theme) === 'dark' ? 'light' : 'dark';
    const changeTheme = () => {
      themeChoice = nextTheme;
      try { localStorage.setItem('shokunin:theme', themeChoice); } catch {}
      applyTheme();
    };
    if (themeTransition) {
      themeTransition.skipTransition();
      themeTransition = null;
    }
    pendingTheme = nextTheme;
    if (motion.matches) {
      changeTheme();
      pendingTheme = null;
      return;
    }
    const bounds = themeSwitch.getBoundingClientRect();
    const x = event.detail ? event.clientX : bounds.left + bounds.width / 2;
    const y = event.detail ? event.clientY : bounds.top + bounds.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    if (typeof document.startViewTransition === 'function') {
      const transition = document.startViewTransition(changeTheme);
      themeTransition = transition;
      transition.ready.then(() => {
        if (themeTransition !== transition) return;
        try {
          root.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
            { duration: 550, easing: 'cubic-bezier(.22, 1, .36, 1)', pseudoElement: '::view-transition-new(root)' }
          );
        } catch { transition.skipTransition(); }
      }, () => {});
      const clear = () => {
        if (themeTransition === transition) {
          themeTransition = null;
          pendingTheme = null;
        }
      };
      transition.finished.then(clear, clear);
      return;
    }
    changeTheme();
    pendingTheme = null;
    themeSwitch.animate(
      [{ transform: 'rotate(-35deg) scale(.8)' }, { transform: 'rotate(8deg) scale(1.08)' }, { transform: 'rotate(0) scale(1)' }],
      { duration: 420, easing: 'cubic-bezier(.22, 1, .36, 1)' }
    );
  });
  function syncTheme() {
    try {
      const value = localStorage.getItem('shokunin:theme');
      themeChoice = value === 'dark' || value === 'light' ? value : null;
    } catch {}
    applyTheme();
  }
  window.addEventListener('storage', event => {
    if (event.key === 'shokunin:theme' || event.key === null) syncTheme();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) syncTheme();
  });
  applyTheme();
  themeSwitch.hidden = false;
}

for (const button of document.querySelectorAll('.copy')) {
  const command = button.parentElement.querySelector('code');
  const status = button.nextElementSibling;
  let reset;
  button.hidden = false;
  button.addEventListener('click', async () => {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(command.textContent);
      status.textContent = 'Copied';
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(command);
      status.textContent = 'Command selected. Copy manually.';
    }
    reset = setTimeout(() => { status.textContent = ''; }, 2500);
  });
}

const mast = document.querySelector('.mast');
const menu = mast.querySelector('.menu');
menu.hidden = false;
function toggleMenu(open) {
  mast.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.addEventListener('click', () => toggleMenu(!mast.classList.contains('open')));
document.addEventListener('click', e => {
  if (!mast.contains(e.target) || e.target.closest('a')) toggleMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && mast.classList.contains('open')) {
    toggleMenu(false);
    menu.focus();
  }
});
mast.addEventListener('focusout', e => {
  if (e.relatedTarget && !mast.contains(e.relatedTarget)) toggleMenu(false);
});

const client = document.querySelector('#client');
if (client) {
  const os = document.querySelector('#os');
  const [install, connect] = document.querySelectorAll('.command code');
  const access = document.querySelector('#access');
  const help = access.textContent;
  function refreshSetup(event) {
    install.textContent = os.value === 'windows' ? '.\\install.ps1' : 'bash install.sh';
    const windows = os.value === 'windows';
    const python = windows ? 'python' : 'python3';
    const script = windows ? '$HOME\\.shokunin\\memory\\mcp-server.py' : '~/.shokunin/memory/mcp-server.py';
    const test = windows ? 'Test-Path "' + script + '"' : 'test -f ' + script + ' && echo "Server installed"';
    const args = python + ' ' + (windows ? '"' + script + '"' : script);
    const commands = {
      codex: 'codex mcp add shokunin -- ' + args,
      claude: 'claude mcp add --transport stdio shokunin -- ' + args,
      opencode: 'opencode mcp list',
      gemini: 'gemini mcp add shokunin ' + args,
      cursor: test, vscode: test, 'claude-desktop': test
    };
    connect.textContent = commands[client.value];
    for (const link of document.querySelectorAll('[data-client]')) {
      if (link.dataset.client === client.value) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
    const instructions = {
      opencode: 'The full installer supplies an OpenCode configuration. Verify that memory appears in the list before use.',
      vscode: 'Check the file, then use MCP: Add Server in VS Code. Choose stdio and enter the Python command below.',
      cursor: 'Check the file, then add a local stdio server in Cursor’s MCP settings using the command below.',
      'claude-desktop': 'Check the file, then add a local MCP server in Claude Desktop’s developer settings using the command below.'
    };
    access.textContent = instructions[client.value] || help;
    if (commands[client.value] === test) {
      const example = document.createElement('code');
      example.textContent = args;
      access.append(document.createElement('br'),example,document.createElement('br'),'Use absolute paths to Python and the script in desktop settings.');
    }
    if (event) replay((event.target === os ? install : connect).parentElement, 'changed');
    for (const msg of document.querySelectorAll('.feedback')) msg.textContent = '';
  }
  if (/Windows/i.test(navigator.userAgent)) os.value = 'windows';
  for (const select of [client, os]) select.addEventListener('change', refreshSetup);
  for (const link of document.querySelectorAll('[data-client]')) {
    link.addEventListener('click', () => {
      client.value = link.dataset.client;
      refreshSetup();
    });
  }
  refreshSetup();
}

// The same source table serves as the no-script version and the chart data.
function replay(element, name = 'play') {
  element.classList.remove(name);
  // A second choice can interrupt the previous transition.
  void element.offsetWidth;
  element.classList.add(name);
}

for (const table of document.querySelectorAll('.report table')) {
  const tabs = document.createElement('div');
  tabs.className = 'metric';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Compare search results');
  const headings = [...table.tHead.rows[0].cells].slice(1);
  const report = table.closest('.report');
  const cells = [...table.querySelectorAll('td')];

  function compare(column) {
    for (const [i, tab] of [...tabs.children].entries()) {
      tab.setAttribute('aria-pressed', String(i === column));
      headings[i].hidden = i !== column;
    }
    for (const cell of cells) cell.hidden = cell.cellIndex !== column + 1;
    replay(report);
  }

  headings.forEach((heading, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = heading.textContent;
    button.addEventListener('click', () => compare(i));
    tabs.append(button);
  });
  for (const cell of cells) {
    const [hits, total] = cell.textContent.split('/').map(Number);
    const stat = document.createElement('span');
    stat.className = 'stat';
    const score = document.createElement('span');
    score.className = 'score';
    score.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < total; i++) {
      const tick = document.createElement('i');
      tick.style.setProperty('--i', i);
      if (i >= hits) tick.className = 'miss';
      score.append(tick);
    }
    stat.append(score, cell.textContent);
    cell.replaceChildren(stat);
  }
  table.before(tabs);
  table.classList.add('comparing');
  compare(0);
  report.classList.remove('play');
}

// The four engraved patterns are shared by the library and the chapter openings.
function printCover(art, id) {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 32; i++) {
    const t = i / 31;
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    shape.style.setProperty('--i', i);
    if (id === 'docker') {
      shape.setAttribute('d', 'M-119 0 0 -49 119 0 0 49Z');
      shape.setAttribute('transform', 'translate(0 ' + (66 - 132*t) + ')');
      shape.setAttribute('fill', i >= 13 && i < 18 ? 'var(--accent)' : 'var(--panel)');
      if (i >= 13 && i < 18) shape.setAttribute('stroke', 'var(--accent)');
    } else if (id === 'playwright') {
      shape.setAttribute('d', 'M-85 -63h170v126h-170Z');
      shape.setAttribute('transform', 'rotate(' + (90*t) + ') scale(' + (1.13-.84*t) + ')');
      if (i > 24) shape.setAttribute('stroke', 'var(--accent)');
    } else if (id === 'impeccable') {
      shape.setAttribute('d', 'M-111 0a111 36 0 1 0 222 0a111 36 0 1 0 -222 0');
      shape.setAttribute('transform', 'rotate(' + (i*180/32) + ')');
      if (i % 8 === 0) shape.setAttribute('stroke', 'var(--accent)');
    } else {
      const y = 44 - 104*t;
      shape.setAttribute('d', 'M-132 '+y+'c56 0 61 113 132 21s77 -21 132 -21');
      if (i >= 12 && i < 18) shape.setAttribute('stroke', 'var(--accent)');
    }
    fragment.append(shape);
  }
  art.replaceChildren(fragment);
}

const plate = document.querySelector('.catalog .print');
if (plate) printCover(plate, plate.dataset.print);

const editions = document.querySelector('.editions');
if (editions) {
  const book = editions.querySelector('.book');
  const art = book.querySelector('svg');
  const open = book.querySelector('.open-guide');
  const guides = [...document.querySelectorAll('.shortlist a')];
  const count = editions.querySelector('.book-nav span');
  let current = -1;

  function show(index) {
    if (current === index) return;
    current = index;
    const guide = guides[index];
    const id = guide.hash.slice(1);
    guides.forEach((link, i) => link.toggleAttribute('data-active', i === index));
    open.href = guide.getAttribute('href');
    open.firstElementChild.textContent = id;
    open.setAttribute('aria-label', 'Read the ' + id + ' guide');
    count.textContent = (index + 1) + ' / ' + guides.length;
    printCover(art, id);
    replay(book, 'turn');
  }

  guides.forEach((link,i) => {
    link.addEventListener('focus', () => show(i));
    link.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') show(i);
    });
  });
  editions.querySelectorAll('button').forEach((button, i) => {
    button.addEventListener('click', () => show((current + (i ? 1 : -1) + guides.length) % guides.length));
  });
  editions.hidden = false;
  show(0);
  book.classList.remove('turn');
}

// Play each demonstration when it is first readable, even after a deep link.
const demonstrations = document.querySelectorAll('.routing, .report, .book');
if ('IntersectionObserver' in window && demonstrations.length) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const item = entry.target;
      item.classList.add(item.matches('.book') ? 'turn' : 'play');
      observer.unobserve(item);
    }
  }, {threshold: .18});
  demonstrations.forEach(item => observer.observe(item));
}

// Display the instructions first. The source view and clipboard retain the
// front matter, so a copied guide can still be saved as SKILL.md.
function prepareGuide(guide) {
  const block = guide.querySelector('pre');
  const source = block.textContent;
  const instructions = source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n\s*/, '');
  const toolbar = document.createElement('div');
  toolbar.className = 'guide-tools';
  const toggle = document.createElement('button');
  const copy = document.createElement('button');
  copy.textContent = 'Copy SKILL.md';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  toolbar.append(toggle, status, copy);
  block.before(toolbar);

  function showSource(full) {
    toggle.textContent = full ? 'Read instructions' : 'View source';
    block.textContent = full ? source : instructions;
    block.scrollTop = 0;
  }
  showSource(false);
  toggle.addEventListener('click', () => showSource(block.textContent !== source));
  let timer;
  copy.addEventListener('click', async () => {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(source);
      status.textContent = 'Copied';
    } catch {
      showSource(true);
      window.getSelection().selectAllChildren(block);
      status.textContent = 'Selected';
    }
    timer = setTimeout(() => { status.textContent = ''; }, 2500);
  });
}

const filters = document.querySelector('.filters');
if (filters) {
  const search = filters.querySelector('input');
  const select = filters.querySelector('select');
  const results = filters.querySelector('output');
  const skills = search.id === 'search';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'clear';
  reset.textContent = 'Clear';
  reset.setAttribute('aria-label', 'Clear search and filters');
  filters.append(reset);
  const normalize = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const groups = Array.from(document.querySelectorAll('.domain'), domain => {
    const title = domain.querySelector('h2').textContent;
    if (skills) select.add(new Option(title, title));
    const items = Array.from(domain.querySelectorAll('details'), item => ({
      item,
      category: skills ? title : item.dataset.outcome,
      words: normalize(skills
        ? title + ' ' + item.querySelector('summary').textContent + ' ' + item.id.replaceAll('-', ' ')
        : item.textContent)
    }));
    return { domain, items };
  });
  function filter(event) {
    // When filtering far down the list, show the first match below the toolbar.
    const pinned = event && filters.getBoundingClientRect().top <= 0;
    const terms = normalize(search.value).split(/\s+/);
    let count = 0;
    for (const {domain, items} of groups) {
      const previous = count;
      for (const {item, category, words} of items) {
        item.hidden = !!(select?.value && category !== select.value) || !terms.every(term => words.includes(term));
        if (!item.hidden) count++;
      }
      domain.hidden = count === previous;
    }
    const label = skills ? 'skill' : 'result';
    results.textContent = count ? count + ' ' + label + (count === 1 ? '' : 's') : 'No matches';
    reset.hidden = !search.value && !select?.value;
    if (pinned) {
      const top = filters.previousElementSibling.getBoundingClientRect().bottom + scrollY;
      window.scrollTo({top, behavior: 'instant'});
    }
  }
  search.setAttribute('aria-keyshortcuts', '/');
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.closest('input, textarea, select, [contenteditable]')) return;
    event.preventDefault();
    search.focus();
    search.select();
  });
  search.addEventListener('input', filter);
  select?.addEventListener('change', filter);
  reset.addEventListener('click', event => {
    search.value = '';
    if (select) select.value = '';
    filter(event);
    search.focus({preventScroll: true});
  });
  function openSkill() {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.matches('#catalog details')) {
      search.value = select.value = '';
      filter();
      target.open = true;
      target.scrollIntoView();
    }
  }
  filter();
  if (skills) {
    for (const guide of document.querySelectorAll('#catalog details')) {
      guide.addEventListener('toggle', () => prepareGuide(guide), {once: true});
    }
    window.addEventListener('hashchange', openSkill);
    openSkill();
  }
}

const form = document.querySelector('#save-note');
if (form) {
  const lookup = document.querySelector('#lookup');
  const decision = document.querySelector('#decision');
  const notes = document.querySelector('#notes');
  const found = document.querySelector('#found');
  const examples = [...notes.children];
  function filterNotes() {
    const term = lookup.value.trim().toLowerCase();
    let count = 0;
    for (const note of notes.children) {
      note.hidden = !note.textContent.toLowerCase().includes(term);
      if (!note.hidden) count++;
    }
    found.textContent = count ? count + (count === 1 ? ' note' : ' notes') : 'No notes match this text.';
  }
  decision.addEventListener('input', () => decision.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = decision.value.trim();
    if (!text) {
      decision.setCustomValidity('Enter a decision to save.');
      decision.reportValidity();
      return;
    }
    const note = document.createElement('li');
    const source = document.createElement('code');
    note.className = 'saved';
    source.textContent = 'Session 1';
    const value = document.createElement('p');
    value.textContent = text;
    note.append(source,value);
    notes.prepend(note);
    decision.value = lookup.value = '';
    filterNotes();
    found.textContent = 'Saved in this tab. ' + found.textContent;
    lookup.focus();
  });
  lookup.addEventListener('input', filterNotes);
  document.querySelector('#reset-notes').addEventListener('click', () => {
    notes.replaceChildren(...examples);
    form.reset();
    decision.setCustomValidity('');
    lookup.value = '';
    filterNotes();
    decision.focus();
  });
  filterNotes();
}
