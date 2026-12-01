# sub-web 容器化、静态部署与维护指南

本文档说明 `feat/ghcr-static` 分支的全部运行时环境变量、远程规则配置、静态产物使用方式以及日常升级与维护。

---

## 一、本分支改动内容

1. **GitHub Packages (GHCR) 多架构镜像**（`.github/workflows/docker-build-push.yml`）
   - 保留 `linux/amd64` 与 `linux/arm64` 双架构。
   - 推送至 `ghcr.io/bupt-backup-lab/sub-web`（分支标签 `:feat-ghcr-static`，合并 `master` 后为 `:latest`）。
2. **远程规则支持环境变量配置**（`src/config/remote-configs.js`、`docker/40-subweb-config.sh`）
   - 新增 `VITE_REMOTE_CONFIGS` 运行时环境变量，可在 `docker-compose` 的 `environment:` 中通过 JSON 自定义「远程配置」下拉菜单，无需改代码重编译。
3. **纯静态压缩包自动构建**（`.github/workflows/build.yml`）
   - 每次构建除 Docker 镜像外，还会产出 `sub-web-dist.tar.gz`（Artifact 名：`sub-web-dist-tarball`，保留 30 天）。

> **首次部署提示**：请在 GitHub **Packages** 页面将 `sub-web` 可见性设为 **Public**。

---

## 二、全部运行时环境变量

镜像启动时会通过 `docker/40-subweb-config.sh` 将以下环境变量动态写入 `/usr/share/nginx/html/config.js`，直接改 `docker-compose` 的 `environment:` 并重建容器即可生效：

| 变量名 | 说明 | 示例值 |
| :--- | :--- | :--- |
| `VITE_SUBCONVERTER_DEFAULT_BACKEND` | 默认转换后端（必须填公网 `https://` 域名，自动补全 `/sub?`） | `https://sub.example.com` |
| `VITE_MYURLS_API` | 短链接 API（末尾带 `/short`） | `https://s.example.com/short` |
| `VITE_REMOTE_CONFIGS` | 自定义远程规则 JSON（支持分组格式或扁平 `[{label,value}]` 数组；留空或无效 JSON 时回退默认列表） | 见下文示例 |
| `VITE_CONFIG_UPLOAD_API` | 配置文件上传后端（建议留空避免走第三方托管） | `""` |
| `VITE_USE_STORAGE` | 是否在浏览器本地记住输入与选择 | `"true"` |
| `VITE_CACHE_TTL` | 浏览器本地缓存秒数 | `"86400"` |
| `VITE_PROJECT` | 右上角项目地址 | `https://github.com/bupt-backup-lab/sub-web` |
| `VITE_BOT_LINK` | 社区链接 | `""` |
| `VITE_BACKEND_RELEASE` | 后端发布页链接 | `""` |
| `VITE_SUBCONVERTER_REMOTE_CONFIG` | 远程配置示例链接 | `""` |
| `VITE_SUBCONVERTER_DOC_ADVANCED` | 进阶文档链接 | `""` |

### `VITE_REMOTE_CONFIGS` 写法示例

**1. 分组格式（推荐）：**
```yaml
VITE_REMOTE_CONFIGS: '[{"label":"Clash 规则","options":[{"label":"ACL4SSR 默认","value":"https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online.ini"},{"label":"精简规则","value":"https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online_Mini.ini"}]}]'
```

**2. 扁平格式（自动归入 `Custom` 分组）：**
```yaml
VITE_REMOTE_CONFIGS: '[{"label":"ACL4SSR 默认","value":"https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online.ini"}]'
```

---

## 三、部署方式

### 方式 1：Docker / Podman 容器（推荐，配合宿主机 Nginx）

```yaml
  subweb:
    image: ghcr.io/bupt-backup-lab/sub-web:feat-ghcr-static
    container_name: subweb
    restart: always
    environment:
      VITE_SUBCONVERTER_DEFAULT_BACKEND: "https://sub.example.com"
      VITE_MYURLS_API: "https://s.example.com/short"
      VITE_CONFIG_UPLOAD_API: ""
      VITE_USE_STORAGE: "true"
      VITE_CACHE_TTL: "86400"
      VITE_REMOTE_CONFIGS: '[{"label":"我的规则","options":[{"label":"ACL4SSR","value":"https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online.ini"}]}]'
    ports:
      - "127.0.0.1:8080:80"
    networks:
      - web-net
```

### 方式 2：纯静态文件（放入宿主机 Nginx 或 Cloudflare Pages）

1. 从 GitHub Actions 的 `Build` 流水线下载 `sub-web-dist-tarball`，解压到例如 `/var/www/sub-web/`。
2. 在该目录下编辑 `config.js`：
   ```js
   window.__SUB_WEB_CONFIG__ = {
     VITE_SUBCONVERTER_DEFAULT_BACKEND: "https://sub.example.com",
     VITE_MYURLS_API: "https://s.example.com/short",
     VITE_CONFIG_UPLOAD_API: "",
     VITE_USE_STORAGE: "true",
     VITE_CACHE_TTL: "86400",
     VITE_REMOTE_CONFIGS: '[{"label":"我的规则","options":[{"label":"ACL4SSR","value":"https://raw.githubusercontent.com/ACL4SSR/ACL4SSR/master/Clash/config/ACL4SSR_Online.ini"}]}]'
   }
   ```
3. 宿主机 Nginx 配置（注意禁用 `config.js` 强缓存）：
   ```nginx
   server {
       listen 80;
       server_name subweb.example.com;
       root /var/www/sub-web;
       index index.html;

       location / {
           try_files $uri $uri/ /index.html;
       }

       location = /config.js {
           add_header Cache-Control "no-cache";
       }
   }
   ```

---

## 四、升级、更新与维护

1. **更新容器配置**：修改 `compose.yaml` 中环境变量后执行 `docker compose up -d`（容器重启即自动重写 `config.js`）。
2. **升级镜像版本**：
   ```bash
   docker compose pull subweb && docker compose up -d subweb
   ```
3. **检查注入结果**：若修改环境变量后界面未生效，可直接查看容器内生成的 `config.js`：
   ```bash
   docker exec subweb cat /usr/share/nginx/html/config.js
   ```
   若文件内容正确但浏览器仍旧，按 `Ctrl+F5` 强制刷新即可。
4. **注意域名规范**：所有前端、后端、短链域名均不可含下划线 `_`，且必须统一使用 `https://`。
