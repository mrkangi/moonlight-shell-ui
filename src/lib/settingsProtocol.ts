import type { StreamPrefs } from './types';

export type SettingPrimitive = string | number | boolean;

export type SettingIconId =
  | 'monitor'
  | 'volume'
  | 'server'
  | 'sparkles'
  | 'keyboard'
  | 'gamepad'
  | 'sliders'
  | 'info'
  | 'shield'
  | 'layers';

export interface SettingDependsOn {
  key: string;
  equals?: SettingPrimitive;
  notEquals?: SettingPrimitive;
}

export interface SettingSelectOption {
  value: SettingPrimitive;
  label: string;
}

export interface SettingConfirmSpec {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
}

interface SettingBase {
  key: string;
  label: string;
  desc?: string;
  scope?: 'global' | 'host';
  overridden?: boolean;
  dependsOn?: SettingDependsOn;
  restartRequired?: boolean;
}

export interface ToggleSettingItem extends SettingBase {
  type: 'toggle';
  value: boolean;
  defaultValue?: boolean;
}

export interface SelectSettingItem extends SettingBase {
  type: 'select';
  value: SettingPrimitive;
  defaultValue?: SettingPrimitive;
  options: SettingSelectOption[];
  presentation?: 'auto' | 'segment' | 'sheet';
}

export interface SliderSettingItem extends SettingBase {
  type: 'slider';
  value: number;
  defaultValue?: number;
  min: number;
  max: number;
  step: number;
  scale?: number;
  unit?: string;
}

export interface TextSettingItem extends SettingBase {
  type: 'text';
  value: string;
  defaultValue?: string;
  placeholder?: string;
  inputMode?: 'text' | 'number' | 'ip';
}

export interface ActionSettingItem extends SettingBase {
  type: 'action';
  buttonLabel: string;
  actionId: string;
  danger?: boolean;
  confirm?: SettingConfirmSpec;
}

export interface StatusSettingItem extends SettingBase {
  type: 'status';
  valueText: string;
  tone: 'ok' | 'warn' | 'muted';
}

export type SettingItem =
  | ToggleSettingItem
  | SelectSettingItem
  | SliderSettingItem
  | TextSettingItem
  | ActionSettingItem
  | StatusSettingItem;

export interface SettingGroup {
  id: string;
  label: string;
  items: SettingItem[];
}

export interface SettingCategory {
  id: string;
  label: string;
  icon: SettingIconId;
  groups: SettingGroup[];
}

export interface SettingsSchema {
  schemaVersion: 1;
  platform: 'windows' | 'android' | 'mock';
  categories: SettingCategory[];
}

export interface SetSettingResult {
  ok: boolean;
  overridden?: boolean;
  restartRequired?: boolean;
  patch?: Record<string, SettingPrimitive>;
  schemaUpdates?: Record<string, Partial<SettingItem>>;
  toast?: string;
  error?: string;
}

export function flattenSchemaValues(schema: SettingsSchema | null): Record<string, SettingPrimitive> {
  const map: Record<string, SettingPrimitive> = {};
  if (!schema) return map;
  for (const cat of schema.categories) {
    for (const grp of cat.groups) {
      for (const item of grp.items) {
        if ('value' in item && item.value !== undefined) {
          map[item.key] = item.value;
        }
      }
    }
  }
  return map;
}

export function isSettingEnabled(
  item: SettingItem,
  values: Record<string, SettingPrimitive>
): boolean {
  if (!item.dependsOn) return true;
  const target = values[item.dependsOn.key];
  if (target === undefined) return true;
  if ('equals' in item.dependsOn && item.dependsOn.equals !== undefined) {
    return target === item.dependsOn.equals;
  }
  if ('notEquals' in item.dependsOn && item.dependsOn.notEquals !== undefined) {
    return target !== item.dependsOn.notEquals;
  }
  return Boolean(target);
}

export function shouldUseSegment(item: SelectSettingItem): boolean {
  if (item.presentation === 'segment') return true;
  if (item.presentation === 'sheet') return false;
  if (item.options.length > 4 || item.options.length === 0) return false;
  const maxLabelLen = item.options.reduce((m, o) => Math.max(m, o.label.length), 0);
  const totalLen = item.options.reduce((sum, o) => sum + o.label.length, 0);
  return maxLabelLen <= 10 && totalLen <= 26;
}

export function formatSliderValue(item: SliderSettingItem, raw: number): string {
  const scaled = item.scale ? raw * item.scale : raw;
  const rounded = Number.isInteger(scaled)
    ? String(scaled)
    : scaled.toFixed(1).replace(/\.0$/, '');
  return item.unit ? `${rounded} ${item.unit}` : rounded;
}

export function formatSettingValue(
  item: SettingItem,
  raw: SettingPrimitive | undefined
): string {
  if (raw === undefined) return '';
  if (item.type === 'toggle') return raw ? '开' : '关';
  if (item.type === 'select') {
    const hit = item.options.find((o) => String(o.value) === String(raw));
    return hit ? hit.label : String(raw);
  }
  if (item.type === 'slider') {
    const n = Number(raw);
    return Number.isNaN(n) ? String(raw) : formatSliderValue(item, n);
  }
  if (item.type === 'text') return String(raw) || '空';
  return String(raw);
}

export function countOverriddenByCategory(
  schema: SettingsSchema | null
): Record<string, number> {
  const map: Record<string, number> = {};
  if (!schema) return map;
  for (const cat of schema.categories) {
    let n = 0;
    for (const grp of cat.groups) {
      for (const item of grp.items) {
        if (item.overridden) n += 1;
      }
    }
    if (n > 0) map[cat.id] = n;
  }
  return map;
}

export function applySchemaPatch(
  schema: SettingsSchema,
  patch?: Record<string, SettingPrimitive>,
  schemaUpdates?: Record<string, Partial<SettingItem>>
): SettingsSchema {
  if (!patch && !schemaUpdates) return schema;
  return {
    ...schema,
    categories: schema.categories.map((cat) => ({
      ...cat,
      groups: cat.groups.map((grp) => ({
        ...grp,
        items: grp.items.map((item) => {
          let next: SettingItem = item;
          if (patch && item.key in patch && 'value' in item) {
            next = { ...next, value: patch[item.key] } as SettingItem;
          }
          if (schemaUpdates && item.key in schemaUpdates) {
            next = { ...next, ...schemaUpdates[item.key] } as SettingItem;
          }
          return next;
        }),
      })),
    })),
  };
}

export function countOverriddenSettings(schema: SettingsSchema | null): number {
  if (!schema) return 0;
  let count = 0;
  for (const cat of schema.categories) {
    for (const grp of cat.groups) {
      for (const item of grp.items) {
        if (item.overridden) count += 1;
      }
    }
  }
  return count;
}

export function setItemOverridden(
  schema: SettingsSchema,
  key: string,
  overridden: boolean,
  value?: SettingPrimitive
): SettingsSchema {
  return {
    ...schema,
    categories: schema.categories.map((cat) => ({
      ...cat,
      groups: cat.groups.map((grp) => ({
        ...grp,
        items: grp.items.map((item) => {
          if (item.key !== key) return item;
          const next: SettingItem = { ...item, overridden };
          if (value !== undefined && 'value' in next) {
            return { ...next, value } as SettingItem;
          }
          return next;
        }),
      })),
    })),
  };
}

export function filterSchemaForHost(schema: SettingsSchema): SettingsSchema {
  const categories = schema.categories
    .map((cat) => {
      const groups = cat.groups
        .map((grp) => ({
          ...grp,
          items: grp.items.filter(
            (item) =>
              item.scope !== 'global' &&
              item.type !== 'status' &&
              item.type !== 'action'
          ),
        }))
        .filter((grp) => grp.items.length > 0);
      return { ...cat, groups };
    })
    .filter((cat) => cat.groups.length > 0);
  return { ...schema, categories };
}

export function mergeUiSettings(
  base: SettingsSchema,
  prefs: StreamPrefs,
  gamepadName: string | null,
  isHostScope = false
): SettingsSchema {
  if (isHostScope) {
    return filterSchemaForHost(base);
  }
  const uiItems: SettingItem[] = [
    {
      key: 'ui.theme',
      type: 'select',
      label: '外观主题',
      value: prefs.theme,
      presentation: 'segment',
      options: [
        { value: 'dark', label: '深邃黑' },
        { value: 'light', label: '霜白' },
      ],
    },
    {
      key: 'ui.glyph',
      type: 'select',
      label: '按键提示图标',
      value: prefs.glyph,
      presentation: 'segment',
      options: [
        { value: 'xbox', label: 'Xbox' },
        { value: 'ps', label: 'PlayStation' },
      ],
    },
  ];

  const categories = base.categories.map((cat) => ({
    ...cat,
    groups: cat.groups.map((g) => ({
      ...g,
      items: g.items.map((item) => {
        if (item.key === 'status.gamepad') {
          return {
            ...item,
            type: 'status' as const,
            tone: gamepadName ? ('ok' as const) : ('muted' as const),
            valueText: gamepadName
              ? gamepadName.slice(0, 32)
              : base.platform === 'android'
                ? '由系统原生按键接管'
                : '未检测到手柄（可用键盘操作）',
          };
        }
        return item;
      }),
    })),
  }));

  const ifaceIdx = categories.findIndex(
    (c) => c.id === 'interface' || c.id === 'ui' || c.id === 'category_ui_settings'
  );
  if (ifaceIdx >= 0) {
    const existing = categories[ifaceIdx];
    const hasUiGroup = existing.groups.some((g) => g.id === 'shell-ui');
    if (!hasUiGroup) {
      categories[ifaceIdx] = {
        ...existing,
        groups: [{ id: 'shell-ui', label: '外观', items: uiItems }, ...existing.groups],
      };
    } else {
      categories[ifaceIdx] = {
        ...existing,
        groups: existing.groups.map((g) =>
          g.id === 'shell-ui' ? { ...g, items: uiItems } : g
        ),
      };
    }
  } else {
    categories.push({
      id: 'interface',
      label: '界面',
      icon: 'sparkles',
      groups: [{ id: 'shell-ui', label: '外观', items: uiItems }],
    });
  }

  return { ...base, categories };
}
