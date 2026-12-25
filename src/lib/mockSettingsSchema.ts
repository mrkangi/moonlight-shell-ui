import type { SettingsSchema } from './settingsProtocol';

export const MOCK_SETTINGS_SCHEMA: SettingsSchema = {
  schemaVersion: 1,
  platform: 'mock',
  categories: [
    {
      id: 'basic',
      label: '基础',
      icon: 'monitor',
      groups: [
        {
          id: 'video',
          label: '视频',
          items: [
            {
              key: 'video.resolution',
              type: 'select',
              label: '分辨率',
              value: '1920x1080',
              presentation: 'auto',
              options: [
                { value: '1280x720', label: '720p' },
                { value: '1920x1080', label: '1080p' },
                { value: '2560x1440', label: '1440p' },
                { value: '3840x2160', label: '4K' },
              ],
            },
            {
              key: 'video.fps',
              type: 'select',
              label: '帧率',
              value: 120,
              presentation: 'segment',
              options: [
                { value: 60, label: '60' },
                { value: 90, label: '90' },
                { value: 120, label: '120' },
                { value: 144, label: '144' },
              ],
            },
            {
              key: 'video.bitrateKbps',
              type: 'slider',
              label: '视频码率',
              value: 45000,
              min: 5000,
              max: 150000,
              step: 5000,
              scale: 0.001,
              unit: 'Mbps',
            },
            {
              key: 'video.unlockBitrate',
              type: 'toggle',
              label: '解锁码率上限',
              desc: '允许码率最高提升至 500 Mbps（需千兆有线或 Wi-Fi 6E/7）',
              value: false,
            },
            {
              key: 'video.autoAdjustBitrate',
              type: 'toggle',
              label: '自动调节码率',
              value: true,
            },
            {
              key: 'video.codec',
              type: 'select',
              label: '视频编码',
              value: 'HEVC',
              presentation: 'segment',
              options: [
                { value: 'auto', label: '自动' },
                { value: 'H.264', label: 'H.264' },
                { value: 'HEVC', label: 'HEVC' },
                { value: 'AV1', label: 'AV1' },
              ],
            },
          ],
        },
        {
          id: 'display',
          label: '显示',
          items: [
            { key: 'video.hdr', type: 'toggle', label: 'HDR 串流', value: true },
            { key: 'video.yuv444', type: 'toggle', label: 'YUV 4:4:4', value: false },
            {
              key: 'video.displayMode',
              type: 'select',
              label: '串流画面模式',
              value: 'fullscreen',
              presentation: 'segment',
              options: [
                { value: 'windowed', label: '窗口' },
                { value: 'fullscreen', label: '全屏' },
                { value: 'borderless', label: '无边框' },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'audio',
      label: '音频',
      icon: 'volume',
      groups: [
        {
          id: 'output',
          label: '输出',
          items: [
            {
              key: 'audio.config',
              type: 'select',
              label: '声道配置',
              value: 'stereo',
              presentation: 'segment',
              options: [
                { value: 'stereo', label: '立体声' },
                { value: '5.1-surround', label: '5.1' },
                { value: '7.1-surround', label: '7.1' },
              ],
            },
            { key: 'audio.onHost', type: 'toggle', label: '在主机同时播放音频', value: false },
            { key: 'audio.muteOnFocusLoss', type: 'toggle', label: '失去焦点时静音', value: false },
          ],
        },
      ],
    },
    {
      id: 'host',
      label: '主机',
      icon: 'server',
      groups: [
        {
          id: 'behavior',
          label: '主机行为',
          items: [
            {
              key: 'host.enableMdns',
              type: 'toggle',
              label: '自动发现局域网主机',
              value: true,
              scope: 'global',
              restartRequired: true,
            },
            { key: 'host.gameOptimizations', type: 'toggle', label: '游戏画面优化', value: true },
            { key: 'host.quitAppAfter', type: 'toggle', label: '断开后退出主机应用', value: false },
            { key: 'host.keepAwake', type: 'toggle', label: '串流时保持屏幕常亮', value: true },
          ],
        },
      ],
    },
    {
      id: 'interface',
      label: '界面',
      icon: 'sparkles',
      groups: [
        {
          id: 'window',
          label: '启动器',
          items: [
            {
              key: 'shell.displayMode',
              type: 'select',
              label: '启动器显示模式',
              value: 'fullscreen',
              scope: 'global',
              presentation: 'segment',
              options: [
                { value: 'fullscreen', label: '全屏' },
                { value: 'borderless', label: '无边框' },
                { value: 'windowed', label: '窗口' },
              ],
            },
            {
              key: 'app.language',
              type: 'select',
              label: '内核语言',
              value: 'zh-CN',
              scope: 'global',
              presentation: 'sheet',
              options: [
                { value: 'auto', label: '跟随系统' },
                { value: 'zh-CN', label: '简体中文' },
                { value: 'zh-TW', label: '繁體中文' },
                { value: 'en', label: 'English' },
                { value: 'ja', label: '日本語' },
                { value: 'ko', label: '한국어' },
              ],
            },
            { key: 'ui.showPerfOverlay', type: 'toggle', label: '串流时显示性能统计', value: false },
          ],
        },
      ],
    },
    {
      id: 'gamepad',
      label: '手柄',
      icon: 'gamepad',
      groups: [
        {
          id: 'ctrl',
          label: '控制器',
          items: [
            {
              key: 'status.gamepad',
              type: 'status',
              label: '当前手柄状态',
              tone: 'muted',
              valueText: '未检测到手柄（可用键盘操作）',
            },
            { key: 'gamepad.multiController', type: 'toggle', label: '多手柄支持', value: true },
            { key: 'gamepad.swapFaceButtons', type: 'toggle', label: '交换 A/B 与 X/Y（任天堂布局）', value: false },
            {
              key: 'gamepad.guideButtonCombo',
              type: 'select',
              label: '模拟 PS / Guide 键',
              desc: '无 PS 键时组合触发；长按不会误开鼠标模式',
              value: 'off',
              presentation: 'sheet',
              options: [
                { value: 'off', label: '关闭' },
                { value: 'select-start', label: 'Select + Start' },
                { value: 'select-l3', label: 'Select + L3' },
                { value: 'select-r3', label: 'Select + R3' },
                { value: 'lb-rb-select', label: 'LB + RB + Select' },
              ],
            },
            {
              key: 'gamepad.touchpadButtonCombo',
              type: 'select',
              label: '模拟 PS 触控板按键',
              value: 'off',
              presentation: 'segment',
              options: [
                { value: 'off', label: '关闭' },
                { value: 'select-r3', label: 'Sel+R3' },
                { value: 'select-l3', label: 'Sel+L3' },
                { value: 'select-down', label: 'Sel+下' },
              ],
            },
          ],
        },
      ],
    },
    {
      id: 'advanced',
      label: '高级',
      icon: 'sliders',
      groups: [
        {
          id: 'decode',
          label: '解码与内核',
          items: [
            {
              key: 'video.decoder',
              type: 'select',
              label: '视频解码器',
              value: 'auto',
              presentation: 'segment',
              options: [
                { value: 'auto', label: '自动' },
                { value: 'hardware', label: '硬解' },
                { value: 'software', label: '软解' },
              ],
            },
            { key: 'video.vsync', type: 'toggle', label: '垂直同步 (V-Sync)', value: true },
            { key: 'video.framePacing', type: 'toggle', label: '帧率平滑', value: false },
            {
              key: 'network.packetSize',
              type: 'slider',
              label: '数据包大小',
              value: 1392,
              min: 1024,
              max: 1392,
              step: 32,
              unit: 'B',
            },
          ],
        },
        {
          id: 'maintenance',
          label: '维护',
          items: [
            {
              key: 'action.resetDefaults',
              type: 'action',
              label: '恢复全部默认设置',
              buttonLabel: '恢复默认',
              actionId: 'resetDefaults',
              danger: true,
              confirm: {
                title: '恢复全部默认设置？',
                message: '将重置所有串流偏好设置，不影响已配对主机。',
                confirmLabel: '恢复默认',
                danger: true,
              },
            },
          ],
        },
      ],
    },
  ],
};
