# 统一串流与本地应用启动器 — 最终定稿方案资料

> 本文汇总前序调研、架构演进、协议核实与 M0/M2 产出物，作为后续开发与真机验收的自包含总文档。

---

## 1. 方案演进与最终定位

最初考虑将 PS5 Remote Play（如 `libchiaki`）作为灾备或对等引擎直接内嵌进壳中，但结合实际仓库与维护成本权衡后，最终确定收口为更聚焦、更可落地的方案：

- **核心定位**：专注 **PS5 Sunshine（`ProsperoSunshine`）串流**的跨端 16:9 控制台壳，完整兼容原版 **Sunshine / Apollo**，并提供轻量的**本地应用启动器**。
- **一级导航**：**`本地应用` / `串流` / `设置`**（取代旧版 `主机 / 应用 / 设置`）。
- **唯一内置重型串流引擎**：`gamestream`（Windows `moonlight-ng` / Android `moonlight-android`）。
- **PS5 远程唤醒**：内置**轻量 PS5 Remote 控制协议**——仅实现 **UDP `9302` DDP 探测/唤醒 + TCP `9295` 注册获取 `rp_regist_key`**，**不内嵌 `libchiaki` 音视频栈**（零 CMake 混编、零 OpenSSL/Opus/Oboe 依赖、主仓库保持纯 **GPLv3**）。
- **专业 PS5 Remote Play 串流**：**不自研、不内嵌**，在界面提供可配置的**第三方 App 跳转**（PXPlay / Momiji / `chiaki-ng` / 官方 PS Remote Play）。
- **设备与通道绑定**：第一版采用**手动绑定**（不做自动 MAC 合并）。
- **为什么不强行内嵌 `libchiaki`**：
  1. 拼单项 PS5 Remote Play 能力不如全职打磨的 PXPlay；
  2. `moonlight-android/app` 使用 `ndkBuild`，与 `libchiaki`（CMake）混编成本高，且合并分发涉及 **AGPL-3.0** 义务；
  3. Android 沙盒隔离导致「内置唤醒 + 外调第三方 App」需认证两次，因此内置轻量唤醒负责解决 Sunshine 痛点，第三方 App 仅作进阶跳转入口。

---

## 2. PS5 开源串流生态调研摘要

### 2.1 PC 端（Windows / Linux / macOS）

| 项目 | 热度 / 协议 | 定位与特点 |
|---|---|---|
| **`chiaki-ng`**（原 `chiaki4deck`） | ~3.6k stars / AGPL-3.0 | **PC 端首选**，社区最活跃；支持 HDR、DualSense 触觉/扳机、CLI `wakeup`/`stream`；Windows 注册凭据存 `HKCU\SOFTWARE\Chiaki\Chiaki` |
| **原版 `Chiaki`**（`thestr4ng3r/chiaki`） | ~2.2k stars / GPL-3.0 | 已进入维护模式，不推荐新装 |
| **`Pylux`** | ~106 stars / AGPL-3.0 | 跨桌面/移动/TV，主打外网发现与 PS Plus 云串流 |
| **`PeaSyo4Desk`** | ~84 stars / AGPL-3.0 | Geocld 桌面端 |
| 特色分支 | 小众 | `chiaki-ng-kbm`（键鼠）、`chiaki-ngx`（OCR 翻译）、`Steadcast`（弱网超分插帧） |

### 2.2 Android 端真实格局

开源 Android 端呈分散状态，无千星级统一王者：

| 项目 | 热度 / 状态 | 特点与说明 |
|---|---|---|
| **`PXPlay`**（原 PSPlay） | 10万+ 下载 / ~4.7 分（~2.4 万评）/ **闭源付费**（~$6.99） | Android 口碑天花板；**无公开的自动唤醒直连 Intent / 凭据导出 API**（包名 `psplay.grill.com`） |
| **`PeaSyo`**（`Geocld/PeaSyo`） | ~413 stars（`PeaSyo-rs` ~75） | **v1.8.3 及以前 AGPL-3.0 开源；v2 / `PeaSyo-rs` 已闭源但免费** |
| **`Chiaki-Up`** | 10万+ 下载 / ~4.1 分（~450–500 评） | Play 商店免费 Chiaki 维护分支，装机量较大 |
| **`Pylux`** | ~106 stars / AGPL-3.0 | 少数过百星的跨平台开源项目（含 Android / Android TV） |
| **`Axixi2233/chiaki-android`** | ~82 stars / 开源 | 中文汉化、手机震动回退、性能 HUD、竖屏与防误触 |
| **`Momiji`**（`yazanj082/momiji`） | ~54 stars（20 forks）/ AGPL-3.0 | 功能最全的 Android 专属增强版（内置 Sony 浏览器登录、超分、去色带、USB DualSense 触觉、双屏掌机、DeX） |
| 小众专项分支 | 低星 | `DualPlay`（蓝牙自适应扳机/HDR10 Alpha）、`CouchJet`（Rust+插帧）、`chiaki-ng-android-extended`（GLES 去色带/100Mbps）、`akichi`（Fire TV/Android TV）、`chiaki-Thor`（键位映射） |

---

## 3. 整体架构与关键契约（v2）

### 3.1 仓库边界

- **`moonlight-shell-ui`**：共享 React 19 + TS + Vite 控制台外壳，作为 git submodule 被双端消费（`moonlight-ng/shell/ui` 与 `moonlight-android/ui`）。
- **`moonlight-ng`（Windows）**：`shell/src-tauri`（Rust）统一聚合 `local`、`gamestream`、`ps-wake` 与外部跳转；`app/cli/rpcserver.cpp`（C++/Qt）**保持纯粹，只负责 `gamestream`**。
- **`moonlight-android`（Android）**：`ShellActivity.java` 统一路由 `local`（`PackageManager`）、`gamestream`（现有 `Game.java`）、`PsWakeClient` 与外部 App 跳转。
- **不入侵重内核**：不动 `session.cpp`（~110 KB）与 `Game.java`（~192 KB）。

```mermaid
flowchart TD
    UI["moonlight-shell-ui: 本地应用 / 串流 / 设置"]
    UI --> Adapter["PlatformAdapterV2"]
    Adapter --> Router["宿主聚合层 (Tauri Rust / Android ShellActivity)"]
    Router --> Local["local Provider (本机应用)"]
    Router --> GS["gamestream Provider (Prospero / Sunshine / Apollo)"]
    Router --> Wake["WakeModule (WOL + 轻量 PS5 DDP/9295)"]
    Router --> Ext["ExternalLauncher (PXPlay / Momiji / chiaki-ng)"]
```

### 3.2 核心领域模型

- **`ProviderDescriptor` + `ProviderCapabilities`**：`local` 与 `gamestream` 通过能力位驱动 UI（`requiresPairing`、`pairFlow`、`hasAppLibrary`、`managesSessionLifecycle` 等）。
- **`SourceRecord`**：`kind: 'local' | 'remote'`，挂载 `wakeMethods: ('wol' | 'ps-ddp')[]`、`psWake?: PsWakeStatus` 与 `endpoints: EndpointRecord[]`。
- **`EndpointRecord`**：包含 `hostFlavor`（`'prospero' | 'sunshine' | 'apollo' | 'unknown'`）和宿主预格式化的 **`summaryChips: string[]`**（消灭前端硬编码设置 key）。
- **`LaunchEntry`**：可启动项（`app | game`），第一版保持与单个 `sourceId/endpointId` 对应。
- **`PairDescriptor`**：统一配对模型，同时覆盖：
  - `display-pin`（GameStream 4 位 PIN，主机端输入）；
  - `input-fields`（PS5 DDP 8 位 PIN + Base64 Account ID，复用 `SettingItemV2` 渲染）。

### 3.3 Settings 理想模型（四维坐标）

每一条设置由四元组定位：**`(owner, scope, targetId, key)`**

- **`owner`**：`'shell' | 'provider:<id>' | 'wake:<id>'`（靠 `owner` 隔离，不再往 `key` 里硬拼协议前缀）。
- **`scope`**：`'global' | 'source' | 'endpoint' | 'entry'`（串流参数覆写粒度落在 **`endpoint`**，支持逐级继承与 `reset`）。
- **`key`**：纯规范语义 key（如 `video.resolution`、`video.fps`、`video.bitrateKbps`、`video.hdr`），**禁止渗漏 Android 控件名**（`list_resolution`、`seekbar_bitrate_kbps` 等）。Android 端内部由 `LegacyPrefsCodec` 翻译兼容 `SharedPreferences`。
- **透明继承元数据**：Schema 每项返回 `effectiveScope`、`defaultValue`、`value`、`overridden`，并附带 `summaryChips`。

---

## 4. PS5 轻量唤醒协议核实结论

基于 `chiaki-ng` 源码（`discovery.c`、`regist.c`、`rpcrypt.c`、`cli/src/wakeup.c`）与官方 `test/rpcrypt.c` 测试向量逐字节核实：

| 环节 | 端口 / 协议 | 关键细节（踩坑必看） |
|---|---|---|
| **在线/待机探测 (`SRCH`)** | UDP `9302` / 版本 `00030010` | `"SRCH * HTTP/1.1\ndevice-discovery-protocol-version:00030010\n\0"`（**末尾含 `\0`**）；回 `200 Ok` = `awake`，回 `620 Server Standby` = `standby` |
| **开机唤醒 (`WAKEUP`)** | UDP `9302` / 版本 `00030010` | `"WAKEUP * HTTP/1.1\nclient-type:vr\nauth-type:R\nmodel:w\napp-type:r\nuser-credential:<uint64十进制>\ndevice-discovery-protocol-version:00030010\n\0"`（**末尾含 `\0`**） |
| **注册拿凭据** | UDP `9295` → TCP `9295` | ① UDP 发 `"SRC3\0"` 收 `"RES3"`，等 `100ms`；② TCP `POST /sie/ps5/rp/sess/rgst`（`RP-Version: 1.0`），内层用 `HMAC-SHA256` 派生 IV + `AES-128-CFB128` 加密；③ 解密响应中的 `PS5-RegistKey` 经 `hex` 解出为 **ASCII 十六进制文本**（≤ 8 字符），再按 base 16 转为 `uint64` 十进制用作 `user-credential`；同时顺带拿到 `PS5-Mac`、`PS5-Nickname`、`RP-Key` |
| **关于「待机」数据包** | 无无会话 DDP 指令 | **DDP 只有开机与探测，没有待机包。** 原生待机 `CTRL_MESSAGE_TYPE_GOTO_BED` 需先建立 TCP `9295` Session (`init`) + `Ctrl` 通道后发送；工程上**优先由 `ProsperoSunshine` 侧暴露待机控制入口** |

**平台特别注意**：
- **Windows**：若用户已装 `chiaki-ng`，可提供从 `HKEY_CURRENT_USER\SOFTWARE\Chiaki\Chiaki` 读取 `rp_regist_key` 的便捷导入功能。
- **Android**：`minSdk 21` **不可使用 `java.util.Base64` 或 `Long.toUnsignedString`**（已用纯 Java 实现替代）；Android 11+ 检测第三方 App 必须在 `AndroidManifest.xml` 中配置 `<queries>`；部分 ROM 限制 `255.255.255.255` 广播，唤醒优先单播直发 PS5 IP。

---

## 5. 分阶段落地路线（M0 → M5）

| 阶段 | 内容 | 关键验收标准 |
|---|---|---|
| **M0（契约与协议）** | 冻结 `settings-schema.v2.json`、`types.v2.ts`、`platform.v2.ts` 及真机 PoC 脚本 | 离线测试向量全过 + 真机探测/注册/唤醒通过 |
| **M1（UI 升级）** | `moonlight-shell-ui` 切至 `本地应用 / 串流 / 设置`，接 `wrapV1Adapter` 垫片 + 双模 `PairModal` + mock | `npm run build` 通过；兼容现有双端老宿主 |
| **M2（PS5 轻量唤醒）** | Windows `ps_wake.rs`（纯 Rust crate）+ Android `PsWakeClient.java`/`PsWakeStore.java` 接入 `wakeSource` 与待机状态 | 真机连续 3 次待机→探测→唤醒→连通 `ProsperoSunshine` |
| **M3（第三方跳转）** | Win 探测 `chiaki-ng`；Android 配置 `<queries>` 并探测 PXPlay / Momiji / Chiaki-Up / 官方 App | 正确识别安装态，一键拉起或打开下载引导 |
| **M4（本地应用）** | Win 扫目录/快捷方式/Steam ACF；Android 扫 `PackageManager` / Leanback Banner 并缓存图标 | 列表流畅、启动正常、Win 退出可 `restore_shell_window` |
| **M5（协议收口）** | `rpcserver.cpp` 补 `hostFlavor`/`summaryChips`；Android 加 `LegacyPrefsCodec`；UI 删旧 key 别名与 v1 垫片；按序 bump 双端 submodule | 前端零旧控件 key，双端完整回归通过 |

---

## 6. 当前产出物与验证状态

### 6.1 规划与手册文档
- 详细架构设计：[unified-launcher-design.md](file:///Users/kangjin/.gemini/antigravity-cli/brain/8c19fdb8-264d-4485-b584-a5696a4545f5/unified-launcher-design.md)
- M0–M5 落地计划：[implementation-plan.md](file:///Users/kangjin/.gemini/antigravity-cli/brain/8c19fdb8-264d-4485-b584-a5696a4545f5/implementation-plan.md)
- 真机验收手册：[ps5-wake-verification.md](file:///Users/kangjin/.gemini/antigravity-cli/brain/8c19fdb8-264d-4485-b584-a5696a4545f5/ps5-wake-verification.md)

### 6.2 代码产出（均为新增未提交文件，未修改现有源码）

| 文件 | 仓库/用途 | 验证状态 |
|---|---|---|
| [settings-schema.v2.json](file:///Users/kangjin/projects/moonlight-shell-ui/protocol/settings-schema.v2.json) | `moonlight-shell-ui` Schema v2 | ✅ `json.tool` 校验通过 |
| [types.v2.ts](file:///Users/kangjin/projects/moonlight-shell-ui/src/lib/types.v2.ts) | `moonlight-shell-ui` v2 类型 | ✅ `tsc --noEmit --strict` 通过 |
| [platform.v2.ts](file:///Users/kangjin/projects/moonlight-shell-ui/src/lib/platform.v2.ts) | `moonlight-shell-ui` `PlatformAdapterV2` | ✅ `tsc --noEmit --strict` 通过 |
| [PsWakeClient.java](file:///Users/kangjin/projects/moonlight-android/app/src/main/java/com/limelight/shell/PsWakeClient.java) | `moonlight-android` 零依赖 PS5 客户端 | ✅ JDK 8 编译并通过 `PsWakeClientTest`（官方向量全过） |
| [PsWakeStore.java](file:///Users/kangjin/projects/moonlight-android/app/src/main/java/com/limelight/shell/PsWakeStore.java) | `moonlight-android` 凭据存储 | 待随 Gradle 编译（依赖 Android SDK） |
| [ps_wake.rs](file:///Users/kangjin/projects/moonlight-ng/shell/src-tauri/src/ps_wake.rs) | `moonlight-ng` Rust 模块（含单测） | 常量字节已交叉校验一致；待在有 `cargo` 的 Windows 构建机跑 `cargo test ps_wake` |
| [ps5_wake_poc.py](file:///Users/kangjin/.gemini/antigravity-cli/brain/8c19fdb8-264d-4485-b584-a5696a4545f5/scratch/ps5_wake_poc.py) | 真机验收 PoC（搭配 [ps5_rp_constants.json](file:///Users/kangjin/.gemini/antigravity-cli/brain/8c19fdb8-264d-4485-b584-a5696a4545f5/scratch/ps5_rp_constants.json)） | ✅ `selftest` 通过；待在 PS5 同网段执行真机验收 |

### 6.3 待办项（下一步）
1. 在 PS5 所在局域网按 [ps5-wake-verification.md](file:///Users/kangjin/.gemini/antigravity-cli/brain/8c19fdb8-264d-4485-b584-a5696a4545f5/ps5-wake-verification.md) 完成真机 `search → register → standby search → wakeup` 验收。
2. 在 Windows Rust 环境为 [Cargo.toml](file:///Users/kangjin/projects/moonlight-ng/shell/src-tauri/Cargo.toml) 补充依赖（`aes`、`cfb-mode`、`sha2`、`hmac`、`base64`、`getrandom` 及可选 `winreg`），跑通 `cargo test ps_wake`。
3. 验收无误后，按需推进 M2 双端接线（`lib.rs` / `ShellActivity.java`）以及 M1（`moonlight-shell-ui` 升级）。
