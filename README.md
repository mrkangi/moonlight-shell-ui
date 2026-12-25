# moonlight-shell-ui

Shared 16:9 console UI (React 19 + TypeScript + Motion + Vite) for both:

- **Windows**: `moonlight-ng` (Tauri v2 shell + headless `Moonlight.exe rpc`)
- **Android**: `moonlight-android` / Artemis (WebView `ShellActivity` + `MoonlightBridge`)

## Platform Abstraction

All platform-specific calls are isolated under `src/lib/platform.ts` and `src/lib/adapters/`:

- `tauri.ts` — Tauri v2 `invoke` / `listen` RPC adapter
- `android.ts` — Async `window.MoonlightBridge.invoke(callId, method, paramsJson)` adapter
- `mock.ts` — Browser preview adapter

Views (`App.tsx`, `HostsView.tsx`, `AppsView.tsx`, `SettingsView.tsx`) share a single codebase and toggle platform-only rows via `PlatformCapabilities`.

## Development

```bash
npm ci
npm run dev
npm run build
```

Both clients consume this repo as a git submodule (no copied source). On push/tag, GitHub Actions also publishes `ui-dist.tar.gz`.
