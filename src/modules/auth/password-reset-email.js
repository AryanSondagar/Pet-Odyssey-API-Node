const { env } = require('../../config/env');

const isConfigured = Boolean(env.PASSWORD_RESET_ORIGIN && env.PASSWORD_RESET_FROM && env.RESEND_API_KEY);
const deliveryTimeoutMs = 2500;
const resetLifetimeMinutes = 30;

const sendPasswordResetEmail = async (email, token) => {
  const link = new URL('/UserLogin/reset-password', env.PASSWORD_RESET_ORIGIN);
  link.hash = token;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(deliveryTimeoutMs),
    body: JSON.stringify({
      from: env.PASSWORD_RESET_FROM,
      to: [email],
      subject: 'Reset your Pet Odyssey password',
      text: `Reset your Pet Odyssey password: ${link.href}\n\nThis link expires in ${resetLifetimeMinutes} minutes. If you did not request a reset, you can ignore this email.`,
      html: `<p><a href="${link.href}">Reset your Pet Odyssey password</a></p><p>This link expires in ${resetLifetimeMinutes} minutes. If you did not request a reset, you can ignore this email.</p>`,
    }),
  });
  await response.body?.cancel();
  if (!response.ok) {
    throw new Error(`Email provider returned HTTP ${response.status}`);
  }
};

module.exports = { isConfigured, deliveryTimeoutMs, resetLifetimeMinutes, sendPasswordResetEmail };
