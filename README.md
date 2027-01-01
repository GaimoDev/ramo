# Ramo

Ramo is a Windows desktop app for exploring ChatGPT conversations on a canvas. Select a sentence in an answer, ask a follow-up in a new branch, and return to the original passage whenever you want. You can also bring two branches together in a single question.

![Ramo in split view with a software engineering study on the left and its highlighted passages on the right](docs/ramo.png)

## Try the example

The first launch opens a built-in study about software engineering. You can explore it without sending a prompt. The interface is currently in Brazilian Portuguese.

1. Click **Arquitetura de software** in the answer or on the map. Both open the same topic.
2. Go back and select the full sentence that starts with **Planejamento**. Choose **Criar ramo** to write a question, or **Explicar** to request an explanation immediately. The canvas card gets a short title while the reader keeps the full quote and its formatting.
3. Open that branch and choose **Cruzar ideias**. Select **Banco de dados** and ask how database requirements affect project planning. A dotted line connects the resulting answer to its second source.

Drag cards to rearrange the map, drag the background to pan, and use the mouse wheel to zoom. Press **Ctrl+K** to search your library or find favorites and **Ctrl+N** to start a study. The topic menu lets you edit answers and export a study as Markdown.

## Run from source

Use Windows x64 with Git, Node.js and npm. Development has been tested with Node.js 26, npm 11, Electron 43 and Codex CLI 0.180.0. For live answers, Ramo looks for `codex.exe` in the default Codex desktop installation or on your `PATH`. The integration uses experimental Codex app server features, so other versions may behave differently.

Run these commands in PowerShell. The data directory setting lets you run Ramo on a machine without an `E:` drive.

```powershell
git clone https://github.com/GaimoDev/ramo.git
Set-Location ramo
npm.cmd ci
$env:RAMO_DATA = Join-Path $env:LOCALAPPDATA 'Ramo'
npm.cmd start
```

Keep the same `RAMO_DATA` setting when you reopen the app. PowerShell sets it only for the current session and its child processes. Without it, this prototype uses `E:\data\ramo`. Each directory has its own library and supports one running instance.

For live questions, open **Conectar** and choose **Entrar com ChatGPT**. If you already signed in through Codex, use **Atualizar conexão**. The **ChatGPT** menu lists the models available for your next question. Press **Enter** to send or **Shift+Enter** for a new line.

## Account and data

- **Sign-in.** ChatGPT is the only provider currently enabled. Ramo uses the local Codex app server with ChatGPT sign-in and disables API-key fallback. Live requests count toward the Codex usage available to your account.
- **Context.** Each request sends your question, the selected passage and up to roughly 28,000 characters from the relevant conversation paths to OpenAI. Recent context takes priority. A question connecting two topics includes both paths, with shared ancestors included once.
- **Generation.** Ramo requests a temporary session with no tools and checks that the server confirms isolation. It streams one answer at a time. Stopping a response preserves the text already received.
- **Storage.** Studies, quotes and card positions live in `estudos.sqlite` under the data directory. Ramo adds no database encryption. Close the app and copy the data directory for a backup. Markdown exports are for reading and omit the canvas layout.

## Development

| PowerShell command | What it does |
| --- | --- |
| `npm.cmd run build` | Check TypeScript and build the desktop app and renderer into `app/` |
| `npm.cmd run dev` | Rebuild and launch without the type check |
| `npm.cmd test` | Run unit tests for context, titles, storage, export and layout |
| `npm.cmd run test:desktop` | Build and run the Electron UI tests in a separate library |
| `npm.cmd run package` | Build the Windows x64 app in `release/Ramo-win32-x64/` |
| `node test/desktop.mjs --packaged` | Run UI tests against the packaged executable |
| `npm.cmd run format` | Format the source and tests with Prettier |

The desktop tests use a real Codex sign-in check and simulate answer generation. Close the packaged app before rebuilding it. To run the packaged version, keep `Ramo.exe` together with the other files in its output directory.

## How it works

- [App.tsx](src/ui/App.tsx) manages the library, study navigation and streaming updates. The renderer uses **React 19**, TypeScript, Vite and plain CSS.
- [Canvas.tsx](src/ui/Canvas.tsx) draws the map with positioned React components and SVG connections. [Reader.tsx](src/ui/Reader.tsx) renders Markdown, and [anchors.ts](src/ui/anchors.ts) keeps a selection continuous across formatting changes.
- [domain.ts](src/domain.ts) models each topic with a parent and an optional second source. It also builds the context for each request.
- [main.ts](src/desktop/main.ts) coordinates Electron, [SQLite storage](src/desktop/store.ts) and the provider. [preload.ts](src/desktop/preload.ts) exposes a small IPC interface to React.
- [provider.ts](src/desktop/providers/provider.ts) defines the provider interface for account status, sign-in, streaming and cancellation. [chatgpt.ts](src/desktop/providers/chatgpt.ts) implements it for ChatGPT.

## Roadmap

Internationalization is the next step, starting with an English interface alongside Brazilian Portuguese.