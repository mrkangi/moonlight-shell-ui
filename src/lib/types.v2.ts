import type {
  SettingConfirmSpec,
  SettingPrimitive,
  SettingSelectOption,
} from './settingsProtocol';
import type { GamepadComboId, PlatformCapabilities } from './types';

// ── Navigation & Shell UI State ───────────────────────────────────────────────

/** v2 primary navigation tabs: Local Apps / Streaming / Settings. */
export type PageIdV2 = 'local' | 'streaming' | 'settings';

export type ShellDisplayMode = 'fullscreen' | 'borderless' | 'windowed';

export interface ShellUiState {
  theme: 'dark' | 'light';
  glyph: 'xbox' | 'ps';
  language: 'zh-CN' | 'en-US';
  shellMode: ShellDisplayMode;
  guideButtonCombo?: GamepadComboId;
  touchpadButtonCombo?: GamepadComboId;
}

// ── Providers & Capabilities ──────────────────────────────────────────────────

export type BuiltinProviderId = 'local' | 'gamestream';
export type ProviderId = BuiltinProviderId | (string & {});

export type HostFlavor = 'prospero' | 'sunshine' | 'apollo' | 'unknown';
export type PairFlowKind = 'none' | 'display-pin' | 'input-fields';

export interface ProviderCapabilities {
  requiresPairing: boolean;
  pairFlow: PairFlowKind;
  hasAppLibrary: boolean;
  managesSessionLifecycle: boolean;
  supportsEntryHidden: boolean;
  supportsEntryDirectLaunch: boolean;
  supportsSourceRename: boolean;
  supportsAddByAddress: boolean;
}

export interface ProviderDescriptor {
  id: ProviderId;
  label: string;
  available: boolean;
  unavailableReason?: string;
  capabilities: ProviderCapabilities;
}

// ── Wake Adapters & External Remote Play Launchers ────────────────────────────

export type WakeMethod = 'wol' | 'ps-ddp';
export type PsConsoleState = 'awake' | 'standby' | 'offline' | 'unknown';

export interface PsWakeStatus {
  registered: boolean;
  consoleState: PsConsoleState;
  hostName?: string;
  runningAppName?: string;
  lastCheckedAt?: number;
}

export interface WakeResult {
  ok: boolean;
  methodsAttempted: WakeMethod[];
  message?: string;
  error?: string;
}

export type ExternalLauncherCategory = 'ps-remote';

export interface ExternalAppOption {
  id: string;
  label: string;
  /** Android package name or Windows executable path. */
  target: string;
  installed: boolean;
  downloadUrl?: string;
}

// ── Sources, Endpoints & Launch Entries ───────────────────────────────────────

export type SourceKind = 'local' | 'remote';
export type EntryKind = 'app' | 'game';

export interface EndpointRecord {
  /** Globally unique endpoint id, e.g. `${providerId}:${nativeId}`. */
  id: string;
  sourceId: string;
  providerId: ProviderId;
  nativeId: string;
  hostFlavor?: HostFlavor;
  address?: string;
  port?: number;
  software?: string;
  online: boolean;
  statusUnknown?: boolean;
  paired: boolean;
  latencyMs: number | null;
  running: boolean;
  activeNativeRef?: string;
  /** Host-formatted summary tokens so UI never hardcodes setting keys. */
  summaryChips: string[];
}

export interface SourceRecord {
  id: string;
  kind: SourceKind;
  name: string;
  address?: string;
  mac?: string;
  /** Manual wake configuration; defaults to ['wol'] for remote hosts. */
  wakeMethods: WakeMethod[];
  psWake?: PsWakeStatus;
  endpoints: EndpointRecord[];
}

export interface LaunchEntry {
  id: string;
  title: string;
  kind: EntryKind;
  artworkUrl?: string;
  hidden: boolean;
  lastLaunchedAt?: number;
  sourceId: string;
  endpointId: string;
  providerId: ProviderId;
  /** Local exe/URI/package name or Sunshine appId. */
  nativeRef: string;
  directLaunch?: boolean;
  hdrSupported?: boolean;
  running?: boolean;
}

// ── 4D Settings Schema v2 ─────────────────────────────────────────────────────

export type SettingOwner = 'shell' | `provider:${ProviderId}` | `wake:${string}`;
export type SettingScope = 'global' | 'source' | 'endpoint' | 'entry';

export type SettingIconIdV2 =
  | 'monitor'
  | 'volume'
  | 'server'
  | 'sparkles'
  | 'keyboard'
  | 'gamepad'
  | 'sliders'
  | 'info'
  | 'shield'
  | 'layers'
  | 'power'
  | 'grid';

export interface SettingAddress {
  owner: SettingOwner;
  scope: SettingScope;
  /** Omit or undefined when scope === 'global'. */
  targetId?: string;
  /** Canonical semantic key (no widget names like list_* / seekbar_*). */
  key: string;
}

export interface SettingsQuery {
  owner?: SettingOwner;
  scope: SettingScope;
  targetId?: string;
}

export interface SettingDependsOnV2 {
  owner?: SettingOwner;
  key: string;
  equals?: SettingPrimitive;
  notEquals?: SettingPrimitive;
}

interface SettingBaseV2 {
  owner: SettingOwner;
  key: string;
  label: string;
  desc?: string;
  allowedScopes?: SettingScope[];
  effectiveScope?: SettingScope;
  overridden?: boolean;
  dependsOn?: SettingDependsOnV2;
  restartRequired?: boolean;
}

export interface ToggleSettingItemV2 extends SettingBaseV2 {
  type: 'toggle';
  value: boolean;
  defaultValue?: boolean;
}

export interface SelectSettingItemV2 extends SettingBaseV2 {
  type: 'select';
  value: SettingPrimitive;
  defaultValue?: SettingPrimitive;
  options: SettingSelectOption[];
  presentation?: 'auto' | 'segment' | 'sheet';
}

export interface SliderSettingItemV2 extends SettingBaseV2 {
  type: 'slider';
  value: number;
  defaultValue?: number;
  min: number;
  max: number;
  step: number;
  scale?: number;
  unit?: string;
}

export interface TextSettingItemV2 extends SettingBaseV2 {
  type: 'text';
  value: string;
  defaultValue?: string;
  placeholder?: string;
  inputMode?: 'text' | 'number' | 'ip';
}

export interface ActionSettingItemV2 extends SettingBaseV2 {
  type: 'action';
  buttonLabel: string;
  actionId: string;
  danger?: boolean;
  confirm?: SettingConfirmSpec;
}

export interface StatusSettingItemV2 extends SettingBaseV2 {
  type: 'status';
  valueText: string;
  tone: 'ok' | 'warn' | 'muted';
}

export type SettingItemV2 =
  | ToggleSettingItemV2
  | SelectSettingItemV2
  | SliderSettingItemV2
  | TextSettingItemV2
  | ActionSettingItemV2
  | StatusSettingItemV2;

export interface SettingGroupV2 {
  id: string;
  owner?: SettingOwner;
  label: string;
  items: SettingItemV2[];
}

export interface SettingCategoryV2 {
  id: string;
  owner?: SettingOwner;
  label: string;
  icon: SettingIconIdV2;
  groups: SettingGroupV2[];
}

export interface SettingsSchemaV2 {
  schemaVersion: 2;
  platform: 'windows' | 'android' | 'mock';
  scope: SettingScope;
  targetId?: string;
  summaryChips?: string[];
  categories: SettingCategoryV2[];
}

export interface SetSettingResultV2 {
  ok: boolean;
  effectiveScope?: SettingScope;
  overridden?: boolean;
  restartRequired?: boolean;
  patch?: Record<string, SettingPrimitive>;
  schemaUpdates?: Record<string, Partial<SettingItemV2>>;
  summaryChips?: string[];
  toast?: string;
  error?: string;
}

// ── Generic Pairing ───────────────────────────────────────────────────────────

export type PairTarget =
  | { kind: 'endpoint'; id: string }
  | { kind: 'ps-wake'; sourceId: string };

export type PairDescriptor =
  | {
      kind: 'display-pin';
      title: string;
      instructions: string;
      pin: string;
    }
  | {
      kind: 'input-fields';
      title: string;
      instructions: string;
      fields: SettingItemV2[];
      submitLabel: string;
    };

export interface PairResult {
  ok: boolean;
  paired?: boolean;
  error?: string;
  nextStep?: PairDescriptor;
}

// ── Session Snapshot & Events ─────────────────────────────────────────────────

export interface SessionSnapshot {
  sessionId: string;
  entryId: string;
  sourceId: string;
  endpointId: string;
  providerId: ProviderId;
  state: 'starting' | 'active' | 'ended' | 'error';
  managed: boolean;
  message?: string;
}

export type ShellEventMessageV2 =
  | { event: 'sources.updated'; data: { sources: SourceRecord[] } }
  | { event: 'source.psWake.updated'; data: { sourceId: string; psWake: PsWakeStatus } }
  | { event: 'library.updated'; data: { sourceId: string; entries?: LaunchEntry[] } }
  | { event: 'session.state'; data: SessionSnapshot }
  | { event: 'toast'; data: { message: string; tone?: 'ok' | 'warn' | 'muted' } };

export interface PlatformCapabilitiesV2 extends PlatformCapabilities {
  supportsLocalApps: boolean;
  supportsPsWake: boolean;
  supportsChiakiImport: boolean;
  supportsExternalLaunchers: boolean;
}
