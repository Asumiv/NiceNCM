import vm from 'node:vm';

export const TARGET_PAGE = 'orpheus://orpheus/pub/app.html';

/**
 * Minimal page mock: enough of window/document for the framework and runtime
 * without needing a browser DOM implementation.
 */
export function createPage({
  url = TARGET_PAGE,
  topLevel = true,
  readyState = 'complete'
} = {}) {
  const events = new EventTarget();
  const errors = [];
  const document = {
    readyState,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events)
  };
  const console = {
    error: (...args) => errors.push(args),
    warn: () => {},
    log: () => {}
  };
  const location = new URL(url);
  const window = { location, document, console };
  window.top = topLevel ? window : {};
  const context = vm.createContext({
    window,
    top: window.top,
    location,
    document,
    console,
    URL,
    Symbol,
    EventTarget,
    setTimeout,
    clearTimeout,
    queueMicrotask,
    Promise
  });

  function fireDomReady() {
    document.readyState = 'interactive';
    events.dispatchEvent(new Event('DOMContentLoaded'));
  }

  return { window, document, events, errors, context, fireDomReady };
}
