# 网球课记 · 常用命令
#
#   make install   安装前端依赖
#   make web       构建前端（产物输出到 web/dist）
#   make build     构建前端 + 编译 Go 二进制（前端会打进二进制）
#   make run       构建前端后启动服务（:8080）
#   make dev       启动 vite dev server（:5173）+ Go 服务（:8080），前端热更新
#   make check     类型检查 + go vet
#   make docker    构建 Docker 镜像

FRONTEND := frontend
# -buildvcs=false：规避本机 x86_64(Rosetta) Go 调用 xcrun git shim 失败的问题；
# 部署产物不需要 VCS stamping，Docker/原生 arm64 编译也无害。
GOFLAGS  := -trimpath -buildvcs=false

.PHONY: install web build run dev check docker deploy-bin clean

install:
	cd $(FRONTEND) && npm install

web:
	cd $(FRONTEND) && npm run build

# 前端产物由 //go:embed web/dist 打进二进制，所以必须先构建前端
build: web
	go build $(GOFLAGS) -ldflags="-s -w" -o tennis-journal .

run: web
	go run .

# 开发模式：vite dev server 负责前端（:5173），Go 只提供 API（:8080）
dev:
	@echo "· vite dev server → http://localhost:5173"
	@echo "· Go API        → http://localhost:8080"
	@trap 'kill 0' EXIT; \
	(cd $(FRONTEND) && npm run dev) & \
	go run . & \
	wait

check:
	cd $(FRONTEND) && npx tsc -b --pretty false
	go vet .

docker:
	docker build -t tennis-journal:latest .

# NAS 免构建部署包用的双架构二进制（前端已内嵌）
deploy-bin: web
	mkdir -p deploy/bin
	CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build $(GOFLAGS) -ldflags="-s -w" -o deploy/bin/tennis-journal-linux-amd64 .
	CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build $(GOFLAGS) -ldflags="-s -w" -o deploy/bin/tennis-journal-linux-arm64 .
	@echo "已生成 deploy/bin/tennis-journal-linux-{amd64,arm64}"

clean:
	rm -f tennis-journal
	rm -rf $(FRONTEND)/node_modules $(FRONTEND)/tsconfig.tsbuildinfo web/dist
