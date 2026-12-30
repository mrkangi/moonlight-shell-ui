import type { SettingPrimitive } from './settingsProtocol';
import type {
  ExternalAppOption,
  ExternalLauncherCategory,
  LaunchEntry,
  PairDescriptor,
  PairResult,
  PairTarget,
  PlatformCapabilitiesV2,
  ProviderDescriptor,
  SessionSnapshot,
  SetSettingResultV2,
  SettingAddress,
  SettingScope,
  SettingsQuery,
  SettingsSchemaV2,
  ShellDisplayMode,
  ShellEventMessageV2,
  ShellUiState,
  SourceRecord,
  WakeMethod,
  WakeResult,
} from './types.v2';

/**
 * Protocol-neutral v2 contract for the unified shell:
 * - Primary tabs: 'local' / 'streaming' / 'settings'
 * - Core built-in providers: 'local' and 'gamestream' (ProsperoSunshine / Sunshine / Apollo)
 * - PS5 wake: lightweight DDP SRCH/WAKEUP + TCP 9295 registration (no libchiaki)
 * - Full PS5 Remote Play: external third-party launcher jump
 */
export interface PlatformAdapterV2 {
  readonly capabilities: PlatformCapabilitiesV2;

  // Lifecycle & events
  boot(): Promise<{ providers: ProviderDescriptor[]; sources: SourceRecord[] }>;
  subscribeEvents(handler: (msg: ShellEventMessageV2) => void): Promise<() => void>;
  loadUiState(): Promise<ShellUiState>;
  saveUiState(state: ShellUiState): Promise<void>;
  setDisplayMode(mode: ShellDisplayMode): Promise<void>;
  quitShell(): Promise<void>;
  openNativeSettings(): Promise<void>;

  // Local apps ('local' tab)
  listLocalEntries(filter?: { includeHidden?: boolean }): Promise<LaunchEntry[]>;
  refreshLocalEntries(): Promise<void>;

  // Remote sources ('streaming' tab)
  getSources(): Promise<SourceRecord[]>;
  addSource(address: string): Promise<SourceRecord>;
  renameSource(sourceId: string, name: string): Promise<void>;
  deleteSource(sourceId: string): Promise<void>;
  listSourceEntries(sourceId: string, includeHidden?: boolean): Promise<LaunchEntry[]>;

  // Unified pairing (GameStream host pairing & PS5 DDP wake registration)
  getPairDescriptor(target: PairTarget): Promise<PairDescriptor>;
  submitPairing(
    target: PairTarget,
    payload: Record<string, SettingPrimitive>
  ): Promise<PairResult>;
  clearPsWakeRegistration(sourceId: string): Promise<void>;

  // Wake (WOL + lightweight PS5 DDP)
  wakeSource(sourceId: string, method?: WakeMethod | 'auto'): Promise<WakeResult>;

  // Entry management & launch
  setEntryHidden(entryId: string, hidden: boolean): Promise<void>;
  setEntryDirectLaunch(entryId: string, directLaunch: boolean): Promise<void>;
  launchEntry(entryId: string): Promise<SessionSnapshot>;
  quitSession(endpointId: string): Promise<void>;

  // External professional Remote Play app launchers
  listExternalLaunchers(category: ExternalLauncherCategory): Promise<ExternalAppOption[]>;
  openExternalLauncher(optionId: string): Promise<void>;

  // 4D-addressed Settings
  getSettingsSchema(query: SettingsQuery): Promise<SettingsSchemaV2>;
  setSetting(target: SettingAddress, value: SettingPrimitive): Promise<SetSettingResultV2>;
  resetSetting(target: SettingAddress): Promise<SetSettingResultV2>;
  clearScopedSettings(
    scope: Exclude<SettingScope, 'global'>,
    targetId: string
  ): Promise<SetSettingResultV2>;
  invokeSettingAction(actionId: string, query?: SettingsQuery): Promise<SetSettingResultV2>;
}
