# 菜單匯入使用指南

Rainbow Garden Restaurant LINE Bot 提供強大的菜單匯入功能，讓您可以輕鬆將餐廳菜單資料批量匯入系統，並自動建立智能語義搜尋功能。

## 📋 功能概述

### 主要特色
- **📄 CSV 格式支援**：標準 CSV 檔案格式，相容 Excel 和 Google Sheets
- **🤖 智能問題生成**：AI 自動為每道菜品生成顧客可能詢問的問題
- **🔍 語義搜尋最佳化**：使用 Google 最新嵌入模型 (text-embedding-004)
- **⚡ 批次處理**：高效處理大量菜品資料
- **🗄️ 雙重儲存**：PostgreSQL (結構化查詢) + Qdrant (向量搜尋)
- **📊 進度追蹤**：詳細的匯入進度和結果報告

### 工作原理
1. 系統讀取 CSV 菜單檔案
2. AI 為每道菜生成相關的顧客問題（如：「這道菜有什麼配菜？」）
3. 將問題轉換為向量嵌入，用於語義搜尋
4. 儲存到資料庫，供 LINE Bot 查詢使用

## 🛠️ 系統需求

### 必要條件
- Node.js 18 或以上版本
- PostgreSQL 資料庫（運行中）
- Redis 伺服器（運行中）
- Qdrant 向量資料庫（運行中）
- Google AI API 金鑰

### API 配額建議
- Google AI API：建議每月至少 1000 次請求額度
- 一次匯入 100 道菜品約需使用 200-300 次 API 請求

## ⚙️ 環境設定

### 1. 取得 Google AI API 金鑰

1. 前往 [Google AI Studio](https://aistudio.google.com/)
2. 登入您的 Google 帳戶
3. 建立新專案或選擇現有專案
4. 生成 API 金鑰
5. 複製金鑰（請妥善保管）

### 2. 設定環境變數

在專案根目錄的 `.env` 檔案中新增：

```env
# Google AI 設定（必要）
GOOGLE_AI_API_KEY=your_google_ai_api_key_here

# 確認其他必要設定已存在
OPENAI_API_KEY=your_openai_key
DB_HOST=localhost
DB_PORT=5432
DB_NAME=rainbow_garden
DB_USER=your_db_user
DB_PASSWORD=your_db_password
REDIS_HOST=localhost
REDIS_PORT=6379
QDRANT_URL=http://localhost:6333
```

### 3. 安裝依賴

```bash
cd /path/to/ranbow_garden_bot
npm install
```

## 📊 CSV 檔案格式

### 必要欄位

| 欄位名稱 | 資料類型 | 必填 | 說明 | 範例 |
|---------|---------|------|------|------|
| `name` | 文字 | ✅ | 菜品名稱 | "宮保雞丁" |
| `description` | 文字 | ✅ | 菜品描述 | "川式經典菜，雞肉配花生米" |
| `price` | 數字 | ✅ | 價格 | "18.99" 或 "$18.99" |

### 選填欄位

| 欄位名稱 | 資料類型 | 預設值 | 說明 | 範例 |
|---------|---------|--------|------|------|
| `category` | 文字 | "General" | 菜品分類 | "主餐", "前菜", "甜點" |
| `allergens` | 文字 | 空白 | 過敏原（逗號分隔） | "花生,蛋類,乳製品" |
| `is_available` | 布林值 | true | 是否供應 | "true", "false", "1", "0" |

### CSV 檔案範例

```csv
name,description,price,category,allergens,is_available
宮保雞丁,川式經典菜配花生米和乾辣椒,18.99,主餐,花生,true
凱薩沙拉,羅馬萵苣配帕瑪森起司和凱薩醬,12.99,沙拉,乳製品,true
提拉米蘇,義式經典甜點配馬斯卡彭起司,8.99,甜點,"乳製品,雞蛋",true
素食漢堡,植物性漢堡排配新鮮蔬菜,15.99,主餐,,true
```

### 檔案準備注意事項

1. **編碼格式**：使用 UTF-8 編碼儲存 CSV 檔案
2. **分隔符號**：使用英文逗號 `,` 作為分隔符號
3. **引號使用**：包含逗號的欄位請用雙引號包圍
4. **首行標題**：必須包含欄位名稱作為第一行

## 🚀 使用步驟

### 第一次使用（清除現有資料）

```bash
# 1. 匯入新菜單並清除舊資料
npm run import-menu ./path/to/your/menu.csv --clear

# 範例：使用提供的範例檔案
npm run import-menu ./data/sample_menu.csv --clear
```

### 新增菜品（保留現有資料）

```bash
# 2. 新增菜品到現有菜單
npm run import-menu ./path/to/new_items.csv
```

### 操作流程詳解

#### 步驟 1：準備 CSV 檔案
- 使用 Excel、Google Sheets 或任何文字編輯器建立 CSV
- 確認格式符合上述規範
- 儲存為 UTF-8 編碼的 CSV 格式

#### 步驟 2：執行匯入指令
```bash
npm run import-menu [CSV檔案路徑] [選項]
```

**選項說明：**
- `--clear`：清除現有菜單資料後再匯入（建議首次使用）
- 無選項：將新菜品加入現有菜單

#### 步驟 3：監控匯入進度
系統會顯示詳細的匯入進度：

```
[INFO] Starting menu import process...
[INFO] Reading CSV file: ./data/sample_menu.csv
[INFO] Parsed 15 menu items from CSV
[INFO] Processing 15 valid menu items
[INFO] Processing batch of 10 items
[INFO] Successfully processed batch with questions and embeddings
[INFO] Waiting before next batch...
[INFO] Successfully imported 15 menu items
```

## 📈 進階使用

### 大型菜單匯入策略

**分批匯入**（推薦 500+ 菜品）：
```bash
# 將大型 CSV 分割成小檔案
npm run import-menu ./menus/appetizers.csv
npm run import-menu ./menus/main_courses.csv
npm run import-menu ./menus/desserts.csv
```

### 自訂批次大小

如需調整 API 請求頻率，請修改 `scripts/importMenuCSV.ts`：
```typescript
private readonly BATCH_SIZE = 5; // 降低批次大小（預設 10）
```

### 匯入結果驗證

匯入完成後，透過健康檢查確認系統狀態：
```bash
curl http://localhost:3000/health
```

## 🔧 疑難排解

### 常見錯誤及解決方法

#### 1. Google AI API 錯誤
**錯誤訊息**：`GOOGLE_AI_API_KEY is required`
**解決方法**：
- 確認 `.env` 檔案中已設定 `GOOGLE_AI_API_KEY`
- 檢查 API 金鑰格式是否正確
- 確認 API 金鑰有效且有足夠配額

#### 2. CSV 格式錯誤
**錯誤訊息**：`Skipping row X: Missing required fields`
**解決方法**：
- 檢查 CSV 是否包含必要欄位：`name`, `description`, `price`
- 確認沒有空白行或格式錯誤
- 使用文字編輯器檢查檔案編碼（需 UTF-8）

#### 3. 資料庫連線錯誤
**錯誤訊息**：`Database connection failed`
**解決方法**：
- 確認 PostgreSQL、Redis、Qdrant 服務正在運行
- 檢查 `.env` 檔案中的資料庫連線設定
- 測試資料庫連線是否正常

#### 4. 記憶體不足
**錯誤訊息**：`JavaScript heap out of memory`
**解決方法**：
- 減少批次大小（修改 `BATCH_SIZE`）
- 分割大型 CSV 檔案
- 增加 Node.js 記憶體限制：`node --max-old-space-size=4096`

### 效能最佳化建議

1. **批次大小調整**：
   - 網路穩定：批次大小 10-20
   - 網路不穩定：批次大小 5-10
   - API 配額緊張：批次大小 3-5

2. **匯入時機**：
   - 建議在系統負載較低時進行
   - 避免營業高峰時段匯入

3. **資料準備**：
   - 預先清理和驗證 CSV 資料
   - 移除重複或無效的項目

## 📊 匯入結果說明

### 成功指標
- ✅ 所有菜品成功儲存到 PostgreSQL
- ✅ 向量嵌入成功儲存到 Qdrant
- ✅ 每個菜品都生成了相關問題
- ✅ 系統健康檢查通過

### 輸出範例
```json
{
  "imported_items": 15,
  "sample_item": {
    "name": "彩虹花園沙拉",
    "customer_question": "彩虹花園沙拉裡面有什麼蔬菜？",
    "embedding_dimensions": 768,
    "category": "沙拉"
  }
}
```

## 🔐 安全性注意事項

1. **API 金鑰保護**：
   - 絕對不要將 API 金鑰提交到版本控制系統
   - 定期更換 API 金鑰
   - 使用環境變數管理敏感資訊

2. **資料備份**：
   - 匯入前建議備份現有資料
   - 保留原始 CSV 檔案作為備份

3. **存取控制**：
   - 限制資料庫存取權限
   - 使用防火牆保護資料庫服務

## 💡 使用技巧

### 1. 菜品描述最佳實踐
- **詳細但簡潔**：包含主要食材、烹飪方式、口味特色
- **避免行銷用語**：專注於實際內容描述
- **統一格式**：保持描述風格一致

✅ 良好範例：`新鮮大西洋鮭魚配檸檬奶油醬和時蔬`
❌ 不良範例：`超級美味的招牌鮭魚！！！`

### 2. 分類策略
建議使用以下分類：
- `前菜` - 開胃菜、沙拉
- `主餐` - 主要料理
- `甜點` - 餐後甜品
- `飲品` - 各式飲料
- `特餐` - 季節限定或特色菜

### 3. 過敏原標示
常見過敏原標示：
- `蛋類`, `乳製品`, `花生`, `堅果類`
- `海鮮`, `魚類`, `甲殼類`
- `大豆`, `麩質`, `芝麻`

## 📞 技術支援

如遇到問題，請依照以下步驟：

1. **檢查日誌檔案**：查看詳細錯誤訊息
2. **確認系統狀態**：執行健康檢查
3. **參考疑難排解**：對照常見問題解決方案
4. **收集錯誤資訊**：準備完整的錯誤訊息和環境資訊

---

## 📚 相關文檔

- [系統架構說明](./architecture.md)
- [API 文檔](./api-reference.md)
- [開發者指南](../scripts/README.md)
- [LINE Bot 設定指南](./line-bot-setup.md)

---

**版本資訊**：v1.0.0
**最後更新**：2025-01-19
**維護團隊**：Rainbow Garden Development Team