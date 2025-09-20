# 伺服器測試指南

## 快速啟動

### 1. 安裝依賴
```bash
npm install
```

### 2. 環境配置
創建 `.env` 文件並設置必要的環境變數：
```env
# LINE Bot 配置
CHANNEL_ACCESS_TOKEN=your_line_channel_access_token
CHANNEL_SECRET=your_line_channel_secret

# OpenAI 配置
OPENAI_API_KEY=your_openai_api_key

# Google Generative AI 配置 (可選)
GOOGLE_GENAI_API_KEY=your_google_api_key

# 資料庫配置
DATABASE_URL=postgresql://user:password@localhost:5432/rainbow_garden

# Redis 配置
REDIS_URL=redis://localhost:6379

# 伺服器端口
PORT=3000
```

### 3. 啟動開發伺服器
```bash
npm run dev
```
伺服器將在 `http://localhost:3000` 啟動

## 測試命令

### 單元測試
```bash
npm test
```

### 程式碼檢查
```bash
npm run lint
```

### 建置專案
```bash
npm run build
```

### 生產環境啟動
```bash
npm start
```

## 特殊功能測試

### 匯入菜單資料
```bash
npm run import-menu
```

## 開發模式功能

開發模式使用 `nodemon` 自動監視檔案變更並重啟伺服器：
- 支援 TypeScript 即時編譯
- 自動重載功能
- 錯誤即時反饋

## 端口配置

### 預設端口
- 開發環境：3000
- 可透過環境變數 `PORT` 修改

### 使用不同端口
```bash
# 使用環境變數
PORT=3001 npm run dev

# 或在 .env 文件中設置
PORT=3001
```

## Webhook 測試

### 使用 localtunnel 進行本地測試
```bash
# 安裝 localtunnel
npm install -g localtunnel

# 暴露本地端口
lt --port 3000 --subdomain rainbow-garden-bot
```

### 設置 LINE Webhook URL
將獲得的公開 URL 設置到 LINE Developers Console：
```
https://rainbow-garden-bot.loca.lt/webhook
```

## 常見問題排查

### 1. 端口被佔用
```bash
# Windows 查看端口使用
netstat -ano | findstr :3000

# 結束佔用端口的進程
taskkill /PID <進程ID> /F
```

### 2. 資料庫連接失敗
- 檢查 PostgreSQL 服務是否啟動
- 確認 DATABASE_URL 配置正確
- 確認資料庫用戶權限

### 3. Redis 連接失敗
- 檢查 Redis 服務是否啟動
- 確認 REDIS_URL 配置正確

### 4. LINE Webhook 驗證失敗
- 確認 CHANNEL_SECRET 正確
- 檢查伺服器是否可從外部訪問
- 查看伺服器日誌確認請求是否到達

## 日誌檢視

開發模式下，日誌會即時顯示在終端機中：
- 請求日誌
- 錯誤訊息
- 調試信息

生產環境日誌位置：
- `logs/error.log` - 錯誤日誌
- `logs/combined.log` - 所有日誌

## 效能監控

### 健康檢查端點
```bash
curl http://localhost:3000/health
```

### 狀態檢查
```bash
curl http://localhost:3000/status
```