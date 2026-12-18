'use strict';

const themeSwitch = document.querySelector('.theme-switch');
if (themeSwitch) {
  const root = document.documentElement;
  const chromeColor = document.querySelector('meta[name="theme-color"]');
  function applyTheme() {
    const theme = themeChoice || 'dark';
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
  function refreshSetup() {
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

const search = document.querySelector('#search');
if (search) {
  const category = document.querySelector('#category');
  const results = document.querySelector('#results');
  const normalize = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const domains = Array.from(document.querySelectorAll('.domain'), domain => {
    const title = domain.querySelector('h2').textContent;
    category.add(new Option(title, title));
    const items = Array.from(domain.querySelectorAll('details'), item => ({
      item, words: normalize(title + ' ' + item.querySelector('summary').innerText + ' ' + item.id.replaceAll('-', ' '))
    }));
    return { domain, title, items };
  });
  function filter() {
    const terms = normalize(search.value).split(/\s+/);
    let count = 0;
    for (const {domain, title, items} of domains) {
      const previous = count;
      for (const {item, words} of items) {
        item.hidden = (category.value !== '' && category.value !== title) || !terms.every(term => words.includes(term));
        if (!item.hidden) count++;
      }
      domain.hidden = count === previous;
    }
    results.textContent = count ? count + (count === 1 ? ' skill' : ' skills') : 'No matches. Try a shorter search.';
  }
  search.addEventListener('input', filter);
  category.addEventListener('change', filter);
  function openSkill() {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.matches('#catalog details')) {
      search.value = category.value = '';
      filter();
      target.open = true;
      target.scrollIntoView();
    }
  }
  window.addEventListener('hashchange', openSkill);
  filter();
  openSkill();
}

const filterBox = document.querySelector('#filter');
if (filterBox) {
  const outcome = document.querySelector('#outcome');
  const matches = document.querySelector('#matches');
  const groups = [...document.querySelectorAll('.domain')];
  const clean = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
  function filterRows() {
    const terms = clean(filterBox.value).split(/\s+/);
    let count = 0;
    for (const group of groups) {
      const previous = count;
      for (const row of group.querySelectorAll('details')) {
        const words = clean(row.textContent);
        row.hidden = (outcome?.value && outcome.value !== row.dataset.outcome) || !terms.every(term => words.includes(term));
        if (!row.hidden) count++;
      }
      group.hidden = previous === count;
    }
    matches.textContent = count ? count + (count === 1 ? ' result' : ' results') : 'No matches. Try a shorter search.';
  }
  filterBox.addEventListener('input', filterRows);
  outcome?.addEventListener('change', filterRows);
  filterRows();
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
