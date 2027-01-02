let ytApiPromise = null;

/**
 * Loads the official YouTube IFrame Player API once per page lifecycle.
 */
export function loadYouTubeIframeApi() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No window'));
  }
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise((resolve, reject) => {
    let settled = false;
    const finishOk = (yt) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      resolve(yt);
    };
    const finishErr = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      ytApiPromise = null;
      reject(err);
    };

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') {
        try { prevReady(); } catch (_) {}
      }
      if (window.YT && window.YT.Player) {
        finishOk(window.YT);
      }
    };

    const existingScript = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => finishErr(new Error('YouTube API blocked/offline'));
      document.head.appendChild(tag);
    }

    const pollInterval = setInterval(() => {
      if (window.YT && window.YT.Player) {
        clearInterval(pollInterval);
        finishOk(window.YT);
      }
    }, 120);

    const timeoutId = setTimeout(() => {
      clearInterval(pollInterval);
      if (window.YT && window.YT.Player) {
        finishOk(window.YT);
      } else {
        finishErr(new Error('YouTube IFrame API timeout'));
      }
    }, 9000);
  });

  return ytApiPromise;
}
