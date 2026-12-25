import { DEFAULT_PREFS, DEMO_APPS, DEMO_HOSTS } from '../mockData';
import { MOCK_SETTINGS_SCHEMA } from '../mockSettingsSchema';
import type { PlatformAdapter } from '../platform';
import type { SetSettingResult, SettingPrimitive } from '../settingsProtocol';
import type { ShellState } from '../types';

const STORAGE_KEY = 'moonlight-shell-state-v1';

export const mockAdapter: PlatformAdapter = {
  capabilities: {
    kind: 'mock',
    isNative: false,
    supportsShellMode: true,
    supportsCustomBinaryPath: true,
    supportsGamepadCombos: true,
    supportsVirtualDisplay: false,
    supportsNativeSettings: false,
    supportsWake: true,
    supportsRename: true,
    supportsAppHiddenToggle: true,
    supportsAppDirectLaunch: true,
    supportsQuitShell: false,
    nativeKeyForwarding: false,
  },

  async startDaemon() {
    return null;
  },

  async subscribeEvents() {
    return () => {};
  },

  async loadState(): Promise<ShellState> {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ShellState>;
        return {
          hosts: Array.isArray(parsed.hosts) ? parsed.hosts : DEMO_HOSTS,
          prefs: { ...DEFAULT_PREFS, ...(parsed.prefs ?? {}) },
        };
      }
    } catch {
      // Fallback cleanly to demo state
    }
    return { hosts: DEMO_HOSTS, prefs: DEFAULT_PREFS };
  },

  async saveState(state: ShellState) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state, null, 2));
  },

  async setDisplayMode() {},

  async quitShell() {},

  async findBinary() {
    return null;
  },

  async openNativeSettings() {},

  async getHosts() {
    return DEMO_HOSTS;
  },

  async addHost() {
    await new Promise((r) => setTimeout(r, 250));
  },

  async renameHost() {},

  async deleteHost() {},

  async wakeHost() {
    await new Promise((r) => setTimeout(r, 300));
  },

  async listApps(host) {
    await new Promise((r) => setTimeout(r, 120));
    return DEMO_APPS[host.id] ?? DEMO_APPS['host-main'];
  },

  async setAppHidden() {},

  async setAppDirectLaunch() {},

  async pairHost(_host, pin) {
    return { pin };
  },

  async quitApp() {
    await new Promise((r) => setTimeout(r, 900));
  },

  async syncPrefs() {},

  async getSettingsSchema() {
    return JSON.parse(JSON.stringify(MOCK_SETTINGS_SCHEMA));
  },

  async setSetting(key: string, value: SettingPrimitive): Promise<SetSettingResult> {
    if (key === 'video.unlockBitrate') {
      return {
        ok: true,
        patch: { [key]: value },
        schemaUpdates: {
          'video.bitrateKbps': { max: value ? 500000 : 150000 },
        },
      };
    }
    return { ok: true, patch: { [key]: value } };
  },

  async invokeSettingAction(actionId: string): Promise<SetSettingResult> {
    return { ok: true, toast: `预览模式：已执行 ${actionId}` };
  },

  async startStream() {
    await new Promise((r) => setTimeout(r, 1200));
  },
};
