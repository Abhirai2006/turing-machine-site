import { TM3D, RULES } from './tm3d.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const stage = $('#stage');
const scenes = $$('.scene');
let cur = 0;
let scale = 1;
const tms = [];

/* ---------- scale the 1920×1080 stage to any screen ---------- */
function fit() {
  scale = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
  tms.forEach((t) => t.setScale(scale));
}
addEventListener('resize', fit);
fit();

/* ---------- small helpers ---------- */
let token = 0;                                   // cancels a scene's running demo when you leave it
const sleep = (ms, t) => new Promise((res, rej) => setTimeout(() => (t === token ? res() : rej('cancel')), ms));
const safe = (fn) => (...a) => fn(...a).catch((e) => { if (e !== 'cancel') console.error(e); });
const cell = (sym, extra = '') => `<div class="cell2 ${sym === 'B' ? 'blank' : ''} ${extra}">${sym}</div>`;
const CELL = 108;                                // 112px cell − 4px shared border

/* ---------- scene hooks ---------- */
const hooks = {};

// 1 · Cover: live 3D machine
hooks['s-cover'] = {
  enter() { if (tms.hero) { tms.hero.active = true; tms.hero.start(); } },
  leave() { if (tms.hero) tms.hero.active = false; },
};

// 3 · PDA tries aⁿbⁿcⁿ
{
  const input = 'aabbcc';
  const strip = $('#pdaInput'), stack = $('#pdaStack'), msg = $('#pdaMsg'), need = $('.pda-need');
  let played = false, running = false;
  const reset = () => {
    strip.innerHTML = [...input].map((c) => cell(c)).join('') + '<div class="ptr"><i></i></div>';
    stack.innerHTML = '<div class="stack-floor">bottom</div>';
    stack.classList.remove('empty-bad');
    need.classList.remove('show');
    msg.className = 'pda-msg';
    msg.innerHTML = 'Press <b>Play</b> (or the next key) to run the PDA on <span class="mono">aabbcc</span>';
    played = false; running = false;
  };
  const play = safe(async () => {
    if (running) return;
    reset(); running = true; played = true;
    const t = token, cells = $$('.cell2', strip), ptr = $('.ptr', strip);
    for (let i = 0; i < input.length; i++) {
      ptr.style.transform = `translateX(${i * 100}px)`;
      if (i) cells[i - 1].classList.add('done');
      const s = input[i];
      await sleep(450, t);
      if (s === 'a') {
        const it = document.createElement('div'); it.className = 'sitem'; it.textContent = 'A'; stack.appendChild(it);
        msg.innerHTML = 'Read <b>a</b> → push <b>A</b> on the stack';
      } else if (s === 'b') {
        const items = $$('.sitem:not(.pop)', stack); const top = items[items.length - 1];
        top.classList.add('pop'); setTimeout(() => top.remove(), 350);
        msg.innerHTML = 'Read <b>b</b> → pop one <b>A</b> (it matches an a)';
      } else {
        cells[i].classList.add('bad');
        stack.classList.add('empty-bad');
        msg.className = 'pda-msg bad';
        msg.innerHTML = 'Read <b>c</b>… but the stack is <b>empty</b>. Nothing is left to count the c’s against, and it can’t go back. <b>Stuck ✗</b>';
        await sleep(900, t);
        need.classList.add('show');
        break;
      }
      await sleep(850, t);
    }
    running = false;
  });
  $('#pdaPlay').onclick = play;
  $('#pdaReset').onclick = () => { token++; reset(); };
  hooks['s-limits'] = {
    enter: reset,
    advance() { if (!played) { play(); return true; } return running; },
  };
}

// 4 · Turing’s human computer on squared paper
{
  const grid = $('#paperGrid');
  const N = 32, text = '1011+1=1100';
  grid.innerHTML = '<span></span>'.repeat(N);
  const sq = $$('span', grid);
  hooks['s-turing'] = {
    enter: safe(async () => {
      const t = token;
      for (;;) {
        sq.forEach((s) => { s.textContent = ''; s.classList.remove('cur'); });
        for (let i = 0; i < text.length; i++) {
          const k = 8 + i;                       // start on the second row
          sq[k].classList.add('cur');
          await sleep(380, t);
          sq[k].textContent = text[i];
          await sleep(320, t);
          sq[k].classList.remove('cur');
        }
        await sleep(2200, t);
      }
    }),
  };
}

// 6 · Model: 3D with live labels
hooks['s-model'] = {
  enter() { if (tms.model) { tms.model.active = true; tms.model.start(); } },
  leave() { if (tms.model) tms.model.active = false; },
};

// 7 · Tape: type an input, it lands on an infinite tape
{
  const strip = $('#tapeStrip'), inp = $('#tapeInput');
  const render = () => {
    const s = (inp.value || '').replace(/\s/g, '').slice(0, 9);
    const left = 5, total = 22;
    const cells = [];
    for (let i = 0; i < total; i++) {
      const j = i - left;
      const sym = j >= 0 && j < s.length ? s[j] : 'B';
      cells.push(`<div class="cell2 ${sym === 'B' ? 'blank' : 'pop'}" style="animation-delay:${Math.max(0, j) * 0.08}s">${sym}</div>`);
    }
    strip.innerHTML = `<div class="inf-track">${cells.join('')}</div>`;
  };
  inp.addEventListener('input', render);
  hooks['s-tape'] = { enter: render };
}

// 8 · Read-write head: four operations
{
  const row = $('#headTape'), status = $('#headStatus');
  const start = ['B', 'a', 'b', 'a', 'B', 'B'];
  let tape, pos, auto = true;
  const WRITE = { a: 'X', b: 'Y', X: 'a', Y: 'b', B: 'X' };
  const draw = () => {
    row.innerHTML = '<span class="fade">…</span>' + tape.map((s, i) => cell(s, i === pos ? 'cur' : '')).join('') +
      '<span class="fade">…</span><div class="head-ptr"><span class="tri"></span><span class="hl2">head</span></div>';
    place();
  };
  const place = () => { $('.head-ptr', row).style.transform = `translateX(${70 + pos * CELL}px)`; };
  const cells = () => $$('.cell2', row);
  const mark = (op) => $$('.op').forEach((b) => b.classList.toggle('on', b.dataset.op === op));
  const ops = {
    read() {
      const c = cells()[pos]; c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash');
      const p = $('.head-ptr', row); p.classList.remove('dip'); void p.offsetWidth; p.classList.add('dip');
      status.innerHTML = `<b>Read:</b> the symbol under the head is <b class="mono">${tape[pos]}</b>`;
    },
    write() {
      const nw = WRITE[tape[pos]]; const c = cells()[pos];
      c.classList.remove('flip'); void c.offsetWidth; c.classList.add('flip');
      setTimeout(() => { tape[pos] = nw; c.textContent = nw; c.classList.toggle('blank', nw === 'B'); }, 270);
      status.innerHTML = `<b>Write:</b> replaced it with <b class="mono">${nw}</b>, in the same cell`;
    },
    left() {
      if (pos === 0) { status.innerHTML = 'The tape goes on forever to the left too (cells not drawn here)'; return; }
      cells()[pos].classList.remove('cur'); pos--; cells()[pos].classList.add('cur'); place();
      status.innerHTML = '<b>Move left:</b> one cell, written <b class="mono">L</b>';
    },
    right() {
      if (pos === tape.length - 1) { status.innerHTML = 'The tape goes on forever to the right (cells not drawn here)'; return; }
      cells()[pos].classList.remove('cur'); pos++; cells()[pos].classList.add('cur'); place();
      status.innerHTML = '<b>Move right:</b> one cell, written <b class="mono">R</b>';
    },
  };
  $$('.op').forEach((b) => (b.onclick = () => { auto = false; token++; mark(b.dataset.op); ops[b.dataset.op](); }));
  hooks['s-head'] = {
    enter: safe(async () => {
      tape = [...start]; pos = 1; auto = true; draw();
      status.innerHTML = 'The head points at <b>one cell</b> at a time';
      const t = token;
      const seq = ['read', 'write', 'right', 'read', 'write', 'right', 'read', 'left', 'left', 'read'];
      await sleep(1400, t);
      for (let k = 0; auto; k++) {
        const op = seq[k % seq.length];
        if (k && k % seq.length === 0) { tape = [...start]; pos = 1; draw(); await sleep(900, t); }
        mark(op); ops[op]();
        await sleep(1500, t);
      }
    }),
    leave() { mark(''); },
  };
}

// 9 · Control unit: looks up (state, symbol) in the table
{
  const rows = $$('#ctrlTable tbody tr'), out = $('#ctrlOut'), st = $('#ctrlState'), sy = $('#ctrlSym');
  const cases = [['q0', 'a'], ['q1', 'b'], ['q0', 'b'], ['q1', 'a'], ['q1', 'B']];
  hooks['s-ctrl'] = {
    enter: safe(async () => {
      const t = token;
      await sleep(900, t);
      for (let k = 0; ; k++) {
        const [s, y] = cases[k % cases.length];
        rows.forEach((r) => r.classList.remove('hit', 'scan'));
        out.className = 'ctrl-out wait'; out.innerHTML = '<span>decision</span><b>looking up…</b>';
        $('b', st).textContent = s; $('b', sy).textContent = y;
        [st, sy].forEach((p) => { p.classList.remove('ping'); void p.offsetWidth; p.classList.add('ping'); });
        await sleep(700, t);
        let hit = null;
        for (const r of rows) {
          r.classList.add('scan');
          await sleep(260, t);
          const [a, b] = [...r.cells].map((c) => c.textContent);
          if (a === s && b === y) { hit = r; break; }
          r.classList.remove('scan');
        }
        if (hit) {
          hit.classList.remove('scan'); hit.classList.add('hit');
          const [, , n, w, m] = [...hit.cells].map((c) => c.textContent);
          out.className = 'ctrl-out';
          out.innerHTML = `<span>decision</span><b>→ go to ${n}<br>write ${w}, move ${m}</b>`;
        } else {
          out.className = 'ctrl-out halt';
          out.innerHTML = `<span>no rule for (${s}, ${y})</span><b>→ the machine HALTS</b>`;
        }
        await sleep(2300, t);
      }
    }),
  };
}

// 10 · Simulator
{
  const tapeEl = $('#simTape'), stEl = $('#simState'), rule = $('#simRule'), stepsEl = $('#simSteps'), inp = $('#simInput');
  const bStep = $('#simStep'), bRun = $('#simRun');
  let tape, pos, state, moves, halted, running;
  const draw = () => {
    tapeEl.innerHTML = tape.map((s, i) => cell(s, i === pos ? 'cur' : '')).join('') +
      '<div class="head-ptr"><span class="tri"></span><span class="hl2">head</span></div>';
    place();
  };
  const place = () => { $('.head-ptr', tapeEl).style.transform = `translateX(${pos * CELL}px)`; };
  const reset = () => {
    token++;
    const s = (inp.value || '').toLowerCase().replace(/[^ab]/g, '').slice(0, 8);
    if (inp.value !== s) inp.value = s;
    tape = [...s, 'B', 'B'];
    while (tape.length < 6) tape.push('B');
    pos = 0; state = 'q0'; moves = 0; halted = false; running = false;
    stEl.textContent = 'q0'; stEl.className = 'sim-state';
    rule.className = 'sim-rule';
    rule.innerHTML = 'Ready. Press <b>Step</b> for one move, or <b>Run</b> for the whole computation.';
    stepsEl.textContent = 'moves: 0';
    bStep.disabled = bRun.disabled = false;
    draw();
  };
  const step = () => {
    if (halted) return false;
    const sym = tape[pos] ?? 'B';
    const r = RULES[state]?.[sym];
    const cells = $$('.cell2', tapeEl);
    if (!r) {
      halted = true; bStep.disabled = bRun.disabled = true;
      if (state === 'qf') {
        stEl.className = 'sim-state final'; rule.className = 'sim-rule ok';
        rule.innerHTML = `No rule for (qf, ${sym}), so it <b>halts in the final state qf</b>. Accepted ✓ <span class="d">even length</span>`;
      } else {
        stEl.className = 'sim-state stuck'; rule.className = 'sim-rule bad';
        rule.innerHTML = `No rule for (${state}, ${sym}), so it <b>halts in ${state}</b>, which is not final. Not accepted ✗ <span class="d">odd length</span>`;
      }
      return false;
    }
    const [next, write, move] = r;
    const c = cells[pos];
    c.classList.remove('flip'); void c.offsetWidth; c.classList.add('flip');
    const at = pos;
    setTimeout(() => { tape[at] = write; c.textContent = write; c.classList.toggle('blank', write === 'B'); }, 270);
    rule.className = 'sim-rule';
    rule.innerHTML = `In <b>${state}</b> reading <b>${sym}</b> → go to <b>${next}</b>, write <b>${write}</b>, move <b>${move}</b><span class="d">δ(${state}, ${sym}) = (${next}, ${write}, ${move})</span>`;
    state = next; stEl.textContent = next;
    cells[pos].classList.remove('cur');
    pos += move === 'R' ? 1 : -1;
    if (pos >= tape.length) { tape.push('B'); tapeEl.insertAdjacentHTML('beforeend', ''); draw(); }
    $$('.cell2', tapeEl)[pos].classList.add('cur');
    place();
    moves++; stepsEl.textContent = `moves: ${moves}`;
    return true;
  };
  const run = safe(async () => {
    if (running || halted) return;
    running = true; const t = token;
    while (step()) await sleep(850, t);
    running = false;
  });
  bStep.onclick = () => { if (!running) step(); };
  bRun.onclick = run;
  $('#simReset').onclick = reset;
  inp.addEventListener('input', reset);
  hooks['s-sim'] = {
    enter: reset,
    advance() { if (!halted) { if (!running) run(); return true; } return false; },
  };
}

// 11 · Mapping lines
{
  const map = $('#mapping'), svg = $('#mlines');
  hooks['s-why'] = {
    enter() {
      const L = $$('.mcol:not(.right) .mitem', map), R = $$('.mcol.right .mitem', map);
      const cl = $('.mcol:not(.right)', map), cr = $('.mcol.right', map);
      svg.innerHTML = L.map((a, i) => {
        const b = R[i];
        const x1 = cl.offsetLeft + a.offsetLeft + a.offsetWidth, y1 = cl.offsetTop + a.offsetTop + a.offsetHeight / 2;
        const x2 = cr.offsetLeft + b.offsetLeft, y2 = cr.offsetTop + b.offsetTop + b.offsetHeight / 2;
        const mx = (x1 + x2) / 2;
        return `<path d="M${x1 + 8} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2 - 8} ${y2}" style="animation-delay:${0.3 + i * 0.5}s"/>`;
      }).join('');
    },
  };
}

/* ---------- navigation ---------- */
const count = $('#count'), bar = $('#progress span'), notes = $('#notesPanel');
function go(i) {
  i = Math.max(0, Math.min(scenes.length - 1, i));
  if (i === cur && scenes[cur].classList.contains('active')) return;
  const old = scenes[cur];
  token++;
  hooks[old.id]?.leave?.();
  old.classList.remove('active');
  scenes.forEach((s, k) => s.classList.toggle('past', k < i));
  cur = i;
  const now = scenes[cur];
  now.classList.add('active');
  hooks[now.id]?.enter?.();
  count.textContent = `${cur + 1} / ${scenes.length}`;
  bar.style.width = `${((cur + 1) / scenes.length) * 100}%`;
  notes.textContent = $('.notes', now)?.textContent.trim() || '';
  history.replaceState(null, '', `#${cur + 1}`);
}
const next = () => { if (hooks[scenes[cur].id]?.advance?.()) return; go(cur + 1); };
const prev = () => go(cur - 1);
$('#next').onclick = next;
$('#prev').onclick = prev;
$('#fs').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
$('#notesBtn').onclick = () => (notes.hidden = !notes.hidden);

addEventListener('keydown', (e) => {
  const tag = e.target.tagName;
  if (tag === 'INPUT') { if (e.key === 'Escape' || e.key === 'Enter') e.target.blur(); return; }
  if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
  const k = e.key;
  if (['ArrowRight', 'PageDown', ' ', 'ArrowDown'].includes(k)) { e.preventDefault(); next(); }
  else if (['ArrowLeft', 'PageUp', 'ArrowUp', 'Backspace'].includes(k)) { e.preventDefault(); prev(); }
  else if (k === 'Home') go(0);
  else if (k === 'End') go(scenes.length - 1);
  else if (k === 'f' || k === 'F') $('#fs').click();
  else if (k === 'n' || k === 'N') $('#notesBtn').click();
});
addEventListener('hashchange', () => { const n = parseInt(location.hash.slice(1), 10); if (n) go(n - 1); });
// clicked buttons hand focus back to the page so the clicker keeps working
addEventListener('mouseup', () => setTimeout(() => { if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); }, 0));

// fade the control bar when the mouse is still
const hud = $('#hud'); let idle;
const wake = () => { hud.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => hud.classList.add('idle'), 2500); };
addEventListener('mousemove', wake); wake();

/* ---------- start: fonts first so the 3D labels use them ---------- */
(async () => {
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 2500))]);
  try {
    tms.hero = new TM3D($('#hero3d'), { mode: 'hero' });
    const m = (tms.model = new TM3D($('#model3d'), { mode: 'model' }));
    const labs = { tape: $('#labTape'), head: $('#labHead'), ctrl: $('#labCtrl') };
    m.afterRender = () => {
      const p = m.project('tape'), h = m.project('head'), c = m.project('ctrl');
      labs.tape.style.transform = `translate(${p.x - 120}px, ${p.y + 40}px)`;
      labs.head.style.transform = `translate(${h.x + 40}px, ${h.y - 30}px)`;
      labs.ctrl.style.transform = `translate(${c.x + 40}px, ${c.y - 40}px)`;
    };
    tms.push(tms.hero, tms.model);
    fit();
  } catch (err) {
    console.error(err);
    $$('.tm3d').forEach((el) => (el.innerHTML = '<p style="position:absolute;right:128px;bottom:200px;font-size:26px">The 3D view needs WebGL. Turn on hardware acceleration in the browser.</p>'));
  }
  const start = Math.max(0, Math.min(scenes.length - 1, (parseInt(location.hash.slice(1), 10) || 1) - 1));
  cur = start;
  go(start);
})();
