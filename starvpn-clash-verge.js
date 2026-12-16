/**
 * Clash Verge Rev (Mihomo) 扩展脚本模板：注入 StarVPN WireGuard 节点
 *
 * 使用方式：
 * 1. Clash Verge Rev -> 左侧「订阅」-> 右键当前使用的订阅 -> 「编辑扩展脚本」
 * 2. 完整复制本文件内容粘贴进去，只修改下方 USER_CONFIG 中的参数后保存
 * 3. 刷新 / 重新选中当前订阅，在「代理」页即可看到注入的节点
 */

// ==================== 只需要修改这里 ====================
const USER_CONFIG = {
  // 节点显示名称（可自定义，如 StarVPN-US / StarVPN-UK）
  nodeName: "StarVPN-US",

  // 对应 .conf 中 [Peer] Endpoint 冒号前的域名或 IP
  // 若默认域名 wg.starzone.io 直连超时，可改为 StarVPN 官方客户端连上的接入点 IP
  server: "wg.starzone.io",

  // 对应 .conf 中 [Peer] Endpoint 冒号后的端口（填数字，不要加引号）
  port: 1276,

  // 对应 .conf 中 [Interface] Address 的 IPv4 部分（去掉 /32，不要填 IPv6）
  ip: "10.x.x.x",

  // 对应 .conf 中 [Interface] PrivateKey
  privateKey: "<YOUR_PRIVATE_KEY>",

  // 对应 .conf 中 [Peer] PublicKey
  publicKey: "<YOUR_PUBLIC_KEY>",

  // 可选：如果原 .conf 中有 PresharedKey 就填入，没有请保持为空字符串 ""
  preSharedKey: "",

  // 可选：指定要注入的策略组名称（例如 ["🚀 节点选择", "🤖 AI工具"]）
  // 留空数组 [] 时，会自动注入到所有可手动选择节点的 select 策略组（最通用，推荐保持 []）
  targetGroups: [],

  // 可选：前置链式代理名称（留空 "" 表示直连；仅当确认上游节点真正支持 UDP 转发时再填写）
  dialerProxy: "",

  // 建议保持默认：MTU 1280 防 UDP 分片丢包，保活 25 秒防 NAT 断连
  mtu: 1280,
  persistentKeepalive: 25,
  dns: ["1.1.1.1", "8.8.8.8"]
};
// ==================== 以下逻辑无需修改 ====================

function main(config) {
  const nodeName = USER_CONFIG.nodeName;

  const node = {
    name: nodeName,
    type: "wireguard",
    server: USER_CONFIG.server,
    port: USER_CONFIG.port,
    ip: USER_CONFIG.ip,
    "private-key": USER_CONFIG.privateKey,
    "public-key": USER_CONFIG.publicKey,
    udp: true,
    mtu: USER_CONFIG.mtu,
    "persistent-keepalive": USER_CONFIG.persistentKeepalive,
    "remote-dns-resolve": true,
    dns: USER_CONFIG.dns,
    "allowed-ips": ["0.0.0.0/0"]
  };

  if (USER_CONFIG.preSharedKey) {
    node["pre-shared-key"] = USER_CONFIG.preSharedKey;
  }
  if (USER_CONFIG.dialerProxy) {
    node["dialer-proxy"] = USER_CONFIG.dialerProxy;
  }

  // 1. 清理同名旧节点后注入，避免重复
  config.proxies = (config.proxies || []).filter(p => p && p.name !== nodeName);
  config.proxies.push(node);

  // 2. 注入策略组（支持手动指定，也支持全自动适配任意订阅）
  const groups = Array.isArray(config["proxy-groups"]) ? config["proxy-groups"] : [];
  const hasExplicitTargets =
    Array.isArray(USER_CONFIG.targetGroups) && USER_CONFIG.targetGroups.length > 0;
  const builtinOnly = new Set(["DIRECT", "REJECT", "REJECT-DROP", "PASS"]);

  let injectedCount = 0;
  for (const g of groups) {
    if (!g || !Array.isArray(g.proxies)) continue;

    g.proxies = g.proxies.filter(name => name !== nodeName);

    let shouldInject = false;
    if (hasExplicitTargets) {
      shouldInject = USER_CONFIG.targetGroups.includes(g.name);
    } else if (g.type === "select") {
      // 跳过仅包含 DIRECT / REJECT 的纯内置策略组（如全球直连、广告拦截、国内媒体）
      shouldInject = g.proxies.some(name => !builtinOnly.has(name));
    }

    if (shouldInject) {
      g.proxies.push(nodeName);
      injectedCount += 1;
    }
  }

  // 3. 兜底：若订阅没有任何匹配的策略组，自动创建一个独立策略组确保可见
  if (injectedCount === 0) {
    const fallbackGroupName = "⭐ StarVPN";
    config["proxy-groups"] = groups.filter(g => g && g.name !== fallbackGroupName);
    config["proxy-groups"].push({
      name: fallbackGroupName,
      type: "select",
      proxies: [nodeName]
    });
  } else {
    config["proxy-groups"] = groups;
  }

  return config;
}
