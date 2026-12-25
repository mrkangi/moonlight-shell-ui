import { getPlatformAdapter, type RpcEventMessage } from './platform';
import type { SetSettingResult, SettingPrimitive, SettingsSchema } from './settingsProtocol';
import type {
  AppRecord,
  HostRecord,
  PlatformCapabilities,
  ShellState,
  StreamPrefs,
} from './types';

export type { RpcEventMessage };

export function getPlatformCaps(): PlatformCapabilities {
  return getPlatformAdapter().capabilities;
}

export function isNativeShell(): boolean {
  return getPlatformAdapter().capabilities.isNative;
}

export function startRpcDaemon(customPath: string): Promise<string | null> {
  return getPlatformAdapter().startDaemon(customPath);
}

export function subscribeRpcEvents(
  handler: (msg: RpcEventMessage) => void
): Promise<() => void> {
  return getPlatformAdapter().subscribeEvents(handler);
}

export function loadShellState(): Promise<ShellState> {
  return getPlatformAdapter().loadState();
}

export function saveShellState(state: ShellState): Promise<void> {
  return getPlatformAdapter().saveState(state);
}

export function setShellDisplayMode(mode: StreamPrefs['shellMode']): Promise<void> {
  return getPlatformAdapter().setDisplayMode(mode);
}

export function quitShell(): Promise<void> {
  return getPlatformAdapter().quitShell();
}

export function findMoonlightBinary(customPath: string): Promise<string | null> {
  return getPlatformAdapter().findBinary(customPath);
}

export function openNativeSettings(): Promise<void> {
  return getPlatformAdapter().openNativeSettings();
}

export function getHostsRpc(customPath: string): Promise<HostRecord[]> {
  return getPlatformAdapter().getHosts(customPath);
}

export function addHostRpc(address: string, customPath: string): Promise<void> {
  return getPlatformAdapter().addHost(address, customPath);
}

export function renameHostRpc(uuid: string, name: string, customPath: string): Promise<void> {
  return getPlatformAdapter().renameHost(uuid, name, customPath);
}

export function deleteHostRpc(uuid: string, customPath: string): Promise<void> {
  return getPlatformAdapter().deleteHost(uuid, customPath);
}

export function wakeHostRpc(host: HostRecord, customPath: string): Promise<void> {
  return getPlatformAdapter().wakeHost(host, customPath);
}

export function listHostApps(host: HostRecord, moonlightPath: string): Promise<AppRecord[]> {
  return getPlatformAdapter().listApps(host, moonlightPath);
}

export function setAppHiddenRpc(
  host: HostRecord,
  appId: number,
  hidden: boolean,
  moonlightPath: string
): Promise<void> {
  return getPlatformAdapter().setAppHidden(host, appId, hidden, moonlightPath);
}

export function setAppDirectLaunchRpc(
  host: HostRecord,
  appId: number,
  directLaunch: boolean,
  moonlightPath: string
): Promise<void> {
  return getPlatformAdapter().setAppDirectLaunch(host, appId, directLaunch, moonlightPath);
}

export function pairHostRpc(
  host: HostRecord,
  pin: string,
  moonlightPath: string
): Promise<{ pin: string }> {
  return getPlatformAdapter().pairHost(host, pin, moonlightPath);
}

export function quitRunningApp(host: HostRecord, moonlightPath: string): Promise<void> {
  return getPlatformAdapter().quitApp(host, moonlightPath);
}

export function syncPrefsRpc(prefs: StreamPrefs, moonlightPath: string): Promise<void> {
  return getPlatformAdapter().syncPrefs(prefs, moonlightPath);
}

export function getSettingsSchemaRpc(
  moonlightPath: string,
  hostId?: string
): Promise<SettingsSchema> {
  return getPlatformAdapter().getSettingsSchema(moonlightPath, hostId);
}

export function setSettingRpc(
  key: string,
  value: SettingPrimitive,
  moonlightPath: string,
  hostId?: string
): Promise<SetSettingResult> {
  return getPlatformAdapter().setSetting(key, value, moonlightPath, hostId);
}

export function resetSettingRpc(
  key: string,
  moonlightPath: string,
  hostId: string
): Promise<SetSettingResult> {
  return getPlatformAdapter().resetSetting(key, moonlightPath, hostId);
}

export function clearHostSettingsRpc(
  hostId: string,
  moonlightPath: string
): Promise<SetSettingResult> {
  return getPlatformAdapter().clearHostSettings(hostId, moonlightPath);
}

export function invokeSettingActionRpc(
  actionId: string,
  moonlightPath: string,
  hostId?: string
): Promise<SetSettingResult> {
  return getPlatformAdapter().invokeSettingAction(actionId, moonlightPath, hostId);
}

export function startStream(
  host: HostRecord,
  app: AppRecord,
  prefs: StreamPrefs
): Promise<void> {
  return getPlatformAdapter().startStream(host, app, prefs);
}

export function generatePin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}
