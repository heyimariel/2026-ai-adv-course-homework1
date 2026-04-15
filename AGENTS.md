# AGENTS.md

## 專案概述
Flower Life（花漾生活）— 以 `Express + SQLite (better-sqlite3) + EJS + Vue 3 (CDN) + Tailwind CSS` 建立的花卉電商示範專案，包含前台購物流程、會員/管理員雙角色、購物車雙模式認證、訂單建立與後台管理。

## 常用指令
| 指令 | 用途 | 備註 |
| --- | --- | --- |
| `npm start` | 生產模式啟動（先建置 CSS 再啟動 server） | 需要先設定 `.env`，且必須有 `JWT_SECRET` |
| `npm run dev:server` | 啟動 Node 伺服器（不重建 CSS） | 前端樣式變更需搭配 `dev:css` |
| `npm run dev:css` | Tailwind 即時編譯 | 輸入 `public/css/input.css`、輸出 `public/css/output.css` |
| `npm run css:build` | Tailwind 最小化建置 | `npm start` 會先執行此命令 |
| `npm run test` | 執行 Vitest API 測試 | 依 `vitest.config.js` 固定順序執行 |
| `npm run openapi` | 產生 `openapi.json` | 讀取 `swagger-config.js` 與 `src/routes/*.js` JSDoc |

## 關鍵規則
- 全部 API 採用統一回應結構 `{ data, error, message }`；新增端點必須維持一致，包含錯誤回應。
- 驗證與授權分層：`authMiddleware` 驗 JWT + 使用者存在性；`adminMiddleware` 僅在 `req.user.role === 'admin'` 通過。
- 購物車採雙模式認證（JWT 或 `X-Session-Id`），且同一請求若帶 `Authorization` 但 token 無效，直接 `401`，不會 fallback 到 session。
- 建立訂單必須走 transaction（建立訂單、建立明細、扣庫存、清空購物車）以避免部分成功造成資料不一致。
- 目前付款為模擬流程（`/api/orders/:id/pay`），`ECPAY_*` 環境變數僅保留擴充用途，尚未串接實際金流 callback。
- 功能開發使用 `docs/plans/` 記錄計畫；完成後移至 `docs/plans/archive/`。

## 詳細文件（@docs）
- `@docs/README.md` — 項目介紹、快速開始、技術棧、文件索引
- `@docs/ARCHITECTURE.md` — 架構、目錄結構、資料流、路由總覽、Schema
- `@docs/DEVELOPMENT.md` — 開發規範、命名規則、模組系統、計畫歸檔流程
- `@docs/FEATURES.md` — 功能清單、狀態、行為與錯誤情境
- `@docs/TESTING.md` — 測試規範、執行順序、依賴、撰寫指南
- `@docs/CHANGELOG.md` — 更新日誌
