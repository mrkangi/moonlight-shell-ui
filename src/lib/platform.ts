import { androidAdapter } from './adapters/android';
import { mockAdapter } from './adapters/mock';
import { tauriAdapter } from './adapters/tauri';
import type {
  SetSettingResult,
  SettingPrimitive,
  SettingsSchema,
} from './settingsProtocol';
import type {
  AppRecord,
  HostRecord,
  PlatformCapabilities,
  ShellState,
  StreamPrefs,
} from './types';

export interface RpcEventMessage {
  event: string;
  data: Record<string, unknown>;
}

export interface PlatformAdapter {
  readonly capabilities: PlatformCapabilities;
  startDaemon(customPath: string): Promise<string | null>;
  subscribeEvents(handler: (msg: RpcEventMessage) => void): Promise<() => void>;
  loadState(): Promise<ShellState>;
  saveState(state: ShellState): Promise<void>;
  setDisplayMode(mode: StreamPrefs['shellMode']): Promise<void>;
  quitShell(): Promise<void>;
  findBinary(customPath: string): Promise<string | null>;
  openNativeSettings(): Promise<void>;
  getHosts(customPath: string): Promise<HostRecord[]>;
  addHost(address: string, customPath: string): Promise<void>;
  renameHost(uuid: string, name: string, customPath: string): Promise<void>;
  deleteHost(uuid: string, customPath: string): Promise<void>;
  wakeHost(host: HostRecord, customPath: string): Promise<void>;
  listApps(host: HostRecord, customPath: string): Promise<AppRecord[]>;
  setAppHidden(
    host: HostRecord,
    appId: number,
    hidden: boolean,
    customPath: string
  ): Promise<void>;
  setAppDirectLaunch(
    host: HostRecord,
    appId: number,
    directLaunch: boolean,
    customPath: string
  ): Promise<void>;
  pairHost(host: HostRecord, pin: string, customPath: string): Promise<{ pin: string }>;
  quitApp(host: HostRecord, customPath: string): Promise<void>;
  syncPrefs(prefs: StreamPrefs, customPath: string): Promise<void>;
  getSettingsSchema(customPath: string, hostId?: string): Promise<SettingsSchema>;
  setSetting(
    key: string,
    value: SettingPrimitive,
    customPath: string,
    hostId?: string
  ): Promise<SetSettingResult>;
  resetSetting(key: string, customPath: string, hostId: string): Promise<SetSettingResult>;
  clearHostSettings(hostId: string, customPath: string): Promise<SetSettingResult>;
  invokeSettingAction(
    actionId: string,
    customPath: string,
    hostId?: string
  ): Promise<SetSettingResult>;
  startStream(host: HostRecord, app: AppRecord, prefs: StreamPrefs): Promise<void>;
}

let cachedAdapter: PlatformAdapter | null = null;

export function getPlatformAdapter(): PlatformAdapter {
  if (cachedAdapter) return cachedAdapter;
  if (typeof window !== 'undefined') {
    if ('__TAURI_INTERNALS__' in window) {
      cachedAdapter = tauriAdapter;
      return cachedAdapter;
    }
    if ('MoonlightBridge' in window) {
      cachedAdapter = androidAdapter;
      return cachedAdapter;
    }
  }
  cachedAdapter = mockAdapter;
  return cachedAdapter;
}
