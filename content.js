function checkUrlChange() {
  chrome.runtime.sendMessage(
    { type: 'URL_CHANGED', url: location.href },
    res => {
      if (res?.redirect) location.replace(res.redirect);
    }
  );
}

// Detecta mudanças SPA (pushState / replaceState)
(function () {
  const pushState = history.pushState;
  const replaceState = history.replaceState;

  history.pushState = function () {
    pushState.apply(this, arguments);
    checkUrlChange();
  };

  history.replaceState = function () {
    replaceState.apply(this, arguments);
    checkUrlChange();
  };

  window.addEventListener('popstate', checkUrlChange);
})();

// Primeira verificação ao carregar
checkUrlChange();