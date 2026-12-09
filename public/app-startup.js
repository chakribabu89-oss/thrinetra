(function () {
  try {
    var params = new URLSearchParams(window.location.search);
    if (params.get('source') !== 'app' || window.location.pathname !== '/login') return;
    var token = localStorage.getItem('thrinetra:member-session');
    if (token) window.location.replace('/app/home?source=app');
  } catch (_) {
    // The normal React session flow remains the fallback.
  }
})();
