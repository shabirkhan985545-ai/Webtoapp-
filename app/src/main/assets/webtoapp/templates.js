window.WebToAppTemplates = {
  counter: {
    id: 'counter',
    name: 'Pulse Counter',
    description: 'Tactile offline counter & focus timer with live console logs.',
    packageId: 'com.example.pulsecounter',
    themeColor: '#06B6D4',
    html: `<main class="app">
  <div class="badge">OFFLINE READY</div>
  <h1>Pulse Counter</h1>
  <p class="subtitle">Tap to count reps, laps, or daily habits.</p>
  <div id="count-display" class="counter-value">0</div>
  <div class="btn-row">
    <button id="btn-dec" class="btn btn-muted" aria-label="Decrease">−1</button>
    <button id="btn-inc" class="btn btn-primary" aria-label="Increase">+1 Tap</button>
  </div>
  <button id="btn-reset" class="btn btn-ghost">Reset Counter</button>
</main>`,
    css: `* { box-sizing: border-box; }
body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: linear-gradient(160deg, #090d14, #111c2b);
  color: #f8fafc;
  font-family: system-ui, -apple-system, sans-serif;
  padding: 20px;
}
.app {
  width: 100%;
  max-width: 340px;
  background: rgba(255,255,255,0.05);
  border: 1px solid rgba(255,255,255,0.12);
  border-radius: 24px;
  padding: 28px 22px;
  text-align: center;
  box-shadow: 0 20px 50px rgba(0,0,0,0.45);
}
.badge {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #22d3ee;
  background: rgba(34,211,238,0.14);
  padding: 4px 10px;
  border-radius: 999px;
}
h1 { margin: 12px 0 4px; font-size: 24px; }
.subtitle { margin: 0 0 20px; font-size: 13px; color: #94a3b8; }
.counter-value {
  font-size: 64px;
  font-weight: 800;
  color: #22d3ee;
  margin: 10px 0 24px;
  transition: transform 0.12s ease;
}
.btn-row { display: grid; grid-template-columns: 1fr 1.6fr; gap: 10px; margin-bottom: 10px; }
.btn {
  min-height: 52px;
  border: none;
  border-radius: 14px;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
}
.btn-primary { background: #06b6d4; color: #04151a; }
.btn-muted { background: #1e293b; color: #f8fafc; }
.btn-ghost { width: 100%; background: transparent; color: #94a3b8; border: 1px solid rgba(255,255,255,0.14); }`,
    js: `let count = 0;
try {
  const saved = localStorage.getItem('pulse_count');
  if (saved !== null) count = parseInt(saved, 10) || 0;
} catch (_) {}

const display = document.getElementById('count-display');
const update = (delta) => {
  count = Math.max(0, count + delta);
  display.textContent = count;
  display.style.transform = 'scale(1.08)';
  setTimeout(() => { display.style.transform = 'scale(1)'; }, 110);
  try { localStorage.setItem('pulse_count', String(count)); } catch (_) {}
  console.log('Counter updated:', count);
};

display.textContent = count;
document.getElementById('btn-inc').addEventListener('click', () => update(1));
document.getElementById('btn-dec').addEventListener('click', () => update(-1));
document.getElementById('btn-reset').addEventListener('click', () => {
  count = 0;
  update(0);
  console.info('Counter reset to 0');
});
console.log('Pulse Counter initialized offline.');`
  },

  arcade: {
    id: 'arcade',
    name: 'Neon Tap Arcade',
    description: 'Fast 60fps HTML5 Canvas reflex game with particles and score.',
    packageId: 'com.example.neontap',
    themeColor: '#10B981',
    html: `<div class="hud">
  <div>Score: <strong id="score">0</strong></div>
  <div>Best: <strong id="best">0</strong></div>
  <button id="btn-restart">Restart</button>
</div>
<canvas id="game"></canvas>`,
    css: `html, body {
  margin: 0; padding: 0; height: 100%; overflow: hidden;
  background: #070b12; color: #f1f5f9;
  font-family: system-ui, sans-serif;
  display: flex; flex-direction: column;
}
.hud {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px 16px; background: #101724; border-bottom: 1px solid #1e293b;
  font-size: 14px;
}
#score { color: #10b981; }
#best { color: #38bdf8; }
#btn-restart {
  min-height: 36px; padding: 6px 12px; border: none; border-radius: 8px;
  background: #10b981; color: #022014; font-weight: 700; cursor: pointer;
}
canvas { flex: 1; width: 100%; display: block; touch-action: manipulation; }`,
    js: `const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
let score = 0, best = 0;
try { best = parseInt(localStorage.getItem('neon_best') || '0', 10) || 0; } catch (_) {}
bestEl.textContent = best;

let target = { x: 150, y: 180, r: 28 };
let sparks = [];

function resize() {
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
}
window.addEventListener('resize', resize);
resize();

function spawnTarget() {
  const pad = 42;
  target.x = pad + Math.random() * Math.max(40, canvas.width - pad * 2);
  target.y = pad + Math.random() * Math.max(40, canvas.height - pad * 2);
}

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const dist = Math.hypot(x - target.x, y - target.y);
  if (dist <= target.r + 12) {
    score++;
    if (score > best) {
      best = score;
      try { localStorage.setItem('neon_best', String(best)); } catch (_) {}
      bestEl.textContent = best;
    }
    scoreEl.textContent = score;
    for (let i = 0; i < 10; i++) {
      sparks.push({ x: target.x, y: target.y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6, life: 1 });
    }
    spawnTarget();
  }
});

document.getElementById('btn-restart').addEventListener('click', () => {
  score = 0; scoreEl.textContent = '0'; spawnTarget();
  console.log('Arcade round restarted');
});

function loop() {
  ctx.fillStyle = 'rgba(7, 11, 18, 0.35)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r, 0, Math.PI * 2);
  ctx.fillStyle = '#10b981';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#6ee7b7';
  ctx.stroke();

  sparks = sparks.filter(s => s.life > 0.05);
  for (const s of sparks) {
    s.x += s.vx; s.y += s.vy; s.life *= 0.9;
    ctx.fillStyle = 'rgba(34, 211, 238, ' + s.life + ')';
    ctx.fillRect(s.x, s.y, 4, 4);
  }
  requestAnimationFrame(loop);
}
spawnTarget();
loop();
console.log('Neon Tap Arcade running at 60fps.');`
  },

  checklist: {
    id: 'checklist',
    name: 'Field Checklist',
    description: 'Offline task checklist with progress bar and local persistence.',
    packageId: 'com.example.checklist',
    themeColor: '#6366F1',
    html: `<div class="wrap">
  <header>
    <h1>Field Checklist</h1>
    <p id="progress-label">0 of 0 completed</p>
    <div class="bar"><div id="bar-fill"></div></div>
  </header>
  <form id="add-form">
    <input id="task-input" type="text" placeholder="Add offline task..." required />
    <button type="submit">Add</button>
  </form>
  <ul id="task-list"></ul>
</div>`,
    css: `body {
  margin: 0; background: #0f172a; color: #f8fafc;
  font-family: system-ui, sans-serif; padding: 18px;
}
.wrap { max-width: 440px; margin: 0 auto; }
h1 { margin: 0 0 4px; font-size: 22px; }
#progress-label { margin: 0 0 10px; font-size: 13px; color: #94a3b8; }
.bar { height: 8px; border-radius: 999px; background: #1e293b; overflow: hidden; margin-bottom: 16px; }
#bar-fill { height: 100%; width: 0%; background: #818cf8; transition: width 0.2s ease; }
#add-form { display: flex; gap: 8px; margin-bottom: 14px; }
#task-input {
  flex: 1; min-height: 44px; padding: 8px 12px; border-radius: 10px;
  border: 1px solid #334155; background: #020617; color: #f8fafc;
}
#add-form button {
  min-height: 44px; padding: 0 16px; border: none; border-radius: 10px;
  background: #6366f1; color: white; font-weight: 700; cursor: pointer;
}
ul { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; }
li {
  display: flex; align-items: center; justify-content: space-between;
  padding: 12px; border-radius: 12px; background: #1e293b;
}
li.done span { text-decoration: line-through; color: #64748b; }
li button { background: transparent; border: none; color: #f87171; font-size: 16px; cursor: pointer; }`,
    js: `let tasks = [
  { id: 1, text: 'Test offline preview', done: true },
  { id: 2, text: 'Customize app icon', done: false },
  { id: 3, text: 'Build standalone app', done: false }
];
try {
  const raw = localStorage.getItem('field_tasks');
  if (raw) tasks = JSON.parse(raw);
} catch (_) {}

const list = document.getElementById('task-list');
const fill = document.getElementById('bar-fill');
const label = document.getElementById('progress-label');

function save() {
  try { localStorage.setItem('field_tasks', JSON.stringify(tasks)); } catch (_) {}
}

function render() {
  list.innerHTML = '';
  const doneCount = tasks.filter(t => t.done).length;
  label.textContent = doneCount + ' of ' + tasks.length + ' completed';
  fill.style.width = (tasks.length ? (doneCount / tasks.length) * 100 : 0) + '%';

  tasks.forEach(t => {
    const li = document.createElement('li');
    if (t.done) li.className = 'done';
    const left = document.createElement('label');
    left.style.display = 'flex';
    left.style.gap = '10px';
    left.style.alignItems = 'center';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = t.done;
    cb.onchange = () => { t.done = cb.checked; save(); render(); };
    const span = document.createElement('span');
    span.textContent = t.text;
    left.append(cb, span);

    const del = document.createElement('button');
    del.textContent = '×';
    del.onclick = () => { tasks = tasks.filter(x => x.id !== t.id); save(); render(); };
    li.append(left, del);
    list.appendChild(li);
  });
}

document.getElementById('add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('task-input');
  const text = input.value.trim();
  if (!text) return;
  tasks.unshift({ id: Date.now(), text, done: false });
  input.value = '';
  save();
  render();
  console.log('Added task:', text);
});
render();`
  },

  blank: {
    id: 'blank',
    name: 'Blank Starter',
    description: 'Clean minimal HTML5, CSS, and vanilla JS scaffold.',
    packageId: 'com.example.webapp',
    themeColor: '#06B6D4',
    html: `<main class="container">
  <h1>Hello Mobile App</h1>
  <p>Edit HTML, CSS, and JS tabs to build your offline app.</p>
  <button id="hello-btn">Say Hello</button>
</main>`,
    css: `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #0b0f14;
  color: #f3f4f6;
  font-family: system-ui, sans-serif;
  text-align: center;
  padding: 24px;
}
button {
  margin-top: 12px;
  min-height: 46px;
  padding: 10px 20px;
  border: none;
  border-radius: 12px;
  background: #06b6d4;
  color: #03151b;
  font-weight: 700;
  font-size: 15px;
}`,
    js: `document.getElementById('hello-btn').addEventListener('click', () => {
  console.log('Button tapped at', new Date().toLocaleTimeString());
});`
  }
};
