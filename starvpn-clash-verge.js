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
