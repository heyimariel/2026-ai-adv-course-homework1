const crypto = require('crypto');
const https = require('https');
const querystring = require('querystring');

function getConfig() {
  const merchantId = process.env.ECPAY_MERCHANT_ID;
  const hashKey = process.env.ECPAY_HASH_KEY;
  const hashIv = process.env.ECPAY_HASH_IV;
  const env = process.env.ECPAY_ENV === 'production' ? 'production' : 'staging';

  if (!merchantId || !hashKey || !hashIv) {
    throw new Error('ECPAY configuration is incomplete');
  }

  return { merchantId, hashKey, hashIv, env };
}

function getEndpoints(env) {
  if (env === 'production') {
    return {
      checkout: 'https://payment.ecpay.com.tw/Cashier/AioCheckOut/V5',
      queryTradeInfo: 'https://payment.ecpay.com.tw/Cashier/QueryTradeInfo/V5'
    };
  }

  return {
    checkout: 'https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5',
    queryTradeInfo: 'https://payment-stage.ecpay.com.tw/Cashier/QueryTradeInfo/V5'
  };
}

function formatMerchantTradeDate(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const mi = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${yyyy}/${mm}/${dd} ${hh}:${mi}:${ss}`;
}

function dotNetUrlEncode(str) {
  return encodeURIComponent(str)
    .replace(/%20/g, '+')
    .replace(/~/g, '%7E')
    .replace(/%2D/gi, '-')
    .replace(/%5F/gi, '_')
    .replace(/%2E/gi, '.')
    .replace(/%21/gi, '!')
    .replace(/%2A/gi, '*')
    .replace(/%28/gi, '(')
    .replace(/%29/gi, ')');
}

function generateCheckMacValue(params, hashKey, hashIv, algorithm = 'sha256') {
  const normalized = Object.entries(params)
    .filter(([key]) => key !== 'CheckMacValue')
    .reduce((acc, [key, value]) => {
      acc[key] = value == null ? '' : String(value);
      return acc;
    }, {});

  const sorted = Object.keys(normalized)
    .sort((a, b) => {
      const left = a.toLowerCase();
      const right = b.toLowerCase();
      if (left < right) return -1;
      if (left > right) return 1;
      return 0;
    })
    .map((key) => `${key}=${normalized[key]}`)
    .join('&');

  const raw = `HashKey=${hashKey}&${sorted}&HashIV=${hashIv}`;
  const encoded = dotNetUrlEncode(raw).toLowerCase();
  const hashAlgorithm = algorithm.toLowerCase() === 'md5' ? 'md5' : 'sha256';

  return crypto.createHash(hashAlgorithm).update(encoded).digest('hex').toUpperCase();
}

function verifyCheckMacValue(params, hashKey, hashIv, algorithm = 'sha256') {
  if (!params || typeof params !== 'object') return false;
  const received = String(params.CheckMacValue || '').trim().toUpperCase();
  if (!received) return false;

  const expected = generateCheckMacValue(params, hashKey, hashIv, algorithm);
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  if (receivedBuffer.length !== expectedBuffer.length) return false;
  return crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
}

function summarizeItems(items) {
  if (!items || items.length === 0) return 'Flower Life Order';
  return items.map((item) => `${item.product_name} x ${item.quantity}`).join('#').slice(0, 200);
}

function buildCheckoutPayload({
  order,
  merchantTradeNo,
  items,
  returnUrl,
  clientBackUrl,
  paymentInfoUrl,
  orderResultUrl
}) {
  const { merchantId, hashKey, hashIv } = getConfig();

  const payload = {
    MerchantID: merchantId,
    MerchantTradeNo: merchantTradeNo,
    MerchantTradeDate: formatMerchantTradeDate(),
    PaymentType: 'aio',
    TotalAmount: String(order.total_amount),
    TradeDesc: 'Flower Life Order',
    ItemName: summarizeItems(items),
    ReturnURL: returnUrl,
    ChoosePayment: 'ALL',
    EncryptType: '1',
    ClientBackURL: clientBackUrl
  };

  if (paymentInfoUrl) payload.PaymentInfoURL = paymentInfoUrl;
  if (orderResultUrl) payload.OrderResultURL = orderResultUrl;

  payload.CheckMacValue = generateCheckMacValue(payload, hashKey, hashIv);
  return payload;
}

function postForm(url, form) {
  const body = querystring.stringify(form);
  const urlObj = new URL(url);

  const options = {
    method: 'POST',
    hostname: urlObj.hostname,
    path: `${urlObj.pathname}${urlObj.search}`,
    port: urlObj.port || 443,
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': Buffer.byteLength(body)
    }
  };

  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let raw = '';
      res.on('data', (chunk) => { raw += chunk; });
      res.on('end', () => resolve(raw));
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function queryTradeInfo({ merchantTradeNo }) {
  const { merchantId, hashKey, hashIv, env } = getConfig();
  const endpoints = getEndpoints(env);

  const params = {
    MerchantID: merchantId,
    MerchantTradeNo: merchantTradeNo,
    TimeStamp: String(Math.floor(Date.now() / 1000))
  };
  params.CheckMacValue = generateCheckMacValue(params, hashKey, hashIv, 'sha256');

  const raw = await postForm(endpoints.queryTradeInfo, params);
  const parsed = querystring.parse(raw);
  const isValid = verifyCheckMacValue(parsed, hashKey, hashIv, 'sha256');
  if (!isValid) {
    const err = new Error('Invalid QueryTradeInfo CheckMacValue');
    err.code = 'INVALID_QUERY_CHECKMAC';
    throw err;
  }

  return parsed;
}

function getCheckoutActionUrl() {
  const { env } = getConfig();
  const endpoints = getEndpoints(env);
  return endpoints.checkout;
}

function verifyCheckMacValueWithConfig(params, algorithm = 'sha256') {
  const { hashKey, hashIv } = getConfig();
  return verifyCheckMacValue(params, hashKey, hashIv, algorithm);
}

module.exports = {
  generateCheckMacValue,
  verifyCheckMacValue,
  verifyCheckMacValueWithConfig,
  buildCheckoutPayload,
  queryTradeInfo,
  getCheckoutActionUrl
};
