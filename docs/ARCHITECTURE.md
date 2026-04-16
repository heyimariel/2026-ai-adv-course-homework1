# ARCHITECTURE

## 系統全貌
本專案採單體 Node.js 應用：
- `app.js` 建立 Express app，註冊 middleware、API routes、頁面 routes、404 與錯誤處理。
- `server.js` 作為啟動入口，檢查必要環境變數後 `listen`。
- `src/database.js` 以同步 SQLite driver（better-sqlite3）建表與 seed。
- API 與頁面共用同一個服務：`/api/*` 回 JSON；其餘路徑回 EJS HTML。

## 啟動流程
1. 載入環境變數：`require('dotenv').config()`（`app.js`）。
2. 載入資料庫模組：`require('./src/database')`。
3. database 模組初始化：
   - 開啟 `database.sqlite`。
   - `PRAGMA journal_mode=WAL`。
   - `PRAGMA foreign_keys=ON`。
   - 建立 5 張表。
   - seed admin 帳號與商品。
4. 建立 Express app，設定 EJS view engine 與 static 目錄。
5. 註冊 global middleware（`cors`、`json`、`urlencoded`、`sessionMiddleware`）。
6. 掛載 API routes。
7. 掛載 page routes。
8. 掛載 404 handler（API 與頁面分流）。
9. 掛載全域錯誤處理器 `errorHandler`。
10. `server.js` 於主模組執行時檢查 `JWT_SECRET`，通過後啟動 HTTP server。

## 目錄結構（逐檔用途）
### 根目錄
| 路徑 | 用途 |
| --- | --- |
| `app.js` | Express 組裝點；定義 middleware 順序與路由掛載 |
| `server.js` | 執行入口；檢查 `JWT_SECRET` 並啟動監聽 |
| `src/database.js` | DB 連線、schema 建立、seed、交易操作基礎 |
| `package.json` | scripts、依賴、專案 metadata |
| `vitest.config.js` | 測試序列設定，禁平行，指定固定檔案順序 |
| `swagger-config.js` | OpenAPI 基礎設定與 securitySchemes |
| `generate-openapi.js` | 將 route JSDoc 轉成 `openapi.json` |
| `.env.example` | 環境變數樣板 |
| `database.sqlite` | SQLite 實體資料檔（開發/測試共用） |

### `src/middleware/`
| 檔案 | 用途 |
| --- | --- |
| `authMiddleware.js` | 驗證 JWT、解碼 payload、檢查 user 是否存在，成功後寫入 `req.user` |
| `adminMiddleware.js` | 驗證 `req.user.role === 'admin'` |
| `sessionMiddleware.js` | 讀取 header `x-session-id` 並掛到 `req.sessionId` |
| `errorHandler.js` | 統一未捕捉錯誤輸出，避免洩漏內部訊息 |

### `src/routes/`
| 檔案 | 用途 |
| --- | --- |
| `authRoutes.js` | 註冊、登入、個人資料 |
| `productRoutes.js` | 前台商品列表/詳情 |
| `cartRoutes.js` | 雙模式認證購物車 CRUD |
| `orderRoutes.js` | 建單、訂單查詢、綠界付款啟動與主動查詢驗證 |
| `adminProductRoutes.js` | 後台商品 CRUD |
| `adminOrderRoutes.js` | 後台訂單列表/篩選/詳情 |
| `pageRoutes.js` | EJS 頁面路由與 layout render helpers |

### `public/js/`
| 檔案 | 用途 |
| --- | --- |
| `auth.js` | localStorage token/user/session 管理、權限守衛 |
| `api.js` | 包裝 `fetch`，自動附加 auth/session headers、統一 401 行為 |
| `notification.js` | 全站 toast 控制 |
| `header-init.js` | Header 登入區、購物車 badge、訂單連結顯示邏輯 |

### `public/js/pages/`
| 檔案 | 用途 |
| --- | --- |
| `index.js` | 首頁商品載入、分頁、加入購物車 |
| `product-detail.js` | 商品詳頁載入、數量調整、加入購物車 |
| `cart.js` | 購物車列表、改量、刪除、轉結帳 |
| `checkout.js` | 結帳頁驗證、建單提交 |
| `login.js` | 登入/註冊 tab 與表單驗證 |
| `orders.js` | 會員訂單列表 |
| `order-detail.js` | 會員訂單詳情、前往綠界付款、回跳後主動查詢與輪詢 |
| `admin-products.js` | 後台商品清單、建立、編輯、刪除 |
| `admin-orders.js` | 後台訂單清單、狀態篩選、詳情 modal |

### `views/`
| 路徑 | 用途 |
| --- | --- |
| `layouts/front.ejs` | 前台共用 layout，載入共用 JS 與 page script |
| `layouts/admin.ejs` | 後台共用 layout，包含 admin 權限檢查 |
| `partials/head.ejs` | meta、字型、CSS |
| `partials/header.ejs` | 前台導覽列 |
| `partials/footer.ejs` | 頁尾 |
| `partials/notification.ejs` | toast DOM 容器 |
| `partials/admin-header.ejs` | 後台頂部列 |
| `partials/admin-sidebar.ejs` | 後台側邊選單 |
| `pages/*.ejs` | 各前台頁面內容 |
| `pages/admin/*.ejs` | 後台頁面內容 |

### `tests/`
| 檔案 | 用途 |
| --- | --- |
| `setup.js` | 測試共用 helper（註冊使用者、取得 admin token） |
| `auth.test.js` | 註冊/登入/profile |
| `products.test.js` | 商品列表/分頁/詳情 |
| `cart.test.js` | 訪客與登入雙模式購物車 |
| `orders.test.js` | 建單、查詢、授權檢查 |
| `adminProducts.test.js` | 後台商品 CRUD + 權限檢查 |
| `adminOrders.test.js` | 後台訂單列表/篩選/詳情 + 權限檢查 |

## 路由總覽
### 頁面路由（`src/routes/pageRoutes.js`）
| 路徑 | 認證行為 | 說明 |
| --- | --- | --- |
| `/` | 不擋 | 前台首頁 |
| `/products/:id` | 不擋 | 商品詳情頁 |
| `/cart` | 不擋 | 購物車頁 |
| `/checkout` | 前端 guard（`Auth.requireAuth()`） | 結帳頁 |
| `/login` | 不擋 | 登入/註冊頁 |
| `/orders` | 前端 guard（`Auth.requireAuth()`） | 會員訂單列表 |
| `/orders/:id` | 前端 guard（`Auth.requireAuth()`） | 會員訂單詳情與付款流程頁 |
| `/admin/products` | 前端 guard（`Auth.requireAdmin()`） | 後台商品管理頁 |
| `/admin/orders` | 前端 guard（`Auth.requireAdmin()`） | 後台訂單管理頁 |

### REST API 路由
| 前綴 | 路由檔案 | 認證 | 說明 |
| --- | --- | --- | --- |
| `/api/auth` | `src/routes/authRoutes.js` | 部分需要（`/profile`） | 註冊、登入、取得個人資料 |
| `/api/products` | `src/routes/productRoutes.js` | 不需要 | 前台商品列表與單品查詢 |
| `/api/cart` | `src/routes/cartRoutes.js` | 需要（JWT 或 `X-Session-Id`） | 雙模式購物車讀寫 |
| `/api/orders` | `src/routes/orderRoutes.js` | 需要 JWT | 會員訂單建立、列表、詳情、綠界付款啟動與主動驗證 |
| `/api/admin/products` | `src/routes/adminProductRoutes.js` | 需要 JWT + admin | 後台商品管理 |
| `/api/admin/orders` | `src/routes/adminOrderRoutes.js` | 需要 JWT + admin | 後台訂單管理（含擴充狀態篩選） |

## 統一回應格式
### 成功範例
```json
{
  "data": {
    "products": [],
    "pagination": {
      "total": 0,
      "page": 1,
      "limit": 10,
      "totalPages": 0
    }
  },
  "error": null,
  "message": "成功"
}
```

### 失敗範例（業務錯誤）
```json
{
  "data": null,
  "error": "VALIDATION_ERROR",
  "message": "email、password、name 為必填欄位"
}
```

### 失敗範例（未捕捉例外）
```json
{
  "data": null,
  "error": "INTERNAL_ERROR",
  "message": "伺服器內部錯誤"
}
```

## 認證與授權機制
### JWT 參數
| 項目 | 值 |
| --- | --- |
| 演算法 | `HS256` |
| 簽章金鑰 | `process.env.JWT_SECRET` |
| payload | `{ userId, email, role }` |
| 有效期 | `7d` |
| Header | `Authorization: Bearer <token>` |

### middleware 行為
| middleware | 輸入 | 成功行為 | 失敗行為 |
| --- | --- | --- | --- |
| `sessionMiddleware` | `x-session-id` header | 設定 `req.sessionId` | 不擋請求 |
| `authMiddleware` | Bearer token | 設定 `req.user`（`userId/email/role`） | `401 UNAUTHORIZED` |
| `adminMiddleware` | `req.user.role` | 放行 | `403 FORBIDDEN` |

### 雙模式認證（購物車專用）
`cartRoutes` 的 `dualAuth` 流程：
1. 若帶 Bearer token，優先驗 JWT。
2. token 驗證失敗立即回 `401`，不 fallback session。
3. 若無 token，且有 `req.sessionId`，以訪客模式放行。
4. 都沒有則 `401`。

### 權限邊界
- 訪客：只能操作自己 `session_id` 的購物車項目。
- 會員：只能操作自己 `user_id` 的購物車與訂單。
- 管理員：可操作全部商品、查看全部訂單。

## 資料流
### 前台商品瀏覽與加購
1. `GET /` 載入 `index.ejs`。
2. `public/js/pages/index.js` 呼叫 `GET /api/products`。
3. 點「加入購物車」呼叫 `POST /api/cart`。
4. `apiFetch` 自動帶 JWT（若有）與 `X-Session-Id`。

### 訪客購物車
1. 首次進站 `Auth.getSessionId()` 建立 UUID 並存 `localStorage`。
2. header-init 讀 `/api/cart` 更新 badge。
3. 購物車操作都以 `session_id` 作 owner 條件。

### 會員下單
1. 在 `/checkout` 由 `Auth.requireAuth()` 強制登入。
2. 載入 `GET /api/cart`（user 模式）。
3. 送出 `POST /api/orders`。
4. transaction：建 `orders` + `order_items` + 扣庫存 + 清空 `cart_items(user_id)`。
5. redirect 到 `/orders/:id`。

### 會員付款驗證（綠界）
1. 在訂單詳情頁呼叫 `POST /api/orders/:id/payment/start`，取得綠界 `action + fields` 後導向外部付款頁。
2. 綠界完成後回跳 `/orders/:id?payment=ecpay_return`。
3. 前端偵測回跳參數後呼叫 `POST /api/orders/:id/payment/verify`。
4. 後端查詢 `QueryTradeInfo`，transaction 同步更新 `order_payments` 與 `orders.status`。
5. 若仍待付款，前端以 `POST /payment/verify` 輪詢直到狀態終止（`paid/failed/expired`）。

### 後台操作
1. `admin.ejs` 載入後先跑 `Auth.requireAdmin()`。
2. 後台頁 JS 呼叫 `/api/admin/*`。
3. API 端再以 `authMiddleware + adminMiddleware` 進行最終授權。

## 資料庫 Schema
> 型別來自 SQLite 宣告；`TEXT/INTEGER` 為 SQLite affinity。時間欄位以 `datetime('now')`（UTC）字串儲存。

### users
| 欄位 | 型別 | 約束 | 說明 |
| --- | --- | --- | --- |
| `id` | TEXT | PK | UUID |
| `email` | TEXT | UNIQUE, NOT NULL | 登入帳號 |
| `password_hash` | TEXT | NOT NULL | bcrypt hash |
| `name` | TEXT | NOT NULL | 顯示名稱 |
| `role` | TEXT | NOT NULL, DEFAULT `'user'`, CHECK in (`user`,`admin`) | 角色 |
| `created_at` | TEXT | NOT NULL, DEFAULT `datetime('now')` | 建立時間 |

### products
| 欄位 | 型別 | 約束 | 說明 |
| --- | --- | --- | --- |
| `id` | TEXT | PK | UUID |
| `name` | TEXT | NOT NULL | 商品名稱 |
| `description` | TEXT | nullable | 商品描述 |
| `price` | INTEGER | NOT NULL, CHECK `price > 0` | 售價 |
| `stock` | INTEGER | NOT NULL, DEFAULT 0, CHECK `stock >= 0` | 庫存 |
| `image_url` | TEXT | nullable | 圖片 |
| `created_at` | TEXT | NOT NULL, DEFAULT `datetime('now')` | 建立時間 |
| `updated_at` | TEXT | NOT NULL, DEFAULT `datetime('now')` | 更新時間 |

### cart_items
| 欄位 | 型別 | 約束 | 說明 |
| --- | --- | --- | --- |
| `id` | TEXT | PK | UUID |
| `session_id` | TEXT | nullable | 訪客購物車 owner |
| `user_id` | TEXT | FK -> `users(id)`, nullable | 會員購物車 owner |
| `product_id` | TEXT | FK -> `products(id)`, NOT NULL | 商品 |
| `quantity` | INTEGER | NOT NULL, DEFAULT 1, CHECK `quantity > 0` | 數量 |

### orders
| 欄位 | 型別 | 約束 | 說明 |
| --- | --- | --- | --- |
| `id` | TEXT | PK | UUID |
| `order_no` | TEXT | UNIQUE, NOT NULL | 顯示用訂單編號（`ORD-YYYYMMDD-xxxxx`） |
| `user_id` | TEXT | FK -> `users(id)`, NOT NULL | 下單會員 |
| `recipient_name` | TEXT | NOT NULL | 收件人 |
| `recipient_email` | TEXT | NOT NULL | 收件 Email |
| `recipient_address` | TEXT | NOT NULL | 收件地址 |
| `total_amount` | INTEGER | NOT NULL | 訂單金額 |
| `status` | TEXT | NOT NULL, DEFAULT `pending`, CHECK in (`pending`,`awaiting_payment`,`paid`,`failed`,`expired`) | 付款狀態 |
| `created_at` | TEXT | NOT NULL, DEFAULT `datetime('now')` | 建立時間 |

### order_items
| 欄位 | 型別 | 約束 | 說明 |
| --- | --- | --- | --- |
| `id` | TEXT | PK | UUID |
| `order_id` | TEXT | FK -> `orders(id)`, NOT NULL | 所屬訂單 |
| `product_id` | TEXT | FK -> `products(id)`, NOT NULL | 商品 ID 快照 |
| `product_name` | TEXT | NOT NULL | 商品名稱快照 |
| `product_price` | INTEGER | NOT NULL | 商品價格快照 |
| `quantity` | INTEGER | NOT NULL | 下單數量 |

### order_payments
| 欄位 | 型別 | 約束 | 說明 |
| --- | --- | --- | --- |
| `id` | TEXT | PK | UUID |
| `order_id` | TEXT | FK -> `orders(id)`, NOT NULL | 關聯訂單 |
| `provider` | TEXT | NOT NULL, DEFAULT `ecpay` | 金流供應商 |
| `merchant_trade_no` | TEXT | UNIQUE, NOT NULL | 綠界特店交易編號 |
| `trade_no` | TEXT | nullable | 綠界交易編號 |
| `payment_type` | TEXT | nullable | 付款方式（信用卡/ATM/超商等） |
| `amount` | INTEGER | NOT NULL | 付款金額 |
| `status` | TEXT | NOT NULL, CHECK in (`initiated`,`awaiting_payment`,`paid`,`failed`,`expired`) | 付款嘗試狀態 |
| `raw_query_result` | TEXT | nullable | 綠界查詢原始回應（JSON 字串） |
| `created_at` | TEXT | NOT NULL, DEFAULT `datetime('now')` | 建立時間 |
| `updated_at` | TEXT | NOT NULL, DEFAULT `datetime('now')` | 更新時間 |
| `verified_at` | TEXT | nullable | 最後驗證時間 |

## 金流/第三方整合流程
### 現況（已實作）
- 已串接綠界 AIO 付款頁，付款發起端點：`POST /api/orders/:id/payment/start`。
- 本地端無法接收綠界 Server Notify，因此以 `POST /api/orders/:id/payment/verify` 主動查詢 `QueryTradeInfo` 驗證付款結果。
- 訂單頁回跳參數 `?payment=ecpay_return` 會觸發自動驗證；若仍待付款，前端會定時輪詢再次驗證。
- 新增 `order_payments` 表，保存每次付款嘗試與查詢結果快照。

### 相關配置
`.env.example` 使用：
- `ECPAY_MERCHANT_ID`
- `ECPAY_HASH_KEY`
- `ECPAY_HASH_IV`
- `ECPAY_ENV`
- `BASE_URL`（組合綠界回跳網址）
