# Codebase Graph Visualizer (VS Code/Cursor Extension)

This extension opens your local Codebase Graph Visualizer web app directly inside VS Code/Cursor using a Webview.

## Prerequisites
- The visualizer server in this repo is running (e.g., `node server.js`) and accessible at a URL like `http://localhost:3000`.
- VS Code or Cursor installed.

## Installation (Dev)
1. Open this repository folder in VS Code.
2. Open `extensions/codebase-graph-visualizer` in the Explorer.
3. Run `npm install` inside that folder:
   - `npm install`
4. Press F5 to launch the extension in a new Extension Development Host.

Alternatively, compile once:
- `npm run compile`

## Commands
- "Open Codebase Graph Visualizer": opens the main graph view
- "Open Codebase Tasks Board": opens the tasks board view

## Configuration
- `codebaseGraphVisualizer.serverUrl` (default: `http://localhost:3000`)
- `codebaseGraphVisualizer.viewPath` (default: `/`)
- `codebaseGraphVisualizer.tasksPath` (default: `/tasks.html`)

The Webview embeds `${serverUrl}${viewPath}` or `${serverUrl}${tasksPath}` in an iframe with a restrictive CSP that allows the configured origin.

## Message Passing (optional)
If the visualizer posts messages from the page, you can forward messages to VS Code by calling:
```js
window.parent.postMessage({ type: 'openFile', path: '/absolute/file/path' }, '*');
```
The extension listens for `openFile` (opens the file in the editor) and `notify` (shows an information message).

## Packaging
To build a .vsix, install `vsce` and run from this folder:
```
npm i -g @vscode/vsce
vsce package
```
Then install in VS Code: `Extensions` panel -> `...` -> `Install from VSIX...`.
