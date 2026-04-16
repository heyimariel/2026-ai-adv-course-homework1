const { app, request, registerUser } = require('./setup');
const ecpayService = require('../src/services/ecpayService');

describe('Orders API', () => {
  let userToken;
  let productId;
  let orderId;

  beforeAll(async () => {
    // Register a user for order tests
    const { token } = await registerUser();
    userToken = token;

    // Get a product id
    const prodRes = await request(app).get('/api/products');
    productId = prodRes.body.data.products[0].id;

    // Add product to cart
    await request(app)
      .post('/api/cart')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ productId, quantity: 1 });
  });

  it('should create an order from cart', async () => {
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        recipientName: '測試收件人',
        recipientEmail: 'recipient@example.com',
        recipientAddress: '台北市測試路 123 號',
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('error', null);
    expect(res.body).toHaveProperty('message');
    expect(res.body.data).toHaveProperty('id');
    expect(res.body.data).toHaveProperty('order_no');
    expect(res.body.data).toHaveProperty('total_amount');
    expect(res.body.data).toHaveProperty('status', 'pending');
    expect(res.body.data).toHaveProperty('items');
    expect(Array.isArray(res.body.data.items)).toBe(true);

    orderId = res.body.data.id;
  });

  it('should fail to create order with empty cart', async () => {
    // The cart was already cleared by the previous order
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        recipientName: '測試收件人',
        recipientEmail: 'recipient@example.com',
        recipientAddress: '台北市測試路 123 號',
      });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('data', null);
    expect(res.body).toHaveProperty('error');
  });

  it('should fail to create order without auth', async () => {
    const res = await request(app)
      .post('/api/orders')
      .send({
        recipientName: '測試收件人',
        recipientEmail: 'recipient@example.com',
        recipientAddress: '台北市測試路 123 號',
      });

    expect(res.status).toBe(401);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error).not.toBeNull();
  });

  it('should get order list', async () => {
    const res = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('error', null);
    expect(res.body.data).toHaveProperty('orders');
    expect(Array.isArray(res.body.data.orders)).toBe(true);
    expect(res.body.data.orders.length).toBeGreaterThan(0);
  });

  it('should get order detail', async () => {
    const res = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('error', null);
    expect(res.body.data).toHaveProperty('id', orderId);
    expect(res.body.data).toHaveProperty('order_no');
    expect(res.body.data).toHaveProperty('items');
    expect(Array.isArray(res.body.data.items)).toBe(true);
  });

  it('should return 404 for non-existent order', async () => {
    const res = await request(app)
      .get('/api/orders/non-existent-order-id')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('data', null);
    expect(res.body).toHaveProperty('error');
  });

  it('should start ecpay payment flow', async () => {
    const res = await request(app)
      .post(`/api/orders/${orderId}/payment/start`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body.data).toHaveProperty('action');
    expect(res.body.data).toHaveProperty('fields');
    expect(res.body.data.fields).toHaveProperty('MerchantTradeNo');
    expect(res.body.data.fields).toHaveProperty('CheckMacValue');
    expect(res.body.data.fields).toHaveProperty('ChoosePayment', 'ALL');
    expect(res.body.data.fields).toHaveProperty('PaymentInfoURL');
    expect(res.body.data.fields).toHaveProperty('OrderResultURL');
  });

  it('should verify payment result and mark order paid', async () => {
    const spy = vi.spyOn(ecpayService, 'queryTradeInfo').mockResolvedValue({
      TradeStatus: '1',
      TradeNo: 'TEST_TRADE_NO_001',
      MerchantTradeNo: 'MOCK_MERCHANT_NO',
      PaymentType: 'Credit_CreditCard'
    });

    const res = await request(app)
      .post(`/api/orders/${orderId}/payment/verify`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body.data.order).toHaveProperty('id', orderId);
    expect(res.body.data.order).toHaveProperty('status', 'paid');
    expect(res.body.data.order).toHaveProperty('payment');
    expect(res.body.data.order.payment).toHaveProperty('status', 'paid');

    spy.mockRestore();
  });

  it('should mark order paid after ecpay return callback', async () => {
    const { token } = await registerUser();

    const prodRes = await request(app).get('/api/products');
    const nextProductId = prodRes.body.data.products[0].id;

    await request(app)
      .post('/api/cart')
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: nextProductId, quantity: 1 });

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({
        recipientName: '回呼測試',
        recipientEmail: 'callback@example.com',
        recipientAddress: '台北市回呼路 1 號',
      });

    const newOrderId = orderRes.body.data.id;

    const startRes = await request(app)
      .post(`/api/orders/${newOrderId}/payment/start`)
      .set('Authorization', `Bearer ${token}`);

    const merchantTradeNo = startRes.body.data.payment.merchant_trade_no;

    const callbackBase = {
      MerchantID: process.env.ECPAY_MERCHANT_ID || '3002607',
      MerchantTradeNo: merchantTradeNo,
      RtnCode: '1',
      RtnMsg: '交易成功',
      TradeNo: 'TEST_TRADE_CALLBACK_001',
      TradeAmt: String(orderRes.body.data.total_amount),
      PaymentType: 'Credit_CreditCard',
      TradeDate: '2026/04/16 10:00:00',
      SimulatePaid: '1'
    };

    const callbackPayload = {
      ...callbackBase,
      CheckMacValue: ecpayService.generateCheckMacValue(
        callbackBase,
        process.env.ECPAY_HASH_KEY || 'pwFHCqoQZGmho4w6',
        process.env.ECPAY_HASH_IV || 'EkRm7iFT261dpevs',
        'sha256'
      )
    };

    const callbackRes = await request(app)
      .post('/api/ecpay/notify')
      .type('form')
      .send(callbackPayload);

    expect(callbackRes.status).toBe(200);
    expect(callbackRes.text).toBe('1|OK');

    const detailRes = await request(app)
      .get(`/api/orders/${newOrderId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.status).toBe('paid');
    expect(detailRes.body.data.payment).not.toBeNull();
    expect(detailRes.body.data.payment.status).toBe('paid');
    expect(detailRes.body.data.payment.trade_no).toBe('TEST_TRADE_CALLBACK_001');
  });
});
