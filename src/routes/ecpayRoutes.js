const express = require('express');
const db = require('../database');
const ecpayService = require('../services/ecpayService');

const router = express.Router();

function mapCallbackToStatus(body) {
  const rtnCode = String(body.RtnCode || '');
  const msg = `${body.RtnMsg || ''} ${body.TradeMsg || ''}`.toLowerCase();

  if (rtnCode === '1') return 'paid';
  if (rtnCode === '2' || rtnCode === '10100073') return 'awaiting_payment';
  if (msg.includes('expired') || msg.includes('逾期')) return 'expired';
  if (msg.includes('failed') || msg.includes('失敗') || msg.includes('cancel') || msg.includes('取消')) {
    return 'failed';
  }

  return 'awaiting_payment';
}

function handleAioCallback(req, res) {
  const body = req.body || {};

  let valid = false;
  try {
    valid = ecpayService.verifyCheckMacValueWithConfig(body, 'sha256');
  } catch (err) {
    valid = false;
  }

  if (!valid) {
    return res.type('text/plain').send('1|OK');
  }

  const merchantTradeNo = body.MerchantTradeNo;
  if (!merchantTradeNo) {
    return res.type('text/plain').send('1|OK');
  }

  const payment = db.prepare(
    `SELECT * FROM order_payments
     WHERE provider = 'ecpay' AND merchant_trade_no = ?
     ORDER BY created_at DESC, id DESC LIMIT 1`
  ).get(merchantTradeNo);

  if (!payment) {
    return res.type('text/plain').send('1|OK');
  }

  const nextStatus = mapCallbackToStatus(body);

  const updatePaymentAndOrder = db.transaction(() => {
    db.prepare(
      `UPDATE order_payments
       SET trade_no = ?,
           payment_type = ?,
           status = CASE WHEN status = 'paid' THEN 'paid' ELSE ? END,
           raw_query_result = ?,
           updated_at = datetime('now'),
           verified_at = datetime('now')
       WHERE id = ?`
    ).run(
      body.TradeNo || payment.trade_no || null,
      body.PaymentType || payment.payment_type || null,
      nextStatus,
      JSON.stringify(body),
      payment.id
    );

    db.prepare(
      `UPDATE orders
       SET status = CASE WHEN status = 'paid' THEN 'paid' ELSE ? END
       WHERE id = ?`
    ).run(nextStatus, payment.order_id);
  });

  updatePaymentAndOrder();

  return res.type('text/plain').send('1|OK');
}

router.post('/notify', handleAioCallback);
router.post('/payment-info', handleAioCallback);

module.exports = router;
