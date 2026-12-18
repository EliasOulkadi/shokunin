'use strict';

const themeSwitch = document.querySelector('.theme-switch');
if (themeSwitch) {
  const root = document.documentElement;
  const chromeColor = document.querySelector('meta[name="theme-color"]');
  function applyTheme() {
    const theme = themeChoice || (systemDark.matches ? 'dark' : 'light');
    const changed = theme !== root.dataset.theme;
    root.dataset.theme = theme;
    themeSwitch.setAttribute('aria-pressed', String(theme === 'dark'));
    themeSwitch.title = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    chromeColor.content = getComputedStyle(root).getPropertyValue('--paper').trim();
    if (changed) document.dispatchEvent(new Event('themechange'));
  }
  themeSwitch.addEventListener('click', () => {
    themeChoice = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('shokunin:theme', themeChoice); } catch {}
    applyTheme();
  });
  systemDark.addEventListener('change', applyTheme);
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

const search = document.querySelector('#search');
if (search) {
  const results = document.querySelector('#results');
  const domains = Array.from(document.querySelectorAll('.domain'), domain => ({
    domain,
    count: domain.querySelector('.domain-count'),
    cards: domain.querySelectorAll('.skill-card')
  }));

  for (const button of document.querySelectorAll('.skill-trigger')) {
    const body = button.nextElementSibling;
    body.id = 'skill-' + button.parentElement.dataset.name;
    button.setAttribute('aria-controls', body.id);
    const name = button.parentElement.dataset.name;
    button.setAttribute('aria-label', name);
    const description = button.querySelector('.skill-desc');
    description.id = 'summary-' + name;
    button.setAttribute('aria-describedby', description.id);
    const content = body.querySelector('pre');
    content.tabIndex = 0;
    content.setAttribute('role', 'region');
    content.setAttribute('aria-label', name + ' instructions');
    button.addEventListener('click', () => {
      const expanded = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(expanded));
      body.classList.toggle('skill-closed', !expanded);
      if (expanded) enter(body, 'translateY(-5px)', 200);
      button.querySelector('.skill-arrow').textContent = expanded ? '−' : '+';
    });
  }

  function filterSkills() {
    const query = search.value.toLowerCase().trim();
    let total = 0;
    for (const {domain, count, cards} of domains) {
      let visible = 0;
      for (const card of cards) {
        card.hidden = !card.dataset.name.toLowerCase().includes(query);
        if (!card.hidden) visible++;
      }
      domain.hidden = !visible;
      count.textContent = visible + (visible === 1 ? ' skill' : ' skills');
      total += visible;
    }
    results.textContent = !query ? '' : total === 0 ? 'No skills found'
      : total + (total === 1 ? ' skill found' : ' skills found');
  }
  search.addEventListener('input', filterSkills);
  filterSkills();
}

// The same fine lines form the circular engraving and the ribbon of ink.
const rosette = document.querySelector('.rosette');
if (rosette) {
  const waves = document.querySelector('.waves');
  for (let i=0; i<36; i++) {
    const ellipse = document.createElementNS(rosette.namespaceURI, 'ellipse');
    ellipse.setAttribute('rx', '257');
    ellipse.setAttribute('ry', '179');
    ellipse.setAttribute('transform', 'rotate(' + i*5 + ')');
    rosette.append(ellipse);
    const line = document.createElementNS(waves.namespaceURI, 'path');
    line.setAttribute('d', 'M-10 ' + (40+i*6) + ' C320 ' + (-156+i*6) +
      ' 780 ' + (255-i*9) + ' 1210 ' + (40+i*3));
    waves.append(line);
    const reflection = line.cloneNode();
    reflection.setAttribute('transform', 'rotate(180 600 200)');
    waves.append(reflection);
  }
}

const movement = matchMedia('(prefers-reduced-motion: no-preference)');
const easeOut = 'cubic-bezier(.23, 1, .32, 1)';
function enter(node, transform, duration, delay=0) {
  if (!movement.matches || !node.animate) return;
  node.animate([{opacity:.18, transform}, {opacity:1, transform:'none'}],
    {duration, delay, easing:easeOut, fill:'backwards'});
}
const title = document.querySelector('.hero h1');
if (title && movement.matches && title.animate) {
  title.setAttribute('aria-label', title.textContent);
  const letters = Array.from(title.textContent, (char, i)=>{
    const glyph=document.createElement('span');
    glyph.textContent=char;
    glyph.setAttribute('aria-hidden','true');
    glyph.style.display='inline-block';
    glyph.style.transformOrigin='center bottom';
    enter(glyph,'perspective(400px) translateY(.23em) rotateX(-37deg)',630,Math.round(205*(1-Math.pow(.75,i))));
    return glyph;
  });
  title.replaceChildren(...letters);
}
if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries=>{
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      reveal.unobserve(target);
      if (target.matches('.bench-chart')) {
        target.querySelectorAll('.bench-bar').forEach((bar,i)=>{
          bar.style.transformOrigin='left';
          enter(bar,'scaleX(.04)',740,[0,70,120,165][Math.floor(i/2)]);
        });
      } else if (target.matches('.runtimes')) {
        [...target.children].forEach((item,i)=>enter(item,'translateY(14px)',380,[0,65,112,150,184,215][i]));
      } else if (target.matches('.features')) {
        [...target.children].forEach((item,i)=>enter(item,'translateY(18px)',520,[0,80,135][i]));
      } else {
        enter(target,'translateY(22px)',560);
      }
    }
  },{rootMargin:'0px 0px -4% 0px'});
  document.querySelectorAll('.section h2,.features,.runtimes,.stats-line,.bench-chart,.bench-highlight,.domain-title').forEach(node=>reveal.observe(node));
}
document.querySelectorAll('details').forEach(item=>item.addEventListener('toggle',()=>{
  if (item.open) enter(item.querySelector('.faq-a'),'translateY(-5px)',210);
}));

// Move the engraved lines only as the band crosses the viewport.
const band = document.querySelector('.waves');
if (band) {
  let pending = false;
  function moveBand() {
    pending = false;
    const rect = band.parentElement.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > innerHeight) return;
    const progress = (innerHeight - rect.top) / (innerHeight + rect.height);
    band.style.transform = 'translateY(' + (progress * 16 - 8) + '%)';
  }
  window.addEventListener('scroll', () => {
    if (movement.matches && !pending) {
      pending = true;
      requestAnimationFrame(moveBand);
    }
  }, {passive:true});
  movement.addEventListener('change', () => { band.style.transform = ''; });
}
