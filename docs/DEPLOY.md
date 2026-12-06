# sub-web（`feat/sub-store-convert` 分支）部署与使用文档

本文档面向 **`feat/sub-store-convert`** 分支，说明如何配合 `sub-store-convert`（替代原 C++ `subconverter`）及 `MyUrls` 部署、配置与日常维护。

---

## 一、本分支相对 `feat/ghcr-static` 的改动

1. **客户端列表精简与新协议对齐**（[src/config/client-types.js](../src/config/client-types.js)）
   - 新增主流客户端目标：**`Mihomo (Clash.Meta)`（`mihomo`）**、**`Stash`（`stash`）**、**`Shadowrocket`（`shadowrocket`）**、**`Egern`（`egern`）**、**`URI`（`uri`）**、**`JSON`（`json`）**。
   - 保留 `Clash`、`sing-box`、`Surge`、`Surge3`、`Loon`、`QuantumultX`、`Surfboard`、`V2Ray`。
   - 移除已过时目标（`Mellow`、`ClashR`、`Quantumult`、`ss`、`ssd`、`sssub`、`ssr`、`Trojan`）。
   - **重要提示**：如果节点包含 VLESS Reality、Hysteria2、TUIC、AnyTLS 等新协议，客户端请选择 **`Mihomo (Clash.Meta)`** 或 **`sing-box`**，避免选旧版 `Clash` 被内核规则过滤掉。
2. **后端版本号解析兼容**（[src/utils/formatters.js](../src/utils/formatters.js)）
   - `formatVersion` 同时识别 `subconverter` 与 `sub-store-convert` 返回的 `/version` 格式。
3. **参数透传对齐**（[src/composables/useSubscription.js](../src/composables/useSubscription.js)）
   - `mihomo` 与 `stash` 与 `clash` 一样传递 `clash.doh`、`new_name` 等选项。
4. **模板示例与 Compose 联动**
   - 新增精简 YAML 模板示例：[subweb-configs/split.yaml](../subweb-configs/split.yaml)（原 [subweb-configs/split.ini](../subweb-configs/split.ini) 与 [subweb-configs/base.yml](../subweb-configs/base.yml) 仍完全可用）。
   - CI 同时构建并推送多架构镜像 `ghcr.io/bupt-backup-lab/sub-web:feat-sub-store-convert`（以及静态包 Artifact `sub-web-dist-tarball`）。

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
      # DEFAULT_CONFIG: "local://default.yaml"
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
      # 支持混合填入 .ini（含原有 ACL4SSR / split.ini）或 .yaml / .json 模板，也支持 local://xxx.yaml
      VITE_REMOTE_CONFIGS: '[{"label":"Clash / Mihomo 规则","options":[{"label":"通用 YAML 模板（内置）","value":"local://default.yaml"},{"label":"ACL4SSR 默认","value":"https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online.ini"},{"label":"ACL4SSR 精简","value":"https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online_Mini.ini"}]}]'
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
| `VITE_REMOTE_CONFIGS` | 自定义远程配置下拉列表 JSON（支持 `.ini`、`.yaml`、`.json` URL 或 `local://` 名称） | 见上文示例 |
| `VITE_CONFIG_UPLOAD_API` | 配置上传接口（建议留空） | `""` |
| `VITE_USE_STORAGE` | 是否本地记住订阅链接 | `"true"` |
| `VITE_CACHE_TTL` | 本地缓存秒数 | `"86400"` |
| `VITE_PROJECT` | 右上角 GitHub 项目跳转链接 | `https://github.com/bupt-backup-lab/sub-web` |
| `VITE_BACKEND_RELEASE` | 后端仓库/发布页跳转链接 | `https://github.com/bupt-backup-lab/sub-store-convert` |

---

## 四、使用技巧与日常维护

1. **客户端选择建议**
   - Clash Verge Rev / FlClash / Mihomo Party / Stash 等：在界面「客户端」下拉框选 **`Mihomo (Clash.Meta)`**（或 `Stash`）。
   - sing-box（SFA/SFM/SFI）：选 **`sing-box`**。
   - **规则展开开关**：使用 Clash/Mihomo 时，默认不勾选「规则展开」（`expand=false`），后端会生成轻量 `rule-providers`，由客户端自行缓存规则；如需要把全部规则直接写死进配置文件（例如 Surge/Loon 或离线场景），勾选「规则展开」（`expand=true`）即可。
2. **使用自定义精简模板**
   - 可以把 `split.yaml` 放到宿主机挂载目录 `./configs/split.yaml`，然后在 `VITE_REMOTE_CONFIGS` 中把 `value` 填成 `"local://split.yaml"`，或者填入托管在 GitHub/Nginx 上的 `.yaml` / `.json` / `.ini` 直链。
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
