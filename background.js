// TabZen background service worker

// ── Alarm handling ──
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'pomodoro') return

  const { timerState } = await chrome.storage.local.get('timerState')
  if (!timerState) return

  const { focusMins = 25, breakMins = 5 } =
    await chrome.storage.local.get(['focusMins', 'breakMins'])

  if (timerState.phase === 'focus') {
    // → switch to break
    const newState = {
      ...timerState,
      phase: 'break',
      endTime: Date.now() + breakMins * 60 * 1000,
      sessions: (timerState.sessions || 0) + 1,
    }

    await chrome.storage.local.set({ timerState: newState })
    await setBlocking(false)

    chrome.alarms.create('pomodoro', {
      delayInMinutes: breakMins
    })

  } else {
    // → switch to focus
    const newState = {
      ...timerState,
      phase: 'focus',
      endTime: Date.now() + focusMins * 60 * 1000,
    }

    await chrome.storage.local.set({ timerState: newState })
    await setBlocking(true)

    chrome.alarms.create('pomodoro', {
      delayInMinutes: focusMins
    })
  }
})


// ── Blocking ──
async function setBlocking(enabled) {
  const existing = await chrome.declarativeNetRequest.getDynamicRules()
  const existingIds = existing.map(r => r.id)

  if (enabled) {
    const { blocklist = [] } = await chrome.storage.local.get('blocklist')
    if (!blocklist.length) return

    const rules = blocklist.map((domain, i) => ({
      id: i + 1,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: { extensionPath: '/blocked.html' }
      },
      condition: {
        urlFilter: `*${domain}*`,
        resourceTypes: ['main_frame']
      }
    }))

    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: existingIds,
      addRules: rules
    })

  } else {
    if (existingIds.length) {
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: existingIds
      })
    }
  }

  await chrome.storage.local.set({ blockingActive: enabled })
}


// ── Message handling ──
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

  if (msg.type === 'START_FOCUS') {
    handleStartFocus().then(() => sendResponse({ ok: true }))
    return true
  }

  if (msg.type === 'STOP_TIMER') {
    handleStop().then(() => sendResponse({ ok: true }))
    return true
  }

  if (msg.type === 'SKIP_PHASE') {
    handleSkipPhase().then(() => sendResponse({ ok: true }))
    return true
  }

  if (msg.type === 'UPDATE_BLOCKLIST') {
    setBlocking(msg.active).then(() => sendResponse({ ok: true }))
    return true
  }
})


// ── Start Focus ──
async function handleStartFocus() {
  const { focusMins = 25 } =
    await chrome.storage.local.get('focusMins')

  const endTime = Date.now() + focusMins * 60 * 1000

  const timerState = {
    phase: 'focus',
    endTime,
    sessions: 0
  }

  await chrome.storage.local.set({ timerState })
  await setBlocking(true)

  chrome.alarms.create('pomodoro', {
    delayInMinutes: focusMins
  })
}


// ── Stop ──
async function handleStop() {
  await chrome.alarms.clear('pomodoro')
  await chrome.storage.local.set({ timerState: null })
  await setBlocking(false)
}


// ── Skip Phase ──
async function handleSkipPhase() {
  const { timerState } = await chrome.storage.local.get('timerState')
  if (!timerState) return

  const { focusMins = 25, breakMins = 5 } =
    await chrome.storage.local.get(['focusMins', 'breakMins'])

  let newState

  if (timerState.phase === 'focus') {
    // → skip to break
    newState = {
      ...timerState,
      phase: 'break',
      endTime: Date.now() + breakMins * 60 * 1000,
      sessions: (timerState.sessions || 0) + 1,
    }

    await setBlocking(false)

    chrome.alarms.create('pomodoro', {
      delayInMinutes: breakMins
    })

  } else {
    // → skip to focus
    newState = {
      ...timerState,
      phase: 'focus',
      endTime: Date.now() + focusMins * 60 * 1000,
    }

    await setBlocking(true)

    chrome.alarms.create('pomodoro', {
      delayInMinutes: focusMins
    })
  }

  await chrome.storage.local.set({ timerState: newState })
}


// ── Install ──
chrome.runtime.onInstalled.addListener(() => {
  console.log('TabZen installed')
})