import { DEFAULT_PREFS, DEMO_APPS, DEMO_HOSTS } from '../mockData';
import { MOCK_SETTINGS_SCHEMA } from '../mockSettingsSchema';
import type { PlatformAdapter } from '../platform';
import {
  filterSchemaForHost,
  flattenSchemaValues,
  type SetSettingResult,
  type SettingPrimitive,
  type SettingsSchema,
} from '../settingsProtocol';
import type { PsWakeDdpHost, PsWakeEntry, ShellState } from '../types';

const STORAGE_KEY = 'moonlight-shell-state-v1';
const HOST_OVERRIDES_KEY = 'moonlight-shell-host-overrides-v1';
const PS_WAKE_KEY = 'moonlight-shell-ps-wake-v1';

function loadMockPsWake(): Record<string, PsWakeEntry> {
  try {
    const raw = localStorage.getItem(PS_WAKE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, PsWakeEntry>;
  } catch {
    // ignore corrupt mock cache
  }
  return {};
}

function saveMockPsWake(map: Record<string, PsWakeEntry>) {
  try {
    localStorage.setItem(PS_WAKE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

type OverrideMap = Record<string, Record<string, SettingPrimitive>>;

function loadMockOverrides(): OverrideMap {
  if (typeof window !== 'undefined' && window.location.search.includes('demoOverrides=1')) {
    return {
      'host-main': {
        'video.resolution': '3840x2160',
        'video.bitrateKbps': 80000,
        'video.hdr': false,
        'audio.config': '5.1-surround',
      },
    };
  }
  try {
    const raw = localStorage.getItem(HOST_OVERRIDES_KEY);
    if (raw) return JSON.parse(raw) as OverrideMap;
  } catch {
    // ignore corrupt mock cache
  }
  return {};
}

function saveMockOverrides(map: OverrideMap) {
  try {
    localStorage.setItem(HOST_OVERRIDES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

const mockGlobalValues: Record<string, SettingPrimitive> = flattenSchemaValues(MOCK_SETTINGS_SCHEMA);

function buildMockSchema(hostId?: string): SettingsSchema {
  const clone: SettingsSchema = JSON.parse(JSON.stringify(MOCK_SETTINGS_SCHEMA));
  const overrides = hostId ? loadMockOverrides()[hostId] ?? {} : {};
  const effectiveUnlock = Boolean(
    hostId && 'video.unlockBitrate' in overrides
      ? overrides['video.unlockBitrate']
      : mockGlobalValues['video.unlockBitrate']
  );

  for (const cat of clone.categories) {
    for (const grp of cat.groups) {
      for (const item of grp.items) {
        if ('value' in item) {
          const gVal = mockGlobalValues[item.key] ?? item.value;
          if (hostId) {
            item.defaultValue = gVal;
            if (item.key in overrides) {
              item.value = overrides[item.key] as never;
              item.overridden = true;
            } else {
              item.value = gVal as never;
              item.overridden = false;
            }
          } else {
            item.value = gVal as never;
          }
        }
        if (item.key === 'video.bitrateKbps' && item.type === 'slider') {
          item.max = effectiveUnlock ? 500000 : 150000;
        }
      }
    }
  }
  return hostId ? filterSchemaForHost(clone) : clone;
}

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
    supportsPsWake: true,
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

  async getSettingsSchema(_customPath, hostId) {
    return buildMockSchema(hostId);
  },

  async setSetting(
    key: string,
    value: SettingPrimitive,
    _customPath: string,
    hostId?: string
  ): Promise<SetSettingResult> {
    if (hostId) {
      const all = loadMockOverrides();
      const map = { ...(all[hostId] ?? {}) };
      const gVal = mockGlobalValues[key];
      let overridden = true;
      if (gVal === value) {
        delete map[key];
        overridden = false;
      } else {
        map[key] = value;
      }
      if (Object.keys(map).length === 0) delete all[hostId];
      else all[hostId] = map;
      saveMockOverrides(all);

      if (key === 'video.unlockBitrate') {
        return {
          ok: true,
          overridden,
          patch: { [key]: value },
          schemaUpdates: {
            'video.bitrateKbps': { max: value ? 500000 : 150000 },
          },
        };
      }
      return { ok: true, overridden, patch: { [key]: value } };
    }

    mockGlobalValues[key] = value;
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

  async resetSetting(
    key: string,
    _customPath: string,
    hostId: string
  ): Promise<SetSettingResult> {
    const all = loadMockOverrides();
    if (all[hostId]) {
      delete all[hostId][key];
      if (Object.keys(all[hostId]).length === 0) delete all[hostId];
      saveMockOverrides(all);
    }
    const gVal = mockGlobalValues[key];
    const res: SetSettingResult = {
      ok: true,
      overridden: false,
      patch: gVal !== undefined ? { [key]: gVal } : undefined,
    };
    if (key === 'video.unlockBitrate') {
      res.schemaUpdates = {
        'video.bitrateKbps': { max: gVal ? 500000 : 150000 },
      };
    }
    return res;
  },

  async clearHostSettings(hostId: string): Promise<SetSettingResult> {
    const all = loadMockOverrides();
    delete all[hostId];
    saveMockOverrides(all);
    return { ok: true, toast: '已恢复全部全局设置' };
  },

  async invokeSettingAction(actionId: string): Promise<SetSettingResult> {
    return { ok: true, toast: `预览模式：已执行 ${actionId}` };
  },

  async startStream() {
    await new Promise((r) => setTimeout(r, 1200));
  },

  async psWakeList() {
    return loadMockPsWake();
  },

  async psWakeSearch(host): Promise<PsWakeDdpHost[]> {
    await new Promise((r) => setTimeout(r, 300));
    return [
      {
        ip: host || '192.168.1.50',
        statusCode: 620,
        statusReason: 'Server Standby',
        state: 'standby',
        hostId: 'AABBCCDDEEFF',
        hostName: 'PS5-LivingRoom',
        hostType: 'PS5',
        systemVersion: '10010000',
        runningAppName: null,
      },
    ];
  },

  async psWakeRegister(hostId, host, pin, accountId) {
    if (!/^\d{8}$/.test(pin.replace(/[\s-]/g, ''))) {
      throw new Error('PS5 PIN 必须为 8 位数字');
    }
    if (!accountId.trim()) {
      throw new Error('请输入 PSN Account ID 或 64 位数字 ID');
    }
    await new Promise((r) => setTimeout(r, 400));
    const entry: PsWakeEntry = {
      registered: true,
      canSleep: true,
      host: host.trim() || '192.168.1.50',
      nickname: 'PS5-LivingRoom',
      mac: 'AA:BB:CC:DD:EE:FF',
      registeredAt: Math.floor(Date.now() / 1000),
      state: 'awake',
    };
    const all = loadMockPsWake();
    all[hostId] = entry;
    saveMockPsWake(all);
    return entry;
  },

  async psWakeImportKey(hostId, host, registKeyHex, nickname) {
    const clean = registKeyHex.trim().replace(/^0x/i, '');
    if (!/^[0-9a-fA-F]{1,16}$/.test(clean)) {
      throw new Error('rp_regist_key 应为十六进制字符串（最多 8–16 位）');
    }
    const entry: PsWakeEntry = {
      registered: true,
      canSleep: false,
      host: host.trim() || '192.168.1.50',
      nickname: nickname?.trim() || 'PS5',
      mac: '',
      registeredAt: Math.floor(Date.now() / 1000),
      state: 'standby',
    };
    const all = loadMockPsWake();
    all[hostId] = entry;
    saveMockPsWake(all);
    return entry;
  },

  async psWakeWakeup(_hostId, host) {
    await new Promise((r) => setTimeout(r, 300));
    return { ok: true, target: host || '192.168.1.50' };
  },

  async psWakeSleep(hostId, host) {
    await new Promise((r) => setTimeout(r, 350));
    const all = loadMockPsWake();
    if (all[hostId]) {
      if (!all[hostId].canSleep) {
        throw new Error('当前绑定不含待机凭据（rp_key），请使用 PIN 重新绑定');
      }
      all[hostId] = { ...all[hostId], state: 'standby' };
      saveMockPsWake(all);
    }
    return { ok: true, target: host || '192.168.1.50' };
  },

  async psWakeRemove(hostId) {
    const all = loadMockPsWake();
    delete all[hostId];
    saveMockPsWake(all);
  },
};
