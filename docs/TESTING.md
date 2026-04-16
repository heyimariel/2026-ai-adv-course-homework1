# TESTING

## 測試框架與策略
- 測試工具：`Vitest + Supertest`。
- 測試型態：以 API 整合測試為主，直接對 Express app 發請求。
- 執行模式：`fileParallelism: false`，檔案固定順序執行（避免共享 DB 造成競態）。

## 測試檔案表
| 檔案 | 覆蓋範圍 | 依賴 |
| --- | --- | --- |
| `tests/setup.js` | 共用 helper：`getAdminToken()`、`registerUser()` | 依賴 seed admin（`admin@hexschool.com / 12345678`） |
| `tests/auth.test.js` | 註冊、重複 email、登入、profile | 依賴 auth API 與 JWT |
| `tests/products.test.js` | 商品列表、分頁、詳情、404 | 依賴 seed products |
| `tests/cart.test.js` | 訪客/會員購物車 CRUD | 依賴 products API、session 機制 |
| `tests/orders.test.js` | 建單、空車、未授權、列表、詳情、綠界付款啟動與驗證 | 依賴 cart API、auth、ecpayService mock |
| `tests/adminProducts.test.js` | 後台商品 CRUD、權限檢查 | 依賴 admin token |
| `tests/adminOrders.test.js` | 後台訂單列表/篩選/詳情、權限檢查 | 依賴先建立一筆會員訂單 |
| `tests/ecpayService.test.js` | `CheckMacValue` 計算與簽章參數處理 | 無 DB 依賴，純函式測試 |

## 執行順序與依賴關係
`vitest.config.js` 指定順序如下：
1. `tests/auth.test.js`
2. `tests/products.test.js`
3. `tests/cart.test.js`
4. `tests/orders.test.js`
5. `tests/adminProducts.test.js`
6. `tests/adminOrders.test.js`

補充：`tests/ecpayService.test.js` 為純函式測試，會隨整體測試一併執行，但不依賴 DB 狀態。

### 為何要固定順序
- 本專案測試共用同一 SQLite 檔案，且非隔離 transaction rollback。
- 某些測試假設已有 seed data 或先前步驟建立的資源。
- 關閉平行可降低非決定性失敗（flaky tests）。

## 輔助函式說明
### `getAdminToken()`
- 透過 `/api/auth/login` 使用 seed admin 帳密取得 JWT。
- 供所有 admin API 測試重用。

### `registerUser(overrides)`
- 動態產生唯一 email（`Date.now + random`）避免衝突。
- 回傳 `{ token, user }`。
- 用於需要獨立會員身分的測試（cart/orders/admin permission case）。

## 執行方式
```bash
npm run test
```

若只跑單檔（建議除錯用）：
```bash
npx vitest run tests/orders.test.js
```

## 撰寫新測試的步驟
1. 判斷功能屬於既有檔案或需新增新檔。
2. 需要登入態時優先使用 `registerUser()`，避免互相污染。
3. 準備前置資料（例如先加購物車再建單）。
4. 驗證三層：
   - HTTP status
   - 統一回應欄位（`data/error/message`）
   - 業務欄位（如 `status`, `total_amount`, `items`）
5. 至少覆蓋一個失敗分支（validation/unauthorized/not found）。
6. 執行全測試確認沒有對其他檔案造成副作用。

## 新測試範例
```js
const { app, request, registerUser } = require('./setup');
const ecpayService = require('../src/services/ecpayService');

describe('Orders Payment Verify API', () => {
  it('should mark order paid after verify', async () => {
    const { token } = await registerUser();

    const prodRes = await request(app).get('/api/products');
    const productId = prodRes.body.data.products[0].id;

    await request(app)
      .post('/api/cart')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId, quantity: 1 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        recipientName: '測試',
        recipientEmail: 'test@example.com',
        recipientAddress: '台北市測試路 1 號',
      });

    await request(app)
      .post(`/api/orders/${orderRes.body.data.id}/payment/start`)
      .set('Authorization', `Bearer ${token}`)
      .send();

    const spy = vi.spyOn(ecpayService, 'queryTradeInfo').mockResolvedValue({
      TradeStatus: '1',
      TradeNo: 'TEST_TRADE_NO_001',
      MerchantTradeNo: 'MOCK_MERCHANT_NO',
      PaymentType: 'Credit_CreditCard'
    });

    const verifyRes = await request(app)
      .post(`/api/orders/${orderRes.body.data.id}/payment/verify`)
      .set('Authorization', `Bearer ${token}`);

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.error).toBeNull();
    expect(verifyRes.body.data.order.status).toBe('paid');

    spy.mockRestore();
  });
});
```

## 常見陷阱
- `JWT_SECRET` 未設定會導致 app 啟動異常（在整包執行時可能直接失敗）。
- admin 測試依賴 seed 密碼，若變更 `ADMIN_PASSWORD` 需同步測試 helper。
- 測試間共享 DB 狀態，新增測試時要避免假設「資料庫是空的」。
- 若新增 schema 欄位但未處理舊 DB，可能只在 CI/他人環境失敗。
- 前端免運邏輯與後端無關，API 測試不會涵蓋運費呈現。

## 建議補強案例
1. 加上 `/api/orders/:id/payment/verify` 的延遲入帳與逾期分支測試。
2. 新增 cart dual-auth 優先權測試（有無效 token 且有 session 時應 401）。
3. 新增 admin 刪商品遇 pending 訂單的 `409 CONFLICT` 測試。
4. 加入 500 error 測試（可用 mock 注入例外）驗證 `errorHandler` 輸出。
