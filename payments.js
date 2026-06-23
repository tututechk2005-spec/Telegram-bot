const { v4: uuidv4 } = require('uuid');
const db = require('./database');

function createPaymentRequest(userId, username) {
  const settings = db.getSettings();
  const payment = {
    id: uuidv4(),
    userId,
    username: username || `User_${userId}`,
    amount: settings.subscriptionAmount,
    currency: settings.paymentMethod,
    network: settings.network,
    walletAddress: settings.walletAddress,
    duration: settings.subscriptionDuration,
    status: 'pending',
    proofFileId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  db.addPayment(payment);
  return payment;
}

function submitProof(paymentId, proofFileId) {
  db.updatePayment(paymentId, {
    proofFileId,
    status: 'proof_submitted',
    updatedAt: new Date().toISOString(),
  });
}

function approvePayment(paymentId) {
  const payments = db.getPayments();
  const payment = payments.find(p => p.id === paymentId);
  if (!payment) return null;

  const now = Date.now();
  const expiry = now + payment.duration * 24 * 60 * 60 * 1000;

  db.updatePayment(paymentId, {
    status: 'approved',
    approvedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  db.saveUser(payment.userId, {
    isVIP: true,
    vipExpiry: expiry,
    vipApprovedAt: new Date().toISOString(),
    lastPaymentId: paymentId,
  });

  return { payment, expiry };
}

function rejectPayment(paymentId, reason) {
  const payments = db.getPayments();
  const payment = payments.find(p => p.id === paymentId);
  if (!payment) return null;

  db.updatePayment(paymentId, {
    status: 'rejected',
    rejectionReason: reason || 'Payment could not be verified.',
    updatedAt: new Date().toISOString(),
  });

  return payment;
}

function getUserPendingPayment(userId) {
  return db.getPayments().find(p => p.userId === userId && (p.status === 'pending' || p.status === 'proof_submitted'));
}

function formatPaymentInstructions(payment) {
  return `
💳 <b>VIP SUBSCRIPTION PAYMENT</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

💰 Amount:   <b>${payment.amount} ${payment.currency}</b>
🌐 Network:  <b>${payment.network}</b>
⏳ Duration: <b>${payment.duration} days</b>

📲 <b>Send payment to:</b>
<code>${payment.walletAddress}</code>
<i>(Tap to copy)</i>

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📸 <b>After payment:</b>
Send your transaction screenshot or TXID using the button below.

⚠️ <i>Ensure you send the exact amount on the correct network to avoid delays.</i>

🆔 Payment ID: <code>${payment.id.split('-')[0]}</code>
`.trim();
}

module.exports = { createPaymentRequest, submitProof, approvePayment, rejectPayment, getUserPendingPayment, formatPaymentInstructions };
