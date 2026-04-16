# FEATURES

## 完成狀態總覽
| 功能區塊 | 狀態 | 說明 |
| --- | --- | --- |
| 會員註冊/登入/個人資料 | ✅ 完成 | JWT 7 天有效，含重複 email 與格式驗證 |
| 商品前台瀏覽 | ✅ 完成 | 分頁列表與商品詳情 |
| 購物車（訪客+會員） | ✅ 完成 | 雙模式認證、數量累加與庫存檢查 |
| 結帳與訂單建立 | ✅ 完成 | Transaction 建單、扣庫存、清購物車 |
| 訂單查詢與綠界付款 | ✅ 完成 | 啟動付款 + 本地主動查詢驗證（無 Server Notify） |
| 後台商品管理 | ✅ 完成 | admin 才可 CRUD，含 pending 訂單刪除保護 |
| 後台訂單管理 | ✅ 完成 | 列表、狀態篩選、詳情 |
| OpenAPI 產生 | ✅ 完成 | 從 route JSDoc 生成 |
| 第三方金流（綠界） | ✅ 完成 | 使用 AIO + QueryTradeInfo，前端回跳後自動驗證 |

## 共通機制
### 統一回應格式
- 成功：`error = null`，`data` 為物件或 `null`。
- 失敗：`data = null`，`error` 為錯誤代碼字串。

### 常見錯誤碼
| 錯誤碼 | 常見情境 |
| --- | --- |
| `VALIDATION_ERROR` | 缺必填、型別不符、格式錯誤 |
| `UNAUTHORIZED` | 缺 token、token 無效、帳密錯誤 |
| `FORBIDDEN` | 非 admin 呼叫後台 API |
| `NOT_FOUND` | 查無商品/訂單/購物車項目/路徑 |
| `CONFLICT` | 註冊重複 email、刪商品但有 pending 訂單 |
| `STOCK_INSUFFICIENT` | 加購或改數量超過庫存、建單前庫存不足 |
| `CART_EMPTY` | 建單時購物車沒有商品 |
| `INVALID_STATUS` | 已付款訂單再次啟動付款 |
| `PAYMENT_QUERY_FAILED` | 主動查詢綠界付款結果失敗（上游錯誤或網路問題） |
| `INTERNAL_ERROR` | 未捕捉錯誤（errorHandler 統一處理） |

## 功能一：會員認證
### 端點
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/profile`

### 行為描述
註冊與登入都會回傳 JWT 與 user 基本資料。`/profile` 需 Bearer token，並且會再查 DB 確認該 user 仍存在。token payload 含角色，可供後續 admin 授權判斷。

### 請求參數
| 端點 | Body 欄位 | 必填 | 預設值/限制 |
| --- | --- | --- | --- |
| `/register` | `email` | 必填 | 符合 email regex |
| `/register` | `password` | 必填 | 長度 >= 6 |
| `/register` | `name` | 必填 | 非空 |
| `/login` | `email` | 必填 | 無 |
| `/login` | `password` | 必填 | 無 |

### 業務邏輯
- `register` 先查重複 email，再 bcrypt hash（rounds=10）後寫入 `users`。
- `login` 用 `bcrypt.compareSync` 驗密碼。
- token `expiresIn: '7d'`。

### 錯誤情境
- 重複 email -> `409 CONFLICT`。
- email 格式錯誤 -> `400 VALIDATION_ERROR`。
- 登入帳密錯誤 -> `401 UNAUTHORIZED`。
- profile 缺 token 或 token 失效 -> `401 UNAUTHORIZED`。

## 功能二：商品瀏覽（前台）
### 端點
- `GET /api/products`
- `GET /api/products/:id`

### 行為描述
首頁與商品頁皆使用此 API。列表依 `created_at DESC` 排序並支援分頁；單品查詢用 UUID 精準取得。前端若商品不存在會顯示「找不到此商品」。

### 查詢參數與預設
| 參數 | 預設 | 約束 |
| --- | --- | --- |
| `page` | `1` | 最小 1，非數字時 fallback 1 |
| `limit` | `10` | 最小 1，最大 100 |

### 錯誤情境
- `/products/:id` 查無資料 -> `404 NOT_FOUND`。

## 功能三：購物車（雙模式認證）
### 端點
- `GET /api/cart`
- `POST /api/cart`
- `PATCH /api/cart/:itemId`
- `DELETE /api/cart/:itemId`

### 非標準機制：雙模式認證流程
1. 若有 Bearer token：驗 JWT。
2. token 無效直接 `401`（不使用 session fallback）。
3. 若無 token 但有 `X-Session-Id`：訪客模式可操作購物車。
4. 兩者都無：`401`。

### 行為描述
- 同 owner（`user_id` 或 `session_id`）且同商品重複加入時，會做「數量累加」，不是新增第二列。
- 每次加購/改量都檢查當下 `products.stock`。
- `GET /api/cart` 回傳 `items` 與 `total`（僅商品小計，不含運費）。

### 查詢/請求參數
| 端點 | 參數 | 必填 | 預設/限制 |
| --- | --- | --- | --- |
| `POST /api/cart` | `productId` | 必填 | 必須存在於 `products` |
| `POST /api/cart` | `quantity` | 選填 | 預設 1，需正整數 |
| `PATCH /api/cart/:itemId` | `quantity` | 必填 | 正整數且不可超庫存 |
| 所有 cart API | `Authorization` 或 `X-Session-Id` | 至少其一 | Authorization 優先 |

### 業務邏輯
- 新增商品：
  - 若 cart 已有同商品 -> `quantity += 新增量`。
  - 否則新增 `cart_items`。
- 更新數量：以 `itemId + owner` 找資料，防止跨帳號/跨 session 修改。
- 刪除：同樣以 `itemId + owner` 驗證後刪除。

### 錯誤情境
- 缺 `productId` -> `400 VALIDATION_ERROR`。
- quantity 非正整數 -> `400 VALIDATION_ERROR`。
- 商品不存在 -> `404 NOT_FOUND`。
- 庫存不足 -> `400 STOCK_INSUFFICIENT`。
- item 不屬於該 owner 或不存在 -> `404 NOT_FOUND`。

## 功能四：結帳與訂單（會員）
### 端點
- `POST /api/orders`
- `GET /api/orders`
- `GET /api/orders/:id`
- `POST /api/orders/:id/payment/start`
- `POST /api/orders/:id/payment/verify`
- `GET /api/orders/:id/payment/status`

### 行為描述
- 只有登入會員可建立/查詢自己的訂單。
- 建單來源固定為 `cart_items.user_id = 當前 user`。
- 建單成功後會清空該會員購物車。
- 訂單詳情會回完整收件資料與訂單明細。

### 建單 request body
| 欄位 | 必填 | 限制 |
| --- | --- | --- |
| `recipientName` | 必填 | 非空 |
| `recipientEmail` | 必填 | email regex |
| `recipientAddress` | 必填 | 非空 |

### 付款啟動 request body
- 無 request body（由後端依訂單內容組裝綠界參數）。

### 核心業務邏輯
- `generateOrderNo()`：`ORD-YYYYMMDD-<5碼 UUID 前綴>`。
- 建單 transaction 包含四步：
  1. `INSERT orders`
  2. 逐項 `INSERT order_items`（保存商品名稱與價格快照）
  3. `UPDATE products SET stock = stock - ?`
  4. `DELETE cart_items WHERE user_id = ?`
- 建單前會先檢查「購物車是否為空」與「每項庫存是否足夠」。
- `payment/start` 會建立 `order_payments` 紀錄並把訂單標記為 `awaiting_payment`。
- `payment/verify` 會主動呼叫綠界 `QueryTradeInfo`，依結果更新為 `paid/awaiting_payment/failed/expired`。
- 支援綠界全付款方式（信用卡/ATM/超商等），延遲入帳情境維持 `awaiting_payment`。

### 錯誤情境
- 缺收件欄位或 email 格式錯 -> `400 VALIDATION_ERROR`。
- 購物車為空 -> `400 CART_EMPTY`。
- 有任一項庫存不足 -> `400 STOCK_INSUFFICIENT`（訊息列商品名）。
- 查不到訂單或非本人 -> `404 NOT_FOUND`。
- 已付款訂單再次啟動付款 -> `400 INVALID_STATUS`。
- 查詢綠界失敗 -> `502 PAYMENT_QUERY_FAILED`。

## 功能五：後台商品管理（admin）
### 端點
- `GET /api/admin/products`
- `POST /api/admin/products`
- `PUT /api/admin/products/:id`
- `DELETE /api/admin/products/:id`

### 行為描述
- 後台全端點都先經 `authMiddleware` 再 `adminMiddleware`。
- 支援商品分頁查詢。
- 新增與編輯都驗證 `price` 與 `stock` 為整數且不違反上下界。
- 刪除時若商品出現在任一 `pending` 訂單，拒絕刪除，避免履約中的訂單失去商品參照。

### 參數與預設
| 端點 | 參數 | 必填 | 預設/限制 |
| --- | --- | --- | --- |
| `GET` | `page` | 選填 | 預設 1 |
| `GET` | `limit` | 選填 | 預設 10，最大 100 |
| `POST` | `name` | 必填 | 非空 |
| `POST` | `price` | 必填 | 正整數 |
| `POST` | `stock` | 必填 | 非負整數 |
| `POST` | `description`, `image_url` | 選填 | 可為 null |
| `PUT` | `name`, `description`, `price`, `stock`, `image_url` | 選填 | 有傳值才更新 |

### 錯誤情境
- 非 admin -> `403 FORBIDDEN`。
- 未登入 -> `401 UNAUTHORIZED`。
- 商品不存在 -> `404 NOT_FOUND`。
- 資料驗證失敗 -> `400 VALIDATION_ERROR`。
- 有 pending 訂單關聯時刪除 -> `409 CONFLICT`。

## 功能六：後台訂單管理（admin）
### 端點
- `GET /api/admin/orders`
- `GET /api/admin/orders/:id`

### 行為描述
- 可看全部訂單，預設依 `created_at DESC`。
- 支援 `status` 篩選（`pending/awaiting_payment/paid/failed/expired`）。
- 詳情會額外查使用者姓名與 email 併入 `data.user`。

### 查詢參數與預設
| 參數 | 預設 | 限制 |
| --- | --- | --- |
| `page` | `1` | 最小 1 |
| `limit` | `10` | 1~100 |
| `status` | 無 | 僅 `pending/awaiting_payment/paid/failed/expired` 才生效；非法值等同不篩選 |

### 錯誤情境
- 非 admin -> `403 FORBIDDEN`。
- 未登入 -> `401 UNAUTHORIZED`。
- 訂單不存在 -> `404 NOT_FOUND`。

## 功能七：前端頁面與行為
### 前台頁面
| 路徑 | 行為 |
| --- | --- |
| `/` | 載入商品、展示推薦區塊、可直接加購 |
| `/products/:id` | 顯示單品資訊、庫存限制數量加減 |
| `/cart` | 顯示購物車、修改數量、刪除商品、導向結帳 |
| `/checkout` | 若未登入自動導向 login；送出收件資訊建單 |
| `/login` | 登入/註冊雙 tab，同頁切換 |
| `/orders` | 會員訂單列表 |
| `/orders/:id` | 訂單詳情、前往綠界付款、回跳自動查詢與輪詢 |

### 後台頁面
| 路徑 | 行為 |
| --- | --- |
| `/admin/products` | 商品 CRUD modal 流程 |
| `/admin/orders` | 訂單列表、狀態篩選、詳情 modal |

### 前端業務注意點
- `apiFetch` 遇到 `401` 會清 token/user 並導向 `/login`。
- 所有請求都會附 `X-Session-Id`，即使已登入也會送出。
- `/cart` 顯示免運提示邏輯：`total >= 500` 視為免運（純前端顯示，後端不計運費）。

## 功能八：測試覆蓋狀況
- 已涵蓋：認證、商品、購物車（雙模式）、會員訂單（含付款啟動/驗證）、後台商品、後台訂單、`ecpayService` 簽章演算法。
- 尚未涵蓋：
  - ATM/超商延遲入帳與逾期分支。
  - 後台刪商品遇 pending 訂單的 `409` 路徑。
  - 錯誤處理器 `errorHandler` 的非操作型錯誤覆蓋。
