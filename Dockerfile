# 网球课记 · 后端镜像（Go + PostgreSQL）
# 前端与 schema.sql 已通过 go:embed 打进二进制，运行镜像里只需要一个可执行文件。
# syntax=docker/dockerfile:1

FROM golang:1.24-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/tennis-journal .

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
