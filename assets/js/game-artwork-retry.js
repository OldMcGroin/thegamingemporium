/* A Manager upload has an immutable, uniquely named asset. A temporary
 * failed request during deployment (or a cached failed response) must not
 * immediately replace valid artwork with the placeholder. */
(() => {
  const pattern = /^\/Images\/Games\/manager-[1-9][0-9]*-[a-f0-9]{16}\.webp$/;
  const delays = [250, 1800];
  window.tgeRetryGameArtwork = img => {
    const src = img.getAttribute('src') || '';
    const original = src.split('?')[0];
    // Other images use their existing fallback behaviour; legacy missing
    // slug artwork must not generate extra requests across the catalogue.
    if (!pattern.test(original)) return false;
    const attempt = Number(img.dataset.tgeArtworkRetry || 0);
    if (!Number.isInteger(attempt) || attempt < 0 || attempt >= delays.length) return false;
    img.dataset.tgeArtworkRetry = String(attempt + 1);
    setTimeout(() => {
      // Ignore a removed image or a newer selection while the retry waits.
      if (!img.isConnected || img.getAttribute('src') !== src || img.naturalWidth > 0) return;
      img.src = original + '?tgeArtworkRetry=' + Date.now() + '-' + (attempt + 1);
    }, delays[attempt]);
    return true;
  };
})();
