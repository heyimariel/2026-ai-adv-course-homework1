const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../database');
const authMiddleware = require('../middleware/authMiddleware');
const ecpayService = require('../services/ecpayService');

const router = express.Router();

router.use(authMiddleware);

function generateOrderNo() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
  const random = uuidv4().slice(0, 5).toUpperCase();
  return `ORD-${dateStr}-${random}`;
}

function generateMerchantTradeNo() {
  const ts = String(Date.now()).slice(-10);
  const rand = uuidv4().replace(/-/g, '').slice(0, 8).toUpperCase();
  return `FL${ts}${rand}`.slice(0, 20);
}

function getOrderWithItems(orderId, userId) {
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(orderId, userId);
  if (!order) return null;
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
  return { ...order, items };
}

function getLatestPayment(orderId) {
  return db.prepare(
    `SELECT * FROM order_payments
     WHERE order_id = ? AND provider = 'ecpay'
     ORDER BY created_at DESC, id DESC LIMIT 1`
  ).get(orderId);
}

function mapEcpayResultToOrderStatus(result) {
  const tradeStatus = String(result.TradeStatus || '');
  const msg = `${result.RtnMsg || ''} ${result.TradeMsg || ''}`.toLowerCase();

  if (tradeStatus === '1') return 'paid';
  if (msg.includes('expired') || msg.includes('逾期')) return 'expired';
  if (msg.includes('failed') || msg.includes('失敗') || msg.includes('cancel') || msg.includes('取消')) {
    return 'failed';
  }
  if (tradeStatus === '0' || tradeStatus === '') return 'awaiting_payment';
  return 'awaiting_payment';
}

/**
 * @openapi
 * /api/orders:
 *   post:
 *     summary: 從購物車建立訂單
 *     tags: [Orders]
 *     security:
 *       - bearerAuth: []
 */
router.post('/', (req, res) => {
  const { recipientName, recipientEmail, recipientAddress } = req.body;
  const userId = req.user.userId;

  if (!recipientName || !recipientEmail || !recipientAddress) {
    return res.status(400).json({
      data: null,
      error: 'VALIDATION_ERROR',
      message: '收件人姓名、Email 和地址為必填欄位'
    });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(recipientEmail)) {
    return res.status(400).json({
      data: null,
      error: 'VALIDATION_ERROR',
      message: 'Email 格式不正確'
    });
  }

  const cartItems = db.prepare(
    `SELECT ci.id, ci.product_id, ci.quantity,
            p.name as product_name, p.price as product_price, p.stock as product_stock
     FROM cart_items ci
     JOIN products p ON ci.product_id = p.id
     WHERE ci.user_id = ?`
  ).all(userId);

  if (cartItems.length === 0) {
    return res.status(400).json({
      data: null,
      error: 'CART_EMPTY',
      message: '購物車為空'
    });
  }

  const insufficientItems = cartItems.filter(item => item.quantity > item.product_stock);
  if (insufficientItems.length > 0) {
    const names = insufficientItems.map(i => i.product_name).join(', ');
    return res.status(400).json({
      data: null,
      error: 'STOCK_INSUFFICIENT',
      message: `以下商品庫存不足：${names}`
    });
  }

  const totalAmount = cartItems.reduce((sum, item) => sum + item.product_price * item.quantity, 0);

  const orderId = uuidv4();
  const orderNo = generateOrderNo();

  const createOrder = db.transaction(() => {
    db.prepare(
      `INSERT INTO orders (id, order_no, user_id, recipient_name, recipient_email, recipient_address, total_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(orderId, orderNo, userId, recipientName, recipientEmail, recipientAddress, totalAmount);

    const insertItem = db.prepare(
      `INSERT INTO order_items (id, order_id, product_id, product_name, product_price, quantity)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    const updateStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');

    for (const item of cartItems) {
      insertItem.run(uuidv4(), orderId, item.product_id, item.product_name, item.product_price, item.quantity);
      updateStock.run(item.quantity, item.product_id);
    }

    db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
  });

  createOrder();

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  const orderItems = db.prepare(
    'SELECT product_name, product_price, quantity FROM order_items WHERE order_id = ?'
  ).all(orderId);

  res.status(201).json({
    data: {
      id: order.id,
      order_no: order.order_no,
      total_amount: order.total_amount,
      status: order.status,
      items: orderItems,
      created_at: order.created_at
    },
    error: null,
    message: '訂單建立成功'
  });
});

/**
 * @openapi
 * /api/orders:
 *   get:
 *     summary: 自己的訂單列表
 *     tags: [Orders]
 *     security:
 *       - bearerAuth: []
 */
router.get('/', (req, res) => {
  const orders = db.prepare(
    'SELECT id, order_no, total_amount, status, created_at FROM orders WHERE user_id = ? ORDER BY created_at DESC'
  ).all(req.user.userId);

  res.json({
    data: { orders },
    error: null,
    message: '成功'
  });
});

/**
 * @openapi
 * /api/orders/{id}:
 *   get:
 *     summary: 訂單詳情
 *     tags: [Orders]
 *     security:
 *       - bearerAuth: []
 */
router.get('/:id', (req, res) => {
  const order = getOrderWithItems(req.params.id, req.user.userId);

  if (!order) {
    return res.status(404).json({ data: null, error: 'NOT_FOUND', message: '訂單不存在' });
  }

  const latestPayment = getLatestPayment(order.id);

  res.json({
    data: {
      ...order,
      payment: latestPayment ? {
        status: latestPayment.status,
        merchant_trade_no: latestPayment.merchant_trade_no,
        trade_no: latestPayment.trade_no,
        payment_type: latestPayment.payment_type,
        verified_at: latestPayment.verified_at
      } : null
    },
    error: null,
    message: '成功'
  });
});

/**
 * @openapi
 * /api/orders/{id}/payment/start:
 *   post:
 *     summary: 啟動綠界付款流程
 *     tags: [Orders]
 *     security:
 *       - bearerAuth: []
 */
router.post('/:id/payment/start', (req, res) => {
  const userId = req.user.userId;
  const order = getOrderWithItems(req.params.id, userId);

  if (!order) {
    return res.status(404).json({ data: null, error: 'NOT_FOUND', message: '訂單不存在' });
  }

  if (order.status === 'paid') {
    return res.status(400).json({
      data: null,
      error: 'INVALID_STATUS',
      message: '訂單已付款，無需重新付款'
    });
  }

  const merchantTradeNo = generateMerchantTradeNo();
  const paymentId = uuidv4();
  const baseUrl = process.env.BASE_URL || 'http://localhost:3001';

  let payload;
  try {
    payload = ecpayService.buildCheckoutPayload({
      order,
      merchantTradeNo,
      items: order.items,
      returnUrl: `${baseUrl}/api/ecpay/notify`,
      clientBackUrl: `${baseUrl}/orders/${order.id}?payment=ecpay_return`,
      paymentInfoUrl: `${baseUrl}/api/ecpay/payment-info`,
      orderResultUrl: `${baseUrl}/orders/${order.id}?payment=ecpay_return`
    });
  } catch (err) {
    return res.status(500).json({
      data: null,
      error: 'INTERNAL_ERROR',
      message: '綠界設定不完整，請檢查環境變數'
    });
  }

  const savePayment = db.transaction(() => {
    db.prepare(
      `INSERT INTO order_payments
        (id, order_id, provider, merchant_trade_no, amount, status)
       VALUES (?, ?, 'ecpay', ?, ?, 'awaiting_payment')`
    ).run(paymentId, order.id, merchantTradeNo, order.total_amount);

    db.prepare(
      `UPDATE orders SET status = 'awaiting_payment' WHERE id = ?`
    ).run(order.id);
  });

  savePayment();

  res.json({
    data: {
      action: ecpayService.getCheckoutActionUrl(),
      method: 'POST',
      fields: payload,
      payment: {
        merchant_trade_no: merchantTradeNo,
        status: 'awaiting_payment'
      }
    },
    error: null,
    message: '付款流程已啟動'
  });
});

/**
 * @openapi
 * /api/orders/{id}/payment/verify:
 *   post:
 *     summary: 主動查詢綠界付款結果
 *     tags: [Orders]
 *     security:
 *       - bearerAuth: []
 */
router.post('/:id/payment/verify', async (req, res) => {
  const userId = req.user.userId;
  const order = getOrderWithItems(req.params.id, userId);

  if (!order) {
    return res.status(404).json({ data: null, error: 'NOT_FOUND', message: '訂單不存在' });
  }

  const payment = getLatestPayment(order.id);
  if (!payment) {
    return res.status(404).json({ data: null, error: 'NOT_FOUND', message: '找不到付款紀錄' });
  }

  if (order.status === 'paid' || payment.status === 'paid') {
    return res.json({
      data: {
        order: {
          ...order,
          status: 'paid',
          payment: {
            status: 'paid',
            merchant_trade_no: payment.merchant_trade_no,
            trade_no: payment.trade_no,
            payment_type: payment.payment_type,
            verified_at: payment.verified_at
          }
        },
        query: null
      },
      error: null,
      message: '付款成功'
    });
  }

  let queryResult;
  try {
    queryResult = await ecpayService.queryTradeInfo({ merchantTradeNo: payment.merchant_trade_no });
  } catch (err) {
    return res.status(502).json({
      data: null,
      error: 'PAYMENT_QUERY_FAILED',
      message: '查詢綠界付款結果失敗，請稍後再試'
    });
  }

  const newOrderStatus = mapEcpayResultToOrderStatus(queryResult);
  let newPaymentStatus = newOrderStatus;
  if (newPaymentStatus === 'pending') newPaymentStatus = 'awaiting_payment';

  const saveVerifyResult = db.transaction(() => {
    db.prepare(
      `UPDATE order_payments
       SET trade_no = ?, payment_type = ?, status = ?, raw_query_result = ?, updated_at = datetime('now'), verified_at = datetime('now')
       WHERE id = ?`
    ).run(
      queryResult.TradeNo || null,
      queryResult.PaymentType || null,
      newPaymentStatus,
      JSON.stringify(queryResult),
      payment.id
    );

    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(newOrderStatus, order.id);
  });

  saveVerifyResult();

  const updatedOrder = getOrderWithItems(order.id, userId);
  const updatedPayment = getLatestPayment(order.id);

  res.json({
    data: {
      order: {
        ...updatedOrder,
        payment: {
          status: updatedPayment.status,
          merchant_trade_no: updatedPayment.merchant_trade_no,
          trade_no: updatedPayment.trade_no,
          payment_type: updatedPayment.payment_type,
          verified_at: updatedPayment.verified_at
        }
      },
      query: queryResult
    },
    error: null,
    message: updatedOrder.status === 'paid' ? '付款成功' : '付款狀態已更新'
  });
});

/**
 * @openapi
 * /api/orders/{id}/payment/status:
 *   get:
 *     summary: 取得目前付款狀態（本地）
 *     tags: [Orders]
 *     security:
 *       - bearerAuth: []
 */
router.get('/:id/payment/status', (req, res) => {
  const userId = req.user.userId;
  const order = getOrderWithItems(req.params.id, userId);

  if (!order) {
    return res.status(404).json({ data: null, error: 'NOT_FOUND', message: '訂單不存在' });
  }

  const payment = getLatestPayment(order.id);

  res.json({
    data: {
      order_status: order.status,
      payment: payment ? {
        status: payment.status,
        merchant_trade_no: payment.merchant_trade_no,
        trade_no: payment.trade_no,
        payment_type: payment.payment_type,
        verified_at: payment.verified_at,
        updated_at: payment.updated_at
      } : null
    },
    error: null,
    message: '成功'
  });
});

module.exports = router;
