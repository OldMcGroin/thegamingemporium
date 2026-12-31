(function () {
  'use strict';
  var radio = document.querySelector('[data-emporium-radio]');
  if (!radio) return;
  var load = radio.querySelector('[data-radio-load]');
  var unload = radio.querySelector('[data-radio-unload]');
  var frame = radio.querySelector('[data-radio-frame]');
  var template = radio.querySelector('[data-radio-template]');
  var loaded = radio.querySelector('[data-radio-loaded]');
  if (!load || !unload || !frame || !template || !template.content || !loaded) return;
  load.hidden = false;
  load.addEventListener('click', function () {
    if (frame.querySelector('iframe')) return;
    frame.appendChild(template.content.cloneNode(true));
    frame.hidden = false;
    load.hidden = true;
    unload.hidden = false;
    loaded.hidden = false;
    // Keep the frame mounted when the details panel is collapsed; removing it
    // explicitly via Close player releases the third-party audio/session.
    unload.focus();
  });
  unload.addEventListener('click', function () {
    frame.replaceChildren();
    frame.hidden = true;
    loaded.hidden = true;
    unload.hidden = true;
    load.hidden = false;
    load.focus();
  });
})();
