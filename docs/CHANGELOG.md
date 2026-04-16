# CHANGELOG

## [Unreleased] - 2026-04-16
### Added
- 新增 `src/services/ecpayService.js`，封裝綠界付款參數、`CheckMacValue` 計算、`QueryTradeInfo` 查詢。
- 新增訂單付款相關端點：
  - `POST /api/orders/:id/payment/start`
  - `POST /api/orders/:id/payment/verify`
  - `GET /api/orders/:id/payment/status`
- 新增 `order_payments` 資料表，紀錄付款嘗試與查詢結果。
- 新增 `tests/ecpayService.test.js`，驗證綠界簽章演算法與參數處理。

### Changed
- `orders.status` 擴充為 `pending/awaiting_payment/paid/failed/expired`，並加入 migration 以保留既有資料。
- 訂單詳情頁改為「前往綠界付款 + 回跳後自動查詢 + 輪詢驗證」，移除站內模擬付款按鈕。
- `tests/orders.test.js` 新增綠界付款啟動與查詢成功路徑測試（含 mock）。
- 同步更新 `docs/ARCHITECTURE.md`、`docs/FEATURES.md`、`docs/DEVELOPMENT.md`、`docs/TESTING.md` 的金流與測試描述。
- 將已完成計畫 `docs/plans/2026-04-15-ecpay-local-query-integration.md` 歸檔至 `docs/plans/archive/`。

### Fixed
- 無。

### Removed
- 無。

## [0.1.0] - 2026-04-15
### Added
- 新增 `AGENTS.md`，整理專案概述、常用命令、跨模組關鍵規則與 `@docs` 文件索引。
- 建立 `docs/README.md`、`docs/ARCHITECTURE.md`、`docs/DEVELOPMENT.md`、`docs/FEATURES.md`、`docs/TESTING.md`、`docs/CHANGELOG.md`。
- 建立 `docs/plans/` 與 `docs/plans/archive/` 目錄結構。

### Changed
- 無。

### Fixed
- 無。

### Removed
- 無。
