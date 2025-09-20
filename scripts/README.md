# 菜單匯入腳本 (Menu Import Script)

這個腳本可以讀取 CSV 格式的菜單資料，使用 Google AI 的最新嵌入模型生成向量，並將資料儲存到 PostgreSQL 和 Qdrant 資料庫中。

## 功能特色

1. **CSV 資料讀取**: 支援標準 CSV 格式的菜單資料
2. **智能問題生成**: 使用 LLM 為每個菜品生成顧客可能會問的問題
3. **Google AI 嵌入**: 使用 Google 的 `text-embedding-004` 模型生成向量
4. **雙重儲存**: 同時儲存到 PostgreSQL (結構化資料) 和 Qdrant (向量搜尋)
5. **批次處理**: 支援大量資料的批次處理，避免 API 速率限制

## 環境變數設定

在 `.env` 檔案中添加以下設定：

```env
# Google AI API Key (必需)
GOOGLE_AI_API_KEY=your_google_ai_api_key_here

# 其他現有的資料庫設定...
```

## CSV 檔案格式

CSV 檔案應包含以下欄位：

| 欄位名稱 | 類型 | 必需 | 說明 |
|---------|------|------|------|
| name | string | ✓ | 菜品名稱 |
| description | string | ✓ | 菜品描述 |
| price | number | ✓ | 價格 (支援 $12.99 格式) |
| category | string |  | 菜品分類 (預設: "General") |
| allergens | string |  | 過敏原 (用逗號分隔) |
| is_available | string |  | 是否可用 (true/false, 預設: true) |

### 範例 CSV:

```csv
name,description,price,category,allergens,is_available
彩虹花園沙拉,新鮮蔬菜配七彩甜椒、櫻桃番茄、酪梨和特製油醋醬,12.99,沙拉,無,true
香煎鮭魚,新鮮大西洋鮭魚配檸檬奶油醬和時蔬,24.99,主餐,魚類,true
素食義大利麵,筆管麵配烤蔬菜和番茄羅勒醬,16.99,主餐,麩質,true
```

## 使用方式

### 1. 安裝依賴

```bash
npm install
```

### 2. 執行匯入腳本

```bash
# 匯入菜單 (保留現有資料)
npm run import-menu ./data/sample_menu.csv

# 匯入菜單 (清除現有資料)
npm run import-menu ./data/sample_menu.csv --clear
```

### 3. 直接使用 TypeScript

```bash
# 匯入菜單
npx ts-node scripts/importMenuCSV.ts ./data/sample_menu.csv

# 清除現有資料並匯入
npx ts-node scripts/importMenuCSV.ts ./data/sample_menu.csv --clear
```

## 處理流程

1. **解析 CSV**: 讀取並驗證 CSV 檔案內容
2. **資料驗證**: 檢查必需欄位，格式化價格和過敏原
3. **批次處理**: 將資料分批處理 (預設每批 10 筆)
4. **生成問題**: 使用 Gemini 2.0 Flash 為每個菜品生成顧客問題
5. **生成嵌入**: 使用 text-embedding-004 模型生成向量
6. **儲存資料**: 同時儲存到 PostgreSQL 和 Qdrant

## 錯誤處理

- **無效資料**: 跳過缺少必需欄位的行，並記錄警告
- **API 錯誤**: 自動重試和錯誤記錄
- **資料庫錯誤**: 回滾並提供詳細錯誤訊息
- **速率限制**: 批次間自動延遲 2 秒

## 記錄檔

所有操作都會記錄到 Winston 日誌系統：

- **INFO**: 處理進度和成功操作
- **WARN**: 跳過的無效資料
- **ERROR**: 錯誤詳情和堆疊追蹤

## 範例輸出

```
[INFO] Starting menu import process...
[INFO] Reading CSV file: ./data/sample_menu.csv
[INFO] Parsed 15 menu items from CSV
[INFO] Processing 15 valid menu items
[INFO] Processing batch of 10 items
[INFO] Successfully processed batch with questions and embeddings
[INFO] Waiting before next batch...
[INFO] Processing batch of 5 items
[INFO] Successfully processed batch with questions and embeddings
[INFO] Storing 15 items in PostgreSQL
[INFO] Storing 15 items in Qdrant
[INFO] Successfully imported 15 menu items
[INFO] Sample imported item: {
  name: "彩虹花園沙拉",
  customer_question: "彩虹花園沙拉裡面有什麼蔬菜？",
  embedding_dimensions: 768
}
```

## 技術細節

- **嵌入模型**: Google text-embedding-004 (768 維度)
- **LLM 模型**: Gemini 2.0 Flash (問題生成)
- **批次大小**: 10 筆資料/批次
- **速率限制**: 批次間延遲 2 秒
- **資料庫**: 雙重儲存 (PostgreSQL + Qdrant)

## 疑難排解

### 常見問題

1. **Google AI API Key 錯誤**
   - 確認 `.env` 檔案中的 `GOOGLE_AI_API_KEY` 正確設定
   - 檢查 API Key 是否有效且有足夠配額

2. **CSV 格式錯誤**
   - 確認 CSV 檔案使用 UTF-8 編碼
   - 檢查必需欄位是否存在
   - 確認價格格式正確

3. **資料庫連線錯誤**
   - 確認 PostgreSQL 和 Qdrant 服務正在執行
   - 檢查資料庫連線設定

4. **記憶體不足**
   - 減少批次大小 (修改 `BATCH_SIZE` 常數)
   - 分割大型 CSV 檔案

### 開發模式

如需修改腳本，請參考：

- `src/services/googleAIService.ts`: Google AI 服務設定
- `src/services/postgresService.ts`: PostgreSQL 操作
- `src/services/qdrantService.ts`: Qdrant 向量操作
- `scripts/importMenuCSV.ts`: 主要匯入邏輯