const { getStripe } = require("../config/stripe");

async function createOrderPaymentIntent(order) {
  const stripe = getStripe();

  const paymentIntent = await stripe.paymentIntents.create({
    amount: Math.round(Number(order.total) * 100),
    currency: "usd",
    automatic_payment_methods: {
      enabled: true,
    },
    metadata: {
      orderId: order.id,
      orderNumber: order.orderNumber,
    },
    receipt_email: order.buyerEmail,
  });

  return paymentIntent;
}

function constructWebhookEvent(payload, signature) {
  const stripe = getStripe();

  if (process.env.STRIPE_WEBHOOK_SECRET && signature) {
    return stripe.webhooks.constructEvent(
      payload,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  }

  if (Buffer.isBuffer(payload)) {
    return JSON.parse(payload.toString("utf8"));
  }

  return payload;
}

async function retrievePaymentIntent(paymentIntentId) {
  const stripe = getStripe();
  return stripe.paymentIntents.retrieve(paymentIntentId);
}

module.exports = {
  constructWebhookEvent,
  createOrderPaymentIntent,
  retrievePaymentIntent,
};
