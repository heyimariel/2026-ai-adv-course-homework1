# Flower Life 文件中心

## 項目介紹
Flower Life（花漾生活）是一個花卉電商教學專案，涵蓋：
- 前台：商品瀏覽、購物車、結帳、訂單查詢與綠界付款。
- 後台：商品管理、訂單管理（列表/篩選/詳情）。
- API：RESTful 介面，統一 JSON 回應格式。
- 認證：JWT（會員/管理員）+ `X-Session-Id`（訪客購物車）。

專案定位為「前後端同 repo 的小型全端範例」，後端負責 API 與 SSR EJS 路由，前端頁面互動用 Vue 3（CDN 版本）在頁面內掛載。

## 快速開始
### 1) 安裝
```bash
npm install
```

### 2) 建立環境變數
```bash
cp .env.example .env
```

### 3) 啟動（正式啟動流程）
```bash
npm start
```

### 4) 開發模式（建議兩個終端）
```bash
npm run dev:css
```
```bash
npm run dev:server
```

### 5) 執行測試
```bash
npm run test
```

### 6) 產生 OpenAPI 文件
```bash
npm run openapi
```

## 技術棧
| 類別 | 技術 | 專案中用途 |
| --- | --- | --- |
| Runtime | Node.js | 執行後端服務 |
| Web Framework | Express 4 | API 與頁面路由 |
| DB | SQLite + better-sqlite3 | 本地資料儲存、同步 SQL 操作 |
| Auth | jsonwebtoken + bcrypt | JWT 簽章與密碼雜湊 |
| Template | EJS | SSR layout 與頁面模板 |
| Frontend | Vue 3 (global build) | 頁面互動邏輯 |
| Styling | Tailwind CSS v4 | 視覺樣式與主題色 |
| Testing | Vitest + Supertest | API 整合測試 |
| API Spec | swagger-jsdoc | 從 route JSDoc 產生 OpenAPI |

## 常用指令
| 指令 | 說明 |
| --- | --- |
| `npm start` | 先建置 CSS 再啟動服務 |
| `npm run dev:server` | 啟動 server（不重建 CSS） |
| `npm run dev:css` | 監看並重編 Tailwind |
| `npm run css:build` | 產生最小化 CSS |
| `npm run test` | 執行測試（固定檔案順序） |
| `npm run openapi` | 產生 `openapi.json` |

## 文件索引
| 文件 | 內容 |
| --- | --- |
| `./ARCHITECTURE.md` | 系統架構、啟動流程、路由總覽、資料流、DB schema |
| `./DEVELOPMENT.md` | 開發規範、命名規則、擴充流程、環境變數、JSDoc 規格 |
| `./FEATURES.md` | 功能列表、完成狀態、業務邏輯與錯誤情境 |
| `./TESTING.md` | 測試檔案、執行順序、依賴、撰寫測試指南 |
| `./CHANGELOG.md` | 版本與文件變更紀錄 |
| `./plans/` | 開發計畫草稿（進行中） |
| `./plans/archive/` | 已完成計畫歸檔 |

## 重要提醒
- 啟動 server 前若 `JWT_SECRET` 未設定，`server.js` 會直接 `process.exit(1)`。
- DB 初始化邏輯在 `src/database.js`，`require('./src/database')` 時就會建表與種子資料。
- 訪客購物車依賴 `X-Session-Id`，前端由 `Auth.getSessionId()` 自動建立並固定存於 `localStorage`。
