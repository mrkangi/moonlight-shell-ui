import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';
import { SegBar } from './Controls';
import { EASE_OUT } from '../lib/motion';
import type { HostRecord, PsWakeEntry } from '../lib/types';

export function ModalSheet({
  open,
  onClose,
  centered = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  centered?: boolean;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          className="scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.22, ease: EASE_OUT } }}
          exit={{ opacity: 0, transition: { duration: 0.15, ease: EASE_OUT } }}
          onClick={onClose}
        >
          <motion.div
            className={`sheet-card ${centered ? 'center' : ''}`}
            initial={{ opacity: 0, transform: 'scale(0.95)' }}
            animate={{
              opacity: 1,
              transform: 'scale(1)',
              transition: { duration: 0.24, ease: EASE_OUT },
            }}
            exit={{
              opacity: 0,
              transform: 'scale(0.97)',
              transition: { duration: 0.16, ease: EASE_OUT },
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function AddPcModal({
  open,
  focusIndex = 0,
  onClose,
  onSubmit,
}: {
  open: boolean;
  focusIndex?: number;
  onClose: () => void;
  onSubmit: (address: string, name?: string) => Promise<string | null>;
}) {
  const [address, setAddress] = useState('');
  const [alias, setAlias] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setAddress('');
      setAlias('');
      setError(null);
      setBusy(false);
      const t = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = address.trim();
    if (!cleaned) {
      setError('请输入主机 IP 地址或局域网域名');
      return;
    }
    if (!/^[a-zA-Z0-9.:-]+$/.test(cleaned)) {
      setError('地址格式不正确，例如 192.168.1.42');
      return;
    }
    setBusy(true);
    setError(null);
    const err = await onSubmit(cleaned, alias.trim() || undefined);
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    onClose();
  };

  return (
    <ModalSheet open={open} onClose={onClose}>
      <span className="sheet-kicker">手动添加</span>
      <h3 className="sheet-title">添加串流主机</h3>
      <p className="sheet-sub">
        输入安装了 Sunshine、Apollo 或 GameStream 的电脑 IP 地址。
      </p>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label className="field-label" htmlFor="add-host-ip">
          主机 IP 或域名
        </label>
        <input
          ref={inputRef}
          id="add-host-ip"
          className={`text-input ${focusIndex === 0 ? 'focused' : ''}`}
          placeholder="例如 192.168.1.42"
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            if (error) setError(null);
          }}
        />
        <label className="field-label" htmlFor="add-host-name">
          备注名称（可选）
        </label>
        <input
          id="add-host-name"
          className={`text-input ${focusIndex === 1 ? 'focused' : ''}`}
          placeholder="留空则自动使用地址作为名称"
          value={alias}
          onChange={(e) => setAlias(e.target.value)}
        />
        {error && <p className="field-error">{error}</p>}
        <div className="sheet-actions">
          <button
            id="add-host-cancel"
            type="button"
            className={`btn sm ${focusIndex === 2 ? 'focused' : ''}`}
            onClick={onClose}
            disabled={busy}
          >
            取消
          </button>
          <button
            id="add-host-submit"
            type="submit"
            className={`btn sm solid ${focusIndex === 3 ? 'focused' : ''}`}
            disabled={busy}
          >
            {busy ? '正在检测…' : '添加主机'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}

export function PinPairModal({
  open,
  hostName,
  pin,
  error,
  onCancel,
}: {
  open: boolean;
  hostName: string;
  pin: string;
  error: string | null;
  onCancel: () => void;
}) {
  return (
    <ModalSheet open={open} onClose={onCancel} centered>
      <span className="sheet-kicker">配对主机 · {hostName}</span>
      <h3 className="sheet-title">在主机上输入配对码</h3>
      <p className="sheet-sub">
        打开主机的 Sunshine Web 界面，输入以下 4 位配对码完成配对。
      </p>
      <div className="pin-digits">
        {pin.padEnd(4, '0').slice(0, 4).split('').map((ch, idx) => (
          <motion.div
            key={`${pin}-${idx}`}
            className="digit"
            initial={{ opacity: 0, transform: 'translateY(8px) scale(0.94)' }}
            animate={{
              opacity: 1,
              transform: 'translateY(0px) scale(1)',
              transition: { duration: 0.24, delay: idx * 0.04, ease: EASE_OUT },
            }}
          >
            {ch}
          </motion.div>
        ))}
      </div>
      {error ? (
        <p className="field-error" style={{ marginBottom: 8 }}>{error}</p>
      ) : (
        <div className="pin-wait">
          <span className="spinner" />
          等待主机确认…
        </div>
      )}
      <div className="sheet-actions center">
        <button type="button" className="btn focused" style={{ minWidth: 164 }} onClick={onCancel}>
          {error ? '关闭' : '取消'}
        </button>
      </div>
    </ModalSheet>
  );
}

export function RenamePcModal({
  open,
  initialName,
  focusIndex = 0,
  onClose,
  onSave,
}: {
  open: boolean;
  initialName: string;
  focusIndex?: number;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState(initialName);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(initialName);
      const t = setTimeout(() => inputRef.current?.select(), 60);
      return () => clearTimeout(t);
    }
  }, [open, initialName]);

  return (
    <ModalSheet open={open} onClose={onClose}>
      <span className="sheet-kicker">重命名</span>
      <h3 className="sheet-title">修改主机名称</h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const cleaned = name.trim();
          if (cleaned) {
            onSave(cleaned);
            onClose();
          }
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <input
          ref={inputRef}
          id="rename-host-input"
          className={`text-input ${focusIndex === 0 ? 'focused' : ''}`}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="sheet-actions">
          <button
            id="rename-host-cancel"
            type="button"
            className={`btn sm ${focusIndex === 1 ? 'focused' : ''}`}
            onClick={onClose}
          >
            取消
          </button>
          <button
            id="rename-host-save"
            type="submit"
            className={`btn sm solid ${focusIndex === 2 ? 'focused' : ''}`}
          >
            保存
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}

export function InfoModal({
  open,
  kicker,
  title,
  lines,
  onClose,
}: {
  open: boolean;
  kicker: string;
  title: string;
  lines: string[];
  onClose: () => void;
}) {
  return (
    <ModalSheet open={open} onClose={onClose}>
      <span className="sheet-kicker">{kicker}</span>
      <h3 className="sheet-title">{title}</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
        {lines.map((line, i) => (
          <p key={i} className="sheet-sub">{line}</p>
        ))}
      </div>
      <div className="sheet-actions">
        <button type="button" className="btn sm solid focused" onClick={onClose}>好的</button>
      </div>
    </ModalSheet>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  danger = true,
  focusIndex = 0,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  focusIndex?: 0 | 1;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ModalSheet open={open} onClose={onCancel} centered>
      <h3 className="sheet-title">{title}</h3>
      <p className="sheet-sub" style={{ maxWidth: 380 }}>{message}</p>
      <div className="sheet-actions center">
        <button
          type="button"
          className={`btn sm ${focusIndex === 0 ? 'focused' : ''}`}
          onClick={onCancel}
        >
          取消
        </button>
        <button
          type="button"
          className={`btn sm ${danger ? 'danger' : 'solid'} ${focusIndex === 1 ? 'focused' : ''}`}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </ModalSheet>
  );
}

export function PsWakeModal({
  open,
  host,
  entry,
  onClose,
  onRegister,
  onImportKey,
  onProbe,
  onWake,
  onSleep,
  onRemove,
}: {
  open: boolean;
  host: HostRecord | null;
  entry: PsWakeEntry | null;
  onClose: () => void;
  onRegister: (hostIp: string, pin: string, accountId: string) => Promise<string | null>;
  onImportKey: (hostIp: string, registKeyHex: string, nickname: string) => Promise<string | null>;
  onProbe: (hostIp: string) => Promise<void>;
  onWake: (hostIp: string) => Promise<void>;
  onSleep: (hostIp: string) => void;
  onRemove: () => Promise<void>;
}) {
  const [mode, setMode] = useState<'pin' | 'key'>('pin');
  const [rebind, setRebind] = useState(false);
  const [psIp, setPsIp] = useState('');
  const [pin, setPin] = useState('');
  const [accountId, setAccountId] = useState('');
  const [keyHex, setKeyHex] = useState('');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && host) {
      setRebind(false);
      setPsIp(entry?.host || host.address || '');
      setPin('');
      setAccountId('');
      setKeyHex('');
      setNickname(entry?.nickname || host.name || '');
      setError(null);
      setBusy(false);
    }
  }, [open, host, entry]);

  if (!host) return null;

  const showBoundPanel = Boolean(entry && entry.registered && !rebind);
  const stateText =
    entry?.state === 'awake'
      ? '已开机 (200 Ok)'
      : entry?.state === 'standby'
        ? '待机可唤醒 (620 Standby)'
        : '状态未知（点击探测）';

  const handleBindSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err =
      mode === 'pin'
        ? await onRegister(psIp.trim(), pin.trim(), accountId.trim())
        : await onImportKey(psIp.trim(), keyHex.trim(), nickname.trim());
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    setRebind(false);
  };

  return (
    <ModalSheet open={open} onClose={onClose}>
      <span className="sheet-kicker">PS5 远程唤醒 · {host.name}</span>
      <h3 className="sheet-title">{showBoundPanel ? '已绑定 PS5 唤醒凭据' : '绑定 PS5 唤醒'}</h3>

      {showBoundPanel && entry ? (
        <div className="pswake-panel">
          <div className="pswake-kv">
            <div>
              <span className="pswake-k">当前状态</span>
              <span className="pswake-v">
                <span
                  className={`dot ${
                    entry.state === 'awake'
                      ? 'green'
                      : entry.state === 'standby'
                        ? 'blue'
                        : 'muted'
                  }`}
                />
                {stateText}
              </span>
            </div>
            <div>
              <span className="pswake-k">PS5 地址</span>
              <span className="pswake-v">{entry.host || host.address || '未指定'}</span>
            </div>
            {entry.nickname && (
              <div>
                <span className="pswake-k">主机昵称</span>
                <span className="pswake-v">{entry.nickname}</span>
              </div>
            )}
            {entry.mac && (
              <div>
                <span className="pswake-k">MAC</span>
                <span className="pswake-v">{entry.mac}</span>
              </div>
            )}
            <div>
              <span className="pswake-k">待机控制</span>
              <span className="pswake-v">
                {entry.canSleep ? '已就绪（复用 PIN 绑定）' : '需 PIN 重新绑定后可用'}
              </span>
            </div>
          </div>
          <div className="sheet-actions" style={{ flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn sm danger-text"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await onRemove();
                setBusy(false);
              }}
            >
              解绑
            </button>
            <button
              type="button"
              className="btn sm"
              disabled={busy}
              onClick={() => setRebind(true)}
            >
              重新绑定
            </button>
            <button
              type="button"
              className="btn sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await onProbe(entry.host || host.address);
                setBusy(false);
              }}
            >
              探测状态
            </button>
            {entry.state !== 'standby' && (
              <button
                type="button"
                className="btn sm"
                disabled={busy || !entry.canSleep}
                title={entry.canSleep ? '先结束当前串流再让 PS5 进入待机' : '仅 PIN 绑定支持进入待机'}
                onClick={() => {
                  onClose();
                  onSleep(entry.host || host.address);
                }}
              >
                进入待机
              </button>
            )}
            <button
              type="button"
              className="btn sm solid"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await onWake(entry.host || host.address);
                setBusy(false);
                onClose();
              }}
            >
              发送唤醒
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleBindSubmit} className="pswake-form">
          <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: 2 }}>
            <SegBar
              groupId="pswake-mode"
              value={mode}
              options={[
                { value: 'pin', label: 'PIN 注册' },
                { value: 'key', label: '导入 Key' },
              ]}
              onChange={(v) => {
                setMode(v === 'key' ? 'key' : 'pin');
                setError(null);
              }}
            />
          </div>
          <p className="sheet-sub">
            {mode === 'pin'
              ? '在 PS5 打开「设定 → 系统 → 远程游玩 → 连接设备」，保持 8 位 PIN 页面打开。'
              : '若已在 chiaki-ng / PXPlay 配对，可直接填入 rp_regist_key（最多 8 位十六进制）。'}
          </p>
          <label className="field-label" htmlFor="pswake-ip">
            PS5 局域网 IP
          </label>
          <input
            id="pswake-ip"
            className="text-input"
            placeholder="例如 192.168.1.50"
            value={psIp}
            onChange={(e) => setPsIp(e.target.value)}
          />
          {mode === 'pin' ? (
            <>
              <label className="field-label" htmlFor="pswake-pin">
                8 位配对 PIN
              </label>
              <input
                id="pswake-pin"
                className="text-input"
                inputMode="numeric"
                placeholder="例如 12345678"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
              />
              <label className="field-label" htmlFor="pswake-acc">
                PSN Account ID（Base64 或 64 位数字 ID）
              </label>
              <input
                id="pswake-acc"
                className="text-input"
                placeholder="支持直接粘贴 Base64 或纯数字用户 ID"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              />
            </>
          ) : (
            <>
              <label className="field-label" htmlFor="pswake-key">
                rp_regist_key（Hex）
              </label>
              <input
                id="pswake-key"
                className="text-input"
                placeholder="例如 1a2b3c4d"
                value={keyHex}
                onChange={(e) => setKeyHex(e.target.value)}
              />
              <label className="field-label" htmlFor="pswake-nick">
                备注名称（可选）
              </label>
              <input
                id="pswake-nick"
                className="text-input"
                placeholder="例如 PS5 客厅"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
              />
            </>
          )}
          {error && <p className="field-error">{error}</p>}
          <div className="sheet-actions">
            <button
              type="button"
              className="btn sm"
              disabled={busy}
              onClick={() => (rebind ? setRebind(false) : onClose())}
            >
              {rebind ? '返回' : '取消'}
            </button>
            <button type="submit" className="btn sm solid" disabled={busy}>
              {busy ? '正在绑定…' : mode === 'pin' ? '注册绑定' : '保存绑定'}
            </button>
          </div>
        </form>
      )}
    </ModalSheet>
  );
}

export function PickerModal({
  open,
  title,
  desc,
  options,
  value,
  activeIndex,
  onHoverIndex,
  onSelect,
  onClose,
}: {
  open: boolean;
  title: string;
  desc?: string;
  options: { value: string | number | boolean; label: string }[];
  value: string | number | boolean;
  activeIndex: number;
  onHoverIndex: (idx: number) => void;
  onSelect: (val: string | number | boolean) => void;
  onClose: () => void;
}) {
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (open) {
      itemRefs.current[activeIndex]?.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [open, activeIndex]);

  return (
    <ModalSheet open={open} onClose={onClose}>
      <h3 className="sheet-title">{title}</h3>
      {desc && <p className="sheet-sub">{desc}</p>}
      <div className="picker-list" role="listbox" aria-label={title}>
        {options.map((opt, idx) => {
          const selected = opt.value === value;
          const focused = idx === activeIndex;
          return (
            <button
              key={String(opt.value)}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              type="button"
              role="option"
              aria-selected={selected}
              className={`picker-opt ${focused ? 'foc' : ''} ${selected ? 'sel' : ''}`}
              onMouseEnter={() => onHoverIndex(idx)}
              onClick={() => onSelect(opt.value)}
            >
              <span>{opt.label}</span>
              {selected && <Check size={16} strokeWidth={2.5} />}
            </button>
          );
        })}
      </div>
    </ModalSheet>
  );
}

export interface ContextMenuItem {
  id: string;
  label: string;
  danger?: boolean;
  separatorBefore?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export function ContextMenuOverlay({
  open,
  anchor,
  sourceRect,
  sourceContent,
  items,
  activeIndex,
  onHoverIndex,
  onClose,
}: {
  open: boolean;
  anchor: { x: number; y: number };
  sourceRect?: { x: number; y: number; width: number; height: number } | null;
  sourceContent?: React.ReactNode;
  items: ContextMenuItem[];
  activeIndex: number;
  onHoverIndex: (idx: number) => void;
  onClose: () => void;
}) {
  const menuLeft = Math.min(anchor.x, Math.max(24, window.innerWidth - 292));
  const menuTop = Math.min(anchor.y, Math.max(24, window.innerHeight - (items.length * 48 + 44)));

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          className="ctx-layer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.16, ease: EASE_OUT } }}
          exit={{ opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } }}
          onClick={onClose}
        >
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'var(--scrim)',
              backdropFilter: 'blur(12px)',
            }}
          />
          {sourceRect && sourceContent && (
            <div
              style={{
                position: 'fixed',
                left: sourceRect.x,
                top: sourceRect.y,
                width: sourceRect.width,
                height: sourceRect.height,
                pointerEvents: 'none',
                zIndex: 56,
              }}
            >
              {sourceContent}
            </div>
          )}
          <motion.div
            className="ctx-menu"
            style={{ left: menuLeft, top: menuTop, zIndex: 57 }}
            initial={{ opacity: 0, transform: 'scale(0.95) translateX(-6px)' }}
            animate={{
              opacity: 1,
              transform: 'scale(1) translateX(0px)',
              transition: { duration: 0.18, ease: EASE_OUT },
            }}
            exit={{
              opacity: 0,
              transform: 'scale(0.96) translateX(-4px)',
              transition: { duration: 0.13, ease: EASE_OUT },
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {items.map((item, idx) => (
              <div key={item.id}>
                {item.separatorBefore && <div className="ctx-sep" />}
                <button
                  type="button"
                  disabled={item.disabled}
                  className={`ctx-item ${idx === activeIndex ? 'foc' : ''} ${item.danger ? 'danger' : ''}`}
                  style={{ width: '100%', opacity: item.disabled ? 0.4 : 1 }}
                  onMouseEnter={() => onHoverIndex(idx)}
                  onClick={() => {
                    onClose();
                    item.onSelect();
                  }}
                >
                  <span>{item.label}</span>
                </button>
              </div>
            ))}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function StreamSegueOverlay({
  open,
  title,
  hint,
  artUrl,
  onClose,
}: {
  open: boolean;
  title: string;
  hint: string;
  artUrl?: string;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="segue-card"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.24, ease: EASE_OUT } }}
          exit={{ opacity: 0, transition: { duration: 0.18, ease: EASE_OUT } }}
        >
          {artUrl && (
            <div
              className="art-backdrop"
              style={{ backgroundImage: `url("${artUrl}")`, opacity: 0.30 }}
            />
          )}
          <div className="art-scrim" />
          <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
            <div className="spinner lg" />
            <h2 className="segue-title">{title}</h2>
            <button type="button" className="btn sm" onClick={onClose} style={{ marginTop: 8 }}>
              返回
            </button>
          </div>
          <p className="segue-hint">{hint}</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
