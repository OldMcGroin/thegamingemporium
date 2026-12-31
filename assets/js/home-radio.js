(function () {
  'use strict';
  var radio = document.querySelector('[data-emporium-radio]');
  if (!radio) return;
  // Suppress a second copy of the homepage launcher inside our own browsing view.
  try {
    if (window.frameElement && window.frameElement.hasAttribute('data-radio-browse-frame')) {
      radio.hidden = true;
      return;
    }
  } catch (error) {}
  var panel = radio.querySelector('[data-radio-panel]');
  var summary = panel && panel.querySelector('summary');
  var load = radio.querySelector('[data-radio-load]');
  var minimise = radio.querySelector('[data-radio-minimise]');
  var stop = radio.querySelector('[data-radio-unload]');
  var frame = radio.querySelector('[data-radio-frame]');
  var template = radio.querySelector('[data-radio-template]');
  var subtitle = radio.querySelector('[data-radio-subtitle]');
  var note = radio.querySelector('[data-radio-note]');
  if (!panel || !summary || !load || !minimise || !stop || !frame || !template ||
      !template.content || !subtitle || !note) return;

  var site = document.querySelector('.site-bg');
  var marker = null;
  var browserFrame = null;
  var originalURL = null;
  var lastBrowseURL = null;
  var dockObserver = null;
  var childThemeObserver = null;
  var observedDocument = null;
  var oldScrollY = 0;
  var loaded = false;
  var defaultSubtitle = subtitle.textContent;
  var defaultNote = note.textContent;

  function updateDock() {
    if (!browserFrame) return;
    document.documentElement.style.setProperty('--tge-radio-dock-height',
      Math.ceil(radio.getBoundingClientRect().height) + 'px');
  }

  function syncPanel() {
    var isMinimised = loaded && !panel.open;
    radio.toggleAttribute('data-radio-minimised', isMinimised);
    frame.inert = isMinimised;
    if (isMinimised) frame.setAttribute('aria-hidden', 'true');
    else frame.removeAttribute('aria-hidden');
    var player = frame.querySelector('iframe');
    if (player) {
      if (isMinimised) player.setAttribute('tabindex', '-1');
      else player.removeAttribute('tabindex');
    }
    subtitle.textContent = isMinimised ? 'Player minimised · tap to reopen' :
      (loaded ? 'Music player · Chiptunes.app' : defaultSubtitle);
    updateDock();
    if (loaded) window.requestAnimationFrame(updateDock);
  }

  function safeBrowseURL() {
    try {
      var url = new URL(browserFrame.contentWindow.location.href);
      return (url.protocol === 'https:' || url.protocol === 'http:') &&
        url.origin === window.location.origin ? url : null;
    } catch (error) {
      return null;
    }
  }

  function mirrorURL() {
    if (!browserFrame) return;
    var url = safeBrowseURL();
    if (!url) return;
    lastBrowseURL = url.href;
    if (url.href !== window.location.href) {
      try {
        // The child's native navigation supplies the session history; keep the
        // address bar in sync without adding extra duplicate history entries.
        window.history.replaceState(window.history.state, '', url.href);
      } catch (error) {}
    }
  }

  function mirrorTheme() {
    try {
      var theme = browserFrame.contentDocument.documentElement.getAttribute('data-theme');
      if (theme === 'light' || theme === 'dark') document.documentElement.setAttribute('data-theme', theme);
    } catch (error) {}
  }

  function publicBrowseLink(event) {
    // Don't frame external sites or the private Game Manager, and don't let
    // an ordinary link deliberately navigate the outer radio document.
    if (!(event.target instanceof event.currentTarget.defaultView.Element)) return;
    var link = event.target.closest('a[href]');
    if (!link || link.hasAttribute('download')) return;
    var url;
    try { url = new URL(link.href, event.currentTarget.location.href); }
    catch (error) { return; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
    var target = (link.getAttribute('target') || '').toLowerCase();
    if (url.origin !== window.location.origin || /^\/admin(?:\/|$)/i.test(url.pathname)) {
      if (!target || target === '_self' || target === '_top' || target === '_parent') {
        link.setAttribute('target', '_blank');
        var rel = (link.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
        if (rel.indexOf('noopener') < 0) rel.push('noopener');
        link.setAttribute('rel', rel.join(' '));
      }
    } else if (target === '_top' || target === '_parent') {
      link.setAttribute('target', '_self');
    }
  }

  function browseLoaded() {
    if (!browserFrame) return;
    var url = safeBrowseURL();
    if (!url) return;
    mirrorURL();
    mirrorTheme();
    var childDocument;
    try { childDocument = browserFrame.contentDocument; }
    catch (error) { return; }
    if (!childDocument || childDocument === observedDocument) return;
    observedDocument = childDocument;
    childDocument.addEventListener('click', publicBrowseLink, true);
    browserFrame.contentWindow.addEventListener('hashchange', mirrorURL);
    browserFrame.contentWindow.addEventListener('popstate', mirrorURL);
    if (childThemeObserver) childThemeObserver.disconnect();
    if (typeof MutationObserver !== 'undefined') {
      childThemeObserver = new MutationObserver(mirrorTheme);
      childThemeObserver.observe(childDocument.documentElement, {
        attributes: true, attributeFilter: ['data-theme']
      });
    }
  }

  function enterRadioMode() {
    if (!site || !radio.parentNode || browserFrame) return false;
    originalURL = window.location.href;
    lastBrowseURL = originalURL;
    oldScrollY = window.scrollY;
    marker = document.createComment('Gaming Emporium Radio original location');
    radio.parentNode.insertBefore(marker, radio);
    // Move only the empty radio, before mounting its audio iframe.
    document.body.appendChild(radio);
    browserFrame = document.createElement('iframe');
    browserFrame.className = 'tge-radio-browse-frame';
    browserFrame.setAttribute('data-radio-browse-frame', '');
    browserFrame.setAttribute('title', 'Browse The Gaming Emporium');
    browserFrame.addEventListener('load', browseLoaded);
    browserFrame.src = originalURL;
    document.body.classList.add('tge-radio-shell');
    document.documentElement.classList.add('tge-radio-shell-active');
    document.body.appendChild(browserFrame);
    if (typeof ResizeObserver !== 'undefined') {
      dockObserver = new ResizeObserver(updateDock);
      dockObserver.observe(radio);
    }
    window.addEventListener('resize', updateDock);
    updateDock();
    return true;
  }

  function exitRadioMode() {
    if (!browserFrame) return;
    var currentURL = safeBrowseURL();
    var destination = currentURL ? currentURL.href : lastBrowseURL;
    if (dockObserver) dockObserver.disconnect();
    if (childThemeObserver) childThemeObserver.disconnect();
    dockObserver = childThemeObserver = null;
    observedDocument = null;
    window.removeEventListener('resize', updateDock);
    browserFrame.remove();
    browserFrame = null;
    document.body.classList.remove('tge-radio-shell');
    document.documentElement.classList.remove('tge-radio-shell-active');
    document.documentElement.style.removeProperty('--tge-radio-dock-height');

    if (destination && destination !== originalURL) {
      // Return to the exact public page, normally loaded, once radio mode ends.
      window.location.replace(destination);
      return;
    }
    if (marker && marker.parentNode) {
      marker.parentNode.insertBefore(radio, marker);
      marker.remove();
    }
    marker = null;
    window.scrollTo(0, oldScrollY);
    load.focus();
  }

  load.hidden = false;
  panel.addEventListener('toggle', syncPanel);
  load.addEventListener('click', function () {
    if (loaded) return;
    var inRadioMode = enterRadioMode();
    frame.appendChild(template.content.cloneNode(true));
    frame.hidden = false;
    loaded = true;
    load.hidden = true;
    minimise.hidden = false;
    stop.hidden = false;
    note.textContent = inRadioMode ?
      'Minimise to keep listening while browsing. Stop the player to exit radio mode.' :
      'Minimise to keep listening on this page. Open in a new tab to listen while navigating.';
    syncPanel();
    minimise.focus();
  });
  minimise.addEventListener('click', function () {
    panel.open = false;
    syncPanel();
    summary.focus();
  });
  stop.addEventListener('click', function () {
    frame.replaceChildren();
    frame.hidden = true;
    loaded = false;
    load.hidden = false;
    minimise.hidden = true;
    stop.hidden = true;
    note.textContent = defaultNote;
    syncPanel();
    exitRadioMode();
    if (!browserFrame) load.focus();
  });
})();
