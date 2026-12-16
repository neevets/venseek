# Venseek

![Node.js 24 LTS](https://img.shields.io/badge/Node.js-24%20LTS-339933?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![UI React](https://img.shields.io/badge/UI-React-087EA4?logo=react&logoColor=white)
![Build Vite](https://img.shields.io/badge/Build-Vite-646CFF?logo=vite&logoColor=white)

Web-based coding assistant for **DeepSeek** and **Venice AI**. Features in-memory sessions, provider model selection, text attachments, streaming responses, and Markdown rendering. Attached code is sent to the active provider along with the message. The app does not execute commands or modify files.

Built on the official Vite React template and the OpenAI SDK as a protocol-compatible client for both providers.

## Run

Requires Node.js 24 LTS and npm.

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:3000. API keys are configured server-side: copy `.env.example` to `.env` and fill in the relevant variables. Anyone with access to the instance can use a key configured on the server.

For development, run `npm run dev` in a second terminal alongside `npm start`. Vite proxies API routes to the local server on port 3000.

## Windows x64

Pre-built executables are available in [Releases](https://github.com/neevets/venseek/releases). Open **VNC-DPS-Release-x64.exe** to use the chat. **VNC-DPS-Debug-x64.exe** includes the WebView2 inspector, diagnostic logs, unminified JavaScript, and source maps. Each executable bundles the full UI and uses the system's Microsoft Edge WebView2 runtime. If it is missing, install [WebView2 Evergreen x64](https://developer.microsoft.com/microsoft-edge/webview2/).

In the desktop app, enter your API key in **Connect provider**. The key is persisted in local storage and WebView2 connects directly over HTTPS to the selected provider. The executable works without Node.js or an external chat server.

To build both executables from source using Node.js 24 LTS:

```sh
npm ci
npm run build:windows
```

The packaging step downloads the official NeutralinoJS runtime and verifies its SHA-256. Results are saved to `artifacts/`. On every push and pull request, GitHub Actions typechecks the code, builds the web app, produces both variants, and smoke-tests their startup on Windows before uploading the artifacts. Publishing a `v*` version tag attaches both verified executables to the corresponding GitHub Release.
