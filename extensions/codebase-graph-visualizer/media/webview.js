(function(){
  const vscode = acquireVsCodeApi ? acquireVsCodeApi() : null;
  const reloadBtn = document.getElementById('reload');
  const frame = document.getElementById('frame');

  if (reloadBtn && frame) {
    reloadBtn.addEventListener('click', () => {
      frame.src = frame.src; // simple reload
    });
  }

  // Forward messages from iframe to VS Code if they opt-in to postMessage({type:...})
  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (vscode && msg && typeof msg === 'object' && msg.type) {
      vscode.postMessage(msg);
    }
  });
})();
