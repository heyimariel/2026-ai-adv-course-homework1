const { createApp, ref, onMounted } = Vue;

createApp({
  setup() {
    if (!Auth.requireAuth()) return {};

    const el = document.getElementById('app');
    const orderId = el.dataset.orderId;
    const paymentResult = ref(el.dataset.paymentResult || null);

    const order = ref(null);
    const loading = ref(true);
    const paying = ref(false);
    const verifying = ref(false);
    const VERIFY_POLL_INTERVAL = 60000;
    let pollTimer = null;

    const statusMap = {
      pending: { label: '待付款', cls: 'bg-apricot/20 text-apricot' },
      awaiting_payment: { label: '付款處理中', cls: 'bg-apricot/20 text-apricot' },
      paid: { label: '已付款', cls: 'bg-sage/20 text-sage' },
      failed: { label: '付款失敗', cls: 'bg-red-100 text-red-600' },
      expired: { label: '付款逾期', cls: 'bg-red-100 text-red-600' },
    };

    const paymentMessages = {
      ecpay_return: { text: '已從綠界返回，系統正在確認付款結果。', cls: 'bg-apricot/10 text-apricot border border-apricot/20' },
      success: { text: '付款成功！感謝您的購買。', cls: 'bg-sage/10 text-sage border border-sage/20' },
      failed: { text: '付款失敗，請重試。', cls: 'bg-red-50 text-red-600 border border-red-100' },
      cancel: { text: '付款已取消。', cls: 'bg-apricot/10 text-apricot border border-apricot/20' },
    };

    function stopPolling() {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }

    function mountCheckoutForm(actionUrl, fields) {
      const form = document.createElement('form');
      form.method = 'POST';
      form.action = actionUrl;
      form.style.display = 'none';

      Object.keys(fields).forEach(function (key) {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = key;
        input.value = fields[key];
        form.appendChild(input);
      });

      document.body.appendChild(form);
      form.submit();
    }

    async function startPayment() {
      if (!order.value || paying.value) return;
      paying.value = true;
      try {
        const res = await apiFetch('/api/orders/' + order.value.id + '/payment/start', { method: 'POST' });
        if (!res?.data?.action || !res?.data?.fields) {
          throw new Error('INVALID_PAYMENT_PAYLOAD');
        }
        mountCheckoutForm(res.data.action, res.data.fields);
      } catch (e) {
        Notification.show(e?.data?.message || '啟動付款失敗', 'error');
      } finally {
        paying.value = false;
      }
    }

    async function verifyPayment(options) {
      const silent = Boolean(options && options.silent);
      if (!order.value || verifying.value) return;
      verifying.value = true;
      try {
        const res = await apiFetch('/api/orders/' + order.value.id + '/payment/verify', { method: 'POST' });
        order.value = res.data.order;

        if (order.value.status === 'paid') {
          paymentResult.value = 'success';
          stopPolling();
        } else if (order.value.status === 'failed' || order.value.status === 'expired') {
          paymentResult.value = 'failed';
          stopPolling();
        }
      } catch (e) {
        if (!silent) {
          Notification.show(e?.data?.message || '確認付款狀態失敗', 'error');
        }
      } finally {
        verifying.value = false;
      }
    }

    function startPollingIfNeeded() {
      stopPolling();
      if (!order.value || order.value.status !== 'awaiting_payment') return;

      pollTimer = setInterval(async function () {
        await verifyPayment({ silent: true });
      }, VERIFY_POLL_INTERVAL);
    }

    onMounted(async function () {
      try {
        const res = await apiFetch('/api/orders/' + orderId);
        order.value = res.data;

        const isEcpayReturned = ['ecpay_return', 'success', 'failed', 'cancel'].includes(paymentResult.value);
        if (isEcpayReturned && order.value.status !== 'paid') {
          await verifyPayment({ silent: true });
        }
        startPollingIfNeeded();
      } catch (e) {
        Notification.show('載入訂單失敗', 'error');
      } finally {
        loading.value = false;
      }
    });

    return {
      order,
      loading,
      paying,
      verifying,
      paymentResult,
      statusMap,
      paymentMessages,
      startPayment,
      verifyPayment
    };
  }
}).mount('#app');
