(function () {
  var script = document.currentScript;
  var DESKTOP_PAGE =
    (script && script.getAttribute('data-desktop-page')) || 'desktop.html';
  var ENTRY_PAGE =
    (script && script.getAttribute('data-entry-page')) || 'registration.html';

  function isMobileDevice() {
    var ua = navigator.userAgent || '';
    if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) {
      return true;
    }
    if (navigator.maxTouchPoints > 1 && /MacIntel|Macintosh/.test(navigator.platform || '')) {
      return true;
    }
    return false;
  }

  var path = (location.pathname || '').toLowerCase();
  var desktopName = DESKTOP_PAGE.split('/').pop().toLowerCase().replace(/\.html$/, '');
  var cleanPath = path.replace(/\/$/, '').replace(/\.html$/, '');
  var onDesktopPage = cleanPath.endsWith('/' + desktopName) || cleanPath === desktopName;

  if (!isMobileDevice() && !onDesktopPage) {
    location.replace(DESKTOP_PAGE);
    return;
  }
  if (isMobileDevice() && onDesktopPage) {
    location.replace(ENTRY_PAGE);
  }
})();
