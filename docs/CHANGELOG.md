# CHANGELOG

## 2026-04-15 (ECPay Integration Update)
### Added
- 新增 `docs/plans/2026-04-15-ecpay-local-query-integration.md`，記錄本地端無 Server Notify 的綠界串接執行計畫。
- 新增 `src/services/ecpayService.js`，封裝綠界付款參數、`CheckMacValue` 計算、`QueryTradeInfo` 查詢。
- 新增訂單付款端點：
  - `POST /api/orders/:id/payment/start`
  - `POST /api/orders/:id/payment/verify`
  - `GET /api/orders/:id/payment/status`
- 新增 `order_payments` 資料表，紀錄付款嘗試與查詢結果。

### Changed
- `orders.status` 擴充為 `pending/awaiting_payment/paid/failed/expired`，並加入 migration（保留既有資料）。
- 訂單詳情頁改為「前往綠界付款 + 回跳後自動查詢 + 輪詢驗證」，移除站內模擬付款按鈕。
- `tests/orders.test.js` 新增綠界付款啟動與查詢成功路徑測試（含 mock）。
- 同步更新 `docs/ARCHITECTURE.md`、`docs/FEATURES.md`、`docs/DEVELOPMENT.md` 金流內容。

## 2026-04-15
### Added
- 新增 `AGENTS.md`，整理專案概述、常用命令、跨模組關鍵規則與 `@docs` 文件索引。
- 新增 `docs/README.md`，提供快速開始、技術棧、命令表與文件導航。
- 新增 `docs/ARCHITECTURE.md`，完整記錄：
  - 啟動流程與 middleware/route 掛載順序
  - 逐檔目錄用途
  - API 路由總覽與認證要求
  - 統一回應格式範例
  - JWT 與雙模式認證規則
  - 資料流（前台/後台/下單）
  - SQLite schema 詳細欄位與約束
  - 金流整合現況與未來流程建議
- 新增 `docs/DEVELOPMENT.md`，記錄：
  - 命名規則對照
  - 後端 CommonJS 與前端全域腳本模組系統
  - 新增 API/middleware/DB 的標準步驟
  - 環境變數完整表
  - OpenAPI JSDoc 寫作規範與範例
  - 計畫歸檔流程（`docs/plans` -> `docs/plans/archive`）
- 新增 `docs/FEATURES.md`，以功能區塊詳述：
  - 行為描述
  - query/body 必填與預設
  - 業務邏輯
  - 錯誤碼與情境
  - 非標準機制（dual-auth）
  - 已完成/未完成功能狀態
- 新增 `docs/TESTING.md`，記錄測試檔案覆蓋範圍、執行順序、依賴、helper、撰寫步驟、範例與陷阱。
- 建立 `docs/plans/` 與 `docs/plans/archive/` 目錄結構。

### Notes
- 本次變更為文件結構建置與現況盤點，不改動既有應用程式邏輯。
