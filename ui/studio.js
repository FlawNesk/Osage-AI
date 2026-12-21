/* Decorative elements only. The host owns the UI, its preferences and all actions. */
(() => {
  'use strict';

  // One train cycle after the last interaction. No repeating timer while idle.
  // This only affects decoration, never playback, busy indicators or the intro.
  function ambientMotion() {
    const root = document.documentElement;
    const delay = 48000;
    let timer = 0, deadline = 0, blocked = false;
    function suspend() {
      clearTimeout(timer);
      timer = 0;
      root.setAttribute('data-ambient-paused', '');
    }
    function check() {
      const remaining = deadline - performance.now();
      if (remaining > 0) timer = setTimeout(check, remaining);
      else suspend();
    }
    function wake() {
      if (blocked) return;
      deadline = performance.now() + delay;
      if (timer) return;
      root.removeAttribute('data-ambient-paused');
      timer = setTimeout(check, delay);
    }
    function visibility() {
      blocked = document.hidden || !!document.querySelector('dialog[open]:not(.om-map)');
      if (blocked) suspend();
      else wake();
    }
    for (const type of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focus'])
      window.addEventListener(type, wake, {passive: true});
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('toggle', e => {
      if (e.target.tagName === 'DIALOG') visibility();
    }, true);
    visibility();
  }

  function mount() {
    const body = document.body;
    if (!body || body.dataset.mounted) return;
    body.dataset.mounted='1';
    body.classList.add('studio');
    ambientMotion();

    const svgNS = 'http://www.w3.org/2000/svg';
    function art(parent, tag, attributes) {
      const node = document.createElementNS(svgNS, tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      parent.append(node);
      return node;
    }
    function illustration(parent, name, box) {
      return art(parent, 'svg', {
        class: 'studio-' + name, viewBox: box, 'aria-hidden': 'true', focusable: 'false'
      });
    }

    // Two pressings of the same label. Leave the landscape and interactive plush in place.
    const stage = document.querySelector('.stage');
    const paper = document.querySelector('#empty .paper');
    if (stage || paper) {
      const disc = illustration(stage || paper, 'record', '-220 -220 440 440');
      // Keep #art and the optional 3D canvas adjacent for the intro reveal.
      if (paper) paper.prepend(disc);
      const vinyl = art(disc, 'g', {class: 'studio-vinyl'});
      art(vinyl, 'circle', {r: 180, fill: 'currentColor'});
      const lines = art(vinyl, 'g', {fill: 'none', stroke: '#161416', opacity: .27});
      for (let r = 77; r < 178; r += 3) {
        art(lines, 'circle', {r, 'stroke-width': r % 21 === 2 ? 2.1 : .65});
      }
      art(vinyl, 'circle', {r: 74, fill: '#f5efe1'});
      art(vinyl, 'circle', {r: 67, fill: 'none', stroke: 'currentColor'});
      art(vinyl, 'circle', {r: 10, fill: '#242225'});
      art(vinyl, 'path', {
        d: 'M-70 -166 A180 180 0 0 1 3 -180 L0 -75 A75 75 0 0 0 -29 -69Z M70 166 A180 180 0 0 1 -3 180 L0 75 A75 75 0 0 0 29 69Z',
        fill: '#fff', opacity: .14
      });
      const rim = art(disc, 'g', {fill: 'none', stroke: 'var(--record-rim)'});
      art(rim, 'circle', {r: 188, opacity: .75});
      art(rim, 'circle', {r: 196, 'stroke-width': 6, 'stroke-dasharray': '1.2 9.06', opacity: .78});
      art(rim, 'circle', {r: 205, 'stroke-width': 3, 'stroke-dasharray': '118 526', transform: 'rotate(-40)'});
      const spark = 'M0 -17 Q1 -2 14 0 Q1 2 0 17 Q-1 2 -14 0 Q-1 -2 0 -17Z';
      for (const transform of ['translate(-155 -135)', 'translate(-135 -154) scale(.46)', 'translate(165 123) scale(.8)']) {
        art(disc, 'path', {d: spark, transform, fill: 'var(--record-rim)'});
      }
      art(disc, 'path', {
        d: 'M-10 8v-24l24 -5v24a6 4 0 1 1 -3 -3v-14l-18 4v16a6 4 0 1 1 -3 -3z',
        transform: 'translate(146 -86) rotate(12)', fill: 'var(--record-rim)'
      });
    }

    // A fixed waveform keeps the composition intact with effects switched off.
    for (const host of document.querySelectorAll('.station-id i, .p-brand, .rotulo-sessoes, .caption')) {
      const wave = illustration(host, 'wave', '0 0 148 28');
      wave.setAttribute('preserveAspectRatio', 'none');
      const levels = [2,4,7,3,5,11,14,6,3,6,9,4,2,5,8,4,3,6,10,6,5,12,8,6,3,5,7,2,3,5,8,12,6,4,6,3,2];
      levels.forEach((h, i) => {
        art(wave, 'rect', {x: i * 4 + 1, y: 14 - h, width: 2, height: h * 2, rx: 1,
          fill: 'currentColor', style: 'animation-delay:-' + (i % 7) * .13 + 's'});
      });
    }

    // Small, damped movement on the artwork. No continuous rendering loop at rest.
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    const portrait = document.querySelector('.portrait');
    const record = stage?.querySelector('.studio-record');
    if (!portrait || !record) return;
    let frame = 0, previous = 0;
    const axes = [{x: 0, v: 0, target: 0}, {x: 0, v: 0, target: 0}];
    const enabled = () => !reduce.matches && body.dataset.efeitos !== 'false' &&
      body.dataset.paralaxe !== 'false' && !document.hidden && body.dataset.safe !== 'true' &&
      (body.dataset.tema !== 'ciclone' || body.classList.contains('wall-on'));
    function reset() {
      cancelAnimationFrame(frame);
      previous = frame = 0;
      for (const a of axes) a.x = a.v = a.target = 0;
      record.style.removeProperty('translate');
    }
    function animate(now) {
      if (!enabled()) return reset();
      const dt = previous ? Math.min(.032, (now - previous) / 1000) : .016;
      previous = now;
      for (const a of axes) {
        a.v += ((a.target - a.x) * 135 - a.v * 17) * dt;
        a.x += a.v * dt;
      }
      record.style.translate = axes.map(a => a.x.toFixed(2) + 'px').join(' ');
      frame = axes.some(a => Math.abs(a.v) + Math.abs(a.target - a.x) > .04)
        ? requestAnimationFrame(animate) : 0;
      if (!frame) previous = 0;
    }
    function follow(x, y) {
      axes[0].target = x;
      axes[1].target = y;
      if (!frame) frame = requestAnimationFrame(animate);
    }
    portrait.addEventListener('pointermove', event => {
      if (!enabled() || event.pointerType === 'touch') return;
      const box = portrait.getBoundingClientRect();
      follow((.5 - (event.clientX - box.left) / box.width) * 32,
        (.5 - (event.clientY - box.top) / box.height) * 24);
    }, {passive: true});
    portrait.addEventListener('pointerleave', () => { if (enabled()) follow(0, 0); });
    reduce.addEventListener('change', reset);
    document.addEventListener('visibilitychange', reset);
    window.addEventListener('blur', reset);
    new MutationObserver(reset).observe(body, {attributes: true,
      attributeFilter: ['data-efeitos', 'data-paralaxe', 'data-tema']});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once: true});
  else mount();
})();
