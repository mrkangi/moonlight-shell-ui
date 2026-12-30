import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ChevronLeft, Lock, Monitor, MoreHorizontal, Plus, Settings } from 'lucide-react';
import {
  AddPcModal,
  ConfirmModal,
  ContextMenuOverlay,
  InfoModal,
  PickerModal,
  PinPairModal,
  PsWakeModal,
  RenamePcModal,
  StreamSegueOverlay,
  type ContextMenuItem,
} from './components/Overlays';
import {
  OSK_ROWS,
  VirtualKeyboardModal,
  type OskCursor,
} from './components/VirtualKeyboard';
import {
  addHostRpc,
  clearHostSettingsRpc,
  deleteHostRpc,
  findMoonlightBinary,
  generatePin,
  getHostsRpc,
  getPlatformCaps,
  getSettingsSchemaRpc,
  invokeSettingActionRpc,
  isNativeShell,
  listHostApps,
  loadShellState,
  pairHostRpc,
  psWakeImportKeyRpc,
  psWakeListRpc,
  psWakeRegisterRpc,
  psWakeRemoveRpc,
  psWakeSearchRpc,
  psWakeSleepRpc,
  psWakeWakeupRpc,
  quitRunningApp,
  quitShell,
  renameHostRpc,
  resetSettingRpc,
  saveShellState,
  setAppDirectLaunchRpc,
  setAppHiddenRpc,
  setSettingRpc,
  startRpcDaemon,
  startStream,
  subscribeRpcEvents,
  wakeHostRpc,
} from './lib/bridge';
import { DEFAULT_PREFS, DEMO_APPS, DEMO_HOSTS } from './lib/mockData';
import { MOCK_SETTINGS_SCHEMA } from './lib/mockSettingsSchema';
import { EASE_OUT, VIEW_TRANSITION } from './lib/motion';
import {
  applySchemaPatch,
  countOverriddenByCategory,
  countOverriddenSettings,
  flattenSchemaValues,
  mergeUiSettings,
  setItemOverridden,
  shouldUseSegment,
  type SelectSettingItem,
  type SettingItem,
  type SettingPrimitive,
  type SettingsSchema,
} from './lib/settingsProtocol';
import {
  GLYPHS,
  type AppRecord,
  type HostRecord,
  type PageId,
  type PsWakeEntry,
  type StreamPrefs,
} from './lib/types';
import { useGamepad, type PadAction } from './lib/useGamepad';
import { AppsView, type AppFocusZone } from './views/AppsView';
import { HostsView, type HostFocusZone } from './views/HostsView';
import {
  SettingsView,
  getVisibleSettingEntries,
  type SettingsFocusZone,
} from './views/SettingsView';

function useClock(): string {
  const format = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  const [time, setTime] = useState(format);
  useEffect(() => {
    const id = setInterval(() => setTime(format()), 15000);
    return () => clearInterval(id);
  }, []);
  return time;
}

function readBootQuery() {
  const qs = new URLSearchParams(window.location.search);
  const pageParam = qs.get('page');
  const themeParam = qs.get('theme');
  const glyphParam = qs.get('glyph');
  const catParam = qs.get('cat');
  const modalParam = qs.get('modal');
  const searchParam = qs.get('search');
  const hostParam = qs.get('host');
  return {
    hasPreviewOverride: Boolean(
      themeParam || glyphParam || pageParam || modalParam || searchParam || hostParam
    ),
    page: (pageParam === 'apps' || pageParam === 'settings' ? pageParam : 'hosts') as PageId,
    theme: (themeParam === 'light' || themeParam === 'dark' ? themeParam : null) as 'dark' | 'light' | null,
    glyph: (glyphParam === 'ps' || glyphParam === 'xbox' ? glyphParam : null) as 'xbox' | 'ps' | null,
    cat: catParam,
    modal: modalParam,
    search: searchParam ?? '',
    host: hostParam,
  };
}

export default function App() {
  const clock = useClock();
  const bootRef = useRef(readBootQuery());
  const boot = bootRef.current;
  const caps = useMemo(() => getPlatformCaps(), []);

  const [ready, setReady] = useState(false);
  const [hosts, setHosts] = useState<HostRecord[]>(() => (caps.isNative ? [] : DEMO_HOSTS));
  const [prefs, setPrefs] = useState<StreamPrefs>(() => {
    const next = { ...DEFAULT_PREFS };
    if (boot.theme) next.theme = boot.theme;
    if (boot.glyph) next.glyph = boot.glyph;
    return next;
  });

  const [page, setPage] = useState<PageId>(boot.page);
  const [direction, setDirection] = useState(1);

  const [hostIdx, setHostIdx] = useState(0);
  const [hostFocus, setHostFocus] = useState<HostFocusZone>('rail');
  const [activeHostId, setActiveHostId] = useState<string | null>(() =>
    boot.page === 'apps' ? DEMO_HOSTS[0].id : null
  );

  const [apps, setApps] = useState<AppRecord[]>(() =>
    boot.page === 'apps' ? DEMO_APPS['host-main'] : []
  );
  const [appsLoading, setAppsLoading] = useState(false);
  const [appsError, setAppsError] = useState<string | null>(null);
  const [appIdx, setAppIdx] = useState(0);
  const [appFocus, setAppFocus] = useState<AppFocusZone>('rail');

  const [settingsSchema, setSettingsSchema] = useState<SettingsSchema>(() => MOCK_SETTINGS_SCHEMA);
  const [settingsHost, setSettingsHost] = useState<HostRecord | null>(() =>
    boot.page === 'settings' && boot.host
      ? DEMO_HOSTS.find((h) => h.id === boot.host) ?? null
      : null
  );
  const [hostSettingsSchema, setHostSettingsSchema] = useState<SettingsSchema | null>(null);
  const [settingsCat, setSettingsCat] = useState<string>(boot.cat ?? 'basic');
  const [settingsZone, setSettingsZone] = useState<SettingsFocusZone>('cats');
  const [settingsRowIdx, setSettingsRowIdx] = useState(0);
  const [settingsSearch, setSettingsSearch] = useState(boot.search);
  const [onlyOverridden, setOnlyOverridden] = useState(false);
  const [oskOpen, setOskOpen] = useState(boot.modal === 'osk');
  const [oskCursor, setOskCursor] = useState<OskCursor>({ row: 2, col: 0 });
  const [pickerState, setPickerState] = useState<{
    item: SelectSettingItem;
    activeIndex: number;
  } | null>(null);
  const [confirmFocusIdx, setConfirmFocusIdx] = useState<0 | 1>(0);
  const [addFocusIdx, setAddFocusIdx] = useState(0);
  const [renameFocusIdx, setRenameFocusIdx] = useState(0);
  const navRef = useRef<(action: PadAction) => void>(() => {});
  const { connectedName } = useGamepad((action) => navRef.current(action), {
    swapFaceButtons: prefs.swapFaceButtons,
    nativeKeyForwarding: caps.nativeKeyForwarding,
    onGlyphHint: (kind) => {
      setPrefs((prev) => (prev.glyph === kind ? prev : { ...prev, glyph: kind }));
    },
  });

  // Modals & overlays
  const [addOpen, setAddOpen] = useState(boot.modal === 'add');
  const [pairState, setPairState] = useState<{
    host: HostRecord;
    pin: string;
    error: string | null;
  } | null>(() =>
    boot.modal === 'pair' ? { host: DEMO_HOSTS[1], pin: '4821', error: null } : null
  );
  const [renameTarget, setRenameTarget] = useState<HostRecord | null>(null);
  const [psWakeMap, setPsWakeMap] = useState<Record<string, PsWakeEntry>>({});
  const [psWakeTarget, setPsWakeTarget] = useState<HostRecord | null>(() =>
    boot.modal === 'pswake' ? DEMO_HOSTS[0] : null
  );
  const [infoModal, setInfoModal] = useState<{
    kicker: string;
    title: string;
    lines: string[];
  } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{
    anchor: { x: number; y: number };
    sourceRect?: { x: number; y: number; width: number; height: number } | null;
    sourceHost?: HostRecord | null;
    items: ContextMenuItem[];
    activeIndex: number;
  } | null>(() =>
    boot.modal === 'ctx'
      ? {
          anchor: { x: 220, y: 102 },
          sourceRect: { x: 48, y: 102, width: 148, height: 192 },
          sourceHost: DEMO_HOSTS[0],
          activeIndex: 0,
          items: [
            { id: 'all', label: '查看全部应用', onSelect: () => {} },
            { id: 'test', label: '测试网络', onSelect: () => {} },
            { id: 'rename', label: '重命名主机', onSelect: () => {} },
            { id: 'info', label: '主机详情', onSelect: () => {} },
            { id: 'del', label: '删除主机', danger: true, separatorBefore: true, onSelect: () => {} },
          ],
        }
      : null
  );
  const [segue, setSegue] = useState<{
    title: string;
    hint: string;
    artUrl?: string;
  } | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const settingsHostIdRef = useRef<string | null>(null);
  settingsHostIdRef.current = settingsHost ? (settingsHost.uuid ?? settingsHost.id) : null;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Load persisted state (URL query overrides stay ephemeral)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
    let alive = true;
    (async () => {
      const loaded = await loadShellState();
      if (!alive) return;

      const mergedPrefs: StreamPrefs = {
        ...loaded.prefs,
        ...(boot.theme ? { theme: boot.theme } : {}),
        ...(boot.glyph ? { glyph: boot.glyph } : {}),
      };

      setHosts(loaded.hosts);
      setPrefs(mergedPrefs);
      document.documentElement.setAttribute('data-theme', mergedPrefs.theme);

      if (boot.page === 'apps' && loaded.hosts.length > 0) {
        const target = loaded.hosts.find((h) => h.online && h.paired) ?? loaded.hosts[0];
        setActiveHostId(target.id);
        setApps(DEMO_APPS[target.id] ?? DEMO_APPS['host-main']);
      }
      if (boot.page === 'settings' && boot.host && !isNativeShell()) {
        const target = loaded.hosts.find((h) => h.id === boot.host) ?? DEMO_HOSTS[0];
        setSettingsHost(target);
        const hs = await getSettingsSchemaRpc(mergedPrefs.moonlightPath, target.id).catch(() => null);
        if (alive && hs) setHostSettingsSchema(hs);
      }

      if (isNativeShell()) {
        try {
          await startRpcDaemon(mergedPrefs.moonlightPath);
          if (alive) {
            const [rpcHosts, schema, wakeEntries] = await Promise.all([
              getHostsRpc(mergedPrefs.moonlightPath),
              getSettingsSchemaRpc(mergedPrefs.moonlightPath).catch(() => null),
              psWakeListRpc().catch(() => ({} as Record<string, PsWakeEntry>)),
            ]);
            if (alive) {
              setHosts(rpcHosts);
              setPsWakeMap(wakeEntries);
              if (schema && schema.categories?.length) {
                setSettingsSchema(schema);
                if (!boot.cat || !schema.categories.some((c) => c.id === boot.cat)) {
                  setSettingsCat(schema.categories[0].id);
                }
              }
              // Non-blocking DDP probe for offline PS5-bound hosts
              for (const h of rpcHosts) {
                const hid = h.uuid ?? h.id;
                const entry = wakeEntries[hid];
                if (entry?.registered && !h.online) {
                  void psWakeSearchRpc(entry.host || h.address, 1200)
                    .then((found) => {
                      if (!alive || !found.length) return;
                      setPsWakeMap((prev) => ({
                        ...prev,
                        [hid]: {
                          ...prev[hid],
                          state: found[0].state,
                          nickname: found[0].hostName || prev[hid]?.nickname || '',
                          runningAppName: found[0].runningAppName || undefined,
                        },
                      }));
                    })
                    .catch(() => {});
                }
              }
            }
          }
        } catch (err) {
          await findMoonlightBinary(mergedPrefs.moonlightPath);
          if (alive) {
            showToast(err instanceof Error ? err.message : String(err));
          }
        }
      } else {
        const wakeEntries = await psWakeListRpc().catch(() => ({} as Record<string, PsWakeEntry>));
        if (alive) setPsWakeMap(wakeEntries);
      }

      setReady(true);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to real-time push events from native backend (Tauri RPC / Android Bridge)
  useEffect(() => {
    if (!isNativeShell()) return;
    let dispose: (() => void) | null = null;
    void subscribeRpcEvents((msg) => {
      const ev = msg.event;
      const d = msg.data;
      if (ev === 'hostsSnapshot' && Array.isArray(d)) {
        const list = (d as unknown as HostRecord[]).filter((h) => !h.deleted);
        setHosts(list);
        return;
      }
      if (ev === 'hostChanged') {
        const h = d as unknown as HostRecord;
        setHosts((prev) => {
          if (h.deleted) return prev.filter((item) => item.id !== h.id);
          const idx = prev.findIndex((item) => item.id === h.id);
          if (idx === -1) return [...prev, h];
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...h };
          return copy;
        });
        return;
      }
      if (ev === 'pairResult') {
        const err = String(d.error ?? '');
        if (err) {
          setPairState((prev) => (prev ? { ...prev, error: err } : null));
        } else {
          setPairState(null);
          showToast('主机配对成功');
        }
        return;
      }
      if (ev === 'addHostResult') {
        const ok = Boolean(d.success);
        showToast(ok ? '已添加主机' : '无法连接到指定主机');
        return;
      }
      if (ev === 'quitAppResult') {
        const err = String(d.error ?? '');
        setSegue(null);
        if (err) {
          showToast(err);
        } else {
          setApps((prev) => prev.map((a) => ({ ...a, running: false })));
          showToast('已退出主机应用');
        }
        return;
      }
      if (ev === 'boxArtLoaded') {
        const appId = Number(d.appId);
        const dataUrl = String(d.dataUrl ?? '');
        if (dataUrl) {
          setApps((prev) =>
            prev.map((a) => (a.id === appId ? { ...a, boxartUrl: dataUrl } : a))
          );
        }
        return;
      }
      if (ev === 'streamStage') {
        setSegue((prev) => (prev ? { ...prev, title: `正在启动 ${String(d.stage ?? '')}…` } : null));
        return;
      }
      if (ev === 'streamFailed') {
        setSegue(null);
        setInfoModal({
          kicker: '串流启动失败',
          title: `阶段失败：${String(d.stage ?? '')}`,
          lines: [
            `错误码：${String(d.errorCode ?? '')}`,
            ...(d.failingPorts ? [`受阻端口：${String(d.failingPorts)}`] : []),
          ],
        });
        return;
      }
      if (ev === 'streamError') {
        setSegue(null);
        setInfoModal({
          kicker: '启动错误',
          title: '无法启动串流',
          lines: [String(d.text ?? '未知错误')],
        });
        return;
      }
      if (ev === 'streamQuitStarting') {
        setSegue((prev) => ({
          title: '正在退出串流…',
          hint: prev?.hint ?? '',
          artUrl: prev?.artUrl,
        }));
        return;
      }
      if (ev === 'streamFinished') {
        setSegue(null);
        void getHostsRpc(prefs.moonlightPath).then((list) => setHosts(list)).catch(() => {});
        return;
      }
      if (ev === 'settingsChanged') {
        const patch = d.patch as Record<string, SettingPrimitive> | undefined;
        const evHostId = typeof d.hostId === 'string' && d.hostId ? d.hostId : null;
        if (patch && typeof patch === 'object') {
          if (evHostId) {
            setHostSettingsSchema((prev) =>
              prev && settingsHostIdRef.current === evHostId
                ? applySchemaPatch(prev, patch)
                : prev
            );
          } else {
            setSettingsSchema((prev) => applySchemaPatch(prev, patch));
          }
        }
        return;
      }
      if (ev === 'rpcDisconnected') {
        setSegue(null);
        showToast('Moonlight 内核已退出');
      }
    }).then((fn) => {
      dispose = fn;
    });
    return () => {
      dispose?.();
    };
  }, [prefs.moonlightPath, showToast]);

  // Persist changes (skip writing when preview query overrides are active)
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
    if (!ready || boot.hasPreviewOverride) return;
    void saveShellState({ hosts, prefs });
  }, [boot.hasPreviewOverride, hosts, prefs, ready]);

  const isHostSettings = Boolean(settingsHost);
  const activeSettingsHostId = settingsHost ? (settingsHost.uuid ?? settingsHost.id) : undefined;
  const rawSettingsSchema = isHostSettings
    ? (hostSettingsSchema ?? settingsSchema)
    : settingsSchema;

  const effectiveSchema = useMemo(
    () => mergeUiSettings(rawSettingsSchema, prefs, connectedName, isHostSettings),
    [connectedName, isHostSettings, prefs, rawSettingsSchema]
  );

  const overriddenCount = useMemo(
    () => (isHostSettings ? countOverriddenSettings(effectiveSchema) : 0),
    [effectiveSchema, isHostSettings]
  );

  const overriddenByCat = useMemo(
    () => (isHostSettings ? countOverriddenByCategory(effectiveSchema) : {}),
    [effectiveSchema, isHostSettings]
  );

  const schemaValues = useMemo(
    () => flattenSchemaValues(effectiveSchema),
    [effectiveSchema]
  );

  const settingsEntries = useMemo(
    () =>
      getVisibleSettingEntries(
        effectiveSchema,
        settingsCat,
        settingsSearch,
        schemaValues,
        isHostSettings && onlyOverridden
      ),
    [effectiveSchema, isHostSettings, onlyOverridden, schemaValues, settingsCat, settingsSearch]
  );

  useEffect(() => {
    if (overriddenCount === 0 && onlyOverridden) {
      setOnlyOverridden(false);
      if (settingsZone === 'filter' || settingsZone === 'resetAll') {
        setSettingsZone('search');
      }
    }
  }, [onlyOverridden, overriddenCount, settingsZone]);

  const handleSettingChange = useCallback(
    async (key: string, value: SettingPrimitive) => {
      if (!activeSettingsHostId && key === 'ui.theme') {
        setPrefs((prev) => ({ ...prev, theme: value === 'light' ? 'light' : 'dark' }));
        return;
      }
      if (!activeSettingsHostId && key === 'ui.glyph') {
        setPrefs((prev) => ({ ...prev, glyph: value === 'ps' ? 'ps' : 'xbox' }));
        return;
      }

      if (activeSettingsHostId) {
        setHostSettingsSchema((prev) =>
          prev ? applySchemaPatch(prev, { [key]: value }) : prev
        );
        try {
          const res = await setSettingRpc(key, value, prefs.moonlightPath, activeSettingsHostId);
          if (!res.ok) {
            showToast(res.error || '主机设置保存失败');
            return;
          }
          setHostSettingsSchema((prev) => {
            if (!prev) return prev;
            const patched = applySchemaPatch(prev, res.patch, res.schemaUpdates);
            return typeof res.overridden === 'boolean'
              ? setItemOverridden(patched, key, res.overridden)
              : patched;
          });
          if (res.toast) showToast(res.toast);
        } catch (err) {
          showToast(err instanceof Error ? err.message : String(err));
        }
        return;
      }

      setSettingsSchema((prev) => applySchemaPatch(prev, { [key]: value }));

      if (key === 'video.resolution' || key === 'list_resolution') {
        const parts = String(value).split('x').map(Number);
        if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
          setPrefs((p) => ({ ...p, width: parts[0], height: parts[1] }));
        }
      } else if (key === 'video.fps' || key === 'list_fps') {
        const n = Number(value);
        if (n > 0) setPrefs((p) => ({ ...p, fps: n }));
      } else if (key === 'video.hdr' || key === 'checkbox_enable_hdr') {
        setPrefs((p) => ({ ...p, hdr: Boolean(value) }));
      } else if (key === 'video.codec' || key === 'video_format') {
        const s = String(value);
        const mapped =
          s === 'neverh265' ? 'H.264' : s === 'forceh265' ? 'HEVC' : s === 'forceav1' ? 'AV1' : s;
        if (mapped === 'auto' || mapped === 'H.264' || mapped === 'HEVC' || mapped === 'AV1') {
          setPrefs((p) => ({ ...p, videoCodec: mapped }));
        }
      } else if (key === 'gamepad.swapFaceButtons' || key === 'checkbox_flip_face_buttons') {
        setPrefs((p) => ({ ...p, swapFaceButtons: Boolean(value) }));
      } else if (key === 'host.enableMdns') {
        setPrefs((p) => ({ ...p, enableMdns: Boolean(value) }));
      } else if (key === 'shell.displayMode') {
        const s = String(value);
        if (s === 'fullscreen' || s === 'borderless' || s === 'windowed') {
          setPrefs((p) => ({ ...p, shellMode: s }));
        }
      } else if (key === 'shell.moonlightPath') {
        setPrefs((p) => ({ ...p, moonlightPath: String(value) }));
      } else if (key === 'video.bitrateKbps' || key === 'seekbar_bitrate_kbps') {
        const n = Number(value);
        if (!Number.isNaN(n) && n >= 0) setPrefs((p) => ({ ...p, bitrateKbps: n }));
      }

      try {
        const res = await setSettingRpc(key, value, prefs.moonlightPath);
        if (!res.ok) {
          showToast(res.error || '设置保存失败');
          return;
        }
        if (res.patch || res.schemaUpdates) {
          setSettingsSchema((prev) => applySchemaPatch(prev, res.patch, res.schemaUpdates));
        }
        if (res.toast) {
          showToast(res.toast);
        } else if (res.restartRequired) {
          showToast('已保存，重启后生效');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      }
    },
    [activeSettingsHostId, prefs.moonlightPath, showToast]
  );

  const handleResetSetting = useCallback(
    async (key: string) => {
      if (!activeSettingsHostId) return;
      try {
        const res = await resetSettingRpc(key, prefs.moonlightPath, activeSettingsHostId);
        if (!res.ok) {
          showToast(res.error || '恢复全局设置失败');
          return;
        }
        setHostSettingsSchema((prev) => {
          if (!prev) return prev;
          const patched = applySchemaPatch(prev, res.patch, res.schemaUpdates);
          return setItemOverridden(patched, key, false);
        });
        showToast(res.toast || '已恢复全局默认');
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      }
    },
    [activeSettingsHostId, prefs.moonlightPath, showToast]
  );

  const handleClearHostSettings = useCallback(() => {
    if (!settingsHost) return;
    const targetId = settingsHost.uuid ?? settingsHost.id;
    setConfirmModal({
      title: `恢复「${settingsHost.name}」全部全局设置？`,
      message: '将移除此主机的全部自定义覆盖项，恢复跟随全局配置。',
      confirmLabel: '全部恢复全局',
      onConfirm: async () => {
        setConfirmModal(null);
        try {
          const res = await clearHostSettingsRpc(targetId, prefs.moonlightPath);
          const refreshed = await getSettingsSchemaRpc(prefs.moonlightPath, targetId).catch(
            () => null
          );
          if (refreshed) setHostSettingsSchema(refreshed);
          setOnlyOverridden(false);
          setSettingsZone('cats');
          showToast(res.toast || '已恢复全部全局设置');
        } catch (err) {
          showToast(err instanceof Error ? err.message : String(err));
        }
      },
    });
  }, [prefs.moonlightPath, settingsHost, showToast]);

  const handleOskKey = useCallback(
    (key: string) => {
      if (key === 'BKSP') {
        setSettingsSearch((prev) => prev.slice(0, -1));
      } else if (key === 'CLEAR') {
        setSettingsSearch('');
      } else if (key === 'SPACE') {
        setSettingsSearch((prev) => `${prev} `);
      } else if (key === 'DONE') {
        setOskOpen(false);
        if (settingsEntries.length > 0) {
          setSettingsZone('rows');
          setSettingsRowIdx(0);
        } else {
          setSettingsZone('search');
        }
      } else if (key.length > 1) {
        // Quick search chip replaces query immediately
        setSettingsSearch(key);
        setOskOpen(false);
        setSettingsZone('rows');
        setSettingsRowIdx(0);
      } else {
        setSettingsSearch((prev) => `${prev}${key.toLowerCase()}`);
      }
    },
    [settingsEntries.length]
  );

  const runSettingAction = useCallback(
    async (actionId: string) => {
      try {
        const res = await invokeSettingActionRpc(actionId, prefs.moonlightPath);
        if (res.toast) showToast(res.toast);
        if (res.error) showToast(res.error);
        if (actionId === 'resetDefaults') {
          setPrefs(DEFAULT_PREFS);
          if (isNativeShell()) {
            const refreshed = await getSettingsSchemaRpc(prefs.moonlightPath).catch(() => null);
            if (refreshed) setSettingsSchema(refreshed);
          } else {
            setSettingsSchema(MOCK_SETTINGS_SCHEMA);
          }
          showToast(res.toast || '已恢复全部默认设置');
        } else if (res.patch || res.schemaUpdates) {
          setSettingsSchema((prev) => applySchemaPatch(prev, res.patch, res.schemaUpdates));
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      }
    },
    [prefs.moonlightPath, showToast]
  );

  const handleTriggerSettingAction = useCallback(
    (item: SettingItem) => {
      if (item.type !== 'action') return;
      if (item.confirm) {
        setConfirmModal({
          title: item.confirm.title,
          message: item.confirm.message,
          confirmLabel: item.confirm.confirmLabel,
          onConfirm: () => {
            setConfirmModal(null);
            void runSettingAction(item.actionId);
          },
        });
        return;
      }
      void runSettingAction(item.actionId);
    },
    [runSettingAction]
  );

  const handleOpenPicker = useCallback((item: SelectSettingItem) => {
    const idx = Math.max(
      0,
      item.options.findIndex((o) => o.value === item.value)
    );
    setPickerState({ item, activeIndex: idx });
  }, []);

  useEffect(() => {
    setSettingsRowIdx(0);
  }, [settingsCat, settingsSearch, onlyOverridden]);

  // Keep host cursor in bounds when hosts change (mDNS discovery / deletion)
  useEffect(() => {
    if (hosts.length === 0) {
      setHostIdx(0);
      setHostFocus((prev) => (prev === 'rail' || prev === 'options' ? 'cta' : prev));
    } else if (hostIdx >= hosts.length) {
      setHostIdx(hosts.length - 1);
    }
  }, [hosts.length, hostIdx]);

  // Always default destructive confirm dialog focus to Cancel (index 0)
  useEffect(() => {
    if (confirmModal) setConfirmFocusIdx(0);
  }, [confirmModal]);

  useEffect(() => {
    if (addOpen) setAddFocusIdx(0);
  }, [addOpen]);

  useEffect(() => {
    if (renameTarget) setRenameFocusIdx(0);
  }, [renameTarget]);

  const activeHost = useMemo(
    () => hosts.find((h) => h.id === activeHostId) ?? null,
    [hosts, activeHostId]
  );

  const selectedApp = apps[appIdx] ?? null;

  const openAppsForHost = useCallback(
    async (host: HostRecord) => {
      setActiveHostId(host.id);
      setDirection(1);
      setPage('apps');
      setAppIdx(0);
      setAppFocus('rail');
      setAppsLoading(true);
      setAppsError(null);
      try {
        const list = await listHostApps(host, prefs.moonlightPath);
        setApps(list);
      } catch (err) {
        setApps([]);
        setAppsError(err instanceof Error ? err.message : String(err));
      } finally {
        setAppsLoading(false);
      }
    },
    [prefs.moonlightPath]
  );

  const beginPair = useCallback(
    async (host: HostRecord) => {
      const pin = generatePin();
      setPairState({ host, pin, error: null });
      try {
        await pairHostRpc(host, pin, prefs.moonlightPath);
        if (!isNativeShell()) {
          window.setTimeout(() => {
            setHosts((prev) =>
              prev.map((h) => (h.id === host.id ? { ...h, paired: true } : h))
            );
            setPairState(null);
            showToast(`已与 ${host.name} 配对`);
          }, 3000);
        }
      } catch (err) {
        setPairState((prev) =>
          prev ? { ...prev, error: err instanceof Error ? err.message : String(err) } : null
        );
      }
    },
    [prefs.moonlightPath, showToast]
  );

  const probePsWakeHost = useCallback(
    async (host: HostRecord, ipOverride?: string) => {
      const hid = host.uuid ?? host.id;
      const targetIp = ipOverride || psWakeMap[hid]?.host || host.address;
      try {
        const found = await psWakeSearchRpc(targetIp, 1600);
        if (!found.length) {
          showToast('未探测到 PS5 响应（请检查 IP / 待机设置）');
          setPsWakeMap((prev) =>
            prev[hid] ? { ...prev, [hid]: { ...prev[hid], state: 'unknown' } } : prev
          );
          return;
        }
        const hit = found[0];
        setPsWakeMap((prev) =>
          prev[hid]
            ? {
                ...prev,
                [hid]: {
                  ...prev[hid],
                  state: hit.state,
                  nickname: hit.hostName || prev[hid].nickname,
                  runningAppName: hit.runningAppName || undefined,
                },
              }
            : prev
        );
        showToast(
          hit.state === 'awake'
            ? `PS5 已开机 (${hit.ip})`
            : hit.state === 'standby'
              ? `PS5 待机中，可唤醒 (${hit.ip})`
              : `PS5 状态：${hit.statusReason || hit.state}`
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      }
    },
    [psWakeMap, showToast]
  );

  const handlePsWakeup = useCallback(
    async (host: HostRecord, ipOverride?: string) => {
      const hid = host.uuid ?? host.id;
      const targetIp = ipOverride || psWakeMap[hid]?.host || host.address;
      try {
        await psWakeWakeupRpc(hid, targetIp);
        showToast(`已向 ${host.name} 发送 PS5 唤醒指令`);
        for (let i = 0; i < 8; i++) {
          await new Promise((r) => window.setTimeout(r, 2000));
          const found = await psWakeSearchRpc(targetIp, 1000).catch(() => []);
          if (found.length) {
            setPsWakeMap((prev) =>
              prev[hid] ? { ...prev, [hid]: { ...prev[hid], state: found[0].state } } : prev
            );
            if (found[0].state === 'awake') {
              showToast(`${host.name} 已唤醒上线`);
              break;
            }
          }
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      }
    },
    [psWakeMap, showToast]
  );

  const executePsSleep = useCallback(
    async (host: HostRecord, ipOverride?: string) => {
      const hid = host.uuid ?? host.id;
      const targetIp = ipOverride || psWakeMap[hid]?.host || host.address;
      if (host.online && host.paired && host.currentGameId && host.currentGameId !== 0) {
        showToast(`正在先结束 ${host.name} 上的当前串流…`);
        try {
          await quitRunningApp(host, prefs.moonlightPath);
          setHosts((prev) =>
            prev.map((h) => (h.id === host.id ? { ...h, currentGameId: 0 } : h))
          );
        } catch (err) {
          showToast(
            `结束当前串流失败，已取消进入待机：${err instanceof Error ? err.message : String(err)}`
          );
          return;
        }
      }
      try {
        await psWakeSleepRpc(hid, targetIp, 8000);
        showToast(`已发送 PS5 待机指令，正在确认状态…`);
        for (let i = 0; i < 6; i++) {
          await new Promise((r) => window.setTimeout(r, 2000));
          const found = await psWakeSearchRpc(targetIp, 1200).catch(() => []);
          if (found.length) {
            setPsWakeMap((prev) =>
              prev[hid] ? { ...prev, [hid]: { ...prev[hid], state: found[0].state } } : prev
            );
            if (found[0].state === 'standby') {
              showToast(`${host.name} 已进入待机`);
              if (isNativeShell()) {
                getHostsRpc(prefs.moonlightPath)
                  .then((list) => setHosts(list))
                  .catch(() => {});
              }
              return;
            }
          }
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      }
    },
    [prefs.moonlightPath, psWakeMap, showToast]
  );

  const requestPsSleep = useCallback(
    (host: HostRecord, ipOverride?: string) => {
      const hid = host.uuid ?? host.id;
      const entry = psWakeMap[hid];
      if (!entry?.registered || !entry.canSleep) {
        showToast('进入待机需使用 PIN 重新绑定 PS5');
        return;
      }
      const hasRunningGame = Boolean(
        host.online && host.paired && host.currentGameId && host.currentGameId !== 0
      );
      setConfirmModal({
        title: `让「${host.name}」进入待机？`,
        message: hasRunningGame
          ? '检测到主机正在运行游戏或串流，将先尝试结束当前会话，再发送 PS5 待机指令。'
          : '将通过 PS5 Remote Play 控制通道发送待机指令（不会开启音视频流）。',
        confirmLabel: '进入待机',
        danger: false,
        onConfirm: () => {
          setConfirmModal(null);
          void executePsSleep(host, ipOverride);
        },
      });
    },
    [executePsSleep, psWakeMap, showToast]
  );

  const openHostOptions = useCallback(
    (host: HostRecord, anchor: { x: number; y: number }) => {
      const hid = host.uuid ?? host.id;
      const psEntry = psWakeMap[hid];
      const items: ContextMenuItem[] = [];
      if (host.online && host.paired) {
        items.push({
          id: 'open',
          label: '查看全部应用',
          onSelect: () => void openAppsForHost(host),
        });
      }
      if (!host.online && psEntry?.registered) {
        items.push({
          id: 'psWake',
          label: '唤醒 PS5',
          onSelect: () => void handlePsWakeup(host),
        });
      } else if (!host.online && host.wakeable) {
        items.push({
          id: 'wake',
          label: '唤醒主机',
          onSelect: async () => {
            try {
              await wakeHostRpc(host, prefs.moonlightPath);
              showToast(`已向 ${host.name} 发送唤醒包`);
            } catch (err) {
              showToast(err instanceof Error ? err.message : String(err));
            }
          },
        });
      }
      items.push({
        id: 'test',
        label: '刷新状态',
        onSelect: async () => {
          if (isNativeShell()) {
            const list = await getHostsRpc(prefs.moonlightPath);
            setHosts(list);
          }
          setInfoModal({
            kicker: '主机状态',
            title: host.online ? '当前在线' : '当前离线',
            lines: [
              `地址：${host.address}:${host.port}`,
              `服务端：${host.software || 'Sunshine'}`,
              host.online ? '已通过 Moonlight RPC 内核持续探测。' : '请确认主机已开机且 Sunshine 正在运行。',
            ],
          });
        },
      });
      if (caps.supportsPsWake) {
        if (psEntry?.registered && psEntry.canSleep && psEntry.state !== 'standby' && (host.online || psEntry.state === 'awake')) {
          items.push({
            id: 'psSleep',
            label: '让 PS5 进入待机',
            onSelect: () => requestPsSleep(host),
          });
        }
        if (psEntry?.registered) {
          items.push({
            id: 'psProbe',
            label: '探测 PS5 状态',
            onSelect: () => void probePsWakeHost(host),
          });
        }
        items.push({
          id: 'psWakeManage',
          label: psEntry?.registered ? '管理 PS5 唤醒' : '绑定 PS5 唤醒',
          onSelect: () => setPsWakeTarget(host),
        });
      }
      items.push({
        id: 'hostSettings',
        label: '主机设置',
        onSelect: () => void openHostSettings(host),
      });
      if (caps.supportsRename) {
        items.push({
          id: 'rename',
          label: '重命名主机',
          onSelect: () => setRenameTarget(host),
        });
      }
      items.push({
        id: 'details',
        label: '主机详情',
        onSelect: () =>
          setInfoModal({
            kicker: '主机信息',
            title: host.name,
            lines: [
              `地址：${host.address}:${host.port}`,
              `MAC：${host.mac || '未知'}`,
              `服务端：${host.software || '未知'}`,
              `状态：${!host.online ? '离线' : host.paired ? '在线 · 已配对' : '在线 · 未配对'}`,
            ],
          }),
      });
      items.push({
        id: 'delete',
        label: '删除主机',
        danger: true,
        separatorBefore: true,
        onSelect: () =>
          setConfirmModal({
            title: `删除「${host.name}」？`,
            message: '仅从当前启动器列表中移除，不会影响电脑上的 Sunshine 配置。',
            confirmLabel: '删除',
            onConfirm: () => {
              const delId = host.uuid ?? host.id;
              void deleteHostRpc(delId, prefs.moonlightPath);
              setHosts((prev) => prev.filter((h) => h.id !== host.id));
              setPsWakeMap((prev) => {
                if (!(delId in prev)) return prev;
                const copy = { ...prev };
                delete copy[delId];
                return copy;
              });
              setHostIdx((prev) => Math.max(0, prev - 1));
              setConfirmModal(null);
              showToast(`已删除 ${host.name}`);
            },
          }),
      });
      setCtxMenu({
        anchor,
        sourceRect: { x: Math.max(24, anchor.x - 168), y: anchor.y, width: 148, height: 192 },
        sourceHost: host,
        items,
        activeIndex: 0,
      });
    },
    [caps.supportsPsWake, caps.supportsRename, handlePsWakeup, openAppsForHost, prefs.moonlightPath, probePsWakeHost, psWakeMap, requestPsSleep, showToast]
  );

  const openAppOptions = useCallback(
    (app: AppRecord, anchor: { x: number; y: number }) => {
      const items: ContextMenuItem[] = [
        {
          id: 'launch',
          label: app.running ? '继续游戏' : '启动游戏',
          onSelect: () => void handleLaunchApp(app),
        },
      ];
      if (app.running) {
        items.push({
          id: 'quit',
          label: '退出游戏',
          danger: true,
          onSelect: () => handleQuitApp(app),
        });
      }
      if (caps.supportsAppDirectLaunch) {
        items.push({
          id: 'direct',
          label: app.directLaunch ? '取消直连启动' : '设为直连启动',
          separatorBefore: true,
          onSelect: () => {
            const next = !app.directLaunch;
            if (activeHost) {
              void setAppDirectLaunchRpc(activeHost, app.id, next, prefs.moonlightPath);
            }
            setApps((prev) =>
              prev.map((a) => ({ ...a, directLaunch: a.id === app.id ? next : false }))
            );
            showToast(app.directLaunch ? '已取消直连启动' : `已设「${app.name}」为直连启动`);
          },
        });
      }
      if (caps.supportsAppHiddenToggle) {
        items.push({
          id: 'hide',
          label: app.hidden ? '取消隐藏' : '隐藏应用',
          onSelect: () => {
            const next = !app.hidden;
            if (activeHost) {
              void setAppHiddenRpc(activeHost, app.id, next, prefs.moonlightPath);
            }
            setApps((prev) =>
              prev.map((a) => (a.id === app.id ? { ...a, hidden: next } : a))
            );
          },
        });
      }
      setCtxMenu({
        anchor,
        items,
        activeIndex: 0,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeHost, prefs, showToast]
  );

  const handleEnterHost = useCallback(
    async (host: HostRecord) => {
      if (!host.online) {
        const hid = host.uuid ?? host.id;
        if (psWakeMap[hid]?.registered) {
          await handlePsWakeup(host);
        } else if (host.wakeable) {
          await wakeHostRpc(host, prefs.moonlightPath);
          showToast(`已向 ${host.name} 发送唤醒包`);
        } else {
          openHostOptions(host, { x: 240, y: 120 });
        }
        return;
      }
      if (!host.paired) {
        await beginPair(host);
        return;
      }
      await openAppsForHost(host);
    },
    [beginPair, handlePsWakeup, openAppsForHost, openHostOptions, prefs.moonlightPath, psWakeMap, showToast]
  );

  const handleLaunchApp = useCallback(
    async (app: AppRecord) => {
      if (!activeHost) return;
      const hint =
        prefs.glyph === 'ps'
          ? '按 Options + Share + L1 + R1 断开串流'
          : '按 Start + Select + L1 + R1 或 Ctrl+Alt+Shift+Q 断开串流';
      setSegue({
        title: `${app.running ? '正在恢复' : '正在启动'} ${app.name}…`,
        hint,
        artUrl: app.boxartUrl,
      });
      try {
        await startStream(activeHost, app, prefs);
        setApps((prev) =>
          prev.map((a) => ({ ...a, running: a.id === app.id }))
        );
        if (!isNativeShell()) {
          window.setTimeout(() => {
            setSegue(null);
            showToast(`预览模式：已模拟启动「${app.name}」`);
          }, 900);
        }
      } catch (err) {
        setSegue(null);
        setInfoModal({
          kicker: '启动失败',
          title: `无法启动 ${app.name}`,
          lines: [err instanceof Error ? err.message : String(err)],
        });
      }
    },
    [activeHost, prefs, showToast]
  );

  const handleQuitApp = useCallback(
    (app: AppRecord) => {
      if (!activeHost) return;
      setConfirmModal({
        title: `退出「${app.name}」？`,
        message: '主机上的未保存进度可能会丢失。',
        confirmLabel: '退出游戏',
        onConfirm: async () => {
          setConfirmModal(null);
          setSegue({
            title: `正在退出 ${app.name}…`,
            hint: '正在通知主机安全结束当前会话',
            artUrl: app.boxartUrl,
          });
          try {
            await quitRunningApp(activeHost, prefs.moonlightPath);
            if (!isNativeShell()) {
              setApps((prev) => prev.map((a) => ({ ...a, running: false })));
              setSegue(null);
              showToast(`已退出 ${app.name}`);
            }
          } catch (err) {
            setSegue(null);
            showToast(err instanceof Error ? err.message : String(err));
          }
        },
      });
    },
    [activeHost, prefs.moonlightPath, showToast]
  );

  const handleAddHost = useCallback(
    async (address: string, alias?: string): Promise<string | null> => {
      if (isNativeShell()) {
        try {
          await addHostRpc(address, prefs.moonlightPath);
          showToast(`正在连接 ${address}…`);
          return null;
        } catch (err) {
          return err instanceof Error ? err.message : String(err);
        }
      }
      if (hosts.some((h) => h.address.toLowerCase() === address.toLowerCase())) {
        return '列表中已存在相同地址的主机';
      }
      await addHostRpc(address, prefs.moonlightPath);
      const id = `host-${Date.now()}`;
      const newHost: HostRecord = {
        id,
        name: alias || address,
        address,
        port: 47989,
        mac: '',
        software: 'Sunshine',
        online: !address.endsWith('.95'),
        paired: false,
        wakeable: false,
        latencyMs: address.endsWith('.95') ? null : 2,
      };
      setHosts((prev) => [...prev, newHost]);
      setHostIdx(hosts.length);
      showToast(newHost.online ? `已添加 ${newHost.name}（在线）` : `已添加 ${newHost.name}（当前离线）`);
      return null;
    },
    [hosts, prefs.moonlightPath, showToast]
  );

  const goBack = useCallback(() => {
    if (oskOpen) {
      setOskOpen(false);
      return;
    }
    if (ctxMenu) {
      setCtxMenu(null);
      return;
    }
    if (pickerState) {
      setPickerState(null);
      return;
    }
    if (confirmModal) {
      setConfirmModal(null);
      return;
    }
    if (infoModal) {
      setInfoModal(null);
      return;
    }
    if (psWakeTarget) {
      setPsWakeTarget(null);
      return;
    }
    if (renameTarget) {
      setRenameTarget(null);
      return;
    }
    if (addOpen) {
      setAddOpen(false);
      return;
    }
    if (pairState) {
      setPairState(null);
      return;
    }
    if (segue) {
      setSegue(null);
      return;
    }
    if (page === 'settings' && (settingsSearch.trim().length > 0 || onlyOverridden)) {
      if (settingsSearch.trim().length > 0) setSettingsSearch('');
      else setOnlyOverridden(false);
      setSettingsZone('cats');
      return;
    }
    if (page === 'settings' && settingsZone !== 'cats') {
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
      setSettingsZone('cats');
      return;
    }
    if (page !== 'hosts') {
      setDirection(-1);
      setSettingsHost(null);
      setHostSettingsSchema(null);
      setOnlyOverridden(false);
      setPage('hosts');
      return;
    }
    if (caps.supportsQuitShell) {
      setConfirmModal({
        title: '退出 Moonlight NG？',
        message: '返回 Windows 桌面。',
        confirmLabel: '退出',
        onConfirm: () => void quitShell(),
      });
    } else if (caps.kind === 'android') {
      void quitShell();
    }
  }, [addOpen, confirmModal, ctxMenu, infoModal, onlyOverridden, oskOpen, page, pairState, pickerState, psWakeTarget, renameTarget, segue, settingsSearch, settingsZone]);

  const openSettings = useCallback(() => {
    if (page === 'settings' && !settingsHost) return;
    setDirection(1);
    setSettingsHost(null);
    setHostSettingsSchema(null);
    setSettingsSearch('');
    setOnlyOverridden(false);
    setOskOpen(false);
    setSettingsZone('cats');
    setSettingsRowIdx(0);
    setSettingsCat(settingsSchema.categories[0]?.id ?? 'basic');
    setPage('settings');
  }, [page, settingsHost, settingsSchema.categories]);

  const openHostSettings = useCallback(
    async (host: HostRecord) => {
      const targetId = host.uuid ?? host.id;
      setDirection(1);
      setSettingsHost(host);
      setHostSettingsSchema(null);
      setSettingsSearch('');
      setOnlyOverridden(false);
      setOskOpen(false);
      setSettingsZone('cats');
      setSettingsRowIdx(0);
      setPage('settings');
      try {
        const schema = await getSettingsSchemaRpc(prefs.moonlightPath, targetId);
        if (schema && schema.categories?.length) {
          setHostSettingsSchema(schema);
          setSettingsCat(schema.categories[0].id);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      }
    },
    [prefs.moonlightPath, showToast]
  );

  const handleNavAction = useCallback(
    (action: PadAction) => {
      if (action === 'back') {
        goBack();
        return;
      }
      if (segue || psWakeTarget) {
        return;
      }
      if (oskOpen) {
        const curRowLen = OSK_ROWS[oskCursor.row]?.length ?? 1;
        if (action === 'left') {
          setOskCursor((c) => ({ row: c.row, col: (c.col - 1 + curRowLen) % curRowLen }));
        } else if (action === 'right') {
          setOskCursor((c) => ({ row: c.row, col: (c.col + 1) % curRowLen }));
        } else if (action === 'up') {
          setOskCursor((c) => {
            const nextRow = (c.row - 1 + OSK_ROWS.length) % OSK_ROWS.length;
            const maxCol = OSK_ROWS[nextRow].length - 1;
            const ratio = curRowLen > 1 ? c.col / (curRowLen - 1) : 0;
            return { row: nextRow, col: Math.round(ratio * maxCol) };
          });
        } else if (action === 'down') {
          setOskCursor((c) => {
            const nextRow = (c.row + 1) % OSK_ROWS.length;
            const maxCol = OSK_ROWS[nextRow].length - 1;
            const ratio = curRowLen > 1 ? c.col / (curRowLen - 1) : 0;
            return { row: nextRow, col: Math.round(ratio * maxCol) };
          });
        } else if (action === 'actionX') {
          handleOskKey('BKSP');
        } else if (action === 'options' || action === 'menu') {
          handleOskKey('DONE');
        } else if (action === 'confirm') {
          const k = OSK_ROWS[oskCursor.row]?.[oskCursor.col];
          if (k) handleOskKey(k);
        }
        return;
      }
      if (addOpen) {
        const blurActive = () => {
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        };
        if (action === 'down') {
          blurActive();
          setAddFocusIdx((i) => (i === 0 ? 1 : i === 1 ? 3 : i));
        } else if (action === 'up') {
          blurActive();
          setAddFocusIdx((i) => (i >= 2 ? 1 : 0));
        } else if (action === 'left' && addFocusIdx === 3) {
          setAddFocusIdx(2);
        } else if (action === 'right' && addFocusIdx === 2) {
          setAddFocusIdx(3);
        } else if (action === 'confirm') {
          if (addFocusIdx === 0) document.getElementById('add-host-ip')?.focus();
          else if (addFocusIdx === 1) document.getElementById('add-host-name')?.focus();
          else if (addFocusIdx === 2) setAddOpen(false);
          else if (addFocusIdx === 3) document.getElementById('add-host-submit')?.click();
        }
        return;
      }
      if (renameTarget) {
        const blurActive = () => {
          if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        };
        if (action === 'down') {
          blurActive();
          setRenameFocusIdx((i) => (i === 0 ? 2 : i));
        } else if (action === 'up') {
          blurActive();
          setRenameFocusIdx(0);
        } else if (action === 'left' && renameFocusIdx === 2) {
          setRenameFocusIdx(1);
        } else if (action === 'right' && renameFocusIdx === 1) {
          setRenameFocusIdx(2);
        } else if (action === 'confirm') {
          if (renameFocusIdx === 0) document.getElementById('rename-host-input')?.focus();
          else if (renameFocusIdx === 1) setRenameTarget(null);
          else if (renameFocusIdx === 2) document.getElementById('rename-host-save')?.click();
        }
        return;
      }
      if (pairState) {
        if (action === 'confirm') setPairState(null);
        return;
      }
      if (pickerState) {
        const len = pickerState.item.options.length;
        if (action === 'up') {
          setPickerState({
            ...pickerState,
            activeIndex: (pickerState.activeIndex - 1 + len) % len,
          });
        } else if (action === 'down') {
          setPickerState({
            ...pickerState,
            activeIndex: (pickerState.activeIndex + 1) % len,
          });
        } else if (action === 'confirm') {
          const opt = pickerState.item.options[pickerState.activeIndex];
          const key = pickerState.item.key;
          setPickerState(null);
          if (opt) void handleSettingChange(key, opt.value);
        }
        return;
      }
      if (confirmModal) {
        if (action === 'left') setConfirmFocusIdx(0);
        else if (action === 'right') setConfirmFocusIdx(1);
        else if (action === 'confirm') {
          if (confirmFocusIdx === 0) setConfirmModal(null);
          else confirmModal.onConfirm();
        }
        return;
      }
      if (infoModal) {
        if (action === 'confirm') setInfoModal(null);
        return;
      }
      if (oskOpen) {
      setOskOpen(false);
      return;
    }
    if (ctxMenu) {
        if (action === 'up') {
          setCtxMenu({
            ...ctxMenu,
            activeIndex: (ctxMenu.activeIndex - 1 + ctxMenu.items.length) % ctxMenu.items.length,
          });
        } else if (action === 'down') {
          setCtxMenu({
            ...ctxMenu,
            activeIndex: (ctxMenu.activeIndex + 1) % ctxMenu.items.length,
          });
        } else if (action === 'confirm') {
          const item = ctxMenu.items[ctxMenu.activeIndex];
          setCtxMenu(null);
          item?.onSelect();
        }
        return;
      }
      if (page === 'hosts') {
        const selectedHost = hosts.length > 0 ? hosts[Math.min(hostIdx, hosts.length - 1)] : null;
        const getHostAnchor = () => {
          const el = document.getElementById(`host-tile-${Math.min(hostIdx, Math.max(0, hosts.length - 1))}`);
          if (el) {
            const r = el.getBoundingClientRect();
            return { x: r.right + 16, y: r.top };
          }
          return { x: 230, y: 112 };
        };

        // Menu or Y always opens the context menu for the currently focused host
        if ((action === 'options' || action === 'menu') && selectedHost) {
          if (hostFocus !== 'topAdd' && hostFocus !== 'topSettings') {
            openHostOptions(selectedHost, getHostAnchor());
          }
          return;
        }

        if (hostFocus === 'topAdd') {
          if (action === 'right') setHostFocus('topSettings');
          else if (action === 'down') setHostFocus(hosts.length > 0 ? 'rail' : 'cta');
          else if (action === 'confirm') setAddOpen(true);
        } else if (hostFocus === 'topSettings') {
          if (action === 'left') setHostFocus('topAdd');
          else if (action === 'down') setHostFocus(hosts.length > 0 ? 'rail' : 'cta');
          else if (action === 'confirm') openSettings();
        } else if (hostFocus === 'rail') {
          if (hosts.length === 0) {
            if (action === 'up') setHostFocus('topAdd');
            else setHostFocus('cta');
            return;
          }
          if (action === 'left') setHostIdx((i) => Math.max(0, i - 1));
          else if (action === 'right') setHostIdx((i) => Math.min(hosts.length - 1, i + 1));
          else if (action === 'up') setHostFocus('topAdd');
          else if (action === 'down') setHostFocus('cta');
          else if (action === 'confirm' && selectedHost) void handleEnterHost(selectedHost);
        } else {
          if (action === 'up') setHostFocus(hosts.length > 0 ? 'rail' : 'topAdd');
          else if (action === 'right' && selectedHost && hostFocus === 'cta') setHostFocus('options');
          else if (action === 'left' && hostFocus === 'options') setHostFocus('cta');
          else if (action === 'confirm') {
            if (!selectedHost) setAddOpen(true);
            else if (hostFocus === 'cta') void handleEnterHost(selectedHost);
            else openHostOptions(selectedHost, getHostAnchor());
          }
        }
        return;
      }

      if (page === 'apps') {
        const getAppAnchor = () => {
          const el = document.getElementById(`app-slot-${appIdx}`);
          if (el) {
            const r = el.getBoundingClientRect();
            return { x: r.right + 16, y: r.top };
          }
          return { x: 280, y: 124 };
        };

        // Menu or Y opens context menu for the currently focused app
        if ((action === 'options' || action === 'menu') && selectedApp) {
          if (appFocus !== 'topBack' && appFocus !== 'topOptions') {
            openAppOptions(selectedApp, getAppAnchor());
          }
          return;
        }

        if (appFocus === 'topBack') {
          if (action === 'right' && selectedApp) setAppFocus('topOptions');
          else if (action === 'down' && apps.length > 0) setAppFocus('rail');
          else if (action === 'confirm') goBack();
        } else if (appFocus === 'topOptions') {
          if (action === 'left') setAppFocus('topBack');
          else if (action === 'down' && apps.length > 0) setAppFocus('rail');
          else if (action === 'confirm' && selectedApp) {
            openAppOptions(selectedApp, { x: window.innerWidth - 310, y: 74 });
          }
        } else if (appFocus === 'rail') {
          if (action === 'left') setAppIdx((i) => Math.max(0, i - 1));
          else if (action === 'right') setAppIdx((i) => Math.min(apps.length - 1, i + 1));
          else if (action === 'up') setAppFocus('topBack');
          else if (action === 'down' && selectedApp) setAppFocus('cta');
          else if (action === 'confirm' && selectedApp) void handleLaunchApp(selectedApp);
          else if (action === 'actionX' && selectedApp?.running) handleQuitApp(selectedApp);
        } else {
          if (action === 'up') setAppFocus('rail');
          else if (action === 'right') {
            if (appFocus === 'cta') setAppFocus(selectedApp?.running ? 'quit' : 'options');
            else if (appFocus === 'quit') setAppFocus('options');
          } else if (action === 'left') {
            if (appFocus === 'options') setAppFocus(selectedApp?.running ? 'quit' : 'cta');
            else if (appFocus === 'quit') setAppFocus('cta');
          } else if (action === 'confirm' && selectedApp) {
            if (appFocus === 'cta') void handleLaunchApp(selectedApp);
            else if (appFocus === 'quit') handleQuitApp(selectedApp);
            else openAppOptions(selectedApp, getAppAnchor());
          }
        }
        return;
      }

      if (page === 'settings') {
        const cats = effectiveSchema.categories;
        const curIdx = Math.max(0, cats.findIndex((c) => c.id === settingsCat));
        if (action === 'lb' && cats.length > 0) {
          setSettingsSearch('');
          setSettingsCat(cats[(curIdx - 1 + cats.length) % cats.length].id);
          return;
        }
        if (action === 'rb' && cats.length > 0) {
          setSettingsSearch('');
          setSettingsCat(cats[(curIdx + 1) % cats.length].id);
          return;
        }
        if (action === 'options' || action === 'menu') {
          setSettingsZone('search');
          setOskOpen(true);
          return;
        }

        const hasHostMetaButtons = Boolean(
          activeSettingsHostId && (overriddenCount > 0 || onlyOverridden)
        );

        if (settingsZone === 'search') {
          if (action === 'confirm') {
            if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
            setOskOpen(true);
          } else if (action === 'down') {
            if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
            if (settingsEntries.length > 0) {
              setSettingsZone('rows');
              setSettingsRowIdx(0);
            }
          } else if (action === 'right' && hasHostMetaButtons) {
            if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
            setSettingsZone('filter');
          } else if (action === 'left') {
            if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
            setSettingsZone('cats');
          }
          return;
        }

        if (settingsZone === 'filter') {
          if (action === 'left') setSettingsZone('search');
          else if (action === 'right' && overriddenCount > 0) setSettingsZone('resetAll');
          else if (action === 'down' && settingsEntries.length > 0) {
            setSettingsZone('rows');
            setSettingsRowIdx(0);
          } else if (action === 'confirm') {
            setOnlyOverridden((v) => !v);
          }
          return;
        }

        if (settingsZone === 'resetAll') {
          if (action === 'left') setSettingsZone('filter');
          else if (action === 'down' && settingsEntries.length > 0) {
            setSettingsZone('rows');
            setSettingsRowIdx(0);
          } else if (action === 'confirm') {
            handleClearHostSettings();
          }
          return;
        }

        if (settingsZone === 'cats') {
          if (action === 'up' && cats.length > 0) {
            setSettingsCat(cats[(curIdx - 1 + cats.length) % cats.length].id);
          } else if (action === 'down' && cats.length > 0) {
            setSettingsCat(cats[(curIdx + 1) % cats.length].id);
          } else if (action === 'right' || action === 'confirm') {
            if (settingsEntries.length > 0) {
              setSettingsZone('rows');
              setSettingsRowIdx(0);
            } else {
              setSettingsZone('search');
            }
          }
          return;
        }

        const entry = settingsEntries[settingsRowIdx];
        if (!entry) {
          setSettingsZone('cats');
          return;
        }
        const { item, enabled } = entry;
        if (action === 'up') {
          if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
          if (settingsRowIdx === 0) setSettingsZone('search');
          else setSettingsRowIdx((i) => Math.max(0, i - 1));
        } else if (action === 'down') {
          if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
          setSettingsRowIdx((i) => Math.min(settingsEntries.length - 1, i + 1));
        } else if (action === 'left') {
          if (enabled && item.type === 'select' && shouldUseSegment(item)) {
            const oi = item.options.findIndex((o) => o.value === item.value);
            if (oi > 0) void handleSettingChange(item.key, item.options[oi - 1].value);
            else setSettingsZone('cats');
          } else if (enabled && item.type === 'slider') {
            void handleSettingChange(item.key, Math.max(item.min, item.value - item.step));
          } else {
            setSettingsZone('cats');
          }
        } else if (action === 'right') {
          if (enabled && item.type === 'select' && shouldUseSegment(item)) {
            const oi = item.options.findIndex((o) => o.value === item.value);
            if (oi >= 0 && oi < item.options.length - 1) {
              void handleSettingChange(item.key, item.options[oi + 1].value);
            }
          } else if (enabled && item.type === 'slider') {
            void handleSettingChange(item.key, Math.min(item.max, item.value + item.step));
          }
        } else if (action === 'actionX' && activeSettingsHostId && item.overridden) {
          void handleResetSetting(item.key);
        } else if (action === 'confirm' && enabled) {
          if (item.type === 'toggle') {
            void handleSettingChange(item.key, !item.value);
          } else if (item.type === 'select') {
            if (shouldUseSegment(item)) {
              const oi = item.options.findIndex((o) => o.value === item.value);
              const nextOpt = item.options[(oi + 1) % item.options.length];
              if (nextOpt) void handleSettingChange(item.key, nextOpt.value);
            } else {
              handleOpenPicker(item);
            }
          } else if (item.type === 'action') {
            handleTriggerSettingAction(item);
          } else if (item.type === 'text') {
            const el = document.getElementById(`setting-input-${item.key}`);
            if (el instanceof HTMLInputElement) el.focus();
          }
        }
      }
    },
    [activeSettingsHostId, addFocusIdx, addOpen, appFocus, appIdx, apps.length, confirmFocusIdx, confirmModal, ctxMenu, effectiveSchema.categories, goBack, handleClearHostSettings, handleEnterHost, handleLaunchApp, handleOpenPicker, handleOskKey, handleQuitApp, handleResetSetting, handleSettingChange, handleTriggerSettingAction, hostFocus, hostIdx, hosts, infoModal, onlyOverridden, openAppOptions, openHostOptions, openSettings, oskCursor, oskOpen, overriddenCount, page, pairState, pickerState, psWakeTarget, renameFocusIdx, renameTarget, segue, selectedApp, settingsCat, settingsEntries, settingsRowIdx, settingsZone]
  );

  navRef.current = handleNavAction;

  // Keyboard mapping mirrors gamepad exactly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (inInput) {
        if (e.key === 'Escape') {
          e.preventDefault();
          target.blur();
          if (target.id === 'setting-search-input' && settingsSearch) {
            setSettingsSearch('');
          } else if (addOpen || renameTarget) {
            goBack();
          }
        } else if (e.key === 'ArrowDown' && target.id === 'setting-search-input') {
          e.preventDefault();
          target.blur();
          if (settingsEntries.length > 0) {
            setSettingsZone('rows');
            setSettingsRowIdx(0);
          }
        }
        return;
      }

      const map: Record<string, PadAction> = {
        ArrowLeft: 'left',
        ArrowRight: 'right',
        ArrowUp: 'up',
        ArrowDown: 'down',
        Enter: 'confirm',
        ' ': 'confirm',
        Escape: 'back',
        Backspace: 'back',
        y: 'options',
        Y: 'options',
        x: 'actionX',
        X: 'actionX',
        q: 'lb',
        Q: 'lb',
        e: 'rb',
        E: 'rb',
        m: 'menu',
        M: 'menu',
      };
      const act = map[e.key];
      if (act) {
        e.preventDefault();
        handleNavAction(act);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [addOpen, goBack, handleNavAction, renameTarget, settingsEntries.length, settingsSearch]);

  const g = GLYPHS[prefs.glyph];

  return (
    <MotionConfig reducedMotion="user">
      <div className="shell">
        <div className="ambient" />

        {/* Live blurred box-art backdrop (Apps view) */}
        <AnimatePresence initial={false}>
          {page === 'apps' && selectedApp?.boxartUrl && (
            <motion.div
              key={selectedApp.boxartUrl}
              className="art-backdrop"
              style={{ backgroundImage: `url("${selectedApp.boxartUrl}")` }}
              initial={{ opacity: 0 }}
              animate={{
                opacity: prefs.theme === 'dark' ? 0.42 : 0.22,
                transition: { duration: 0.36, ease: EASE_OUT },
              }}
              exit={{ opacity: 0, transition: { duration: 0.26, ease: EASE_OUT } }}
            />
          )}
        </AnimatePresence>
        {page === 'apps' && <div className="art-scrim" />}

        {/* Quiet oversized monitor watermark (Hosts view) */}
        {page === 'hosts' && (
          <Monitor className="watermark" strokeWidth={0.85} aria-hidden="true" />
        )}

        {/* Fixed 64px borderless Top Bar */}
        <header className="topbar" data-tauri-drag-region>
          <div className="tb-left">
            {page === 'hosts' ? (
              <button
                type="button"
                className="nav-link active"
                onClick={() => setPage('hosts')}
              >
                串流
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className={`back-btn ${page === 'apps' && appFocus === 'topBack' ? 'focused' : ''}`}
                  onClick={goBack}
                >
                  <ChevronLeft size={16} strokeWidth={2.4} />
                  <span>返回</span>
                </button>
                <span className="app-crumb">
                  {page === 'apps'
                    ? activeHost?.name ?? '应用'
                    : settingsHost
                      ? `${settingsHost.name} · 自定义配置`
                      : '设置'}
                </span>
              </>
            )}
          </div>

          <div className="tb-right">
            {page === 'hosts' && (
              <>
                {!isNativeShell() && (
                  <span className="mode-badge" title="浏览器预览模式，打包成 Tauri exe 或 Android APK 后将自动调用原生内核">
                    预览模式
                  </span>
                )}
                <button
                  type="button"
                  className={`icon-btn ${hostFocus === 'topAdd' ? 'focused' : ''}`}
                  aria-label="添加主机"
                  title="添加主机"
                  onMouseEnter={() => setHostFocus('topAdd')}
                  onClick={() => setAddOpen(true)}
                >
                  <Plus size={18} strokeWidth={2} />
                </button>
                <button
                  type="button"
                  className={`icon-btn ${hostFocus === 'topSettings' ? 'focused' : ''}`}
                  aria-label="设置"
                  title="设置"
                  onMouseEnter={() => setHostFocus('topSettings')}
                  onClick={openSettings}
                >
                  <Settings size={18} strokeWidth={1.9} />
                </button>
                <span>{clock}</span>
              </>
            )}
            {page === 'apps' && (
              <>
                <button
                  type="button"
                  className={`icon-btn ${appFocus === 'topOptions' ? 'focused' : ''}`}
                  aria-label="应用选项"
                  onMouseEnter={() => setAppFocus('topOptions')}
                  onClick={() => {
                    if (selectedApp) openAppOptions(selectedApp, { x: window.innerWidth - 310, y: 74 });
                  }}
                >
                  <MoreHorizontal size={18} />
                </button>
                <span>{clock}</span>
              </>
            )}
            {page === 'settings' && (
              <span className="app-ver">Moonlight NG Shell · v0.1</span>
            )}
          </div>
        </header>

        {/* Main View Stage with directional spatial transition */}
        <div className="workspace">
          <div className="view-stage">
            <AnimatePresence mode="popLayout" custom={direction} initial={false}>
              <motion.div
                key={page}
                className="view-pane"
                custom={direction}
                variants={VIEW_TRANSITION}
                initial="enter"
                animate="center"
                exit="exit"
              >
                {page === 'hosts' && (
                  <HostsView
                    hosts={hosts}
                    psWakeMap={psWakeMap}
                    selectedIndex={hostIdx}
                    focusZone={hostFocus}
                    autoDiscover={prefs.enableMdns}
                    onSelectIndex={(idx) => {
                      setHostIdx(idx);
                      setHostFocus('rail');
                    }}
                    onEnterHost={(h) => void handleEnterHost(h)}
                    onOpenOptions={openHostOptions}
                    onOpenAdd={() => setAddOpen(true)}
                  />
                )}
                {page === 'apps' && (
                  <AppsView
                    apps={apps}
                    prefs={prefs}
                    selectedIndex={appIdx}
                    focusZone={appFocus}
                    loading={appsLoading}
                    error={appsError}
                    onSelectIndex={(idx) => {
                      setAppIdx(idx);
                      setAppFocus('rail');
                    }}
                    onLaunchApp={(a) => void handleLaunchApp(a)}
                    onQuitApp={handleQuitApp}
                    onOpenOptions={openAppOptions}
                  />
                )}
                {page === 'settings' && (
                  <SettingsView
                    schema={effectiveSchema}
                    activeCat={settingsCat}
                    focusZone={settingsZone}
                    focusedRowIdx={settingsRowIdx}
                    entries={settingsEntries}
                    searchQuery={settingsSearch}
                    hostContext={
                      settingsHost
                        ? { id: settingsHost.uuid ?? settingsHost.id, name: settingsHost.name }
                        : null
                    }
                    overriddenCount={overriddenCount}
                    overriddenByCat={overriddenByCat}
                    onlyOverridden={isHostSettings && onlyOverridden}
                    onSearchChange={(q) => setSettingsSearch(q)}
                    onFocusSearch={() => setSettingsZone('search')}
                    onOpenOsk={() => setOskOpen(true)}
                    onToggleOnlyOverridden={() => setOnlyOverridden((v) => !v)}
                    onFocusZone={(z) => setSettingsZone(z)}
                    onSelectCat={(cat) => {
                      setSettingsCat(cat);
                      setSettingsZone('cats');
                    }}
                    onFocusRow={(idx) => {
                      setSettingsZone('rows');
                      setSettingsRowIdx(idx);
                    }}
                    onSetValue={(k, v) => void handleSettingChange(k, v)}
                    onResetSetting={(k) => void handleResetSetting(k)}
                    onClearHostSettings={handleClearHostSettings}
                    onOpenPicker={handleOpenPicker}
                    onTriggerAction={handleTriggerSettingAction}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Fixed 40px Hint Bar */}
        <footer className="hintbar">
          <div className="hrow">
            {page === 'hosts' && hostFocus === 'topAdd' && (
              <span className="h"><span className="k">{g.a}</span>添加主机</span>
            )}
            {page === 'hosts' && hostFocus === 'topSettings' && (
              <span className="h"><span className="k">{g.a}</span>打开设置</span>
            )}
            {page === 'hosts' && hostFocus !== 'topAdd' && hostFocus !== 'topSettings' && (
              <>
                <span className="h">
                  <span className="k">{g.a}</span>
                  {hosts.length === 0 ? '手动添加' : '进入'}
                </span>
                {hosts.length > 0 && (
                  <span className="h">
                    <span className="k">{g.y}</span>
                    <span className="kp">Menu</span>
                    选项
                  </span>
                )}
              </>
            )}
            {page === 'apps' && appFocus === 'topBack' && (
              <span className="h"><span className="k">{g.a}</span>返回主机</span>
            )}
            {page === 'apps' && appFocus === 'topOptions' && (
              <span className="h"><span className="k">{g.a}</span>应用选项</span>
            )}
            {page === 'apps' && appFocus !== 'topBack' && appFocus !== 'topOptions' && (
              <>
                <span className="h">
                  <span className="k">{g.a}</span>
                  {selectedApp?.running ? '继续游戏' : '启动游戏'}
                </span>
                <span className="h"><span className="k">{g.b}</span>返回主机</span>
                <span className="h">
                  <span className="k">{g.y}</span>
                  <span className="kp">Menu</span>
                  选项
                </span>
              </>
            )}
            {page === 'settings' && settingsZone === 'cats' && (
              <>
                <span className="h"><span className="k">{g.a}</span>进入分类</span>
                <span className="h"><span className="k">{g.y}</span>搜索</span>
                <span className="h"><span className="kp">LB / RB</span>切换分类</span>
                <span className="h"><span className="k">{g.b}</span>返回</span>
              </>
            )}
            {page === 'settings' && settingsZone === 'search' && (
              <>
                <span className="h"><span className="k">{g.a}</span>虚拟键盘</span>
                {activeSettingsHostId && (overriddenCount > 0 || onlyOverridden) && (
                  <span className="h"><span className="kp">→</span>管理自定义</span>
                )}
                <span className="h"><span className="k">{g.b}</span>清空并返回</span>
              </>
            )}
            {page === 'settings' && settingsZone === 'filter' && (
              <>
                <span className="h"><span className="k">{g.a}</span>{onlyOverridden ? '显示全部' : '仅看自定义'}</span>
                {overriddenCount > 0 && (
                  <span className="h"><span className="kp">→</span>全部恢复全局</span>
                )}
                <span className="h"><span className="k">{g.b}</span>返回分类</span>
              </>
            )}
            {page === 'settings' && settingsZone === 'resetAll' && (
              <>
                <span className="h"><span className="k">{g.a}</span>全部恢复全局</span>
                <span className="h"><span className="kp">←</span>返回筛选</span>
                <span className="h"><span className="k">{g.b}</span>返回分类</span>
              </>
            )}
            {page === 'settings' && settingsZone === 'rows' && (
              <>
                <span className="h"><span className="k">{g.a}</span>切换 / 选择</span>
                <span className="h"><span className="kp">← / →</span>调整</span>
                {settingsHost && settingsEntries[settingsRowIdx]?.item.overridden && (
                  <span className="h"><span className="k">{g.x}</span>恢复全局</span>
                )}
                <span className="h"><span className="k">{g.y}</span>搜索</span>
                <span className="h"><span className="k">{g.b}</span>返回分类</span>
              </>
            )}
          </div>
          <div className="hrow">
            {page === 'hosts' && (hostFocus === 'topAdd' || hostFocus === 'topSettings') && (
              <span>← / → 切换 · ↓ 返回列表</span>
            )}
            {page === 'hosts' && hostFocus !== 'topAdd' && hostFocus !== 'topSettings' && (
              <span>↑ 添加 · 设置</span>
            )}
            {page === 'apps' && (appFocus === 'topBack' || appFocus === 'topOptions') && (
              <span>← / → 切换 · ↓ 返回列表</span>
            )}
            {page === 'apps' && appFocus !== 'topBack' && appFocus !== 'topOptions' && (
              <span>↑ 返回 · 选项</span>
            )}
            {page === 'settings' && <span>修改即时生效</span>}
          </div>
        </footer>

        {/* Modals & Overlays */}
        <AddPcModal
          open={addOpen}
          focusIndex={addFocusIdx}
          onClose={() => setAddOpen(false)}
          onSubmit={handleAddHost}
        />

        <PinPairModal
          open={Boolean(pairState)}
          hostName={pairState?.host.name ?? ''}
          pin={pairState?.pin ?? '0000'}
          error={pairState?.error ?? null}
          onCancel={() => setPairState(null)}
        />

        <RenamePcModal
          open={Boolean(renameTarget)}
          initialName={renameTarget?.name ?? ''}
          focusIndex={renameFocusIdx}
          onClose={() => setRenameTarget(null)}
          onSave={(name) => {
            if (!renameTarget) return;
            void renameHostRpc(renameTarget.uuid ?? renameTarget.id, name, prefs.moonlightPath);
            setHosts((prev) =>
              prev.map((h) => (h.id === renameTarget.id ? { ...h, name } : h))
            );
            showToast(`已重命名为 ${name}`);
          }}
        />

        <PsWakeModal
          open={Boolean(psWakeTarget)}
          host={psWakeTarget}
          entry={psWakeTarget ? psWakeMap[psWakeTarget.uuid ?? psWakeTarget.id] ?? null : null}
          onClose={() => setPsWakeTarget(null)}
          onRegister={async (hostIp, pin, accountId) => {
            if (!psWakeTarget) return '未选择主机';
            const hid = psWakeTarget.uuid ?? psWakeTarget.id;
            try {
              const saved = await psWakeRegisterRpc(hid, hostIp, pin, accountId);
              setPsWakeMap((prev) => ({ ...prev, [hid]: saved }));
              showToast('PS5 唤醒绑定成功');
              return null;
            } catch (err) {
              return err instanceof Error ? err.message : String(err);
            }
          }}
          onImportKey={async (hostIp, registKeyHex, nickname) => {
            if (!psWakeTarget) return '未选择主机';
            const hid = psWakeTarget.uuid ?? psWakeTarget.id;
            try {
              const saved = await psWakeImportKeyRpc(hid, hostIp, registKeyHex, nickname);
              setPsWakeMap((prev) => ({ ...prev, [hid]: saved }));
              showToast('已导入 PS5 唤醒凭据');
              return null;
            } catch (err) {
              return err instanceof Error ? err.message : String(err);
            }
          }}
          onProbe={async (hostIp) => {
            if (!psWakeTarget) return;
            await probePsWakeHost(psWakeTarget, hostIp);
          }}
          onWake={async (hostIp) => {
            if (!psWakeTarget) return;
            await handlePsWakeup(psWakeTarget, hostIp);
          }}
          onSleep={(hostIp) => {
            if (!psWakeTarget) return;
            requestPsSleep(psWakeTarget, hostIp);
          }}
          onRemove={async () => {
            if (!psWakeTarget) return;
            const hid = psWakeTarget.uuid ?? psWakeTarget.id;
            await psWakeRemoveRpc(hid);
            setPsWakeMap((prev) => {
              const copy = { ...prev };
              delete copy[hid];
              return copy;
            });
            setPsWakeTarget(null);
            showToast('已解绑 PS5 唤醒凭据');
          }}
        />

        <InfoModal
          open={Boolean(infoModal)}
          kicker={infoModal?.kicker ?? ''}
          title={infoModal?.title ?? ''}
          lines={infoModal?.lines ?? []}
          onClose={() => setInfoModal(null)}
        />

        <ConfirmModal
          open={Boolean(confirmModal)}
          title={confirmModal?.title ?? ''}
          message={confirmModal?.message ?? ''}
          confirmLabel={confirmModal?.confirmLabel ?? '确定'}
          danger={confirmModal?.danger ?? true}
          focusIndex={confirmFocusIdx}
          onCancel={() => setConfirmModal(null)}
          onConfirm={() => confirmModal?.onConfirm()}
        />

        <PickerModal
          open={Boolean(pickerState)}
          title={pickerState?.item.label ?? ''}
          desc={pickerState?.item.desc}
          options={pickerState?.item.options ?? []}
          value={pickerState?.item.value ?? ''}
          activeIndex={pickerState?.activeIndex ?? 0}
          onHoverIndex={(idx) =>
            setPickerState((prev) => (prev ? { ...prev, activeIndex: idx } : null))
          }
          onSelect={(val) => {
            if (!pickerState) return;
            const key = pickerState.item.key;
            setPickerState(null);
            void handleSettingChange(key, val);
          }}
          onClose={() => setPickerState(null)}
        />

        <VirtualKeyboardModal
          open={oskOpen}
          value={settingsSearch}
          matchCount={settingsEntries.length}
          cursor={oskCursor}
          glyphs={g}
          onCursorChange={setOskCursor}
          onPressKey={handleOskKey}
          onClose={() => setOskOpen(false)}
        />

        <ContextMenuOverlay
          open={Boolean(ctxMenu)}
          anchor={ctxMenu?.anchor ?? { x: 240, y: 120 }}
          sourceRect={ctxMenu?.sourceRect ?? null}
          sourceContent={
            ctxMenu?.sourceHost ? (
              <div className="host-wrap selected" style={{ pointerEvents: 'none' }}>
                <div className="host-tile-shell" style={{ transform: 'scale(1.045)' }}>
                  <div className="shared-ring" />
                  <div
                    className={`host-tile ${
                      !ctxMenu.sourceHost.online
                        ? 'offline'
                        : ctxMenu.sourceHost.paired
                          ? 'online-paired'
                          : 'online-unpaired'
                    }`}
                  >
                    <span
                      className="tile-dot"
                      style={{
                        background: !ctxMenu.sourceHost.online
                          ? 'var(--ink-3)'
                          : ctxMenu.sourceHost.paired
                            ? 'var(--sig-green)'
                            : 'var(--sig-amber)',
                      }}
                    />
                    {ctxMenu.sourceHost.online && !ctxMenu.sourceHost.paired ? (
                      <Lock size={44} strokeWidth={1.55} />
                    ) : (
                      <Monitor size={46} strokeWidth={1.5} />
                    )}
                  </div>
                </div>
                <span className="host-label">{ctxMenu.sourceHost.name}</span>
              </div>
            ) : null
          }
          items={ctxMenu?.items ?? []}
          activeIndex={ctxMenu?.activeIndex ?? 0}
          onHoverIndex={(idx) =>
            setCtxMenu((prev) => (prev ? { ...prev, activeIndex: idx } : null))
          }
          onClose={() => setCtxMenu(null)}
        />

        <StreamSegueOverlay
          open={Boolean(segue)}
          title={segue?.title ?? ''}
          hint={segue?.hint ?? ''}
          artUrl={segue?.artUrl}
          onClose={() => setSegue(null)}
        />

        <AnimatePresence>
          {toast && (
            <motion.div
              className="toast"
              initial={{ opacity: 0, transform: 'translate(-50%, 10px) scale(0.96)' }}
              animate={{
                opacity: 1,
                transform: 'translate(-50%, 0px) scale(1)',
                transition: { duration: 0.2, ease: EASE_OUT },
              }}
              exit={{
                opacity: 0,
                transform: 'translate(-50%, 6px) scale(0.97)',
                transition: { duration: 0.14, ease: EASE_OUT },
              }}
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
