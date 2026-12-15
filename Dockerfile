# 网球课记 · 后端镜像（Go + PostgreSQL）
# 前端是 React（Vite）工程：先在 node 阶段构建成静态资源，再由 Go 通过
# //go:embed web/dist 打进二进制，运行镜像里只需要一个可执行文件。
# syntax=docker/dockerfile:1

# ---------- 阶段 1：构建前端 ----------
FROM node:22-alpine AS web
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./frontend/
RUN cd frontend && npm ci --no-audit --no-fund
COPY frontend/ ./frontend/
# vite.config.ts 的 outDir 指向 ../web/dist，即 /src/web/dist
RUN cd frontend && npm run build

# ---------- 阶段 2：构建后端 ----------
FROM golang:1.24-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
# 用阶段 1 的产物覆盖构建上下文里可能存在的旧产物
COPY --from=web /src/web/dist ./web/dist
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/tennis-journal .

# ---------- 阶段 3：运行 ----------
FROM alpine:3.20
LABEL org.opencontainers.image.title="tennis-journal" \
      org.opencontainers.image.description="网球课程与订场记录（Go + PostgreSQL）"

RUN addgroup -g 10001 -S app && adduser -u 10001 -S -G app -H app

WORKDIR /app
COPY --from=build /out/tennis-journal /app/tennis-journal

USER app
ENV PORT=8080
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" > /dev/null || exit 1

ENTRYPOINT ["/app/tennis-journal"]
