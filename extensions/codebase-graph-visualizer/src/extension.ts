import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext) {
  const openGraphDisposable = vscode.commands.registerCommand('codebaseGraphVisualizer.open', () => {
    openVisualizer(context, 'Graph Visualizer', 'codebaseGraphVisualizer.viewPath');
  });

  const openTasksDisposable = vscode.commands.registerCommand('codebaseGraphVisualizer.openTasks', () => {
    openVisualizer(context, 'Task Board', 'codebaseGraphVisualizer.tasksPath');
  });

  context.subscriptions.push(openGraphDisposable, openTasksDisposable);
}

function openVisualizer(context: vscode.ExtensionContext, title: string, pathConfigKey: string) {
  const config = vscode.workspace.getConfiguration();
  const baseUrl = (config.get<string>('codebaseGraphVisualizer.serverUrl') || 'http://localhost:3000').replace(/\/$/, '');
  const path = config.get<string>(pathConfigKey) || '/';
  const targetUrl = `${baseUrl}${path.startsWith('/') ? path : '/' + path}`;

  const panel = vscode.window.createWebviewPanel(
    'codebaseGraphVisualizer',
    `Codebase: ${title}`,
    vscode.ViewColumn.Active,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')]
    }
  );

  panel.webview.html = getHtml(panel.webview, context, targetUrl);

  // Listen for messages from the Webview
  panel.webview.onDidReceiveMessage(async (message) => {
    switch (message?.type) {
      case 'openFile': {
        const filePath = message.path as string | undefined;
        if (!filePath) return;
        try {
          const uri = vscode.Uri.file(filePath);
          const doc = await vscode.workspace.openTextDocument(uri);
          await vscode.window.showTextDocument(doc, { preview: false });
        } catch (err) {
          vscode.window.showErrorMessage(`Failed to open file: ${err}`);
        }
        break;
      }
      case 'notify': {
        const text = message.text as string | undefined;
        if (text) vscode.window.showInformationMessage(text);
        break;
      }
    }
  });
}

function getHtml(webview: vscode.Webview, context: vscode.ExtensionContext, targetUrl: string): string {
  const cspSource = webview.cspSource;

  // Allow the server origin used by the user
  const url = new URL(targetUrl);
  const origin = `${url.protocol}//${url.host}`;

  const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, 'media', 'webview.js'));

  const nonce = getNonce();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${cspSource} ${origin} https: data:; script-src 'nonce-${nonce}'; style-src ${cspSource} 'unsafe-inline'; frame-src ${origin}; connect-src ${origin};">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Codebase Graph Visualizer</title>
  <style>
    html, body, #frame { height: 100%; width: 100%; padding: 0; margin: 0; border: 0; }
    #bar { height: 32px; display: flex; align-items: center; gap: 8px; padding: 0 8px; border-bottom: 1px solid #3333; }
    #frame { height: calc(100% - 32px); }
  </style>
</head>
<body>
  <div id="bar">
    <button id="reload">Reload</button>
    <span id="status">Target: ${targetUrl}</span>
  </div>
  <iframe id="frame" src="${targetUrl}" sandbox="allow-scripts allow-forms allow-same-origin allow-downloads"></iframe>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}

function getNonce() {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}

export function deactivate() {}
