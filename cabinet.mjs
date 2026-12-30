// This module ships in each game's own bundle. No cross-window global state.
/** @template {keyof HTMLElementTagNameMap} T @param {T} tag @param {string} [name] @param {string} [value] @returns {HTMLElementTagNameMap[T]} */
export function el(tag, name = '', value = '') {
  const n = document.createElement(tag);
  if (name) n.className = name;
  if (value !== '') n.textContent = value;
  return n;
}
export function setText(node, value) {
  if (node.textContent !== String(value)) node.textContent = String(value);
}
export function button(text, action, name = '') {
  const b = el('button', 'cd-btn ' + name, text);
  b.type = 'button';
  b.onclick = action;
  return b;
}
export function imageURL(name) {
  return new URL('assets/' + name + '.webp', import.meta.url).href;
}
const paths = {
  sound: 'M3 9v6h4l5 4V5L7 9H3ZM16 8q4 4 0 8M19 5q7 7 0 14',
  muted: 'M3 9v6h4l5 4V5L7 9H3Zm13 1 5 5m0-5-5 5',
  pause: 'M8 5v14M16 5v14M9 5v14M15 5v14',
  play: 'M6 4v16l13-8Z',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9 9a3 3 0 1 1 4 2.83Q12 12 12 14m0 3v.1',
  menu: 'M4 6h16M4 12h16M4 18h16',
  back: 'M10 5 3 12l7 7M4 12h17',
  close: 'm5 5 14 14M5 19 19 5',
  reset: 'M4 10a8 8 0 1 1 .5 6M4 4v6h6',
  files: 'M3 5h7l2 3h9v11H3ZM3 11h18',
  settings: 'M4 6h3m5 0h8M4 12h8m5 0h3M4 18h3m5 0h8M8 4h3v4H8ZM13 10h3v4h-3ZM8 16h3v4H8Z',
  trophy: 'M7 4h10v4q0 7-5 7T7 8ZM7 6H3q0 6 5 6m9-6h4q0 6-5 6M12 15v5m-4 0h8',
};
export function icon(id) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox','0 0 24 24');
  s.setAttribute('aria-hidden','true');
  const p = document.createElementNS(ns,'path');
  for (const [k,v] of Object.entries({d:paths[id],stroke:'currentColor','stroke-linecap':'round',
    'stroke-linejoin':'round','stroke-width':'2',fill:'none'})) p.setAttribute(k,v);
  s.append(p);
  return s;
}
export function tool(id, title, action) {
  const b = button('', action,'cd-icon');
  b.setAttribute('aria-label', title);
  b.title = title;
  b.append(icon(id));
  return b;
}
// Automatic recovery is always separate from user-selected Files. Anonymous
// sessions never use durable storage. A denied storage API leaves play intact.
export function journal(host, id) {
  const session = host.session?.();
  const subject = host.storage?.signedInSubject?.();
  const owner = host.storage?.workspaceOwner?.() || subject;
  const current = () => !host.signal?.aborted && host.session?.() === session &&
    host.storage?.signedInSubject?.() === subject && (host.storage?.workspaceOwner?.() || subject) === owner;
  const prefix = 'ksu.cd.2.' + id + '.' + encodeURIComponent(owner || 'offline') + '.';
  let storage, error = false;
  try {
    storage = subject && owner ? window.localStorage : window.sessionStorage;
    storage.getItem(prefix + 'options');
  } catch { storage = null; }
  const memory = new Map();
  return {
    current,
    get location() { return !storage || error ? 'Memory only' : subject && owner ? 'This browser' : 'This tab'; },
    read(name, fallback = null) {
      try {
        if (!current()) return fallback;
        const text = memory.get(name) ?? storage?.getItem(prefix + name);
        return text && text.length < 2097152 ? JSON.parse(text) : fallback;
      } catch { return fallback; }
    },
    write(name, value) {
      if (!current()) return false;
      try {
        const text = JSON.stringify(value);
        if (text.length >= 2097152) throw Error('Too large');
        memory.set(name,text);
        if (!storage) return false;
        storage.setItem(prefix + name,text);
        return true;
      } catch { error = true; return false; }
    }
  };
}
function level(value, fallback) {
  return Number.isFinite(value) ? Math.max(0,Math.min(1,value)) : fallback;
}
// Music uses a single decoded track at rest. Preserve the current track until
// its successor is ready and ignore stale decodes after closing or switching.
export class Mixer {
  ctx = null;
  paused = false;
  track = '';
  loaded = '';
  pending = '';
  cue = null;
  abort = new AbortController();
  onchange = () => {};
  failed = false;
  constructor(store) {
    this.store = store;
    const s = store.read('options') || {};
    this.options = {
      muted: s.muted === true, music: level(s.music,.46), effects: level(s.effects,.62),
      reduced: typeof s.reduced === 'boolean' ? s.reduced : !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
      contrast: s.contrast === true
    };
  }
  save() {
    this.store.write('options',this.options);
    this.apply();
    this.onchange?.();
  }
  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const m = this.options.muted ? 0 : 1;
    this.fx.gain.setTargetAtTime(this.options.effects*m,t,.016);
    this.music.gain.setTargetAtTime(this.options.music*m,t,.03);
  }
  unlock() {
    if (this.abort.signal.aborted || !this.store.current()) return;
    this.paused = false;
    try {
      if (!this.ctx) {
        const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!Ctx) return;
        const c = this.ctx = new Ctx({latencyHint:'interactive'});
        const limiter = c.createDynamicsCompressor();
        limiter.threshold.value = -8;
        limiter.knee.value = 8;
        limiter.ratio.value = 8;
        limiter.connect(c.destination);
        this.fx = c.createGain(); this.fx.connect(limiter);
        this.music = c.createGain(); this.music.connect(limiter);
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
        const samples = this.noise.getChannelData(0);
        for (let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
        this.apply();
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(()=>{});
      if (this.track) this.play(this.track);
    } catch { /* A device without Web Audio still has all visual cues. */ }
  }
  suspend() {
    this.paused = true;
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.suspend().catch(()=>{});
  }
  async play(name) {
    if (this.pending && this.pending !== name) {
      this.loading?.abort();
      this.pending = '';
    }
    this.track = name;
    const c = this.ctx;
    if (!c || this.paused || this.options.muted || this.options.music === 0 ||
        this.loaded === name || this.pending === name || this.abort.signal.aborted) return;
    this.loading?.abort();
    const abort = this.loading = new AbortController();
    this.pending = name;
    try {
      const response = await fetch(new URL('assets/' + name + '.mp3', import.meta.url),{signal:abort.signal});
      if (!response.ok) throw Error('Missing music');
      const buffer = await c.decodeAudioData(await response.arrayBuffer());
      if (abort.signal.aborted || name !== this.track || !this.store.current()) return;
      const now = c.currentTime;
      if (this.cue) {
        this.cue.vol.gain.cancelScheduledValues(now);
        this.cue.vol.gain.setTargetAtTime(0,now,.1);
        this.cue.src.stop(now+.65);
      }
      const src = c.createBufferSource(), vol = c.createGain();
      src.buffer = buffer;
      src.loop = name !== 'salute';
      vol.gain.setValueAtTime(0,now);
      vol.gain.linearRampToValueAtTime(1,now+.4);
      src.connect(vol).connect(this.music);
      src.start();
      this.cue = {src,vol};
      this.loaded = name;
      this.failed = false;
    } catch {
      if (!abort.signal.aborted) this.failed = true;
    } finally {
      if (this.loading === abort) { this.pending = ''; this.loading = null; }
    }
  }
  // Short foley voices. Tap, impact, rattle and swoosh are synthesized on
  // demand, with attack/release envelopes and optional field positioning.
  voice(from, to, duration, power, type = 'sine', wait = 0, pan = 0) {
    const c = this.ctx;
    if (!c || this.paused || this.options.muted || !this.options.effects) return;
    const t = c.currentTime+wait, g = c.createGain();
    g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(power,t+.005);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1,Math.min(1,pan));
      g.connect(p).connect(this.fx);
    } else g.connect(this.fx);
    let src, f;
    if (type === 'noise') {
      src = c.createBufferSource();
      src.buffer = this.noise; src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass'; filter.Q.value = 1.3;
      f = filter.frequency;
      src.connect(filter).connect(g);
    } else {
      src = c.createOscillator();
      src.type = type;
      f = src.frequency;
      src.connect(g);
    }
    f.setValueAtTime(from,t); f.exponentialRampToValueAtTime(to,t+duration);
    src.start(t); src.stop(t+duration+.015);
  }
  click() { this.voice(920,310,.07,.09,'triangle'); this.voice(2100,500,.055,.15,'noise'); }
  toggle() {
    this.options.muted = !this.options.muted;
    this.save();
    if (!this.options.muted) { this.unlock(); this.click(); }
  }
  dispose() {
    if (this.abort.signal.aborted) return;
    this.abort.abort();
    this.loading?.abort();
    this.paused = true;
    if (this.ctx) void this.ctx.close().catch(()=>{});
    this.ctx = this.cue = this.noise = this.fx = this.music = null; this.onchange = () => {};
  }
}
export function check(label, checked, onChange) {
  const row = el('label','cd-setting',label), input = el('input');
  input.type='checkbox'; input.checked=checked;
  input.onchange=()=>onChange(input.checked);
  row.append(input);
  return row;
}
export function slider(label, value, onChange) {
  const row = el('label','cd-setting',label), input = el('input'), output = el('span');
  input.type='range'; input.min='0'; input.max='100'; input.value=String(Math.round(value*100));
  output.textContent = input.value + '%';
  input.setAttribute('aria-label',label);
  input.oninput=()=>{output.textContent=input.value+'%'; onChange(+input.value/100)};
  row.append(input,output);
  return row;
}
export function soundPanel(audio) {
  const box = el('div','cd-options'), o = audio.options;
  const change = (key,value) => { o[key]=value; audio.save(); audio.unlock(); audio.click(); };
  box.append(check('Mute all',o.muted,v=>change('muted',v)),
    slider('Music',o.music,v=>change('music',v)),slider('Effects',o.effects,v=>change('effects',v)),
    check('Reduce motion',o.reduced,v=>change('reduced',v)),check('High contrast',o.contrast,v=>change('contrast',v)));
  if (audio.failed) box.append(el('p','','Music is unavailable. Try again when connected.'));
  return box;
}
export function syncSound(root,audio,b) {
  const {muted,reduced,contrast}=audio.options;
  b.replaceChildren(icon(muted?'muted':'sound'));
  b.title=muted?'Unmute':'Mute';
  b.setAttribute('aria-label',b.title);
  root.classList.toggle('cd-still',reduced);
  root.classList.toggle('cd-contrast',contrast);
}
export function pane(root) {
  const shade=el('div','cd-shade'), panel=el('section','cd-panel');
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-modal','true');
  shade.hidden=true; shade.append(panel); root.append(shade);
  let prior, close, others=[];
  function hide() {
    if (shade.hidden) return;
    shade.hidden=true;
    panel.replaceChildren();
    close=null;
    for (const n of others) n.inert=false;
    others=[];
    if (prior?.isConnected && !prior.closest('[hidden]')) prior.focus({preventScroll:true});
  }
  function show(title, content, back=hide, cls='') {
    if (shade.hidden) {
      prior=document.activeElement;
      others=Array.from(root.children).filter(x=>x!==shade && !x.inert);
      for (const n of others) n.inert=true;
    }
    close=back;
    shade.hidden=false;
    panel.className='cd-panel '+cls;
    panel.setAttribute('aria-label',title);
    const cap=el('div','cd-cap');
    cap.append(el('h2','',title),tool('close','Close',()=>back()));
    panel.replaceChildren(cap,content);
    panel.scrollTop=0;
    cap.lastElementChild.focus({preventScroll:true});
  }
  shade.onclick=e=>{if (e.target===shade) close?.()};
  shade.onkeydown=e=>{
    if (e.key==='Escape') {e.preventDefault();e.stopPropagation();close?.()}
    if (e.key==='Tab') {
      const list=Array.from(panel.querySelectorAll('button:not([disabled]),input:not([disabled]),select,summary,[tabindex="0"]')).filter(n=>n.getClientRects().length);
      if (e.shiftKey && document.activeElement===list[0]) {e.preventDefault();list.at(-1)?.focus()}
      else if (!e.shiftKey && document.activeElement===list.at(-1)) {e.preventDefault();list[0]?.focus()}
    }
  };
  return {show,hide,get visible(){return !shade.hidden},panel,shade};
}
// Scope blur and keyboard handling to this WebOS window. The DOM is mounted
// just after startView returns, so discover the containing window on a frame.
export function bindWindow(root, signal, audio, suspend) {
  const ctrl = new AbortController();
  const opts = {signal:ctrl.signal};
  const asleep = () => { audio.suspend(); suspend(); };
  let observer, frame;
  function watch(){
    if (signal?.aborted || ctrl.signal.aborted) return;
    if (!root.isConnected) { frame=requestAnimationFrame(watch); return; }
    const win=root.closest('.window');
    if (!win) return;
    const sync=()=>{
      if (win.hidden || !win.classList.contains('focused') || win.classList.contains('rolled')) asleep();
    };
    observer=new MutationObserver(sync);
    observer.observe(win,{attributes:true,attributeFilter:['class','hidden']});
    sync();
  }
  watch();
  window.addEventListener('blur',asleep,opts);
  document.addEventListener('visibilitychange',()=>{if(document.hidden) asleep()},opts);
  function activate(e) {
    if (e.type==='keydown' && (e.repeat || ['Tab','Shift','Alt','Control','Meta'].includes(e.key))) return;
    if (!audio.ctx || audio.paused) audio.unlock();
  }
  root.addEventListener('pointerdown',activate,{...opts,capture:true});
  root.addEventListener('keydown',activate,{...opts,capture:true});
  root.addEventListener('click',e=>{if (e.target.closest('.cd-btn:not(.cd-quiet)')) audio.click()},opts);
  function dispose() {
    cancelAnimationFrame(frame);
    ctrl.abort(); observer?.disconnect();
    audio.dispose();
  }
  signal?.addEventListener('abort',dispose,{once:true,...opts});
  return dispose;
}
