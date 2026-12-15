import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 前端构建产物直接输出到 web/dist，供 Go 后端 //go:embed web/dist 打进二进制。
// 开发时用 vite dev server（默认 5173），把 /api 代理到本机 8080 的 Go 服务。
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '../web/dist',
    emptyOutDir: true,
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      output: {
        // 拆包：MUI 组件库与 React 运行时各自成块，业务代码改动时它们的缓存不失效
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (/[\\/]node_modules[\\/](@mui|@emotion|react-transition-group)/.test(id)) {
            return 'vendor-mui'
          }
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)/.test(id)) {
            return 'vendor-react'
          }
          return undefined
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: false,
      },
    },
  },
})
