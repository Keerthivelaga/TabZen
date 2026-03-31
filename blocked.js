    document.getElementById('site-label').textContent = location.hostname || ''

    function tick() {
      chrome.storage.local.get('timerState', ({ timerState }) => {
        if (!timerState || !timerState.endTime) {
          document.getElementById('countdown').textContent = '--:--'
          return
        }
        const rem = Math.max(0, timerState.endTime - Date.now())
        const m = Math.floor(rem / 60000)
        const s = Math.floor((rem % 60000) / 1000)
        document.getElementById('countdown').textContent =
          String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0')
        if (rem <= 0) document.getElementById('countdown').textContent = '00:00'
      })
    }

    tick()
    setInterval(tick, 1000)