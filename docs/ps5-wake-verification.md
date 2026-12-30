# PS5 轻量探测、注册与唤醒验收手册

## 1. 关于「待机」数据包

**结论：PS5 的 UDP `9302` DDP 协议只有 `SRCH`（探测）和 `WAKEUP`（开机），没有直接发一个 UDP 包就能让 PS5 待机的指令。**

对照 `chiaki-ng` 源码（`lib/src/discovery.c`、`lib/src/ctrl.c`）：
- **DDP（UDP `9302`，无会话）**：仅支持 `SRCH`（回 `200 Ok` / `620 Server Standby`）与 `WAKEUP`（从待机唤醒）。
- **原生 Remote Play 待机（`CTRL_MESSAGE_TYPE_GOTO_BED`）**：必须先完成 `TCP 9295` Session 请求（`/sie/ps5/rp/sess/init`）→ `rpcrypt_init_auth` → 建立 `Ctrl` 控制通道后才能发送（不需要开音视频流，但比 DDP 多一套会话握手）。

**工程建议**：
- **首选**：既然在维护 `ProsperoSunshine`，远程待机直接由 `ProsperoSunshine` 侧暴露一个应用/控制动作最稳、最简单；
- **备选**：未来若确需脱离 `ProsperoSunshine` 实现原生待机，再补一小段 `init + ctrl + GOTO_BED`。

## 2. 真机验收步骤（连到 PS5 同一局域网后执行）

### Step 0：PS5 端前提设置
1. **设定 → 系统 → 远程游玩 → 启用远程游玩**：开启。
2. **设定 → 系统 → 省电 → 待机模式中可用的功能**：开启「与互联网保持连接」及「启用通过网络开启 PS5 电源」。
3. 记下 PS5 的 **局域网 IP**（可在「设定 → 网络 → 连接状态」查看）。

### Step 1：绑定 PS5 唤醒
在启动器主机列表选中 PS5 → 按 `Y` / `Menu` → **「绑定 PS5 唤醒」**，二选一：
- **PIN 注册**：在 PS5 打开「连接设备」显示 8 位 PIN（保持页面不关），填入 `PS5 IP`、`8 位 PIN`、`PSN Account ID`（Base64 8 字节或纯数字 64 位 ID）。
- **导入 Key**：若已在 `chiaki-ng` / PXPlay 配对过，直接粘贴 `rp_regist_key`（最多 8 位十六进制）。

### Step 2：连续 3 次待机→探测→唤醒→连通验收
1. 让 PS5 进入**待机模式**（等橙灯稳定闪烁结束）。
2. 主机列表自动或手动点击「探测 PS5 状态」，确认显示 **「PS5 待机 · 可唤醒」**。
3. 按 `A` / **「唤醒 PS5」**，确认 PS5 开机且探测变为 `awake`，随后可正常连通 `ProsperoSunshine`。

## 3. 常见排障

| 现象 / 错误码 | 原因 | 处理 |
|---|---|---|
| `search` 返回空 | 不在同一广播域、有 VPN/VLAN、或未开远程游玩/网络待机 | 使用 PS5 单播 IP；确认防火墙放行 UDP `9302` |
| `Timed out waiting for RES3` | PS5 不在「连接设备」8 位 PIN 页面，或 UDP `9295` 不通 | 保持 PIN 页面打开后重试 |
| `0x80108B15` | 8 位 PIN 输错或已过期（5 分钟有效） | 重新生成 PIN 后重试 |
| `0x80108B1A` | `Np-AccountId` 与 PS5 当前登录账号不匹配 | 检查 Base64 或 64 位数字 ID 是否属于当前账号 |
| `wakeup` 发包成功但未开机 | 未开「通过网络开启 PS5」或 `rp_regist_key` 不对 | 核对 PS5 省电设置与 Key |
