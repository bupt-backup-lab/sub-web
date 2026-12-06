# sub-web（`feat/sub-store-convert` 分支）部署与使用文档

本文档面向 **`feat/sub-store-convert`** 分支，说明如何配合 `sub-store-convert`（替代原 C++ `subconverter`）及 `MyUrls` 部署、配置与日常维护。

---

## 一、本分支相对 `feat/ghcr-static` 的改动

1. **客户端列表精简、默认切换为 `Mihomo (Clash.Meta)` 且 `sing-box` 排第二**（[src/config/client-types.js](../src/config/client-types.js)、[src/config/constants.js](../src/config/constants.js)）
   - 将 **`Mihomo (Clash.Meta)`（`mihomo`）** 置顶为下拉框第一项并设为默认客户端，**`sing-box`** 紧随其后排在第二位，开箱即支持 VLESS Reality、Hysteria2、TUIC、AnyTLS、SS-2022 等现代协议。
   - 新增主流目标：`Stash`、`Shadowrocket`、`Egern`、`URI`、`JSON`；保留 `Clash`（传统内核）、`sing-box`（1.14 规范）、`Surge`、`Surge3`、`Loon`、`QuantumultX`、`Surfboard`、`V2Ray`。
   - 移除已过时目标（`Mellow`、`ClashR`、`Quantumult`、`ss`、`ssd`、`sssub`、`ssr`、`Trojan`）。
2. **远程配置支持一键清空、自动联动选中与本地模板直填**（[src/views/Subconverter.vue](../src/views/Subconverter.vue)、[src/config/remote-configs.js](../src/config/remote-configs.js)）
   - 「远程配置」下拉框启用 `clearable`（鼠标悬停可点击右侧 `×` 一键撤销清空）及 `allow-create`（可直接输入任意远程配置 URL 或 `local://文件名`）。
   - 支持按当前选中的客户端过滤模板选项（选项可带 `"targets": ["mihomo", ...]` 字段）：选 **`Mihomo`** 时自动选中 `local://mihomo-universal.yaml`，切换为 **`sing-box`** 时自动切换为 `local://singbox-universal.json`（同时隐藏不兼容模板；手动点 `×` 取消后在当前客户端下会保持留空，不会强制回填）。
3. **后端版本号解析与参数对齐**（[src/utils/formatters.js](../src/utils/formatters.js)、[src/composables/useSubscription.js](../src/composables/useSubscription.js)）
   - `formatVersion` 同时识别 `subconverter` 与 `sub-store-convert` 返回的 `/version` 格式。
   - `mihomo` 与 `stash` 与 `clash` 一样传递 `clash.doh`、`new_name` 等选项。
   - 进阶模式下的 `Emoji` 选项默认关闭（`emoji: false`，不添加并剥离国旗 Emoji；如需国旗可在「更多选项」中手动勾选）。
   - 进阶模式新增 **「GitHub 代理」** 输入框（对应参数 `gh_proxy`），支持用户填写自己的 GitHub 反代前缀（如 `https://gh.example.com/`），会自动持久化缓存在浏览器 `localStorage`（键名 `ghProxy`）中以便下次打开继续使用；填写后后端会为 Clash/Mihomo `rule-providers` 与 sing-box `rule_set`/`external_ui_download_url` 自动加前缀并切换 sing-box 规则下载为直连加速。
4. **模板示例与 Compose 联动**
   - 新增内置通用模板与本地副本：[subweb-configs/mihomo-universal.yaml](../subweb-configs/mihomo-universal.yaml)（默认对 REALITY 节点启用 `support-x25519mlkem768: true`，自动清理 IPv6 `server` 方括号）、[subweb-configs/singbox-universal.json](../subweb-configs/singbox-universal.json)（两者均仅保留 `节点选择` 与 `自动选择` 两个无 Emoji 策略组、默认关闭国旗 Emoji，且 sing-box 默认通过 `proxy-http` 经由 `节点选择` 拉取 `.srs` 规则集以避免直连被重置导致启动失败）、[subweb-configs/split.yaml](../subweb-configs/split.yaml)，并在默认「远程配置」下拉顶部预置 `local://mihomo-universal.yaml`（Mihomo/Clash/Stash 可见）与 `local://singbox-universal.json`（仅 sing-box 可见），原 [subweb-configs/split.ini](../subweb-configs/split.ini) 与 [subweb-configs/base.yml](../subweb-configs/base.yml) 仍完全可用。
   - CI 同时构建并推送多架构镜像 `ghcr.io/bupt-backup-lab/sub-web:feat-sub-store-convert`（以及静态包 Artifact `sub-web-dist-tarball`）。
5. **支持的协议与订阅互转范围**
   - 支持把 **Base64 订阅 / `ssd://` / 单节点 URI（`ss`、`ssr`、`vmess`、`vless`、`trojan`、`hysteria`、`hysteria2`、`tuic`、`anytls`、`wireguard`、`mieru`、`socks5`、`http`）/ Clash YAML / Surge / Loon / Quantumult X 配置**（支持多条订阅 `|` 合并）互转为各主流客户端配置或纯节点列表。
   - 边界说明：目标客户端不支持的协议会被自动跳过（例如旧版 `Clash` 会过滤 VLESS Reality、Hysteria2、TUIC、AnyTLS、SS-2022，请选默认的 **`Mihomo (Clash.Meta)`**）；另外 **`sing-box` 完整 JSON 暂不能直接作为源订阅输入反向互转**。完整矩阵见 [sub-store-convert 文档](https://github.com/bupt-backup-lab/sub-store-convert/blob/feat/subconverter-compat/docs/DEPLOY.md)。

> **首次部署提示**：请在 GitHub **Packages** 页面确认 `sub-web` 与 `sub-store-convert` 包可见性为 **Public**（或已配置拉取凭据）。

---

## 二、全套 Compose 示例（替换 `subconverter`，保留 `myurls`）

`MyUrls` 仅负责长链接缩短与 `302` 跳转，与转换后端无耦合，**现有 `ghcr.io/bupt-backup-lab/myurls:feat/ghcr-sqlite-cors` 无需任何改造**，直接保留即可；只需把原来的 `subconverter` 容器替换为 `sub-store-convert`（注意容器内端口已由 `25500` 变为 **`3000`**）：

```yaml
services:
  # 1. 替代原 ghcr.io/metacubex/subconverter
  # 源码：https://github.com/bupt-backup-lab/sub-store-convert/tree/feat/subconverter-compat
  # 文档：https://github.com/bupt-backup-lab/sub-store-convert/blob/feat/subconverter-compat/docs/DEPLOY.md
  sub-store-convert:
    image: ghcr.io/bupt-backup-lab/sub-store-convert:feat-subconverter-compat
    container_name: sub-store-convert
    restart: always
    environment:
      PORT: "3000"
      CONFIG_DIR: /app/configs
      # 可选：当订阅请求未带 ?config= 且未指定 ?list=true 时使用的默认模板
      # DEFAULT_CONFIG: "local://mihomo-universal.yaml"
    ports:
      - "127.0.0.1:3000:3000"
    volumes:
      # 可选：挂载宿主机自定义 .ini / .yaml / .json 模板目录，可通过 ?config=local://xxx.yaml 引用
      - ./configs:/app/configs:ro
    networks:
      - web-net

  # 2. 新分支 sub-web
  # 源码：https://github.com/bupt-backup-lab/sub-web/tree/feat/sub-store-convert
  subweb:
    image: ghcr.io/bupt-backup-lab/sub-web:feat-sub-store-convert
    container_name: subweb
    restart: always
    environment:
      VITE_SUBCONVERTER_DEFAULT_BACKEND: "https://sub.example.com"
      VITE_MYURLS_API: "https://s.example.com/short"
      VITE_CONFIG_UPLOAD_API: ""
      VITE_USE_STORAGE: "true"
      VITE_CACHE_TTL: "86400"
      # 若不配置 VITE_REMOTE_CONFIGS，前端会自动使用内置默认列表（已含本地模板与 targets 联动过滤）；
      # 如需自定义，可按需加上 "targets" 控制在哪些客户端下显示：
      VITE_REMOTE_CONFIGS: '[{"label":"内置通用模板","options":[{"label":"Mihomo 通用模板（TUN + Fake-IP + MRS）","value":"local://mihomo-universal.yaml","targets":["mihomo","clash","stash"]},{"label":"sing-box 1.14 通用模板（TUN + Fake-IP + SRS）","value":"local://singbox-universal.json","targets":["singbox"]}]},{"label":"Clash / Mihomo 规则","options":[{"label":"ACL4SSR 默认","value":"https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online.ini","targets":["mihomo","clash","stash"]},{"label":"ACL4SSR 精简","value":"https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online_Mini.ini","targets":["mihomo","clash","stash"]}]}]'
    ports:
      - "127.0.0.1:8081:80"
    networks:
      - web-net

  # 3. 原有 myurls（无需任何修改）
  myurls:
    image: ghcr.io/bupt-backup-lab/myurls:feat/ghcr-sqlite-cors
    container_name: myurls
    restart: always
    environment:
      MYURLS_PORT: "8080"
      MYURLS_PROTO: "https"
      MYURLS_DOMAIN: "s.example.com"
      MYURLS_STORAGE_TYPE: "sqlite"
      MYURLS_STORAGE_SQLITE_FILE: "/app/data/myurls.db"
      MYURLS_STORAGE_CACHE_ENABLED: "true"
      MYURLS_STORAGE_CACHE_SIZE: "128"
      MYURLS_STORAGE_CACHE_TTL: "300"
      MYURLS_CORS_ALLOW_ORIGIN: "*"
    ports:
      - "127.0.0.1:8080:8080"
    volumes:
      - ./data/myurls/db:/app/data
      - ./data/myurls/logs:/app/logs
    networks:
      - web-net
```

> 宿主机 Nginx / Cloudflare Tunnel 反代时，分别将转换域名（`https://sub.example.com`）、短链域名（`https://s.example.com`）与前端域名反代到对应的本地监听端口即可。

---

## 三、全部运行时环境变量

与 `feat/ghcr-static` 完全一致，容器启动时通过 `docker/40-subweb-config.sh` 写入 `/usr/share/nginx/html/config.js`：

| 变量名 | 说明 | 示例值 |
| :--- | :--- | :--- |
| `VITE_SUBCONVERTER_DEFAULT_BACKEND` | 默认转换后端（自动补全 `/sub?`） | `https://sub.example.com` |
| `VITE_MYURLS_API` | 短链接 API（末尾带 `/short`） | `https://s.example.com/short` |
| `VITE_REMOTE_CONFIGS` | 自定义远程配置下拉列表 JSON（支持 `.ini`、`.yaml`、`.json` URL 或 `local://` 名称；每个选项可附带 `"targets": ["mihomo"]` 按客户端过滤） | 见上文示例 |
| `VITE_CONFIG_UPLOAD_API` | 配置上传接口（建议留空） | `""` |
| `VITE_USE_STORAGE` | 是否用浏览器 `localStorage` 记住「订阅链接」输入框内容（非 Cookie） | `"true"` |
| `VITE_CACHE_TTL` | 浏览器 `localStorage` 缓存秒数（如 `86400` = 24 小时；未设置时代码默认 `3600` 秒） | `"86400"` |
| `VITE_PROJECT` | 右上角 GitHub 项目跳转链接 | `https://github.com/bupt-backup-lab/sub-web` |
| `VITE_BACKEND_RELEASE` | 后端仓库/发布页跳转链接 | `https://github.com/bupt-backup-lab/sub-store-convert` |

---

## 四、如何使用本地模板与日常维护

1. **客户端选择建议**
   - Clash Verge Rev / FlClash / Mihomo Party / Stash 等：保持默认的 **`Mihomo (Clash.Meta)`**（或选 `Stash`）。
   - sing-box（1.14，SFA/SFM/SFI）：选 **`sing-box`**。
   - **规则展开开关**：使用 Clash/Mihomo 时，默认不勾选「规则展开」（`expand=false`），后端会生成轻量 `rule-providers`，由客户端自行缓存规则；如需要把全部规则直接写死进配置文件（例如 Surge/Loon 或离线场景），勾选「规则展开」（`expand=true`）即可。
2. **使用本地模板的两种方式（改完即生效，无需重建镜像）**
   - **方式 A：挂载到 `sub-store-convert`（推荐，最快）**
     1. 把你的 `.yaml` / `.json` / `.ini`（如 `split.yaml`、`split.ini`、`base.yml`）放进宿主机 `./configs/` 目录，并确保 Compose 中给 `sub-store-convert` 挂了 `- ./configs:/app/configs:ro`（Podman 开启 SELinux 时写 `:ro,Z`）。
     2. 如果 `.ini` 里引用了本地基础模板，把 `clash_rule_base=...` 写成 `clash_rule_base=local://base.yml`。
     3. 在 `subweb` 页面「远程配置」下拉框**直接输入 `local://split.yaml` 并回车**，或者把 `"value": "local://split.yaml"` 写进 `VITE_REMOTE_CONFIGS` 环境变量。
     4. 若想撤销已选的远程配置，悬停在「远程配置」输入框右侧点 `×` 即可清空；清空后如果不传 `config=`，后端会使用 `DEFAULT_CONFIG`（若已设置）或内置基础配置。
     5. **随时覆盖内置模板且不影响镜像升级追更**：由于 `sub-store-convert` 会**优先读取宿主机挂载的 `/app/configs`**，你在 `./configs/` 里放同名文件（例如 `./configs/mihomo-universal.yaml`）就会覆盖镜像内置模板，修改后无需重启容器、重新拉订阅即时生效；升级镜像后宿主机挂载的文件也依然保留。
   - **方式 B：挂载到 `subweb` 的 Nginx（兼容传统 URL 方式）**
     - 在 `subweb` 容器增加 `- ./subweb-configs:/usr/share/nginx/html/configs:ro`（不会覆盖前端页面和 `config.js`），然后通过 `http://subweb/configs/split.ini` 或公网反代 `https://.../configs/split.ini` 引用。
3. **清除页面保存的订阅链接与 GitHub 代理缓存**：
   - 「订阅链接」输入框内容保存在浏览器的 **`localStorage`**（键名 `sourceSubUrl`，受 `VITE_CACHE_TTL` 秒数控制），**不是 Cookie**；仅清除 Cookie 不会清掉它，需在浏览器清除「站点数据 / Local Storage」或将 `VITE_USE_STORAGE` 设为 `"false"`。
   - **「GitHub 代理」** 输入框内容保存在浏览器的 `localStorage`（键名 `ghProxy`，默认长期缓存 `365 天`），下次打开网页会自动回填；在输入框内点右侧清空按钮 `×` 即可立即删除缓存。
4. **更新镜像后旧浏览器仍显示旧页面**：
   - 清除 Cookie 和 `localStorage` **不会**清除浏览器的 **HTTP 磁盘缓存**（或历史版本遗留的 Service Worker）。
   - 本分支已在 [docker/nginx.conf](../docker/nginx.conf) 为 `index.html` 与 `config.js` 加上 `Cache-Control: no-cache, no-store, must-revalidate`；对之前已被旧浏览器缓存的站点，需按 `Ctrl+F5` 强制刷新（或清除「缓存的图片和文件」，并在 `F12` → `Application` → `Service Workers` 中注销旧版遗留 Worker）。
3. **升级镜像（Podman / Docker）**
   ```bash
   podman compose pull sub-store-convert subweb
   podman compose up -d sub-store-convert subweb
   ```
4. **排查配置注入**
   ```bash
   podman exec subweb cat /usr/share/nginx/html/config.js
   ```
   若页面旧缓存未刷新，按 `Ctrl+F5` 强制刷新即可。
