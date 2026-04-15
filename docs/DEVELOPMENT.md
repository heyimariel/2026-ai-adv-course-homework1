# DEVELOPMENT

## 開發原則
- 所有 API 回傳固定格式：`{ data, error, message }`。
- 新增後端路由時，必須同步補 JSDoc OpenAPI 區塊，避免 `npm run openapi` 文件缺漏。
- 任何會跨多表修改的業務操作（例如下單）必須包 transaction。
- 管理端功能需「前端 guard + 後端 middleware」雙層保護，不能只依賴任一側。

## 命名規則對照表
| 範圍 | 規則 | 範例 |
| --- | --- | --- |
| 路由檔 | `<domain>Routes.js` | `orderRoutes.js` |
| Middleware 檔 | `<purpose>Middleware.js` | `authMiddleware.js` |
| 前端頁面 JS | 與 `pageScript` 一致，kebab-case | `order-detail.js` |
| EJS 頁面 | 與路由語義對應，kebab-case | `product-detail.ejs` |
| DB 欄位 | snake_case | `created_at`, `recipient_email` |
| JSON body 欄位 | camelCase | `recipientName`, `productId` |
| 錯誤代碼 | UPPER_SNAKE_CASE | `VALIDATION_ERROR`, `STOCK_INSUFFICIENT` |
| localStorage key | `flower_*` 前綴 | `flower_token`, `flower_session_id` |
| 訂單編號 | `ORD-YYYYMMDD-XXXXX` | `ORD-20260415-1A2B3` |

## 模組系統說明
### 後端（Node）
- 使用 CommonJS：`require(...)` / `module.exports`。
- 同步 DB 操作（better-sqlite3）在 request handler 內直接執行。
- `app.js` 匯出 app 供 `server.js` 啟動與 `tests` 注入。

### 前端（瀏覽器）
- 非 bundler 模式，透過 `<script>` 載入。
- 全域物件依序為：`Auth` -> `apiFetch` -> `Notification` -> 各頁 Vue app。
- Vue 使用 `createApp` + Composition API（`ref/computed/onMounted/watch`）。

## 新增 API 的標準步驟
1. 建立或擴充 `src/routes/*Routes.js`。
2. 定義輸入驗證與錯誤碼，回應保持 `{ data, error, message }`。
3. 若需授權，掛上 `authMiddleware` 或 `authMiddleware + adminMiddleware`。
4. 在 route 前加 `@openapi` JSDoc 區塊。
5. 在 `app.js` 掛載 prefix（若為新路由檔）。
6. 新增測試至 `tests/`，必要時更新 `vitest.config.js` 順序。
7. 更新 `docs/FEATURES.md` 與 `docs/ARCHITECTURE.md` 的路由表。

## 新增 middleware 的標準步驟
1. 在 `src/middleware/` 建立 `<name>Middleware.js`。
2. 只做單一責任（驗證、授權、session 注入、錯誤包裝等）。
3. 錯誤訊息用既有 error code 風格。
4. 在 `app.js` 或指定 route 以最小範圍掛載。
5. 增加對應測試（成功 + 失敗 + 邊界情境）。

## 新增 DB 欄位/資料表流程（本專案無 migration 工具）
1. 修改 `src/database.js` 的 `CREATE TABLE IF NOT EXISTS` 區塊。
2. 若涉及 seed，更新 `seedAdminUser()` 或 `seedProducts()`。
3. 檢查舊資料相容性：
   - 因為用 `IF NOT EXISTS`，既有表不會自動補欄位。
   - 變更 schema 通常需手動 migration（例如 `ALTER TABLE` 或重建 DB）。
4. 更新所有 SQL 查詢與 API 回傳欄位。
5. 更新 `docs/ARCHITECTURE.md` schema 表與 `docs/FEATURES.md` 行為描述。
6. 重跑測試，確認交易流程未破壞。

## 環境變數表
| 變數 | 用途 | 必要性 | 預設值/現況 |
| --- | --- | --- | --- |
| `JWT_SECRET` | JWT 簽章與驗證金鑰 | 必填（`server.js` 會檢查） | 無預設；缺少會中止啟動 |
| `PORT` | HTTP 監聽埠 | 選填 | `3001` |
| `FRONTEND_URL` | CORS allow origin | 選填 | `http://localhost:3001`（`app.js` fallback） |
| `BASE_URL` | 預留基礎網址（目前程式未直接使用） | 選填 | `http://localhost:3001` |
| `ADMIN_EMAIL` | seed admin 帳號 | 選填 | `admin@hexschool.com` |
| `ADMIN_PASSWORD` | seed admin 密碼 | 選填 | `12345678` |
| `NODE_ENV` | 控制 bcrypt seed salt rounds | 選填 | 非 `test` 時 rounds=10；`test` 時 rounds=1 |
| `ECPAY_MERCHANT_ID` | 預留金流設定 | 選填 | `.env.example` 提供示意值 |
| `ECPAY_HASH_KEY` | 預留金流設定 | 選填 | `.env.example` 提供示意值 |
| `ECPAY_HASH_IV` | 預留金流設定 | 選填 | `.env.example` 提供示意值 |
| `ECPAY_ENV` | 預留金流環境切換 | 選填 | `staging` |

## JSDoc 格式說明與範例
本專案 API 文件採 `swagger-jsdoc`，直接讀 route 檔案中的 `@openapi` 註解。

### 必備區塊
- path 與 method
- `summary`、`tags`
- `parameters`（query/path）
- `requestBody`（若有）
- `responses`（至少成功碼與常見失敗碼）
- `security`（需要授權時）

### 範例
```js
/**
 * @openapi
 * /api/orders/{id}/pay:
 *   patch:
 *     summary: 模擬付款（更新訂單付款狀態）
 *     tags: [Orders]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [action]
 *             properties:
 *               action:
 *                 type: string
 *                 enum: [success, fail]
 *     responses:
 *       200:
 *         description: 付款狀態更新成功
 */
```

## 本地開發流程建議
1. `npm install`
2. `cp .env.example .env` 並設定 `JWT_SECRET`
3. 開兩個終端：`npm run dev:css` 與 `npm run dev:server`
4. 每次改 API 後跑 `npm run test`
5. 需要更新 API 文件時跑 `npm run openapi`

## 計畫歸檔流程
1. 計畫檔案命名格式：`YYYY-MM-DD-<feature-name>.md`
2. 計畫文件結構：`User Story -> Spec -> Tasks`
3. 功能完成後：移至 `docs/plans/archive/`
4. 更新 `docs/FEATURES.md` 和 `docs/CHANGELOG.md`

## Pull Request / 提交前檢查清單
- `npm run test` 全綠。
- 新增/修改路由有對應測試。
- 有變更 API 行為時，文件已同步（至少 `FEATURES.md`、`ARCHITECTURE.md`）。
- 無硬編碼敏感資訊（`.env` 不入版控）。
