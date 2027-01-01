// DOM interface: intro, HUD, chips, exhibit plaque, auto-tour bar, ending card.
// All text is English (the piece is an international XR entry); code comments stay bilingual-neutral.
import { clamp01 } from './utils.js';

const SHORT = { crane: 'The Crane', bridge: 'The Bridge', candle: 'The Candle', vase: 'The Vase', letter: 'The Letter', mountain: 'The Mountain', yours: 'Your line' };
const STATUS_LABEL = { almost: 'UNFINISHED', left: 'LEFT ALMOST', complete: 'COMPLETED' };

const $ = (id) => document.getElementById(id);

export class MuseumUI {
  constructor({ state, data }) {
    this.state = state; this.data = data;
    this.el = {
      intro: $('intro'), loading: $('loading'), loadingText: $('loading-text'),
      enter: $('btn-enter'), tourIntro: $('btn-tour-intro'),
      introCredit: $('intro-credit'), introHook: document.querySelector('.intro-hook'),
      hud: $('hud'), dock: $('dock'), chips: $('chips'), progressText: $('progress-text'),
      btnTour: $('btn-tour'), btnSound: $('btn-sound'), btnLeave: $('btn-leave'),
      walkHint: $('walk-hint'), near: $('near-card'), nearNum: $('near-num'), nearTitle: $('near-title'),
      plaque: $('plaque'), plaqueClose: $('plaque-close'), plaqueNum: $('plaque-num'), plaqueOf: $('plaque-of'),
      plaqueStatus: $('plaque-status'), plaqueTitle: $('plaque-title'), plaqueAlmost: $('plaque-almost'),
      plaqueStory: $('plaque-story'), plaqueActions: $('plaque-actions'),
      creditHuman: $('credit-human'), creditAi: $('credit-ai'), focusHint: $('focus-hint'),
      tourBar: $('tour-bar'), tourFill: $('tour-fill'), tourTime: $('tour-time'), tourSkip: $('tour-skip'),
      tourCaption: $('tour-caption'), tourTitle: $('tour-title'),
      ending: $('ending'), endingKicker: $('ending-kicker'), endingTitle: $('ending-title'), endingQuote: $('ending-quote'),
      endingList: $('ending-list'), endingBack: $('btn-ending-back'), endingErase: $('btn-ending-erase'),
      toast: $('toast'),
    };
    this.handlers = {};
    this.choosing = null;   // exhibit id whose variant chooser is open
    this.currentExhibit = null;
    this._lastNearId = null;
    this._toastTimer = null;
    this.el.introCredit.textContent = (data.museum && data.museum.introCredit) || '';
  }

  bind(handlers) { this.handlers = handlers; }

  /* ------------------------------ intro ------------------------------ */
  setReady() {
    this.el.enter.disabled = false;
    this.el.tourIntro.disabled = false;
    this.el.loading.classList.add('done');
    setTimeout(() => this.el.loading.classList.add('hidden'), 700);
  }
  setLoadingText(t) { this.el.loadingText.textContent = t; }
  hideIntro() { this.el.intro.classList.add('leaving'); setTimeout(() => this.el.intro.classList.add('hidden'), 1200); }

  /* ------------------------------ hud ------------------------------ */
  showHUD(show) {
    this.el.hud.classList.toggle('hidden', !show);
    this.el.dock.classList.toggle('hidden', !show);
  }

  buildChips(exhibits) {
    const box = this.el.chips;
    box.innerHTML = '';
    for (const ex of exhibits) {
      const b = document.createElement('button');
      b.className = 'chip' + (ex.kind === 'yours' ? ' yours' : '');
      b.dataset.id = ex.id;
      b.dataset.status = 'almost';
      b.title = ex.def.title;
      b.innerHTML = `<span class="n"><span class="dot"></span>${ex.def.number}</span><span class="t">${SHORT[ex.id] || ex.def.title}</span>`;
      b.addEventListener('click', (e) => { e.stopPropagation(); this.handlers.onChip && this.handlers.onChip(ex.id); });
      box.appendChild(b);
    }
    this.refreshChips(exhibits);
  }

  refreshChips(exhibits) {
    for (const ex of exhibits) {
      const el = this.el.chips.querySelector(`.chip[data-id="${ex.id}"]`);
      if (!el) continue;
      el.dataset.status = ex.status;
      el.classList.toggle('active', this.currentExhibit && this.currentExhibit.id === ex.id);
    }
    const exhibitsOnly = exhibits.filter((e) => e.kind !== 'yours');
    const done = exhibitsOnly.filter((e) => e.status === 'complete').length;
    this.el.progressText.textContent = `${done} of ${exhibitsOnly.length} completed`;
  }

  /* ------------------------------ proximity card ------------------------------ */
  showNear(ex) {
    if (this._lastNearId === ex.id) return;
    this._lastNearId = ex.id;
    this.el.nearNum.textContent = ex.def.number;
    this.el.nearTitle.textContent = ex.def.title;
    const cta = this.el.near.querySelector('.near-cta');
    if (cta) cta.innerHTML = ex.kind === 'yours' ? 'Read the plate — <kbd>E</kbd> or click' : 'Lean in — <kbd>E</kbd> or click';
    this.el.near.classList.remove('hidden');
  }
  hideNear() {
    this._lastNearId = null;
    this.el.near.classList.add('hidden');
  }

  /* ------------------------------ plaque ------------------------------ */
  openPlaque(ex) {
    this.currentExhibit = ex;
    this.choosing = null;
    this.el.plaque.classList.remove('hidden');
    this.el.plaque.style.animation = 'none';
    void this.el.plaque.offsetWidth;
    this.el.plaque.style.animation = '';
    this.refreshPlaque(ex);
    this.refreshChips(this.handlers.getExhibits ? this.handlers.getExhibits() : []);
    this.el.focusHint.classList.remove('hidden');
  }
  closePlaque() {
    this.currentExhibit = null; this.choosing = null;
    this.el.plaque.classList.add('hidden');
    this.el.focusHint.classList.add('hidden');
  }

  refreshPlaque(ex) {
    if (!ex) return;
    const d = ex.def;
    this.el.plaqueNum.textContent = d.number;
    this.el.plaqueOf.textContent = ex.kind === 'yours' ? '07' : String(this.data.exhibits.filter((e) => e.kind !== 'yours').length).padStart(2, '0');
    this.el.plaqueTitle.textContent = d.title;
    this.el.plaqueAlmost.textContent = ex.kind === 'yours' && this.state.myLine ? `“${this.state.myLine}”` : d.almost;
    this.el.plaqueStory.textContent = d.story;
    this.el.creditHuman.textContent = d.credits.human;
    this.el.creditAi.textContent = d.credits.ai;
    const st = this.el.plaqueStatus;
    st.textContent = STATUS_LABEL[ex.status] || 'UNFINISHED';
    st.className = 'status ' + ex.status;
    this.el.plaque.classList.toggle('is-yours', ex.kind === 'yours');
    this.renderActions(ex);
  }

  renderActions(ex) {
    const box = this.el.plaqueActions;
    box.innerHTML = '';
    const addRow = () => { const r = document.createElement('div'); r.className = 'pa-row'; box.appendChild(r); return r; };
    const btn = (label, cls, fn) => {
      const b = document.createElement('button');
      b.className = 'pa-btn ' + (cls || '');
      b.textContent = label;
      b.addEventListener('click', fn);
      return b;
    };
    const note = (html) => { const p = document.createElement('div'); p.className = 'pa-note'; p.innerHTML = html; box.appendChild(p); return p; };

    if (ex.kind === 'yours') {
      const wrap = document.createElement('div');
      wrap.className = 'engrave-box';
      const ta = document.createElement('textarea');
      ta.rows = 2; ta.maxLength = 90; ta.placeholder = 'I almost…';
      ta.value = this.state.myLine || '';
      const count = document.createElement('div');
      count.className = 'engrave-count';
      const upd = () => { count.textContent = `${ta.value.length} / 90`; };
      ta.addEventListener('input', upd); upd();
      ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const l = this.handlers.onEngrave && this.handlers.onEngrave(ta.value); if (l) this.toast('Engraved on the plate'); } });
      wrap.appendChild(ta); wrap.appendChild(count);
      box.appendChild(wrap);
      const row = addRow();
      row.appendChild(btn('Engrave it on the plate', 'primary', () => {
        const l = this.handlers.onEngrave && this.handlers.onEngrave(ta.value);
        if (l) this.toast('Engraved on the plate — and on the Wall of Almosts');
      }));
      if (this.state.myLine) row.appendChild(btn('Clear the plate', 'subtle', () => { this.handlers.onEngrave && this.handlers.onEngrave(''); ta.value = ''; upd(); }));
      note('Your line is stored only on this device and joins the <em>Wall of Almosts</em> behind you.');
      return;
    }

    const v = ex.variant ? ex.variantById(ex.variant) : null;

    if (ex.status === 'complete' && v) {
      note(`Last piece: <em>${v.material}</em> — ${v.note}`);
      const row = addRow();
      row.appendChild(btn('Try a different last piece', '', () => { this.choosing = ex.id; this.renderActions(ex); }));
      row.appendChild(btn('Return to almost', 'subtle', () => { this.handlers.onUncomplete && this.handlers.onUncomplete(ex.id); }));
    } else {
      if (ex.status === 'left') note('Left almost — <em>by you</em>. Nothing is decided until you leave the museum.');
      const row = addRow();
      row.appendChild(btn(ex.choosing === ex.id ? 'Choose the last piece ↓' : 'Complete it →', 'primary', () => {
        this.choosing = ex.id; this.renderActions(ex);
      }));
      row.appendChild(btn('Keep it unfinished', 'subtle', () => {
        this.choosing = null;
        this.handlers.onKeepAlmost && this.handlers.onKeepAlmost(ex.id);
      }));
    }

    if (this.choosing === ex.id) {
      const vrow = document.createElement('div');
      vrow.className = 'variant-row';
      vrow.style.marginTop = '4px';
      for (const vv of ex.def.variants) {
        const c = document.createElement('button');
        c.className = 'variant-chip';
        c.innerHTML = `<span class="sw" style="background:${vv.swatch};color:${vv.swatch}"></span><span>${vv.label}</span><span class="vm">${vv.material}</span>`;
        c.addEventListener('click', () => { this.choosing = null; this.handlers.onComplete && this.handlers.onComplete(ex.id, vv.id); });
        vrow.appendChild(c);
      }
      box.appendChild(vrow);
      const tip = note('Choose the one last piece. You can change it, or make it almost again, before you leave.');
      tip.style.marginBottom = '2px';
    }
  }

  /* ------------------------------ tour ------------------------------ */
  showTourBar(show) { this.el.tourBar.classList.toggle('hidden', !show); }
  updateTour(t, dur) {
    const k = clamp01(t / dur);
    this.el.tourFill.style.width = (k * 100).toFixed(1) + '%';
    const f = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    this.el.tourTime.textContent = `${f(t)} / ${f(dur)}`;
  }
  setCaption(kicker, line) {
    if (!line) { this.el.tourCaption.classList.add('hidden'); return; }
    this.el.tourCaption.innerHTML = `<small>${kicker}</small>${line}`;
    this.el.tourCaption.classList.remove('hidden');
    this.el.tourCaption.style.animation = 'none'; void this.el.tourCaption.offsetWidth; this.el.tourCaption.style.animation = '';
  }
  setTourTitle(main, sub) {
    if (!main) { this.el.tourTitle.classList.add('hidden'); return; }
    this.el.tourTitle.innerHTML = `${main}${sub ? `<small>${sub}</small>` : ''}`;
    this.el.tourTitle.classList.remove('hidden');
    this.el.tourTitle.style.animation = 'none'; void this.el.tourTitle.offsetWidth; this.el.tourTitle.style.animation = '';
  }

  /* ------------------------------ ending ------------------------------ */
  showEnding({ kind, exhibits, myLine }) {
    const e = this.el;
    const list = exhibits.filter((x) => x.kind !== 'yours');
    const done = list.filter((x) => x.status === 'complete');
    const all = done.length === list.length;
    if (all) {
      e.endingKicker.textContent = 'ENDING A — EVERY LAST PIECE';
      e.endingTitle.textContent = 'The last chord resolves.';
      e.endingQuote.textContent = 'Six things that were almost — and now are. The room holds its breath, then lets the light in. And on the seventh plinth, a line finishes itself: the thing you almost did. It says your name.';
    } else {
      e.endingKicker.textContent = 'ENDING B — SOME THINGS ALMOST';
      e.endingTitle.textContent = 'Some things are lovelier almost.';
      e.endingQuote.textContent = `You finished ${done.length} of ${list.length}. You left the rest as they were meant to be found: nearly. The dusk stays a little longer, the way you left it.`;
    }
    e.endingList.innerHTML = '';
    for (const x of list) {
      const li = document.createElement('li');
      let ev = 'Left unfinished', cls = '';
      if (x.status === 'complete') { const v = x.variantById(x.variant); ev = `Completed — ${v ? v.material : ''}`; cls = 'done'; }
      else if (x.status === 'left') ev = 'Left almost — by you';
      li.innerHTML = `<span class="en">${x.def.number} · ${x.def.title}</span><span class="ev ${cls}">${ev}</span>`;
      e.endingList.appendChild(li);
    }
    if (all) {
      const li = document.createElement('li');
      li.innerHTML = `<span class="en">07 · The Thing You Almost Did</span><span class="ev done">${myLine ? `“${myLine}”` : 'Finished itself'}</span>`;
      e.endingList.appendChild(li);
    }
    e.ending.classList.remove('hidden');
  }
  hideEnding() { this.el.ending.classList.add('hidden'); }

  /* ------------------------------ misc ------------------------------ */
  setSoundState(muted) {
    this.el.btnSound.classList.toggle('off', muted);
    this.el.btnSound.textContent = muted ? '♪̶' : '♪';
  }
  toast(msg, ms = 2200) {
    const t = this.el.toast;
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
  }
}
