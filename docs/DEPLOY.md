# sub-web 容器化与静态部署说明

本文档说明 `feat/ghcr-static` 分支的改动内容、全部运行时环境变量，以及与 `MyUrls` / `subconverter` 配合使用的 `docker-compose` 方案。

---

## 一、本分支改动内容

1. **推送到 GitHub Packages (GHCR)**（`.github/workflows/docker-build-push.yml`）
   - 保留 `linux/amd64` 与 `linux/arm64` 双架构。
   - 使用仓库内置 `GITHUB_TOKEN` 自动推送至 `ghcr.io/bupt-backup-lab/sub-web`。
   - `feat/ghcr-static` 分支推送会产出 `:feat-ghcr-static` 标签，合并到 `master` 后会产出 `:latest` 标签。
2. **静态产物归档**（`.github/workflows/build.yml`）
   - 构建完成后除保留原有 `dist-24.x` 产物外，额外生成 `sub-web-dist.tar.gz`（Artifact 名为 `sub-web-dist-tarball`，保留 30 天），方便直接解压放入已有 Nginx 或托管到 Cloudflare Pages。

> **注意**：首次构建完成后，请到 GitHub **Packages** 页面将 `sub-web` 的包可见性设为 **Public**，服务器即可直接拉取镜像。

---

## 二、全部运行时环境变量（无需修改代码或 `.env` 文件）

镜像内置 `docker/40-subweb-config.sh`，会在容器启动时自动把以下环境变量写入 `/usr/share/nginx/html/config.js`，直接在 `docker-compose.yaml` 的 `environment:` 中修改并重启容器即可生效：

| 环境变量 | 说明 | 示例值 |
| :--- | :--- | :--- |
| `VITE_SUBCONVERTER_DEFAULT_BACKEND` | 默认订阅转换后端地址（必须为公网 `https://`） | `https://sub.example.com` |
| `VITE_MYURLS_API` | 短链接服务接口（末尾需带 `/short`） | `https://s.example.com/short` |
| `VITE_CONFIG_UPLOAD_API` | 配置上传接口（建议留空禁用第三方托管） | `""` |
| `VITE_USE_STORAGE` | 是否在浏览器本地缓存表单状态 | `"true"` |
| `VITE_CACHE_TTL` | 浏览器本地缓存秒数 | `"86400"` |
| `VITE_PROJECT` | 右上角项目链接（可选） | `https://github.com/bupt-backup-lab/sub-web` |
| `VITE_BOT_LINK` | 社区链接（可选） | `""` |
| `VITE_BACKEND_RELEASE` | 后端版本页面链接（可选） | `""` |
| `VITE_SUBCONVERTER_REMOTE_CONFIG` | 远程配置示例链接（可选） | `""` |
| `VITE_SUBCONVERTER_DOC_ADVANCED` | 进阶文档链接（可选） | `""` |

---

## 三、两种部署方式

### 方式 1：直接使用 GHCR 容器镜像（推荐）

`sub-web` 镜像本身就是极轻量的 `nginx:1.24-alpine` 静态服务器，在 `web-net` 内网中通过服务名 `subweb:80` 暴露给统一 Nginx 或 Cloudflare Tunnel：

```yaml
  subweb:
    image: ghcr.io/bupt-backup-lab/sub-web:latest
    container_name: subweb
    restart: always
    environment:
      VITE_SUBCONVERTER_DEFAULT_BACKEND: "https://sub.example.com"
      VITE_MYURLS_API: "https://s.example.com/short"
      VITE_CONFIG_UPLOAD_API: ""
      VITE_USE_STORAGE: "true"
      VITE_CACHE_TTL: "86400"
    networks:
      - web-net
```

### 方式 2：纯静态文件部署（放入已有 Nginx 或 Cloudflare Pages）

1. 在 GitHub Actions 的 `Build` 任务中下载 `sub-web-dist-tarball`，解压 `sub-web-dist.tar.gz` 到静态目录（例如 `/var/www/sub-web`）。
2. 在该目录下创建或覆盖 `config.js`：
   ```js
   window.__SUB_WEB_CONFIG__ = {
     VITE_SUBCONVERTER_DEFAULT_BACKEND: "https://sub.example.com",
     VITE_MYURLS_API: "https://s.example.com/short",
     VITE_CONFIG_UPLOAD_API: "",
     VITE_USE_STORAGE: "true",
     VITE_CACHE_TTL: "86400"
   }
   ```
3. Nginx 配置片段（注意禁用 `config.js` 强缓存）：
   ```nginx
   server {
       listen 80;
       server_name web.example.com;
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
