# StarVPN WireGuard 接入 Clash Verge Rev (Mihomo) 完整指南与排坑记录

将 StarVPN 住宅 IP（WireGuard 协议）接入 **Clash Verge Rev**（Mihomo 内核），支持 **无缝注入任意现有订阅** 或 **独立配置使用**。实现 AI 工具 / 指定业务走原生住宅 IP、日常流量走高速节点、国内流量自动直连，且订阅自动更新时配置不丢失。

### 仓库文件说明

| 文件 | 用途 | 适用人群 |
| :--- | :--- | :--- |
| [README.md](./README.md) | 完整操作教程与排坑手册 | 所有用户 |
| [starvpn-clash-verge.js](./starvpn-clash-verge.js) | **扩展脚本模板**（仅改顶部 `USER_CONFIG`，自动适配任意订阅） | 已有常规代理订阅的用户（**最推荐**） |
| [starvpn-standalone.yaml](./starvpn-standalone.yaml) | **独立本地配置模板**（开箱即用，含国内直连与防污染 DNS） | 没有其他订阅 / 想单独测试的用户 |

---

## 目录

- [方案选择](#方案选择)
- [分流架构示意](#分流架构示意)
- [第一步：获取 StarVPN 配置参数](#第一步获取-starvpn-配置参数)
- [第二步：接入 Clash Verge Rev](#第二步接入-clash-verge-rev)
- [第三步：生效分流与 IP 验收](#第三步生效分流与-ip-验收)
- [第四步：排错速查与常见坑](#第四步排错速查与常见坑)
- [安全与隐私提示](#安全与隐私提示)

---

## 方案选择

| 对比项 | 方案一：扩展脚本注入（推荐） | 方案二：独立本地配置文件 |
| :--- | :--- | :--- |
| 适用场景 | **已有日常订阅**，想额外挂载 StarVPN 住宅 IP | **没有其他订阅**，或想单独隔离测试 StarVPN |
| 订阅更新影响 | 远程订阅更新后自动重新注入，配置不丢失 | 本地静态文件，不受外部更新影响 |
| 通用性 | `targetGroups: []` 默认自动适配任意订阅的策略组 | 自带 `StarVPN` 策略组与国内直连规则 |
| 使用文件 | [starvpn-clash-verge.js](./starvpn-clash-verge.js) | [starvpn-standalone.yaml](./starvpn-standalone.yaml) |

---

## 分流架构示意

```text
本地应用 / 浏览器
       │
       ▼
Clash Verge Rev (Mihomo)
       ├──► AI 工具 / 指定策略组 ──► StarVPN-US（原生住宅 IP）
       ├──► 日常国际流量        ──► 原有高速节点（方案一） / StarVPN-US（方案二）
       └──► 国内网站 / 局域网    ──► DIRECT（直连）
```

---

## 第一步：获取 StarVPN 配置参数

1. 登录 StarVPN 官网后台，进入 **DASHBOARD**。
2. 在 **IP Configuration** 中选择你的出口配置：
   - **Slot**：选择对应插槽（例如 `Slot 1 (Static Residential)`）
   - **Type**：例如 `Static Residential`（静态住宅）
   - **Country / Region / ISP**：选择目标国家、城市及原生宽带运营商
   - 点击 **`Save Settings`**（切换地区后可点一次 **`Update IP Now`** 确认生效）
3. 下载 **WireGuard Config**（`.conf` 文件），用记事本打开，常见结构如下：

```ini
[Interface]
PrivateKey = <YOUR_PRIVATE_KEY>
Address = 10.x.x.x/32, 2604:xxxx::xxxx/128
DNS = 1.1.1.1

[Peer]
PublicKey = <YOUR_PUBLIC_KEY>
# PresharedKey = <YOUR_PRESHARED_KEY>   # 部分配置可能包含此行
Endpoint = wg.starzone.io:1276
AllowedIPs = 0.0.0.0/0, ::/0
```

4. 按下表提取需要填写的字段：

| 原 `.conf` 字段 | 示例值 | 脚本 / YAML 对应项 | 填写注意 |
| :--- | :--- | :--- | :--- |
| `[Interface] PrivateKey` | `<YOUR_PRIVATE_KEY>` | `privateKey` / `private-key` | 原样复制，不要带多余空格 |
| `[Interface] Address` | `10.x.x.x/32` | `ip` | **只取 IPv4 且去掉 `/32`**，不要填 IPv6 |
| `[Peer] PublicKey` | `<YOUR_PUBLIC_KEY>` | `publicKey` / `public-key` | 服务端公钥，原样复制 |
| `[Peer] Endpoint` | `wg.starzone.io:1276` | `server` 与 `port` | 冒号前填 `server`，冒号后数字填 `port` |
| `[Peer] PresharedKey` | `<YOUR_PRESHARED_KEY>` | `preSharedKey` / `pre-shared-key` | 可选；原文件有这一行才填，没有就留空 |

> [!IMPORTANT]
> **`ip` 字段不要带 `/32`，也不要填 IPv6 地址。** 例如原配置是 `10.8.0.2/32, 2604:aaaa::1/128`，只需要填写 `"10.8.0.2"`。

---

## 第二步：接入 Clash Verge Rev

### 方案一：扩展脚本注入现有订阅（推荐）

> [!TIP]
> 无需看懂脚本代码，也不需要提前知道自己订阅里的策略组名字——模板默认会自动识别并注入所有可手动切换的 `select` 策略组（同时自动跳过「全球直连」「广告拦截」等纯内置组）。

1. 打开 **Clash Verge Rev**，进入左侧 **「订阅」** 页面。
2. 右键你当前激活的订阅配置 → 点击 **「编辑扩展脚本」**。
3. 打开本仓库的 [starvpn-clash-verge.js](./starvpn-clash-verge.js) 全选复制并覆盖粘贴，**只需修改顶部 `USER_CONFIG` 里的几个参数**即可保存：

```javascript
// ==================== 只需要修改这里 ====================
const USER_CONFIG = {
  nodeName: "StarVPN-US",
  server: "wg.starzone.io",         // 若直连超时，可改为官方客户端连上的接入点 IP
  port: 1276,                       // Endpoint 冒号后的端口（数字）
  ip: "10.x.x.x",                   // Address 里的 IPv4（去掉 /32）
  privateKey: "<YOUR_PRIVATE_KEY>",
  publicKey: "<YOUR_PUBLIC_KEY>",
  preSharedKey: "",                 // 若原文件有 PresharedKey 再填入，否则留空 ""
  targetGroups: [],                 // 留空 [] 自动适配任意订阅；也可手动写如 ["🚀 节点选择", "🤖 AI工具"]
  dialerProxy: "",                  // 留空 "" 表示直连
  mtu: 1280,
  persistentKeepalive: 25,
  dns: ["1.1.1.1", "8.8.8.8"]
};
// ==================== 以下逻辑无需修改 ====================
```

---

### 方案二：独立本地配置（无其他订阅 / 单独测试）

如果你电脑上还没有其他代理订阅，或者只想用一套干净的环境单独测试 StarVPN：

1. 打开 **Clash Verge Rev** → 左侧 **「订阅」** → 点击右上角 **「新建」**。
2. 类型选择 **「Local（本地）」**，名称填 `StarVPN-US` 后保存。
3. 右键新建的配置 → **「编辑文件」**，完整粘贴 [starvpn-standalone.yaml](./starvpn-standalone.yaml) 的内容，替换 `ip`、`private-key`、`public-key`（以及可选的 `server`、`port`、`pre-shared-key`）后保存并激活即可。

---

### 为什么这 4 个参数不能删？

| 参数 | 作用说明 |
| :--- | :--- |
| `"remote-dns-resolve": true` + `dns` | **最关键**：强制在 WireGuard 隧道内部解析域名，避免因本地 DNS 污染或直连海外 DoH 超时导致节点永远 `Timeout`。 |
| `mtu: 1280` | 降低单包长度，防止运营商链路或隧道封装造成 UDP 分片丢包。 |
| `"persistent-keepalive": 25` | 每 25 秒发一次保活包，避免路由器或运营商 NAT 映射超时断连。 |
| `"allowed-ips": ["0.0.0.0/0"]` | 只走 IPv4 路由，规避本地网络缺乏稳定 IPv6 链路时的各种异常。 |

---

## 第三步：生效分流与 IP 验收

1. **先退出 StarVPN 官方客户端**（防止同一账号 Slot 会话冲突）。
2. 回到 Clash Verge Rev **「订阅」** 页，点击刷新或重新选中当前配置，确认右下角无验证报错。
3. 进入 **「代理」** 页，在策略组中找到 **`StarVPN-US`** 并点击测延迟：
   - 第 1 次测速包含 WireGuard 冷启动握手，延迟可能略高（如 `1000+ ms`）；
   - 紧接着再测第 2 次，通常会稳定在正常区间（如 `200 ~ 400 ms`）。
4. **按需选择策略组**（以方案一为例）：
   - **精细分流（推荐）**：只把 **`🤖 AI工具`**（或你用于重要业务的策略组）选中 **`StarVPN-US`**，其余组保持高速节点；
   - **全部走住宅 IP**：把 **`🚀 节点选择`** 和 **`🐟 漏网之鱼`** 也选成 **`StarVPN-US`**。
5. 回到 **「首页」** 开启 **系统代理**（或 **TUN 模式**），打开浏览器访问 `https://ping0.cc` 或 `https://ipinfo.io` 验收：
   - 确认出口为你在后台选择的住宅运营商与原生家宽 IP；
   - 可同时在 Clash Verge 左侧 **「连接」** 页搜索 `ping0.cc`，确认该连接的出站节点确实显示为 **`StarVPN-US`**。

---

## 第四步：排错速查与常见坑

### 30 秒排错速查表

| 现象 | 最常见原因 | 快速解法 |
| :--- | :--- | :--- |
| 一直显示 `Timeout` | 漏配 `remote-dns-resolve: true` 与 `dns`；或 `wg.starzone.io` 入口丢包 | 确认已用本仓库模板参数；或按下方「坑 2」换成官方客户端的接入点 IP |
| 刚才还通，突然又 `Timeout` | 同时开了 StarVPN 官方 App，或 Clash 里建了两个同密钥节点互相顶号 | 关闭官方客户端，且 Clash 里只保留 1 个 WireGuard 节点 |
| 保存脚本后在代理页找不到节点 | `targetGroups` 写错了，组名和订阅不匹配 | 把 `targetGroups` 改回 `[]` 让脚本自动识别注入 |
| 测速正常，但查 IP 网站还是机房 IP | 查 IP 网站没命中代理规则，落到了兜底组（如 `🐟 漏网之鱼`） | 去「连接」页看请求走了哪个组，把该组也切到 `StarVPN-US` |
| 加上 `dialer-proxy` 前置后 100% `Timeout` | 上游节点服务端没有真正转发 WireGuard 的 UDP 流量 | 清空 `dialerProxy` 恢复直连，或换用真正支持 UDP 的前置节点 |

---

### 常见排坑详解

#### 1. `remote-dns-resolve` 为 `false` 导致一直 `Timeout`
WireGuard 是三层 IP 隧道，发包前必须先把目标域名（包含测速用的 `www.gstatic.com`）解析成 IP。如果 `remote-dns-resolve` 为 `false` 且没配置节点 `dns`，本地网络 DNS 污染或海外 DoH 超时就会直接让节点 `Timeout`。务必保留 `remote-dns-resolve: true` 和 `dns: ["1.1.1.1", "8.8.8.8"]`。

#### 2. `wg.starzone.io` 域名超时，但官方客户端能连上
部分地区通过 GeoDNS 解析 `wg.starzone.io` 分配到的入口可能存在 UDP 丢包，而 StarVPN 官方客户端连接的是另一个稳定接入点。  
**获取稳定接入点 IP 的方法**：
1. 暂时关闭 Clash，打开 **StarVPN 官方客户端**，协议选择 **WireGuard-UDP** 并连接成功；
2. 记下官方客户端界面上显示的 **Access Point IP**（例如假设为 `203.0.113.10`）；
3. **断开并完全退出 StarVPN 官方客户端**；
4. 把 `starvpn-clash-verge.js`（或 YAML）里的 `server` 从 `"wg.starzone.io"` 改为该接入点 IP，`port` 保持原 `.conf` 端口不变。

#### 3. 同一套密钥不能同时建立两路连接
- 不要同时运行 **StarVPN 官方客户端** 和 **Clash Verge 里的 StarVPN 节点**；
- 不要在 Clash 里同时放置**两个共用同一组密钥和内网 IP** 的 WireGuard 节点（尤其都开启 `persistent-keepalive: 25` 时），并发测速会导致两端互相顶掉线。

#### 4. 不要盲目套用不支持 UDP 的前置代理（`dialer-proxy`）
WireGuard 完全运行在 UDP 之上。很多代理协议或机场节点虽然订阅里写了 `udp: true`，但服务端并未真正转发 WireGuard UDP 数据包，套用 `dialer-proxy` 后反而 100% `Timeout`。**建议优先直连使用**；只有明确确认上游节点可稳定转发 UDP（如原生 UDP 协议且服务端放行）时再启用 `dialerProxy`。

#### 5. 为什么测速通了，查 IP 网站却显示的还是原节点 IP？
因为 `ping0.cc`、`ipinfo.io` 等测 IP 网站通常不在分流规则列表里，默认会命中最后一条 `MATCH` 规则（常见组名为 `🐟 漏网之鱼` / `Final`）。只要去 Clash Verge 左侧 **「连接」** 页搜一下域名，把命中的那个策略组也切到 `StarVPN-US` 即可。

---

## 安全与隐私提示

> [!CAUTION]
> - 公开分享配置、提工单或截图前，务必隐去 **`private-key`**、**`pre-shared-key`**、**分配的内网 IP**、**订阅链接 Token** 及个人账号信息。
> - 本仓库已附带 [`.gitignore`](./.gitignore) 以防误提交 `.conf` 或 `*.local.*` 文件，请勿将真实密钥直接推送到任何公开仓库。
