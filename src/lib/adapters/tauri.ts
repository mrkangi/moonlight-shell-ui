import { DEFAULT_PREFS } from '../mockData';
import type { PlatformAdapter, RpcEventMessage } from '../platform';
import type { SetSettingResult, SettingPrimitive, SettingsSchema } from '../settingsProtocol';
import type { AppRecord, HostRecord, PsWakeDdpHost, PsWakeEntry, ShellState, StreamPrefs } from '../types';

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
  return tauriInvoke<T>(cmd, args);
}

function rpcCall<T>(
  method: string,
  params?: Record<string, unknown>,
  customPath?: string
): Promise<T> {
  return invoke<T>('rpc_call', {
    method,
    params: params ?? {},
    customPath: customPath ?? '',
  });
}

export const tauriAdapter: PlatformAdapter = {
  capabilities: {
    kind: 'tauri',
    isNative: true,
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
    supportsQuitShell: true,
    nativeKeyForwarding: false,
  },

  startDaemon(customPath) {
    return invoke<string>('start_rpc', { customPath });
  },

  async subscribeEvents(handler: (msg: RpcEventMessage) => void) {
    const { listen } = await import('@tauri-apps/api/event');
    return listen<RpcEventMessage>('moonlight-rpc', (ev) => handler(ev.payload));
  },

  async loadState(): Promise<ShellState> {
    try {
      const raw = await invoke<string | null>('load_state');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ShellState>;
        return {
          hosts: [],
          prefs: { ...DEFAULT_PREFS, ...(parsed.prefs ?? {}) },
        };
      }
    } catch {
      // Fallback to defaults
    }
    return { hosts: [], prefs: DEFAULT_PREFS };
  },

  async saveState(state: ShellState) {
    await invoke('save_state', { json: JSON.stringify(state, null, 2) });
  },

  async setDisplayMode(mode: StreamPrefs['shellMode']) {
    await invoke('set_display_mode', { mode });
  },

  async quitShell() {
    await invoke('quit_shell');
  },

  findBinary(customPath) {
    return invoke<string | null>('find_moonlight_binary', { customPath });
  },

  async openNativeSettings() {},

  getHosts(customPath) {
    return rpcCall<HostRecord[]>('getHosts', {}, customPath);
  },

  async addHost(address, customPath) {
    await rpcCall('addHost', { address }, customPath);
  },

  async renameHost(uuid, name, customPath) {
    await rpcCall('renameHost', { uuid, name }, customPath);
  },

  async deleteHost(uuid, customPath) {
    await rpcCall('deleteHost', { uuid }, customPath);
  },

  async wakeHost(host, customPath) {
    await rpcCall('wakeHost', { uuid: host.uuid ?? host.id }, customPath);
  },

  listApps(host, customPath) {
    return rpcCall<AppRecord[]>(
      'listApps',
      { uuid: host.uuid ?? host.id, includeHidden: false },
      customPath
    );
  },

  async setAppHidden(host, appId, hidden, customPath) {
    await rpcCall('setAppHidden', { uuid: host.uuid ?? host.id, appId, hidden }, customPath);
  },

  async setAppDirectLaunch(host, appId, directLaunch, customPath) {
    await rpcCall(
      'setAppDirectLaunch',
      { uuid: host.uuid ?? host.id, appId, directLaunch },
      customPath
    );
  },

  pairHost(host, pin, customPath) {
    return rpcCall<{ pin: string }>(
      'pairHost',
      { uuid: host.uuid ?? host.id, pin },
      customPath
    );
  },

  async quitApp(host, customPath) {
    await rpcCall('quitApp', { uuid: host.uuid ?? host.id }, customPath);
  },

  async syncPrefs(prefs, customPath) {
    await rpcCall('setPrefs', { ...prefs }, customPath);
  },

  getSettingsSchema(customPath, hostId) {
    return rpcCall<SettingsSchema>(
      'getSettingsSchema',
      hostId ? { hostId } : {},
      customPath
    );
  },

  async setSetting(key: string, value: SettingPrimitive, customPath: string, hostId?: string) {
    if (!hostId && key === 'shell.displayMode') {
      await invoke('set_display_mode', { mode: String(value) });
      return { ok: true };
    }
    if (!hostId && key === 'shell.moonlightPath') {
      return { ok: true, restartRequired: true };
    }
    return rpcCall<SetSettingResult>(
      'setSetting',
      hostId ? { key, value, hostId } : { key, value },
      customPath
    );
  },

  resetSetting(key: string, customPath: string, hostId: string) {
    return rpcCall<SetSettingResult>('resetSetting', { key, hostId }, customPath);
  },

  clearHostSettings(hostId: string, customPath: string) {
    return rpcCall<SetSettingResult>('clearHostSettings', { hostId }, customPath);
  },

  invokeSettingAction(actionId: string, customPath: string, hostId?: string) {
    return rpcCall<SetSettingResult>(
      'invokeSettingAction',
      hostId ? { actionId, hostId } : { actionId },
      customPath
    );
  },

  async startStream(host, app, prefs) {
    // StreamingPreferences are already persisted via setSetting; do not send stale shell prefs.
    await rpcCall(
      'startStream',
      { uuid: host.uuid ?? host.id, appId: app.id },
      prefs.moonlightPath
    );
  },

  psWakeList() {
    return invoke<Record<string, PsWakeEntry>>('ps_wake_list');
  },

  psWakeSearch(host, timeoutMs, ps4) {
    return invoke<PsWakeDdpHost[]>('ps_wake_search', {
      host: host ?? null,
      timeoutMs: timeoutMs ?? 1500,
      ps4: Boolean(ps4),
    });
  },

  psWakeRegister(hostId, host, pin, accountId, isUserId) {
    return invoke<PsWakeEntry>('ps_wake_register', {
      hostId,
      host,
      pin,
      accountId,
      isUserId: Boolean(isUserId),
    });
  },

  psWakeImportKey(hostId, host, registKeyHex, nickname) {
    return invoke<PsWakeEntry>('ps_wake_import_key', {
      hostId,
      host,
      registKeyHex,
      nickname: nickname ?? null,
    });
  },

  psWakeWakeup(hostId, host, ps4) {
    return invoke<{ ok: boolean; target?: string }>('ps_wake_wakeup', {
      hostId,
      host: host ?? null,
      ps4: Boolean(ps4),
    });
  },

  psWakeSleep(hostId, host, timeoutMs) {
    return invoke<{ ok: boolean; target?: string }>('ps_wake_sleep', {
      hostId,
      host: host ?? null,
      timeoutMs: timeoutMs ?? 8000,
    });
  },

  async psWakeRemove(hostId) {
    await invoke('ps_wake_remove', { hostId });
  },
};
