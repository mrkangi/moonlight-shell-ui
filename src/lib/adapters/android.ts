import { DEFAULT_PREFS } from '../mockData';
import type { PlatformAdapter, RpcEventMessage } from '../platform';
import type { SetSettingResult, SettingPrimitive, SettingsSchema } from '../settingsProtocol';
import type { AppRecord, HostRecord, PsWakeDdpHost, PsWakeEntry, ShellState, StreamPrefs } from '../types';

interface NativeAndroidBridge {
  invoke(callId: number, method: string, paramsJson: string): void;
}

declare global {
  interface Window {
    MoonlightBridge?: NativeAndroidBridge;
    __MOONLIGHT_RESOLVE__?: (callId: number, resultJson: string) => void;
    __MOONLIGHT_REJECT__?: (callId: number, errorMessage: string) => void;
    __MOONLIGHT_EVENT__?: (eventName: string, dataJson: string) => void;
    __MOONLIGHT_INPUT__?: (action: string) => void;
  }
}

const STORAGE_KEY = 'moonlight-shell-ui-android-v1';

let nextCallId = 1;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
const listeners = new Set<(msg: RpcEventMessage) => void>();
let hooksInstalled = false;

function installHooks() {
  if (hooksInstalled || typeof window === 'undefined') return;
  hooksInstalled = true;

  window.__MOONLIGHT_RESOLVE__ = (callId: number, resultJson: string) => {
    const entry = pending.get(callId);
    if (!entry) return;
    pending.delete(callId);
    try {
      entry.resolve(resultJson ? JSON.parse(resultJson) : null);
    } catch {
      entry.resolve(resultJson);
    }
  };

  window.__MOONLIGHT_REJECT__ = (callId: number, errorMessage: string) => {
    const entry = pending.get(callId);
    if (!entry) return;
    pending.delete(callId);
    entry.reject(new Error(errorMessage || 'Android bridge error'));
  };

  window.__MOONLIGHT_EVENT__ = (eventName: string, dataJson: string) => {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = dataJson ? (JSON.parse(dataJson) as Record<string, unknown>) : {};
    } catch {
      parsed = {};
    }
    const msg: RpcEventMessage = { event: eventName, data: parsed };
    listeners.forEach((fn) => fn(msg));
  };
}

function callNative<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  installHooks();
  const bridge = window.MoonlightBridge;
  if (!bridge) {
    return Promise.reject(new Error('未检测到 Android 原生桥接'));
  }
  const id = nextCallId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, {
      resolve: (v) => resolve(v as T),
      reject,
    });
    try {
      bridge.invoke(id, method, JSON.stringify(params));
    } catch (err) {
      pending.delete(id);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

export const androidAdapter: PlatformAdapter = {
  capabilities: {
    kind: 'android',
    isNative: true,
    supportsShellMode: false,
    supportsCustomBinaryPath: false,
    supportsGamepadCombos: false,
    supportsVirtualDisplay: true,
    supportsNativeSettings: true,
    supportsWake: true,
    supportsPsWake: true,
    supportsRename: false,
    supportsAppHiddenToggle: false,
    supportsAppDirectLaunch: false,
    supportsQuitShell: false,
    nativeKeyForwarding: true,
  },

  async startDaemon() {
    installHooks();
    await callNative('ready');
    return 'Artemis (Android)';
  },

  async subscribeEvents(handler: (msg: RpcEventMessage) => void) {
    installHooks();
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  },

  async loadState(): Promise<ShellState> {
    let uiPrefs: Partial<StreamPrefs> = {};
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StreamPrefs>;
        uiPrefs = parsed;
      }
    } catch {
      // Ignore corrupt local UI cache
    }
    try {
      const nativePrefs = await callNative<Partial<StreamPrefs>>('getPrefs');
      return {
        hosts: [],
        prefs: { ...DEFAULT_PREFS, ...uiPrefs, ...(nativePrefs ?? {}) },
      };
    } catch {
      return { hosts: [], prefs: { ...DEFAULT_PREFS, ...uiPrefs } };
    }
  },

  async saveState(state: ShellState) {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ theme: state.prefs.theme, glyph: state.prefs.glyph })
      );
    } catch {
      // Ignore storage quota issues
    }
  },

  async setDisplayMode() {},

  async quitShell() {
    await callNative('quitShell');
  },

  async findBinary() {
    return 'Artemis (Android)';
  },

  async openNativeSettings() {
    await callNative('openNativeSettings');
  },

  getHosts() {
    return callNative<HostRecord[]>('getHosts');
  },

  async addHost(address) {
    await callNative('addHost', { address });
  },

  async renameHost() {},

  async deleteHost(uuid) {
    await callNative('deleteHost', { uuid });
  },

  async wakeHost(host) {
    await callNative('wakeHost', { uuid: host.uuid ?? host.id });
  },

  listApps(host) {
    return callNative<AppRecord[]>('listApps', { uuid: host.uuid ?? host.id });
  },

  async setAppHidden() {},

  async setAppDirectLaunch() {},

  pairHost(host, pin) {
    return callNative<{ pin: string }>('pairHost', { uuid: host.uuid ?? host.id, pin });
  },

  async quitApp(host) {
    await callNative('quitApp', { uuid: host.uuid ?? host.id });
  },

  async syncPrefs(prefs) {
    await callNative('setPrefs', { ...prefs });
  },

  getSettingsSchema(_customPath, hostId) {
    return callNative<SettingsSchema>('getSettingsSchema', hostId ? { hostId } : {});
  },

  setSetting(key: string, value: SettingPrimitive, _customPath: string, hostId?: string) {
    return callNative<SetSettingResult>(
      'setSetting',
      hostId ? { key, value, hostId } : { key, value }
    );
  },

  resetSetting(key: string, _customPath: string, hostId: string) {
    return callNative<SetSettingResult>('resetSetting', { key, hostId });
  },

  clearHostSettings(hostId: string) {
    return callNative<SetSettingResult>('clearHostSettings', { hostId });
  },

  invokeSettingAction(actionId: string, _customPath: string, hostId?: string) {
    return callNative<SetSettingResult>(
      'invokeSettingAction',
      hostId ? { actionId, hostId } : { actionId }
    );
  },

  async startStream(host, app, prefs) {
    await callNative('startStream', {
      uuid: host.uuid ?? host.id,
      appId: app.id,
      appName: app.name,
      useVirtualDisplay: Boolean(prefs.useVirtualDisplay),
      prefs: { ...prefs },
    });
  },

  psWakeList() {
    return callNative<Record<string, PsWakeEntry>>('psWakeList');
  },

  psWakeSearch(host, timeoutMs, ps4) {
    return callNative<PsWakeDdpHost[]>('psWakeSearch', {
      host: host ?? '',
      timeoutMs: timeoutMs ?? 1500,
      ps4: Boolean(ps4),
    });
  },

  psWakeRegister(hostId, host, pin, accountId, isUserId) {
    return callNative<PsWakeEntry>('psWakeRegister', {
      hostId,
      host,
      pin,
      accountId,
      isUserId: Boolean(isUserId),
    });
  },

  psWakeImportKey(hostId, host, registKeyHex, nickname) {
    return callNative<PsWakeEntry>('psWakeImportKey', {
      hostId,
      host,
      registKeyHex,
      nickname: nickname ?? '',
    });
  },

  psWakeWakeup(hostId, host, ps4) {
    return callNative<{ ok: boolean; target?: string }>('psWakeWakeup', {
      hostId,
      host: host ?? '',
      ps4: Boolean(ps4),
    });
  },

  psWakeSleep(hostId, host, timeoutMs) {
    return callNative<{ ok: boolean; target?: string }>('psWakeSleep', {
      hostId,
      host: host ?? '',
      timeoutMs: timeoutMs ?? 8000,
    });
  },

  async psWakeRemove(hostId) {
    await callNative('psWakeRemove', { hostId });
  },
};
