# StarVPN WireGuard 接入 Clash Verge Rev (Mihomo) 完整指南与排坑记录

将 StarVPN 的住宅 IP（WireGuard 协议）无缝注入 Clash Verge Rev 的现有订阅中，实现 **AI 工具 / 指定业务走住宅 IP，日常高速流量继续走原有节点，国内流量直连**，同时避免远程订阅自动更新覆盖自定义配置。

---

## 目录

- [前置条件](#前置条件)
- [分流架构示意](#分流架构示意)
- [第一步：在 StarVPN 后台设置 IP 并下载 `.conf`](#第一步在-starvpn-后台设置-ip-并下载-conf)
- [第二步：通过扩展脚本注入 Clash Verge Rev](#第二步通过扩展脚本注入-clash-verge-rev)
- [第三步：加载、分流与 IP 验收](#第三步加载分流与-ip-验收)
- [第四步：常见排坑清单（实测踩坑总结）](#第四步常见排坑清单实测踩坑总结)
- [安全与隐私提示](#安全与隐私提示)

---

## 前置条件

- 已安装 **Clash Verge Rev**（内核为 `verge-mihomo` / Clash Meta，支持原生 WireGuard 与 `remote-dns-resolve`）
- 拥有可正常使用的 **StarVPN** 账号并配置好住宅 IP Slot
- （可选）电脑上有一份现有的规则分流订阅，用于保留日常国内直连与普通代理分流

---

## 分流架构示意

```mermaid
flowchart LR
    A["本地应用 / 浏览器"] --> B["Clash Verge Rev (Mihomo)"]
    B --> C["AI 工具 / 指定策略组"]
    B --> D["日常国际流量"]
    B --> E["国内网站 / 局域网"]
    C --> F["StarVPN-US (住宅 IP)"]
    D --> G["原有高速节点"]
    E --> H["DIRECT (直连)"]
```

---

## 第一步：在 StarVPN 后台设置 IP 并下载 `.conf`

1. 登录 StarVPN 官网后台，进入 **DASHBOARD**。
2. 在 **IP Configuration** 中设置好你的出口属性：
   - **Slot**：选择对应插槽（例如 `Slot 1 (Static Residential)`）
   - **Type**：例如 `Static Residential`（静态住宅）
   - **Country / Region / ISP**：选择目标国家、城市及原生宽带运营商
   - 点击 **`Save Settings`**（切换地区后可点击 **`Update IP Now`** 立即生效）
3. 下载 **WireGuard Config**（`.conf` 文件）。
4. 用文本编辑器打开 `.conf`，按对照表提取参数：

| 原 `.conf` 字段 | 示例值 | Clash Verge 脚本对应字段 | 填写说明 |
| :--- | :--- | :--- | :--- |
| `[Interface] PrivateKey` | `<YOUR_PRIVATE_KEY>` | `"private-key"` | 原样复制，注意不要带前后空格 |
| `[Interface] Address` | `10.x.x.x/32, 2604:xxxx::/128` | `ip` | **仅取前面的 IPv4 并去掉 `/32`**，不填 IPv6 |
| `[Peer] PublicKey` | `<YOUR_PUBLIC_KEY>` | `"public-key"` | 服务端公钥，原样复制 |
| `[Peer] Endpoint` | `wg.starzone.io:1276` | `server` 与 `port` | 冒号前填 `server`，冒号后数字填 `port` |
| `[Peer] PresharedKey` | `<YOUR_PRESHARED_KEY>` | `"pre-shared-key"` | 可选；若原文件存在该行则取消注释并填入 |

---

## 第二步：通过扩展脚本注入 Clash Verge Rev

> **为什么推荐用「扩展脚本」而不是直接修改订阅 YAML？**  
> 远程订阅通常会定期自动更新，直接修改原 YAML 会在下次更新时被覆盖；通过 Clash Verge Rev 的扩展脚本（Profile Script）动态注入，每次更新订阅都会自动挂载好 WireGuard 节点，一劳永逸。

1. 打开 **Clash Verge Rev**，进入左侧 **「订阅」** 页面。
2. 右键你当前激活的订阅配置 → 选择 **「编辑扩展脚本」**。
3. 复制本仓库的脚本模板 [starvpn-clash-verge.js](./starvpn-clash-verge.js)（或下方完整代码），替换占位符后保存：

```javascript
/**
 * Clash Verge Rev (Mihomo) 扩展脚本模板：注入 StarVPN WireGuard 节点
 * 使用方式：订阅页 -> 右键当前订阅 -> 编辑扩展脚本 -> 粘贴并替换占位符后保存
 */
function main(config) {
  const nodeName = "StarVPN-US";

  const node = {
    name: nodeName,
    type: "wireguard",
    // 默认填 .conf 中 Endpoint 的域名；若直连不稳定，可替换为官方 App 连上的接入点 IP
    server: "wg.starzone.io",
    port: 1276,
    // 填 .conf 中 [Interface] Address 的 IPv4 部分（去掉 /32，不填 IPv6）
    ip: "10.x.x.x",
    "private-key": "<YOUR_PRIVATE_KEY>",
    "public-key": "<YOUR_PUBLIC_KEY>",
    // 如果原 .conf 中有 PresharedKey，取消下面这行注释并填入
    // "pre-shared-key": "<YOUR_PRESHARED_KEY>",
    udp: true,
    // 关键参数 1：降低 MTU 避免 UDP 分片丢包
    mtu: 1280,
    // 关键参数 2：定期保活，防止 NAT 映射超时断开
    "persistent-keepalive": 25,
    // 关键参数 3：开启隧道内远程 DNS 解析，避免本地 DNS 污染或解析失败导致 Timeout
    "remote-dns-resolve": true,
    dns: ["1.1.1.1", "8.8.8.8"],
    // 仅启用 IPv4 路由，兼容性最好
    "allowed-ips": ["0.0.0.0/0"]
  };

  // 清理旧同名节点，防止重复追加
  config.proxies = (config.proxies || []).filter(p => p.name !== nodeName);
  config.proxies.push(node);

  // 按你的实际订阅修改需要注入的策略组名称
  const targetGroups = ["🚀 节点选择", "🤖 AI工具", "🐟 漏网之鱼"];
  for (const g of (config["proxy-groups"] || [])) {
    if (targetGroups.includes(g.name) && Array.isArray(g.proxies)) {
      g.proxies = g.proxies.filter(name => name !== nodeName);
      g.proxies.push(nodeName);
    }
  }

  return config;
}
```

### 核心必选参数说明

- **`"remote-dns-resolve": true` + `dns: ["1.1.1.1", "8.8.8.8"]`**：强制在 WireGuard 隧道内完成域名解析，避免因本地 DNS 污染或无法访问海外 DoH 导致测试超时。
- **`mtu: 1280`**：避免运营商链路或封装导致的 UDP 分片丢包。
- **`"persistent-keepalive": 25`**：每 25 秒发送保活包，防止 NAT 映射回收导致连接假死。
- **`"allowed-ips": ["0.0.0.0/0"]`**：只路由 IPv4，规避本地或上游无完整 IPv6 链路时的异常。

> **提示**：如果你使用的订阅策略组名称不同（例如叫 `Proxy`、`OpenAI`、`Final`），把 `targetGroups` 数组里的名字改成你订阅中的实际组名即可。

---

## 第三步：加载、分流与 IP 验收

1. **退出并断开 StarVPN 官方客户端**（防止同账号单 Slot 会话冲突）。
2. 回到 Clash Verge Rev **「订阅」** 页，点击刷新或重新激活当前配置，确保右下角提示验证成功且无报错。
3. 进入 **「代理」** 页，在目标策略组末尾找到 **`StarVPN-US`** 并点击测延迟：
   - 首次测速包含 WireGuard 冷启动握手，延迟可能略高（如 `1000+ ms`）；
   - 紧接着再点一次测速，通常会稳定在正常水平（如 `200 ~ 400 ms`）。
4. **按需选择策略组**：
   - **推荐精细分流**：仅将 **`🤖 AI工具`**（或你指定的业务组）切到 **`StarVPN-US`**，其余组继续走高速节点；
   - **全量住宅 IP**：将 **`🚀 节点选择`** 与 **`🐟 漏网之鱼`** 也切到 **`StarVPN-US`**。
5. 回到 **「首页」** 开启 **系统代理**（或 TUN 模式），访问 `https://ping0.cc` 或 `https://ipinfo.io` 验证：
   - 若命中规则，页面应展示你在后台配置的住宅运营商（如 `Charter Communications / Spectrum`）与家庭宽带原生 IP；
   - 同时可在 Clash Verge 左侧 **「连接」** 页搜索 `ping0.cc` 或目标域名，确认出站链路确实为 `StarVPN-US`。

---

## 第四步：常见排坑清单（实测踩坑总结）

### 1. `remote-dns-resolve` 设为 `false` 导致一直 `Timeout`
WireGuard 属于三层 IP 隧道，发包前必须先把目标域名（含测速地址）解析为 IP。如果设为 `false` 且未配节点 `dns`，本地网络直连污染 DNS 或海外 DoH 超时就会让节点始终显示 `Timeout`。务必保留 `"remote-dns-resolve": true` 与 `dns: ["1.1.1.1", "8.8.8.8"]`。

### 2. `wg.starzone.io` 域名直连不稳定，但官方 App 能连上
部分地区通过 GeoDNS 解析 `wg.starzone.io` 分配到的入口可能出现 UDP 丢包或握手无响应。  
**解决方法**：先打开 StarVPN 官方客户端用 **WireGuard-UDP** 连一次，记录它当前连上的接入点 IP（例如假设为 `203.0.113.10`），**然后完全退出官方客户端**，把脚本中的 `server` 从 `"wg.starzone.io"` 改为该接入点 IP，`port` 保持原 `.conf` 端口即可。

### 3. 同一套密钥不能同时建立两路 WireGuard 连接
以下两种情况都会导致两端互相顶号、交替超时：
- **StarVPN 官方客户端** 与 **Clash Verge 中的 `StarVPN-US`** 同时处于连接状态；
- 在 Clash 配置里同时写入**两个共用同一组密钥和内网 IP** 的 WireGuard 节点（尤其当都开启了 `persistent-keepalive: 25` 时，并发测速必定冲突）。

**解决方法**：全局只保留**唯一一个**活跃的 WireGuard 节点，且使用 Clash 时务必退出官方客户端。

### 4. 不要盲目套用不支持 UDP 转发的上游 `dialer-proxy`
有些教程会建议给 WireGuard 加上 `dialer-proxy` 走链式代理，但 WireGuard 完全依赖 UDP。很多基于 TCP 的代理协议或机场节点（即便配置里写了 `udp: true`）服务端并未真正放行 WireGuard UDP 转发，套上后反而会 100% `Timeout`。  
建议先直接直连测试；只有在确认前置节点本身（如原生支持 UDP 的 Hysteria2 / TUIC 等）确实可转发 UDP 时，再考虑配合 `dialer-proxy` 使用。

### 5. 节点延迟正常，但查 IP 网站显示的仍是机房 IP
这通常是因为查 IP 网站（如 `ping0.cc`）不在 `🚀 节点选择` 的规则集内，最终落到了兜底规则 **`🐟 漏网之鱼`**（`MATCH`），而 **`🐟 漏网之鱼`** 选中的还是原有节点。  
**解决方法**：前往 Clash Verge 左侧 **「连接」** 页查看该请求实际命中的策略组，并将对应组切换到 `StarVPN-US`（或 `🚀 节点选择`）。

---

## 安全与隐私提示

- 公开分享配置或截图时，务必隐去 **`private-key`**、**`pre-shared-key`**、**分配的内网 IP**、**订阅链接 Token** 及个人账号信息。
- 切勿将包含真实密钥的脚本或订阅配置文件直接提交到公开 Git 仓库。
