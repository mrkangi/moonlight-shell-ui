import { AnimatePresence, motion } from 'motion/react';
import { Delete, Search, X } from 'lucide-react';
import { EASE_OUT } from '../lib/motion';

export const OSK_CHIPS = [
  '码率',
  '分辨率',
  '帧率',
  'HDR',
  '编码',
  '音频',
  '手柄',
  '触控',
  '延迟',
  '性能',
  '鼠标',
  '虚拟屏',
];

export const OSK_ROWS: string[][] = [
  OSK_CHIPS,
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', '-'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', '.', '_', 'BKSP'],
  ['CLEAR', 'SPACE', 'DONE'],
];

export interface OskCursor {
  row: number;
  col: number;
}

export function VirtualKeyboardModal({
  open,
  value,
  matchCount,
  cursor,
  glyphs,
  onCursorChange,
  onPressKey,
  onClose,
}: {
  open: boolean;
  value: string;
  matchCount: number;
  cursor: OskCursor;
  glyphs: { a: string; b: string; x: string; y: string };
  onCursorChange: (c: OskCursor) => void;
  onPressKey: (key: string) => void;
  onClose: () => void;
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          className="osk-scrim"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.16, ease: EASE_OUT } }}
          exit={{ opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } }}
          onClick={onClose}
        >
          <motion.div
            className="osk-panel"
            initial={{ opacity: 0, transform: 'translateY(18px) scale(0.985)' }}
            animate={{
              opacity: 1,
              transform: 'translateY(0px) scale(1)',
              transition: { duration: 0.2, ease: EASE_OUT },
            }}
            exit={{
              opacity: 0,
              transform: 'translateY(12px) scale(0.99)',
              transition: { duration: 0.14, ease: EASE_OUT },
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="osk-head">
              <div className="osk-preview">
                <Search size={15} strokeWidth={2} className="set-search-icon" />
                <span className={`osk-text ${value ? '' : 'empty'}`}>
                  {value || '输入英文 / 拼音（如 malv、fbl、hdr）或点选上方热词'}
                </span>
                <span className="osk-caret" aria-hidden="true" />
              </div>
              <span className="set-search-count">匹配 {matchCount} 项</span>
              <button
                type="button"
                className="osk-close"
                aria-label="关闭虚拟键盘"
                onClick={onClose}
              >
                <X size={16} strokeWidth={2.2} />
              </button>
            </div>

            <div className="osk-grid" role="group" aria-label="内置搜索键盘">
              {OSK_ROWS.map((row, ri) => (
                <div
                  key={ri}
                  className={`osk-row ${ri === 0 ? 'chips' : ''} ${ri === OSK_ROWS.length - 1 ? 'actions' : ''}`}
                >
                  {row.map((key, ci) => {
                    const focused = cursor.row === ri && cursor.col === ci;
                    const isChip = ri === 0;
                    const label =
                      key === 'BKSP' ? (
                        <Delete size={16} strokeWidth={2.1} />
                      ) : key === 'CLEAR' ? (
                        '清空'
                      ) : key === 'SPACE' ? (
                        '空格'
                      ) : key === 'DONE' ? (
                        '完成搜索'
                      ) : (
                        key
                      );
                    const cls = [
                      'osk-key',
                      isChip ? 'chip' : '',
                      key === 'DONE' ? 'done' : '',
                      key === 'SPACE' ? 'wide' : '',
                      key === 'BKSP' || key === 'CLEAR' ? 'util' : '',
                      focused ? 'focused' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');
                    return (
                      <button
                        key={key}
                        type="button"
                        className={cls}
                        onMouseEnter={() => onCursorChange({ row: ri, col: ci })}
                        onClick={() => onPressKey(key)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="osk-hints">
              <span className="h"><span className="k">{glyphs.a}</span>输入</span>
              <span className="h"><span className="k">{glyphs.x}</span>退格</span>
              <span className="h"><span className="k">{glyphs.y}</span>完成</span>
              <span className="h"><span className="k">{glyphs.b}</span>关闭</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
