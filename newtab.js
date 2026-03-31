const CIRC = 597
const SUGGESTED = ['youtube.com','twitter.com','instagram.com','reddit.com','facebook.com','tiktok.com','netflix.com','twitch.tv']

let focusMins = 25
let breakMins = 5
let ts = null
let blocklist = []
let tickInt = null

function p(n) {
  return String(n).padStart(2, '0')
}

// 🕒 Clock
function clockTick() {
  const n = new Date()
  document.getElementById('clock').textContent =
    p(n.getHours()) + ':' + p(n.getMinutes())

  const D = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
  const M = ['January','February','March','April','May','June','July','August','September','October','November','December']

  document.getElementById('date-str').textContent =
    D[n.getDay()] + ', ' + M[n.getMonth()] + ' ' + n.getDate()
}
clockTick()
setInterval(clockTick, 1000)

// 📦 Init
chrome.storage.local.get(
  ['timerState','blocklist','intention','focusMins','breakMins'],
  (r) => {
    focusMins = r.focusMins || 25
    breakMins = r.breakMins || 5
    blocklist = r.blocklist || []

    if (r.intention) {
      document.getElementById('intention').value = r.intention
    }

    ts = r.timerState || null

    syncDur()
    ts ? startTick() : resetUI()
  }
)

// ✍️ Intention
document.getElementById('intention').addEventListener('input', (e) => {
  chrome.storage.local.set({ intention: e.target.value })
})

// ⏱ Duration
function syncDur() {
  document.querySelectorAll('[data-f]').forEach(b =>
    b.classList.toggle('on', parseInt(b.dataset.f) === focusMins)
  )
  document.querySelectorAll('[data-b]').forEach(b =>
    b.classList.toggle('on', parseInt(b.dataset.b) === breakMins)
  )

  if (!ts) {
    document.getElementById('timer-time').textContent =
      p(focusMins) + ':00'
  }
}

document.querySelectorAll('[data-f]').forEach(b =>
  b.addEventListener('click', () => {
    if (ts) return
    focusMins = parseInt(b.dataset.f)
    chrome.storage.local.set({ focusMins })
    syncDur()
  })
)

document.querySelectorAll('[data-b]').forEach(b =>
  b.addEventListener('click', () => {
    if (ts) return
    breakMins = parseInt(b.dataset.b)
    chrome.storage.local.set({ breakMins })
    syncDur()
  })
)

// 🎯 Ring
function setRing(ratio, phase) {
  const prog = document.getElementById('prog')
  prog.style.strokeDashoffset =
    CIRC * (1 - Math.max(0, Math.min(1, ratio)))

  prog.classList.toggle('brk', phase === 'break')
}

// 🎨 Render
function renderTick() {
  if (!ts) {
    resetUI()
    return
  }

  const total =
    (ts.phase === 'focus' ? focusMins : breakMins) * 60000

  const rem = Math.max(0, ts.endTime - Date.now())

  document.getElementById('timer-time').textContent =
    p(Math.floor(rem / 60000)) + ':' +
    p(Math.floor((rem % 60000) / 1000))

  document.getElementById('timer-label').textContent =
    ts.phase === 'focus' ? 'FOCUS' : 'BREAK'

  document.getElementById('timer-label').style.color =
    ts.phase === 'focus' ? 'var(--accent)' : 'var(--green)'

  setRing(rem / total, ts.phase)

  const s = ts.sessions || 0

  document.getElementById('sess-txt').textContent =
    s + ' session' + (s !== 1 ? 's' : '') + ' today'

  document.querySelectorAll('.dot').forEach((d, i) => {
    d.classList.toggle('done', i < s % 4 && ts.phase === 'focus')
    d.classList.toggle('brk', i < s % 4 && ts.phase === 'break')
  })

  document.getElementById('ldot').classList.toggle(
    'on',
    ts.phase === 'focus'
  )

  document.getElementById('dur-row').style.opacity = '0.3'
  document.getElementById('dur-row').style.pointerEvents = 'none'

  const ctrl = document.getElementById('controls')

  if (!ctrl.querySelector('.btn-stop')) {
    ctrl.innerHTML = `
      <button class="btn btn-skip" id="skip-btn">
        ${ts.phase === 'focus' ? 'Skip break' : 'Skip focus'}
      </button>
      <button class="btn btn-stop" id="stop-btn">Stop</button>
    `

    document.getElementById('stop-btn').onclick = stopTimer
    document.getElementById('skip-btn').onclick = skipPhase
  }
}

// 🔁 Tick
function startTick() {
  clearInterval(tickInt)
  tickInt = setInterval(renderTick, 500)
  renderTick()
}

// 🔘 Actions (via background)

function startFocus() {
  chrome.runtime.sendMessage({ type: 'START_FOCUS' })
}

function stopTimer() {
  chrome.runtime.sendMessage({ type: 'STOP_TIMER' })
}

function skipPhase() {
  chrome.runtime.sendMessage({ type: 'SKIP_PHASE' })
}

// 🔄 Reset UI
function resetUI() {
  clearInterval(tickInt)

  document.getElementById('timer-time').textContent =
    p(focusMins) + ':00'

  document.getElementById('timer-label').textContent = 'READY'
  document.getElementById('timer-label').style.color =
    'var(--text-2)'

  setRing(1, 'idle')

  document.getElementById('controls').innerHTML =
    `<button class="btn btn-start" id="main-btn">Start Focus</button>`

  document.getElementById('main-btn').onclick = startFocus

  document.getElementById('dur-row').style.opacity = '1'
  document.getElementById('dur-row').style.pointerEvents = 'all'

  document.getElementById('ldot').classList.remove('on')

  document.querySelectorAll('.dot').forEach(d => d.className = 'dot')

  document.getElementById('sess-txt').textContent =
    '0 sessions today'
}

// 🔁 LIVE SYNC
chrome.storage.onChanged.addListener((changes) => {
  if (changes.timerState) {
    ts = changes.timerState.newValue

    if (ts) {
      startTick()
    } else {
      resetUI()
    }
  }

  if (changes.blocklist) {
    blocklist = changes.blocklist.newValue || []
  }
})

// 📦 Blocklist UI (unchanged)
function renderPanel() {
  const chips = document.getElementById('chips')
  chips.innerHTML = ''

  SUGGESTED.filter(s => !blocklist.includes(s)).forEach(site => {
    const b = document.createElement('button')
    b.className = 'chip'
    b.textContent = '+ ' + site
    b.onclick = () => addSite(site)
    chips.appendChild(b)
  })

  const items = document.getElementById('b-items')
  items.innerHTML = ''

  if (!blocklist.length) {
    items.innerHTML =
      '<div class="empty-note">No sites blocked.</div>'
    return
  }

  blocklist.forEach(site => {
    const row = document.createElement('div')
    row.className = 'b-row'
    row.innerHTML = `<span>${site}</span><button class="rm">×</button>`
    row.querySelector('.rm').onclick = () => removeSite(site)
    items.appendChild(row)
  })
}

async function addSite(raw) {
  const clean = raw.trim().toLowerCase()
    .replace(/^https?:\/\//,'')
    .replace(/^www\./,'')
    .split('/')[0]

  if (!clean || blocklist.includes(clean)) return

  blocklist.push(clean)
  await chrome.storage.local.set({ blocklist })
  renderPanel()
}

async function removeSite(site) {
  blocklist = blocklist.filter(s => s !== site)
  await chrome.storage.local.set({ blocklist })
  renderPanel()
}

// Panel controls
document.getElementById('block-btn').onclick = () => {
  renderPanel()
  document.getElementById('overlay').classList.add('open')
}

document.getElementById('close-p').onclick = () =>
  document.getElementById('overlay').classList.remove('open')

document.getElementById('overlay').onclick = e => {
  if (e.target.id === 'overlay')
    document.getElementById('overlay').classList.remove('open')
}

document.getElementById('add-s').onclick = () => {
  const v = document.getElementById('s-inp').value
  if (v.trim()) {
    addSite(v)
    document.getElementById('s-inp').value = ''
  }
}

document.getElementById('s-inp').onkeydown = e => {
  if (e.key === 'Enter') {
    addSite(e.target.value)
    e.target.value = ''
  }
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape')
    document.getElementById('overlay').classList.remove('open')
})
