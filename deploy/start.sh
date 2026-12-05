#!/bin/sh
# 容器启动脚本：按架构挑预编译二进制，复制到容器可写层并补执行位后启动。
# 之所以复制而不是直接运行挂载的文件，是因为通过 SMB / 网盘上传的文件可能丢掉 x 权限位。
set -e

arch="$(uname -m)"
case "$arch" in
  x86_64 | amd64) bin=amd64 ;;
  aarch64 | arm64) bin=arm64 ;;
  *)
    echo "不支持的 CPU 架构：$arch" >&2
    exit 1
    ;;
esac

src="/opt/bin/tennis-journal-linux-$bin"
if [ ! -f "$src" ]; then
  echo "找不到二进制：$src" >&2
  echo "请确认已把 deploy/bin 挂载到容器的 /opt/bin" >&2
  exit 1
fi

cp "$src" /tmp/tennis-journal
chmod +x /tmp/tennis-journal
echo "tennis-journal 启动（linux/$bin）"
exec /tmp/tennis-journal
