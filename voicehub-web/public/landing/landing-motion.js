/*
 * VoiceHub landing page motion (GSAP + ScrollTrigger), added on top of the
 * design kit's own layer (hero entrance, card loops, the liquid headline).
 * Everything here is skipped under reduced motion, so the page stays whole.
 */
(function () {
  if (!window.gsap || !window.ScrollTrigger) return;
  const gsap = window.gsap;
  gsap.registerPlugin(window.ScrollTrigger);

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  document.documentElement.classList.add('vh-motion');
  if (reduce) return;

  const ease = 'power3.out';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  // Wrap each word of an element in a mask, keeping inner spans (the grey run-on).
  function splitWords(el) {
    if (el.dataset.vhSplit) return $$('.vh-w > span', el);
    const walk = (node) => {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType === 3) {
          const parts = child.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach((p) => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            const outer = document.createElement('span');
            outer.className = 'vh-w';
            const inner = document.createElement('span');
            inner.textContent = p;
            outer.appendChild(inner);
            frag.appendChild(outer);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1) {
          walk(child);
        }
      });
    };
    walk(el);
    el.dataset.vhSplit = '1';
    return $$('.vh-w > span', el);
  }

  const reveal = (targets, vars, trigger) =>
    gsap.from(targets, {
      y: 28, opacity: 0, duration: 0.9, ease, stagger: 0.08,
      ...vars,
      scrollTrigger: { trigger: trigger || targets[0] || targets, start: 'top 82%', once: true },
    });

  /* ---------- hero: the skyline backdrop, the call panel, a cursor glow ---------- */
  const hero = $('.hero');
  const backdrop = $('.vh-backdrop img');
  if (hero && backdrop) {
    gsap.fromTo(backdrop, { scale: 1.14, opacity: 0 }, { scale: 1.04, opacity: 0.34, duration: 2.4, ease: 'power2.out' });
    gsap.to('.vh-backdrop', { yPercent: 14, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
    if (finePointer) {
      const bx = gsap.quickTo(backdrop, 'x', { duration: 1.6, ease: 'power3' });
      const by = gsap.quickTo(backdrop, 'y', { duration: 1.6, ease: 'power3' });
      hero.addEventListener('pointermove', (e) => {
        const r = hero.getBoundingClientRect();
        bx(((e.clientX - r.left) / r.width - 0.5) * -22);
        by(((e.clientY - r.top) / r.height - 0.5) * -14);
      });
    }
  }
  const media = $('.hero__media');
  if (media) {
    gsap.from(media, { y: 40, opacity: 0, rotateX: 8, transformPerspective: 1200, transformOrigin: '50% 100%', duration: 1.3, ease: 'power4.out', delay: 0.35 });
    gsap.to(media, { yPercent: -6, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
  }
  const glow = $('.vh-glow');
  if (hero && glow && finePointer) {
    const gx = gsap.quickTo(glow, 'x', { duration: 0.9, ease: 'power3' });
    const gy = gsap.quickTo(glow, 'y', { duration: 0.9, ease: 'power3' });
    hero.addEventListener('pointerenter', () => gsap.to(glow, { opacity: 1, duration: 0.6 }));
    hero.addEventListener('pointerleave', () => gsap.to(glow, { opacity: 0, duration: 0.8 }));
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      gx(e.clientX - r.left - 300);
      gy(e.clientY - r.top - 300);
    });
  }

  /* ---------- hero console: the call plays out, then starts again ---------- */
  const consoleEl = $('.vh-console');
  if (consoleEl) {
    const timer = $('[data-vh-timer]');
    if (timer) {
      let secs = 102;
      setInterval(() => { secs++; timer.textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`; }, 1000);
    }
    const turns = $$('.vh-turn', consoleEl);
    const actions = $$('.vh-actions li', consoleEl);
    const texts = turns.map((t) => $('p', t).textContent);
    const type = (el, text, dur) => {
      const o = { n: 0 };
      return gsap.to(o, { n: text.length, duration: dur, ease: 'none', onUpdate: () => { el.textContent = text.slice(0, Math.round(o.n)); } });
    };
    const play = () => {
      const tl = gsap.timeline({ delay: 0.4, onComplete: () => gsap.delayedCall(3.2, reset) });
      turns.forEach((t, i) => {
        const p = $('p', t);
        tl.fromTo(t, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.45, ease }, i === 0 ? 0 : '+=0.35');
        if (t.classList.contains('vh-turn--agent')) {
          tl.add(() => { p.textContent = ''; }, '<').add(type(p, texts[i], texts[i].length / 42), '<0.1');
          const act = i === 1 ? [actions[0]] : i === 3 ? [actions[1], actions[2]] : [];
          act.forEach((a2, k) => tl.fromTo(a2, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(2)' }, k === 0 ? '-=0.2' : '+=0.25'));
        }
      });
    };
    const reset = () => {
      gsap.to([...turns, ...actions], { opacity: 0, duration: 0.5, onComplete: play });
    };
    // first time: start from an empty conversation once the hero has arrived
    gsap.set([...turns, ...actions], { opacity: 0 });
    gsap.delayedCall(1.4, play);
  }
  const ticket = $('.vh-float--ticket'), lead = $('.vh-float--lead');
  if (ticket) {
    gsap.fromTo(ticket, { x: -30, y: 20, opacity: 0, scale: 0.92 }, { x: 0, y: 0, opacity: 1, scale: 1, duration: 1, ease: 'back.out(1.6)', delay: 1.6 });
    gsap.to(ticket, { y: -8, duration: 3, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2.7 });
  }
  if (lead) {
    gsap.fromTo(lead, { x: 30, y: -10, opacity: 0, scale: 0.92 }, { x: 0, y: 0, opacity: 1, scale: 1, duration: 1, ease: 'back.out(1.6)', delay: 2.1 });
    gsap.to(lead, { y: 8, duration: 3.4, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 3.2 });
  }
  const aura = $('.vh-console__aura');
  if (aura) gsap.to(aura, { scale: 1.12, opacity: 0.75, duration: 4, ease: 'sine.inOut', yoyo: true, repeat: -1 });

  /* ---------- the nav gains a soft blur once the page moves ---------- */
  const nav = $('header.nav');
  if (nav) {
    window.ScrollTrigger.create({
      start: 40,
      onUpdate: (self) => nav.classList.toggle('vh-scrolled', self.scroll() > 40),
    });
  }

  /* ---------- section headings: word by word ---------- */
  $$('main section:not(.hero) h2, footer.closing h2').forEach((h) => {
    if (h.classList.contains('mo-lt__type')) return; // the liquid headline has its own moment
    const words = splitWords(h);
    gsap.from(words, {
      yPercent: 110, duration: 0.9, ease: 'power4.out', stagger: 0.045,
      scrollTrigger: { trigger: h, start: 'top 85%', once: true },
    });
  });
  const liquid = $('.mo-lt__type');
  if (liquid) {
    gsap.from(liquid, { y: 60, opacity: 0, letterSpacing: '0.02em', duration: 1.4, ease: 'power4.out', scrollTrigger: { trigger: liquid, start: 'top 85%', once: true } });
  }

  /* ---------- lines and blocks under the headings ---------- */
  $$('main section:not(.hero) .section-head > p, #inbox .stack-4, #integrations .stack-6 > :not(h2), #questions .span-5 > :not(h2), footer.closing .section-head > p').forEach((el) =>
    reveal(el, { y: 18, duration: 0.8, delay: 0.15 }, el)
  );

  /* ---------- the inbox window rises and tilts into place ---------- */
  const app = $('.app.ui');
  if (app) {
    gsap.fromTo(app,
      { rotateX: 14, y: 80, scale: 0.94, opacity: 0.4, transformPerspective: 1400, transformOrigin: '50% 0%' },
      { rotateX: 0, y: 0, scale: 1, opacity: 1, ease: 'none', scrollTrigger: { trigger: app, start: 'top 95%', end: 'top 45%', scrub: 0.8 } });
  }

  /* ---------- cards, channels, diagram, plans, questions ---------- */
  const groups = [
    ['#features .grid', '.card'],
    ['.faq', '.faq__item'],
    ['.closing__links .grid', ':scope > div'],
  ];
  groups.forEach(([parentSel, childSel]) => {
    $$(parentSel).forEach((parent) => {
      const kids = $$(childSel, parent);
      if (kids.length) reveal(kids, { y: 40, stagger: 0.12, duration: 1 }, parent);
    });
  });
  const diagram = $('#integrations .frame--split');
  if (diagram) {
    gsap.from(diagram, { scale: 0.92, opacity: 0, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: diagram, start: 'top 82%', once: true } });
  }
  const bigBtn = $('.closing__cta .btn--xl');
  if (bigBtn) {
    gsap.from(bigBtn, { scaleX: 0.6, opacity: 0, transformOrigin: '0% 50%', duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: bigBtn, start: 'top 90%', once: true } });
  }

  /* ---------- plans rise in turn, prices count up, minute meters fill ---------- */
  const plans = $$('.vh-plan');
  if (plans.length) {
    gsap.fromTo(plans, { y: 50, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease, stagger: 0.12, clearProps: 'transform',
      scrollTrigger: { trigger: '.vh-plans', start: 'top 82%', once: true } });
  }
  $$('.vh-price__num').forEach((el) => {
    const n = Number(el.dataset.count), final = el.textContent;
    if (!n) return;
    const o = { v: 0 };
    gsap.to(o, { v: n, duration: 1.5, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      onUpdate: () => { el.textContent = Math.round(o.v).toLocaleString('en-US'); }, onComplete: () => { el.textContent = final; } });
  });
  $$('.vh-meter__track i').forEach((bar, k) =>
    gsap.fromTo(bar, { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'expo.out', delay: 0.3 + k * 0.12, scrollTrigger: { trigger: bar, start: 'top 90%', once: true } }));
  const ent = $('.vh-enterprise');
  if (ent) reveal(ent, { y: 30, duration: 1 }, ent);
  $$('.vh-pricing-notes li').forEach((li, k) =>
    gsap.fromTo(li, { x: 16, opacity: 0 }, { x: 0, opacity: 1, duration: 0.6, ease, delay: 0.2 + k * 0.1, scrollTrigger: { trigger: '.vh-pricing-notes', start: 'top 86%', once: true } }));

  /* ---------- hover: a light that follows the pointer, and a slight tilt ---------- */
  if (finePointer) {
    $$('#features .card .panel, .vh-plan__inner, .app.ui, #integrations .frame--split, .faq-code').forEach((el) => {
      el.classList.add('vh-spot');
      const tilt = el.matches('.app.ui') ? 2 : 5;
      const rx = gsap.quickTo(el, 'rotateX', { duration: 0.6, ease: 'power3' });
      const ry = gsap.quickTo(el, 'rotateY', { duration: 0.6, ease: 'power3' });
      gsap.set(el, { transformPerspective: 1000 });
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        el.style.setProperty('--mx', `${px * 100}%`);
        el.style.setProperty('--my', `${py * 100}%`);
        rx((0.5 - py) * tilt);
        ry((px - 0.5) * tilt);
      });
      el.addEventListener('pointerleave', () => { rx(0); ry(0); });
    });
  }

  /* ---------- businesses: each photograph wipes open as it arrives ---------- */
  const bizCards = $$('.biz-card');
  if (bizCards.length) {
    const tl = gsap.timeline({ scrollTrigger: { trigger: '.biz', start: 'top 80%', once: true } });
    bizCards.forEach((card, i) => {
      const fig = $('.biz-card__media', card), img = $('img', card), words = $$(':scope > :not(figure)', card);
      tl.fromTo(fig, { clipPath: 'inset(100% 0% 0% 0% round 20px)' }, { clipPath: 'inset(0% 0% 0% 0% round 20px)', duration: 1.2, ease: 'expo.out' }, i * 0.12)
        .fromTo(img, { scale: 1.3 }, { scale: 1.02, duration: 1.6, ease: 'expo.out', clearProps: 'transform' }, i * 0.12)
        .from(words, { y: 16, opacity: 0, duration: 0.7, ease, stagger: 0.06 }, i * 0.12 + 0.35);
    });
  }
  const bizLine = $('.biz-head > p');
  if (bizLine) reveal(bizLine, { y: 18, duration: 0.8, delay: 0.2 }, bizLine);

  /* ---------- the hero's service logos arrive after the buttons ---------- */
  const stack = $$('.vh-stack > *');
  // explicit end values: the kit's hero entrance hides this column at load, so a plain .from would end at 0
  if (stack.length) gsap.fromTo(stack, { y: 10, opacity: 0 }, { y: 0, opacity: (i, el) => (el.tagName === 'IMG' ? 0.5 : 1), duration: 0.6, ease, stagger: 0.07, delay: 1.5, clearProps: 'opacity,transform' });

  /* ---------- the main buttons lean toward the pointer ---------- */
  if (finePointer) {
    $$('.vh-mag').forEach((m) => {
      const mx = gsap.quickTo(m, 'x', { duration: 0.5, ease: 'power3' });
      const my = gsap.quickTo(m, 'y', { duration: 0.5, ease: 'power3' });
      m.addEventListener('pointermove', (e) => {
        const r = m.getBoundingClientRect();
        mx((e.clientX - r.left - r.width / 2) * 0.25);
        my((e.clientY - r.top - r.height / 2) * 0.35);
      });
      m.addEventListener('pointerleave', () => { mx(0); my(0); });
    });
  }

  /* ---------- the name at the foot rises and opens as the page ends ---------- */
  const mark = $('.vh-wordmark');
  if (mark) {
    gsap.fromTo(mark, { yPercent: 40, letterSpacing: '-0.1em', opacity: 0 }, { yPercent: 0, letterSpacing: '-0.06em', opacity: 1, ease: 'none',
      scrollTrigger: { trigger: mark, start: 'top bottom', end: 'bottom bottom', scrub: 0.6 } });
  }

  /* ---------- the page-wide finish: eyebrows, inbox cards, photo notes ---------- */
  $$('main section:not(.hero) .vh-eyebrow, footer.closing .vh-eyebrow').forEach((el) =>
    gsap.fromTo(el, { y: 14, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease, scrollTrigger: { trigger: el, start: 'top 88%', once: true } }));
  [['.vh-float--queue', -40, 0, 6], ['.vh-float--handed', 40, 0, -6]].forEach(([sel, x, y, bob]) => {
    const el = $(sel);
    if (!el) return;
    gsap.fromTo(el, { x, y: 20, opacity: 0, scale: 0.92 }, { x: 0, y, opacity: 1, scale: 1, duration: 1, ease: 'back.out(1.6)', delay: 0.5,
      scrollTrigger: { trigger: '.vh-appwrap', start: 'top 70%', once: true },
      onComplete: () => gsap.to(el, { y: bob, duration: 3.2, ease: 'sine.inOut', yoyo: true, repeat: -1 }) });
  });
  const inboxAura = $('.vh-appwrap .vh-aura');
  if (inboxAura) gsap.to(inboxAura, { scale: 1.1, opacity: 0.7, duration: 4.5, ease: 'sine.inOut', yoyo: true, repeat: -1 });
  const notes = $$('.vh-photo-note');
  if (notes.length) {
    gsap.fromTo(notes, { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease, stagger: 0.14, delay: 0.9, clearProps: 'transform',
      scrollTrigger: { trigger: '.biz', start: 'top 80%', once: true } });
  }

  /* ---------- channels, the call flow, and the second call timer ---------- */
  const chans = $$('.vh-chan');
  if (chans.length) {
    gsap.fromTo(chans, { y: 50, opacity: 0 }, { y: 0, opacity: 1, duration: 1, ease, stagger: 0.12, clearProps: 'transform',
      scrollTrigger: { trigger: '.vh-chans', start: 'top 85%', once: true } });
    $$('.vh-chan__demo .vh-bubble, .vh-chan__demo .vh-widget').forEach((b, k) =>
      gsap.fromTo(b, { y: 10, opacity: 0, scale: 0.96 }, { y: 0, opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.8)', delay: 0.6 + (k % 2) * 0.35,
        scrollTrigger: { trigger: '.vh-chans', start: 'top 80%', once: true } }));
  }
  const timer2 = $('[data-vh-timer2]');
  if (timer2) { let t = 48; setInterval(() => { t++; timer2.textContent = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; }, 1000); }
  const steps = $$('.vh-pipe__step');
  if (steps.length) {
    gsap.fromTo(steps, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, ease, stagger: 0.14, clearProps: 'transform',
      scrollTrigger: { trigger: '.vh-pipe', start: 'top 85%', once: true } });
    const spark = $('.vh-pipe__line i');
    if (spark) {
      gsap.fromTo(spark, { left: '-90px', opacity: 0 }, { left: '100%', opacity: 1, duration: 3.2, ease: 'power1.inOut', repeat: -1, repeatDelay: 0.8,
        keyframes: { opacity: [0, 1, 1, 0] } });
      // each step lights up as the spark passes it
      steps.forEach((st, k) => {
        const tile = $('.vh-ic', st);
        gsap.timeline({ repeat: -1, repeatDelay: 0.8, delay: 0.25 + k * 0.72 })
          .to(tile, { boxShadow: '0 0 0 1px rgba(242,146,74,.8), 0 0 26px rgba(242,146,74,.7)', duration: 0.35 })
          .to(tile, { boxShadow: '0 0 0 1px rgba(242,146,74,.22), 0 10px 24px -14px rgba(242,146,74,.45)', duration: 0.8 }, '+=0.2')
          .to({}, { duration: Math.max(0, 3.2 - 1.35) });
      });
    }
  }
  $$('.vh-facts-rows li').forEach((li, k) =>
    gsap.fromTo(li, { x: -16, opacity: 0 }, { x: 0, opacity: 1, duration: 0.6, ease, delay: 0.15 + k * 0.08, clearProps: 'transform', scrollTrigger: { trigger: '.vh-facts-rows', start: 'top 88%', once: true } }));

  // Fonts and images change heights after load; keep the triggers honest.
  window.addEventListener('load', () => window.ScrollTrigger.refresh());
})();
