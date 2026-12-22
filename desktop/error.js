(function () {
  var params = new URLSearchParams(window.location.search);
  var reason = params.get('reason');
  var reasonEl = document.getElementById('reason');
  if (reason && reasonEl) {
    reasonEl.textContent = reason;
    reasonEl.hidden = false;
  }

  var api = window.graphbookDesktop;
  var btnReload = document.getElementById('btn-reload');
  var btnReset = document.getElementById('btn-reset-layout');
  var btnLogs = document.getElementById('btn-open-logs');

  if (btnReload) {
    btnReload.addEventListener('click', function () {
      if (api && typeof api.reloadApp === 'function') {
        api.reloadApp();
      } else {
        window.location.reload();
      }
    });
  }

  if (btnReset) {
    btnReset.addEventListener('click', function () {
      if (api && typeof api.resetLayoutAndReload === 'function') {
        api.resetLayoutAndReload();
      }
    });
  }

  if (btnLogs) {
    btnLogs.addEventListener('click', function () {
      if (api && typeof api.openLogsFolder === 'function') {
        api.openLogsFolder();
      }
    });
  }
})();
