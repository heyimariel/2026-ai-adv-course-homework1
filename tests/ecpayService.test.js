const { generateCheckMacValue } = require('../src/services/ecpayService');

describe('ecpayService.generateCheckMacValue', () => {
  it('should match ECPay AIO SHA256 example vector', () => {
    const params = {
      TradeDesc: '促銷方案',
      PaymentType: 'aio',
      MerchantTradeDate: '2023/03/12 15:30:23',
      MerchantTradeNo: 'ecpay20230312153023',
      MerchantID: '3002607',
      ReturnURL: 'https://www.ecpay.com.tw/receive.php',
      ItemName: 'Apple iphone 15',
      TotalAmount: '30000',
      ChoosePayment: 'ALL',
      EncryptType: '1'
    };

    const value = generateCheckMacValue(params, 'pwFHCqoQZGmho4w6', 'EkRm7iFT261dpevs', 'sha256');

    expect(value).toBe('6C51C9E6888DE861FD62FB1DD17029FC742634498FD813DC43D4243B5685B840');
  });

  it('should ignore CheckMacValue in input params', () => {
    const base = {
      MerchantID: '3002607',
      MerchantTradeNo: 'abc123',
      MerchantTradeDate: '2026/04/15 10:00:00',
      PaymentType: 'aio',
      TotalAmount: '100',
      TradeDesc: 'test',
      ItemName: 'rose',
      ReturnURL: 'https://example.com/notify',
      ChoosePayment: 'ALL',
      EncryptType: '1'
    };

    const withMac = {
      ...base,
      CheckMacValue: 'SHOULD_NOT_BE_INCLUDED'
    };

    const fromBase = generateCheckMacValue(base, 'pwFHCqoQZGmho4w6', 'EkRm7iFT261dpevs');
    const fromWithMac = generateCheckMacValue(withMac, 'pwFHCqoQZGmho4w6', 'EkRm7iFT261dpevs');

    expect(fromWithMac).toBe(fromBase);
  });
});
