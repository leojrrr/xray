// Runs in the isolated world: reads settings from chrome.storage and hands them
// to content.js (MAIN world) through a DOM attribute + event.
(() => {
  const push = (settings) => {
    document.documentElement.dataset.xvfSettings = JSON.stringify(settings || {});
    window.dispatchEvent(new CustomEvent('xvf-settings'));
  };
  chrome.storage.sync.get('settings', (r) => push(r.settings));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.settings) push(changes.settings.newValue);
  });
})();
