# 自定义规则与 sub-web 全参数使用指南

本文档面向基于 `sub-web` + `subconverter` 的订阅转换部署，说明以下内容：
- 如何用**宿主机目录挂载**或**远程 URL**托管自定义规则（无需重新编译 `sub-web` 镜像）
- 如何验证 Docker / Podman 容器网络互通
- 通用分流规则（[base.yml](../subweb-configs/base.yml) + [split.ini](../subweb-configs/split.ini)）的结构与日常修改方法
- `sub-web` 界面全部模式、选项与参数的作用说明

> 本文档中所有域名与主机信息均已脱敏，请将 `sub.example.com`、`s.example.com`、`subweb.example.com` 替换为你自己的实际域名。

---

## 一、核心工作原理：为什么需要 `base.yml` + `.ini`？

`sub-web` 本身**只负责前端页面交互与 URL 拼接**，不直接生成 Clash / Mihomo YAML，也不解析规则文件。

当你点击“生成订阅链接”时，`sub-web` 会把用户选中的“远程配置（`value`）”作为 `config=` 参数拼进后端转换链接：

```text
https://sub.example.com/sub?target=clash&url=<源订阅>&config=<规则.ini的URL>
```

最终可以直接放入 Clash / Mihomo / FlClash 运行的完整 YAML，是由 **`subconverter` 后端** 把以下 **3 部分** 拼接而成的：

1. **基础模板（`clash_rule_base` 指向的 `.yml`）**：定义 `mixed-port`、`allow-lan`、`mode`、`log-level`、`external-controller` 等全局运行参数。若 `.ini` 未指定 `clash_rule_base`，`subconverter` 会回退到它自带的默认旧模板。
2. **节点列表（`proxies`）**：`subconverter` 拉取你的源订阅 `url=` 并解析出的单节点列表。
3. **策略组与路由（`proxy-groups` + `rules`）**：由 `.ini` 文件中的 `custom_proxy_group=` 和 `ruleset=` 生成。

同时，容器启动脚本 [40-subweb-config.sh](../docker/40-subweb-config.sh) 会把 `VITE_REMOTE_CONFIGS` 写入 `/usr/share/nginx/html/config.js`，由 [remote-configs.js](../src/config/remote-configs.js) 解析为页面上的“远程配置”下拉菜单。

---

## 二、自定义规则的两种部署方式（均无需重建镜像）

项目根目录下的 `subweb-configs/` 存放了可直接使用的配置模板：
- [subweb-configs/base.yml](../subweb-configs/base.yml)：Clash / Mihomo 全局基础运行参数模板
- [subweb-configs/split.ini](../subweb-configs/split.ini)：极简双分组 + `MetaCubeX/meta-rules-dat` 通用分流规则

### 方式 1：本地目录挂载（推荐，改完秒生效）

将 `subweb-configs/` 复制到服务器上与 `compose.yaml`（或 `docker-compose.yml`）同级目录，挂载到 `subweb` 容器内的 Nginx 子目录 `/usr/share/nginx/html/configs`：

```yaml
services:
  subweb:
    image: ghcr.io/<your-namespace>/sub-web:feat-ghcr-static
    container_name: subweb
    restart: always
    environment:
      VITE_SUBCONVERTER_DEFAULT_BACKEND: "https://sub.example.com"
      VITE_MYURLS_API: "https://s.example.com/short"
      VITE_CONFIG_UPLOAD_API: ""
      VITE_USE_STORAGE: "true"
      VITE_CACHE_TTL: "86400"
      # 同网络容器内网访问用 http://subweb/configs/split.ini；跨主机或公网访问请用 https://subweb.example.com/configs/split.ini
      VITE_REMOTE_CONFIGS: '[{"label":"我的规则","options":[{"label":"通用分流（MetaCubeX）","value":"http://subweb/configs/split.ini"}]},{"label":"Clash 规则","options":[{"label":"ACL4SSR 默认","value":"https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online.ini"},{"label":"精简规则","value":"https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online_Mini.ini"}]}]'
    ports:
      - "127.0.0.1:39327:80"
    volumes:
      - ./subweb-configs:/usr/share/nginx/html/configs:ro
    networks:
      - podnetv6
```

**为什么这样挂载有效且不需要重建镜像？**
- 容器内的 Nginx 配置（[docker/nginx.conf](../docker/nginx.conf)）托管 `/usr/share/nginx/html`，只挂载 `configs` 子目录不会覆盖前端静态文件，也不会影响启动脚本生成 `/usr/share/nginx/html/config.js`。
- 在宿主机修改 `./subweb-configs/base.yml` 或 `./subweb-configs/split.ini` 后，**无需重编镜像、也无需重启容器**，重新拉取一次订阅即刻生效。
- **SELinux 系统注意**：如果你使用的是 RHEL / Rocky / AlmaLinux / Fedora 等开启了 SELinux 的系统，Podman 挂载卷建议写成 `:ro,Z`（即 `./subweb-configs:/usr/share/nginx/html/configs:ro,Z`）；Debian / Ubuntu 使用 `:ro` 即可。

#### 内网地址 vs 公网地址怎么选？
- **同网络容器互通**（`subconverter` 与 `subweb` 在同一个 `podnetv6` 网络中）：
  - `split.ini` 内写 `clash_rule_base=http://subweb/configs/base.yml`
  - `VITE_REMOTE_CONFIGS` 内写 `http://subweb/configs/split.ini`
  - 优点：不绕公网 HTTPS 回环，不依赖域名解析，响应极快。
  - 注意：这样生成的订阅链接里会包含 `config=http%3A%2F%2Fsubweb%2Fconfigs%2Fsplit.ini`，该链接只能由**你的** `sub.example.com` 后端解析（如果把订阅链接拿去给别人的公共 subconverter 后端转换会访问不到 `http://subweb`）。
- **公网反代访问**（`subconverter` 在另一台机器，或希望该链接对任何公共后端都通用）：
  - 先将 `subweb` 的 `127.0.0.1:39327` 通过 Nginx / Caddy 反代到 `https://subweb.example.com`。
  - 把 `split.ini` 中的 `clash_rule_base` 改为 `https://subweb.example.com/configs/base.yml`。
  - 把 `VITE_REMOTE_CONFIGS` 中的 `value` 改为 `https://subweb.example.com/configs/split.ini`。

---

### 方式 2：远程 URL 托管（GitHub Raw / Gist / 静态站）

如果你不想在服务器上维护挂载目录，或者想跨多台服务器复用同一套规则，可以把 `base.yml` 和 `split.ini` 放在 GitHub 仓库或 Gist 中：

1. 将 `split.ini` 中的 `clash_rule_base` 改为你的公网 Raw 地址：
   ```ini
   clash_rule_base=https://raw.githubusercontent.com/<your-user>/<your-repo>/<branch>/subweb-configs/base.yml
   ```
2. 在 `VITE_REMOTE_CONFIGS` 中把 `value` 设为 `split.ini` 的 Raw 地址：
   ```text
   https://raw.githubusercontent.com/<your-user>/<your-repo>/<branch>/subweb-configs/split.ini
   ```
3. **前提与注意**：
   - 必须保证你的 **`subconverter` 后端服务器** 能正常访问 `raw.githubusercontent.com`（若后端无法直连，需在 `subconverter` 侧配置代理或使用加速镜像）。
   - GitHub Raw 存在几分钟 CDN 缓存，修改并 `git push` 后可能需要稍等片刻才会拉到最新版本。
   - 修改规则同样**无需重新构建 `subweb` 镜像**。

---

## 三、容器网络连通性检查（Docker & Podman）

当你打算使用 `http://subweb/configs/...` 内网互通方案时，请先确认 `subconverter` 和 `subweb` 在同一个自定义网络（例如 `podnetv6`）中，且后端容器能从内网访问到 `subweb`。

### 1. Podman 环境测试命令

```bash
# 查看 podnetv6 网络中的所有容器名（注意：Podman 模板不支持 .IPv4Address，直接输出 .Name 即可）
podman network inspect podnetv6 --format '{{range .Containers}}{{.Name}}{{"\n"}}{{end}}'

# 查看容器运行状态与所属网络
podman ps --format "table {{.Names}}\t{{.Status}}\t{{.Networks}}"

# 从 subconverter 容器内测试访问 subweb 的运行时配置文件
podman exec subconverter wget -qO- http://subweb/config.js || podman exec subconverter curl -sI http://subweb/config.js
```

脱敏后的预期正常输出示例：
```text
# network inspect 输出包含：
subconverter
subweb
myurls

# podman ps 输出包含：
NAMES         STATUS        NETWORKS
subconverter  Up 2 days     podnetv6
subweb        Up 2 days     podnetv6
myurls        Up 2 days     podnetv6

# exec wget 输出会直接打印 window.__SUB_WEB_CONFIG__ = { ... }
```

### 2. Docker 环境测试命令

```bash
# 查看 podnetv6 网络中的容器名称与内网 IP
docker network inspect podnetv6 --format '{{range .Containers}}{{.Name}} -> {{.IPv4Address}}{{"\n"}}{{end}}'

# 查看容器运行状态与所属网络
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Networks}}"

# 从 subconverter 容器内测试访问 subweb
docker exec subconverter wget -qO- http://subweb/config.js || docker exec subconverter curl -sI http://subweb/config.js
```

### 3. 测试挂载目录是否成功生效

```bash
# Podman
podman exec subconverter wget -qO- http://subweb/configs/base.yml
podman exec subconverter wget -qO- http://subweb/configs/split.ini

# Docker
docker exec subconverter wget -qO- http://subweb/configs/base.yml
docker exec subconverter wget -qO- http://subweb/configs/split.ini
```
如果能完整打印出文件内容，说明挂载与内网通路全部就绪。

---

## 四、规则设计与后续修改说明

### 1. `base.yml` 各字段说明

```yaml
mixed-port: 7890
allow-lan: true
mode: rule
log-level: info
external-controller: 127.0.0.1:9090
```

- **`mixed-port: 7890`**：HTTP + SOCKS5 混合监听端口，配置后无需再写旧式的 `port` 和 `socks-port`。
- **`allow-lan: true`**：允许局域网内其他设备通过你的设备 IP + `7890` 端口使用代理。
- **`mode: rule`**：按规则模式运行（日常使用推荐）。
- **`log-level: info`**：日志级别（可选 `silent` / `error` / `warning` / `info` / `debug`）。注意 Clash/Mihomo 的字段名是 `log-level`，不是 `log`。
- **`external-controller: 127.0.0.1:9090`**：
  - 它**不是自带 Web 界面**，而是客户端/外部控制面板（如 Zashboard、Metacubexd、Yacd）连接内核的 RESTful API 端口。
  - 若由桌面客户端（FlClash、Clash Verge、Throne 等）启动内核，客户端通常会自动接管该字段。
  - 若你在无桌面的 Linux / 路由器上跑内核并希望用另一台电脑上的网页面板控制，请改为 `0.0.0.0:9090` 并加上 `secret: "你的强密码"`。
  - 若确定完全不需要任何外部面板或 API 控制，可以直接删除该行。

### 2. `split.ini` 路由逻辑与后续维护

当前 `split.ini` 的策略组与路由顺序如下：

1. **策略组（对应生成 YAML 的 `proxy-groups`）**：
   - `🚀 节点选择`（`select`）：包含 `♻️ 自动选择`、`DIRECT` 以及全部机场节点（`.*`）。
   - `♻️ 自动选择`（`url-test`）：包含全部机场节点（`.*`），每 300 秒以 `http://www.gstatic.com/generate_204` 测速，容差 50ms。
2. **分流规则顺序（从上到下优先匹配）**：
   1. `geosite/private.yaml` + `[]GEOIP,LAN,no-resolve` → `DIRECT`（局域网与私有地址最先放行）
   2. `geosite/google.yaml` + `geosite/google-cn.yaml` → `🚀 节点选择`（放在 `cn.yaml` 之前，确保 `@cn` 标记的 Google 域名也走代理）
   3. `geosite/cn.yaml` → `DIRECT`（国内域名直接匹配直连，不触发多余 DNS）
   4. `geosite/geolocation-!cn.yaml` → `🚀 节点选择`（常见境外域名直接走代理）
   5. `geoip/cn.yaml` → `DIRECT`（**不加 `no-resolve`**，前面域名未命中时允许解析出真实 IP 再判断是否为国内 IP）
   6. `[]FINAL` → `🚀 节点选择`（兜底走代理）

> **为什么不用原来的 `.mrs` 格式？**  
> `.mrs` 是 Mihomo 专用的二进制压缩格式，`subconverter` 无法在转换阶段解析 `.mrs`；因此这里换成了同仓库 `MetaCubeX/meta-rules-dat` (`meta` 分支) 下的 `.yaml` 文本规则集，配合 `clash-domain:` / `clash-ipcidr:` 声明，能够同时兼容 `subconverter` 和现代 Clash/Mihomo 客户端。

#### 后续常见修改场景
- **新增一类单独分流（例如 OpenAI / Telegram / 流媒体）**：
  1. 若需要单独选节点，先加一行策略组：
     ``custom_proxy_group=🤖 AI 节点`select`[]🚀 节点选择`[]♻️ 自动选择`.*``
  2. 在 `cn.yaml` 之前（或 `geolocation-!cn.yaml` 之前）加对应规则：
     `ruleset=🤖 AI 节点,clash-domain:https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/openai.yaml,86400`
- **想屏蔽某些广告或限制单域名直连/代理**：
  - 直接在对应位置添加官方或个人规则集行；若要引用单条规则，可用 `[]DOMAIN-SUFFIX,example.com`（格式：`ruleset=目标策略组,[]DOMAIN-SUFFIX,域名`）。
- **替换规则源地址（例如换用镜像/CDN）**：
  - 将 `split.ini` 中的 `https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/...` 替换为对应的 CDN 链接即可，改完保存立即生效。

---

## 五、`sub-web` 页面参数与选项全解析

下表与项目源码（[Subconverter.vue](../src/views/Subconverter.vue)、[useSubscription.js](../src/composables/useSubscription.js)）及 `subconverter` 进阶链接规范保持一致：

### 1. 模式设置与基础输入框

| 界面项 | URL 参数 | 作用与使用建议 |
|---|---|---|
| **基础模式 / 进阶模式** | — | **基础模式**：只显示订阅链接与客户端，生成的链接**不带**远程配置、节点过滤和任何进阶开关（仅用后端默认规则）。<br>**进阶模式**（默认）：可使用全部参数；**使用自定义规则必须保持进阶模式**。 |
| **订阅链接** | `url` | 填入机场订阅地址或单个 `ss`/`ssr`/`vmess` 等链接；支持多条合并（每行一条或用 `\|` 分隔）。 |
| **客户端** | `target`（Surge 含 `ver`） | 目标客户端格式（Mihomo / FlClash / Clash Verge 选默认的 `clash` 即可）。 |
| **后端地址** | 链接前缀 | 默认读取 `VITE_SUBCONVERTER_DEFAULT_BACKEND`，也可以临时输入其他后端地址。 |
| **远程配置** | `config` | 选择你在 `VITE_REMOTE_CONFIGS` 配置的规则，或者直接输入/粘贴任意 `.ini` 链接。 |
| **Include** | `include` | 仅**保留**“节点名”匹配该正则的节点（例如 `香港\|新加坡\|日本`）。**只匹配节点名称**，不匹配域名/IP/协议本身。 |
| **Exclude** | `exclude` | **排除**“节点名”匹配该正则的节点（例如 `官网\|剩余\|到期\|测试\|0\.1x`）。 |
| **FileName** | `filename` | 指定导入客户端时显示的配置名称（如 `MyClash`），留空则由后端/客户端默认命名。 |

### 2. `输出为 Node List` 与 `更多选项`

| 界面项 | URL 参数 | 代码默认 | 详细说明与影响 |
|---|---|---|---|
| **输出为 Node List** | `list` | 关 (`false`) | **关**：生成包含全局配置、策略组和分流规则的完整配置文件。<br>**开**：只输出纯节点列表（不含 `proxy-groups` 和 `rules`），仅供客户端 `proxy-providers` 节点池使用。**使用规则 2 时不要勾选**。 |
| **Emoji** | `emoji` | 开 (`true`) | 自动为节点名称添加国家/地区国旗 Emoji。 |
| **跳过证书验证** | `scv` | 开 (`true`) | 给节点写入 `skip-cert-verify: true`。关闭后严格校验节点 TLS 证书（更安全，但自签证书节点会连接失败）。 |
| **启用 UDP** | `udp` | 未指定 (`null`) | **三态逻辑**：页面打开未点过它时，URL 不传 `udp` 参数（沿用原订阅设置）；勾选传 `udp=true`（游戏/语音/QUIC 建议开启）；勾后再取消则显式传 `udp=false`（强制关闭 UDP）。 |
| **节点类型** | `append_type` | 关 (`false`) | 在节点名前加上协议类型标签（如 `[SS]`、`[Trojan]`）。 |
| **排序节点** | `sort` | 关 (`false`) | 按节点名称重新排序；关闭时保留机场原始顺序。 |
| **过滤非法节点** | `fdn` | 关 (`false`) | 丢弃目标客户端不支持的协议或加密方式，防止客户端加载整份配置报错，建议勾选。 |
| **规则展开** | `expand` | 开 (`true`) | **使用规则 2 时的关键开关**：<br>• **勾选（默认）**：后端把规则下载后全部内联写进 YAML 的 `rules:`，MetaCubeX 规则集展开后可达十几万行，配置体积巨大。<br>• **取消勾选**：后端输出轻量的 `rule-providers:` + `RULE-SET`，由 Mihomo 客户端本地缓存并自动更新。**使用 `split.ini` 强烈建议取消勾选**。 |

### 3. `定制功能`、`自定义转换参数（+）` 与底部工具按钮

| 界面项 | URL 参数 / 机制 | 详细说明 |
|---|---|---|
| **Surge.DoH** | `surge.doh=true` | 仅当客户端选择 Surge 时生效，开启 DoH；Clash 客户端无效。 |
| **Clash.DoH** | `clash.doh=true` | 当客户端为 Clash 时，在生成配置的 `dns:` 中注入 DoH 配置。 |
| **网易云** | `insert` | 对应 `subconverter` 的 `insert` 参数（默认 `false`），控制是否插入后端 `pref.ini` 预置的附加节点（早期公共后端常用来塞入网易云解锁节点）。一般保持不勾选。 |
| **添加自定义转换参数（`+`）** | 原样附加 `&k=v` | 可自由添加 `subconverter` 进阶链接参数，常用场景：<br>• `rename`：批量重命名节点（如 `rename=(香港\|HK)@🇭🇰 香港`）<br>• `interval`：覆盖 `rule-providers` / 测速组更新间隔（秒）<br>• `tls13`：为节点开启/关闭 TLS 1.3（`true` / `false`） |
| **上传配置** | `VITE_CONFIG_UPLOAD_API` | 把文本框粘贴的 `.ini` 内容上传到外部托管接口换取临时链接。若部署时 `VITE_CONFIG_UPLOAD_API` 设为 `""`（空），该功能不会可用；使用本文档的**本地挂载**方案可完全替代它且永久生效。 |
| **从 URL 解析** | — | 输入之前生成过的长链接或短链接，反向解析并回填表单的所有选项，方便在此基础上微调重新生成。 |
| **一键导入 Clash** | `clash://install-config?url=...` | 调起本地支持该协议的 Clash 客户端导入订阅（有短链时优先用短链，否则用长链）。 |

---

## 六、使用规则 2 生成订阅的推荐步骤

1. 打开 `sub-web` 页面，保持 **进阶模式**。
2. 在 **订阅链接** 填入你的机场订阅；**客户端** 保持 `Clash`。
3. 在 **远程配置** 下拉中选择 `我的规则` → `通用分流（MetaCubeX）`。
4. 点开 **更多选项**：
   - 保持勾选：`Emoji`、`跳过证书验证`
   - 建议勾选：`过滤非法节点`（需要 UDP 转发可勾选 `启用 UDP`）
   - **取消勾选：`规则展开`**（让后端输出 `rule-providers`，避免生成数 MB 的超大配置）
5. 确认 **输出为 Node List** 为未勾选状态。
6. 点击 **生成订阅链接**（需要短链接再点 **生成短链接**），将链接导入 Mihomo / FlClash / Clash Verge 即可。

### 快速自检生成的配置文件
在浏览器或终端请求一次生成的订阅长链接（或导入客户端查看配置源文件），确认结果同时包含以下 4 块内容即表示完全成功：
1. 顶部包含 `mixed-port: 7890`、`allow-lan: true`、`mode: rule`、`log-level: info`
2. `proxies:` 包含机场解析出的所有节点
3. `proxy-groups:` 包含 `🚀 节点选择`（`select`）和 `♻️ 自动选择`（`url-test`）
4. `rule-providers:` 与 `rules:` 顺序中 `google` / `google-cn` 位于 `cn` 之前，末尾为 `MATCH,🚀 节点选择`
