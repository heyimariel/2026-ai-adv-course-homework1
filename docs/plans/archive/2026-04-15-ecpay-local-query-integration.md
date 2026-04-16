# ECPay 本地查詢整合計劃（無 Server Notify）

## 目標
在既有「下單 -> 訂單詳情付款」流程上，改為真實串接綠界，並以本地主動呼叫綠界 Query API 作為付款結果唯一來源；前端回到訂單頁後自動驗證與輪詢，確保付款成功可被更新為 `paid`。

## 實作摘要
1. 新增綠界 service：封裝 AIO 表單參數生成、`CheckMacValue` 計算與查詢 API 呼叫。
2. 擴充資料模型：
   - `orders.status` 支援 `pending/awaiting_payment/paid/failed/expired`。
   - 新增 `order_payments` 記錄付款嘗試與查詢結果。
3. 新增 API：
   - `POST /api/orders/:id/payment/start`
   - `POST /api/orders/:id/payment/verify`
   - `GET /api/orders/:id/payment/status`
4. 前端改造：訂單詳情頁改為「前往綠界付款」並在回跳後自動查詢 + 輪詢。
5. 補測試：至少覆蓋 `payment/start` 與 `payment/verify` 成功案例（mock 綠界查詢）。

## 實作細節
### 後端
- `src/services/ecpayService.js`
  - endpoint 切換：`ECPAY_ENV=staging|production`
  - `generateCheckMacValue(params, hashKey, hashIv)`
  - `buildCheckoutPayload({ order, merchantTradeNo, items, baseUrl })`
  - `queryTradeInfo({ merchantTradeNo })`
- `src/database.js`
  - migration：若舊 `orders` check constraint 未包含新狀態，重建 `orders` 並搬資料。
  - 建立 `order_payments` 表。
- `src/routes/orderRoutes.js`
  - 保留既有下單與查詢。
  - 移除舊 `/:id/pay` 模擬付款。
  - 新增 payment start/verify/status 三端點。

### 前端
- `views/pages/order-detail.ejs`
  - 移除模擬付款成功/失敗按鈕。
  - 新增「前往綠界付款」與「重新確認付款狀態」按鈕。
- `public/js/pages/order-detail.js`
  - 付款啟動：呼叫 `payment/start`，動態建立 hidden form submit 到綠界。
  - 回跳確認：偵測 `?payment=ecpay_return` 後呼叫 `payment/verify`。
  - 輪詢：訂單處於 `awaiting_payment` 時固定間隔查詢。

### 測試
- `tests/orders.test.js`
  - 新增建立訂單後 `payment/start` 成功。
  - mock 綠界查詢結果測 `payment/verify` -> 訂單狀態變 `paid`。

### 文件
- 更新 `docs/ARCHITECTURE.md`、`docs/FEATURES.md`、`docs/DEVELOPMENT.md`、`docs/CHANGELOG.md`。

## 風險與對策
- 本地端無法接 Server Notify：以 `payment/verify` 主動查詢補強。
- ATM/超商延遲：用 `awaiting_payment` 表示待繳費，透過輪詢與手動重查更新。
- 舊資料相容：採 migration 搬資料，不直接清空 `database.sqlite`。
