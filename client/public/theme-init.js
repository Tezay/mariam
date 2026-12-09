// Loaded as a blocking script before the first paint, so neither dark mode nor a reading
// setting ever flashes. It lives outside index.html so the Content-Security-Policy can allow
// scripts from 'self' only. The dashboard keeps its saved theme, the public pages take the
// visitor's choices (system by default), the TV stays as it is drawn. React applies a change
// through window.__mariamDisplay, so the rules below exist once.
(function () {
  var dashboard = /^\/(admin|org|login|activate|reset-password|unsubscribe)(\/|$)/;
  var tv = /^\/[^/]+\/[^/]+\/tv\/?$/;
  var root = document.documentElement;
  var CHOICES = {
    textSize: ['large', 'larger'],
    spacing: ['airy'],
    font: ['atkinson', 'opendyslexic'],
  };

  function matches(query) {
    return window.matchMedia(query).matches;
  }

  function read() {
    try {
      var prefs = JSON.parse(localStorage.getItem('mariam-display') || '{}');
      return prefs && typeof prefs === 'object' ? prefs : {};
    } catch (e) {
      return {};
    }
  }

  function attribute(name, value) {
    if (value) root.setAttribute(name, value);
    else root.removeAttribute(name);
  }

  function apply(prefs) {
    var path = location.pathname;
    if (tv.test(path)) return;
    var onDashboard = dashboard.test(path);
    var theme = onDashboard
      ? localStorage.getItem('mariam-theme') || 'system'
      : prefs.theme || 'system';
    root.classList.toggle(
      'dark',
      theme === 'dark' || (theme === 'system' && matches('(prefers-color-scheme: dark)'))
    );
    var contrast = prefs.contrast || (matches('(prefers-contrast: more)') ? 'more' : 'standard');
    attribute('data-contrast', !onDashboard && contrast === 'more' ? 'more' : null);
    for (var key in CHOICES) {
      attribute(
        'data-' + key.replace(/[A-Z]/g, '-$&').toLowerCase(),
        CHOICES[key].indexOf(prefs[key]) >= 0 ? prefs[key] : null
      );
    }
  }

  try {
    apply(read());
    window.__mariamDisplay = { read: read, apply: apply };
    var follow = function () {
      if (!dashboard.test(location.pathname)) apply(read());
    };
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', follow);
    window.matchMedia('(prefers-contrast: more)').addEventListener('change', follow);
  } catch (e) {}
})();
