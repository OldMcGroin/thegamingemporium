(function () {
  'use strict';
  var modal = document.querySelector('[data-suggestion-modal]');
  var form = document.querySelector('[data-suggestion-form]');
  if (!modal || !form) return;
  var titleInput = form.querySelector('[name="game_title"]');
  var message = form.querySelector('[data-suggestion-message]');
  var submit = form.querySelector('button[type="submit"]');
  var previousFocus = null;

  function showDuplicate(data) {
    message.textContent = data.message || 'Thanks for the suggestion! That project is already in our catalogue.';
    message.classList.add('is-error');
    var existing = data.existing;
    // Only permit known, same-site catalogue paths. Never render response HTML.
    if (existing && typeof existing.url === 'string' &&
        /^\/(?:game\/[a-zA-Z0-9_-]+|categories\/abandonware)\/$/.test(existing.url)) {
      var link = document.createElement('a');
      link.href = existing.url;
      link.textContent = existing.kind === 'category'
        ? 'Find ' + existing.title + ' in Abandonware'
        : 'View ' + existing.title + ' on The Gaming Emporium';
      message.appendChild(document.createTextNode(' '));
      message.appendChild(link);
    }
  }

  function openModal() {
    previousFocus = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('has-suggestion-modal');
    setTimeout(function () { titleInput.focus(); }, 0);
  }
  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove('has-suggestion-modal');
    if (previousFocus && previousFocus.focus) previousFocus.focus();
  }
  document.querySelectorAll('[data-suggestion-open]').forEach(function (b) { b.addEventListener('click', openModal); });
  modal.querySelectorAll('[data-suggestion-close]').forEach(function (b) { b.addEventListener('click', closeModal); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    message.textContent = '';
    message.className = 'suggestion-form__message';
    submit.disabled = true;
    submit.textContent = 'Submitting…';
    try {
      var payload = Object.fromEntries(new FormData(form).entries());
      // Check the URL before sending a submission. The submission endpoint
      // independently repeats this guard (including for non-browser clients).
      if (!payload.website) {
        var check = await fetch('/api/suggestion-check', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({game_link: payload.game_link})
        });
        var checked = await check.json().catch(function () { return {}; });
        if (check.status === 409 && checked.code === 'project_already_listed') {
          showDuplicate(checked);
          return;
        }
        if (!check.ok || checked.ok !== true) throw new Error('Could not check the catalogue. Please try again.');
      }
      var res = await fetch('/submit-suggestion', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload)
      });
      var data = await res.json().catch(function () { return {}; });
      if (res.status === 409 && data.code === 'project_already_listed') {
        showDuplicate(data);
        return;
      }
      if (!res.ok) throw new Error(data.message || 'Could not submit your suggestion.');
      form.reset();
      message.innerHTML = '<strong>✔ Thanks!</strong><span>Your suggestion has been sent.</span>';
      message.classList.add('is-success');
      setTimeout(function () {
        closeModal();
        message.textContent = '';
        message.className = 'suggestion-form__message';
      }, 2000);
    } catch (err) {
      message.textContent = err.message || 'Could not submit your suggestion.';
      message.classList.add('is-error');
    } finally {
      submit.disabled = false;
      submit.textContent = 'Submit Suggestion';
    }
  });
})();
