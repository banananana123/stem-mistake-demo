#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

# 1. Load environment variables
if [ -f .env ]; then
  set -a
  source .env
  set +a
else
  echo "⚠️  未找到 .env 檔案，建議先執行: cp .env.example .env 並填入 GEMINI_API_KEY"
fi

# 2. Parse optional flags (--demo, --tunnel)
START_TUNNEL=false
for arg in "$@"; do
  case $arg in
    --demo)
      export DEMO_MODE="true"
      export NEXT_PUBLIC_DEMO_MODE="true"
      echo "🎓 已啟用學習分享會展示模式 (DEMO_MODE=true)"
      ;;
    --tunnel)
      START_TUNNEL=true
      ;;
  esac
done

# 3. Ensure Node.js is in PATH (support nvm)
if ! command -v node >/dev/null 2>&1; then
  if [ -d "$HOME/.nvm/versions/node" ]; then
    LATEST_NODE_DIR=$(ls -1d "$HOME/.nvm/versions/node"/* | tail -n 1)
    export PATH="$LATEST_NODE_DIR/bin:$PATH"
  fi
fi

# Cleanup trap on Ctrl+C
BACKEND_PID=""
FRONTEND_PID=""
cleanup() {
  echo ""
  echo "🛑 正在關閉前後端服務..."
  [ -n "$FRONTEND_PID" ] && kill "$FRONTEND_PID" 2>/dev/null || true
  [ -n "$BACKEND_PID" ] && kill "$BACKEND_PID" 2>/dev/null || true
  exit 0
}
trap cleanup INT TERM

# 4. Start FastAPI Backend (port 8000)
echo "🚀 啟動 FastAPI 後端 (http://127.0.0.1:8000)..."
./.venv/bin/uvicorn backend.main:app --host 127.0.0.1 --port 8000 > /tmp/stem_backend.log 2>&1 &
BACKEND_PID=$!

# 5. Start Next.js Frontend (port 3000)
# Note: next.config.js automatically proxies /api/* and /uploads/* to http://127.0.0.1:8000
echo "🚀 啟動 Next.js 前端 (http://localhost:3000)..."
if [ -d "frontend/.next" ]; then
  npm --prefix frontend run start -- -p 3000 > /tmp/stem_frontend.log 2>&1 &
else
  npm --prefix frontend run dev > /tmp/stem_frontend.log 2>&1 &
fi
FRONTEND_PID=$!

sleep 2
echo ""
echo "✅ 系統已就緒！"
echo "   - 本地訪問地址: http://localhost:3000"
echo "   - 後端 API 文件: http://127.0.0.1:8000/docs"
echo "   - 後端日誌: /tmp/stem_backend.log | 前端日誌: /tmp/stem_frontend.log"
echo ""

# 6. Optional Cloudflare Tunnel
if [ "$START_TUNNEL" = true ]; then
  if command -v cloudflared >/dev/null 2>&1; then
    echo "🌐 正在開啟 Cloudflare Tunnel 穿透至 http://localhost:3000..."
    cloudflared tunnel --url http://localhost:3000
  else
    echo "❌ 未安裝 cloudflared，請先執行: brew install cloudflared"
    wait
  fi
else
  echo "💡 若需外網分享（學習心得分享會），請在另一終端執行："
  echo "   cloudflared tunnel --url http://localhost:3000"
  echo "   （或直接執行 ./start_platform.sh --demo --tunnel）"
  echo ""
  echo "按 Ctrl+C 停止所有服務..."
  wait
fi
