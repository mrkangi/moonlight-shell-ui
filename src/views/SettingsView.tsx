import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronRight,
  Gamepad2,
  Info,
  Keyboard,
  Layers,
  Monitor,
  Search,
  Server,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { MonoSlider, MonoSwitch, SegBar } from '../components/Controls';
import { EASE_OUT, SPRING_FOCUS } from '../lib/motion';
import {
  formatSliderValue,
  isSettingEnabled,
  shouldUseSegment,
  type SelectSettingItem,
  type SettingCategory,
  type SettingIconId,
  type SettingItem,
  type SettingPrimitive,
  type SettingsSchema,
} from '../lib/settingsProtocol';

const ICON_MAP: Record<SettingIconId, typeof Monitor> = {
  monitor: Monitor,
  volume: Volume2,
  server: Server,
  sparkles: Sparkles,
  keyboard: Keyboard,
  gamepad: Gamepad2,
  sliders: SlidersHorizontal,
  info: Info,
  shield: Shield,
  layers: Layers,
};

export interface FlatSettingEntry {
  item: SettingItem;
  groupLabel: string;
  catLabel: string;
  catId: string;
  enabled: boolean;
}

export function getVisibleSettingEntries(
  schema: SettingsSchema,
  activeCatId: string,
  searchQuery: string,
  values: Record<string, SettingPrimitive>
): FlatSettingEntry[] {
  const q = searchQuery.trim().toLowerCase();
  const entries: FlatSettingEntry[] = [];

  if (q.length > 0) {
    for (const cat of schema.categories) {
      for (const grp of cat.groups) {
        for (const item of grp.items) {
          const hay = `${item.label} ${item.desc ?? ''} ${item.key} ${grp.label} ${cat.label}`.toLowerCase();
          if (hay.includes(q)) {
            entries.push({
              item,
              groupLabel: grp.label,
              catLabel: cat.label,
              catId: cat.id,
              enabled: isSettingEnabled(item, values),
            });
          }
        }
      }
    }
    return entries;
  }

  const cat: SettingCategory | undefined =
    schema.categories.find((c) => c.id === activeCatId) ?? schema.categories[0];
  if (!cat) return [];
  for (const grp of cat.groups) {
    for (const item of grp.items) {
      entries.push({
        item,
        groupLabel: grp.label,
        catLabel: cat.label,
        catId: cat.id,
        enabled: isSettingEnabled(item, values),
      });
    }
  }
  return entries;
}

export function SettingsView({
  schema,
  activeCat,
  focusZone,
  focusedRowIdx,
  entries,
  searchQuery,
  hostContext = null,
  overriddenCount = 0,
  onSearchChange,
  onFocusSearch,
  onSelectCat,
  onFocusRow,
  onSetValue,
  onResetSetting,
  onClearHostSettings,
  onOpenPicker,
  onTriggerAction,
}: {
  schema: SettingsSchema;
  activeCat: string;
  focusZone: 'cats' | 'search' | 'rows';
  focusedRowIdx: number;
  entries: FlatSettingEntry[];
  searchQuery: string;
  hostContext?: { id: string; name: string } | null;
  overriddenCount?: number;
  onSearchChange: (q: string) => void;
  onFocusSearch: () => void;
  onSelectCat: (catId: string) => void;
  onFocusRow: (idx: number) => void;
  onSetValue: (key: string, value: SettingPrimitive) => void;
  onResetSetting?: (key: string) => void;
  onClearHostSettings?: () => void;
  onOpenPicker: (item: SelectSettingItem) => void;
  onTriggerAction: (item: SettingItem) => void;
}) {
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const catRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const isSearching = searchQuery.trim().length > 0;

  useEffect(() => {
    catRefs.current[activeCat]?.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth',
    });
  }, [activeCat]);

  useEffect(() => {
    if (focusZone === 'rows') {
      rowRefs.current[focusedRowIdx]?.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [focusZone, focusedRowIdx, activeCat, searchQuery]);

  // Group entries preserving order (when searching, group by category label)
  const groups: { name: string; items: { entry: FlatSettingEntry; index: number }[] }[] = [];
  entries.forEach((entry, index) => {
    const gName = isSearching ? `${entry.catLabel} · ${entry.groupLabel}` : entry.groupLabel;
    let g = groups.find((x) => x.name === gName);
    if (!g) {
      g = { name: gName, items: [] };
      groups.push(g);
    }
    g.items.push({ entry, index });
  });

  const activeCategory =
    schema.categories.find((c) => c.id === activeCat) ?? schema.categories[0];

  return (
    <div className="set-layout">
      <aside className="set-cats" aria-label="设置分类">
        {schema.categories.map((cat) => {
          const Icon = ICON_MAP[cat.icon] ?? SlidersHorizontal;
          const active = !isSearching && cat.id === activeCategory?.id;
          return (
            <button
              key={cat.id}
              ref={(el) => {
                catRefs.current[cat.id] = el;
              }}
              type="button"
              className={`cat ${active ? 'active' : ''}`}
              onClick={() => {
                if (isSearching) onSearchChange('');
                onSelectCat(cat.id);
              }}
            >
              {active && focusZone === 'cats' && (
                <motion.div
                  layoutId="settings-cat-ring"
                  className="shared-ring cat-ring"
                  transition={SPRING_FOCUS}
                />
              )}
              <Icon size={17} strokeWidth={1.9} />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </aside>

      <div className="set-body-wrap">
        <div className="set-search-row">
          <div
            className={`set-search ${focusZone === 'search' ? 'focused' : ''}`}
            onClick={() => {
              onFocusSearch();
              document.getElementById('setting-search-input')?.focus();
            }}
          >
            <Search size={15} strokeWidth={2} className="set-search-icon" />
            <input
              id="setting-search-input"
              type="text"
              className="set-search-input"
              placeholder="搜索全部设置项…"
              value={searchQuery}
              onFocus={onFocusSearch}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="set-search-clear"
                aria-label="清空搜索"
                onClick={(e) => {
                  e.stopPropagation();
                  onSearchChange('');
                }}
              >
                <X size={14} strokeWidth={2.2} />
              </button>
            )}
          </div>
          {isSearching && (
            <span className="set-search-count">找到 {entries.length} 项</span>
          )}
          {!isSearching && hostContext && (
            <div className="set-host-meta">
              <span className="set-search-count">
                {overriddenCount > 0 ? `已自定义 ${overriddenCount} 项` : '全部跟随全局'}
              </span>
              {overriddenCount > 0 && onClearHostSettings && (
                <button
                  type="button"
                  className="btn-reset-host"
                  onClick={onClearHostSettings}
                >
                  全部恢复全局
                </button>
              )}
            </div>
          )}
        </div>

        <AnimatePresence mode="popLayout" initial={false}>
          <motion.main
            key={isSearching ? `search:${searchQuery}` : activeCategory?.id ?? 'empty'}
            className="set-body"
            initial={{ opacity: 0, transform: 'translateY(6px)' }}
            animate={{
              opacity: 1,
              transform: 'translateY(0px)',
              transition: { duration: 0.14, ease: EASE_OUT },
            }}
            exit={{
              opacity: 0,
              transform: 'translateY(-4px)',
              transition: { duration: 0.09, ease: EASE_OUT },
            }}
          >
            {!isSearching && activeCategory && (
              <h2 className="set-h">{activeCategory.label}</h2>
            )}

            {entries.length === 0 && (
              <div className="set-empty">
                {isSearching ? `未找到匹配「${searchQuery}」的设置项` : '此分类暂无可配置项'}
              </div>
            )}

            {groups.map((grp) => (
              <div key={grp.name}>
                <div className="grp-label">{grp.name}</div>
                <div className="grp">
                  {grp.items.map(({ entry, index }) => {
                    const { item, enabled } = entry;
                    const isFocused = focusZone === 'rows' && focusedRowIdx === index;

                    return (
                      <div
                        key={item.key}
                        id={`setting-row-${item.key}`}
                        ref={(el) => {
                          rowRefs.current[index] = el;
                        }}
                        className={`srow ${isFocused ? 'focused' : ''} ${!enabled ? 'disabled' : ''}`}
                        onClick={() => {
                          onFocusRow(index);
                          if (!enabled) return;
                          if (item.type === 'toggle') onSetValue(item.key, !item.value);
                          else if (item.type === 'select' && !shouldUseSegment(item)) onOpenPicker(item);
                          else if (item.type === 'action') onTriggerAction(item);
                          else if (item.type === 'text') {
                            document.getElementById(`setting-input-${item.key}`)?.focus();
                          }
                        }}
                      >
                        <div className="srow-meta">
                          <div className="srow-title-line">
                            <span>{item.label}</span>
                            {hostContext && item.overridden && (
                              <button
                                type="button"
                                className="override-badge"
                                title="点击恢复全局默认"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onResetSetting?.(item.key);
                                }}
                              >
                                自定义
                              </button>
                            )}
                            {item.restartRequired && (
                              <span className="restart-badge">重启生效</span>
                            )}
                          </div>
                          {item.desc && <span className="srow-desc">{item.desc}</span>}
                        </div>

                        <div className="srow-r">
                          {item.type === 'toggle' && (
                            <MonoSwitch
                              label={item.label}
                              checked={Boolean(item.value)}
                              onChange={(next) => {
                                if (enabled) onSetValue(item.key, next);
                              }}
                            />
                          )}

                          {item.type === 'select' && shouldUseSegment(item) && (
                            <SegBar
                              groupId={item.key}
                              value={String(item.value)}
                              options={item.options.map((o) => ({
                                value: String(o.value),
                                label: o.label,
                              }))}
                              onChange={(strVal) => {
                                if (!enabled) return;
                                const hit = item.options.find((o) => String(o.value) === strVal);
                                onSetValue(item.key, hit ? hit.value : strVal);
                              }}
                            />
                          )}

                          {item.type === 'select' && !shouldUseSegment(item) && (
                            <button
                              type="button"
                              className="picker-trigger"
                              onClick={(e) => {
                                e.stopPropagation();
                                onFocusRow(index);
                                if (enabled) onOpenPicker(item);
                              }}
                            >
                              <span className="picker-trigger-label">
                                {item.options.find((o) => o.value === item.value)?.label ??
                                  String(item.value)}
                              </span>
                              <ChevronRight size={15} strokeWidth={2.2} />
                            </button>
                          )}

                          {item.type === 'slider' && (
                            <MonoSlider
                              label={item.label}
                              value={Number(item.value)}
                              min={item.min}
                              max={item.max}
                              step={item.step}
                              format={(v) => formatSliderValue(item, v)}
                              onChange={(v) => {
                                if (enabled) onSetValue(item.key, v);
                              }}
                            />
                          )}

                          {item.type === 'status' && (
                            <>
                              <span
                                className={`dot ${
                                  item.tone === 'ok'
                                    ? 'green'
                                    : item.tone === 'warn'
                                      ? 'amber'
                                      : 'muted'
                                }`}
                              />
                              <span>{item.valueText}</span>
                            </>
                          )}

                          {item.type === 'text' && (
                            <input
                              id={`setting-input-${item.key}`}
                              className="path-input"
                              inputMode={item.inputMode === 'number' ? 'numeric' : 'text'}
                              placeholder={item.placeholder ?? ''}
                              value={String(item.value ?? '')}
                              disabled={!enabled}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                if (enabled) onSetValue(item.key, e.target.value);
                              }}
                            />
                          )}

                          {item.type === 'action' && (
                            <button
                              type="button"
                              className={`btn sm ${item.danger ? 'danger-text' : ''}`}
                              disabled={!enabled}
                              onClick={(e) => {
                                e.stopPropagation();
                                onFocusRow(index);
                                if (enabled) onTriggerAction(item);
                              }}
                            >
                              {item.buttonLabel}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </motion.main>
        </AnimatePresence>
      </div>
    </div>
  );
}
