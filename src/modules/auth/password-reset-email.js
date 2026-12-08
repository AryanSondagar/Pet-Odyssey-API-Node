const { env } = require('../../config/env');

const isConfigured = Boolean(env.PASSWORD_RESET_ORIGIN && env.PASSWORD_RESET_FROM && env.RESEND_API_KEY);
const deliveryTimeoutMs = 2500;
const resetLifetimeMinutes = 30;
const subject = 'Reset your Pet Odyssey password';
const expiryNote = `This link expires in ${resetLifetimeMinutes} minutes.`;
const ignoreNote = 'If you didn’t request a password reset, you can ignore this email.';

const passwordResetHtml = (link) => {
  const logo = new URL('/assets/image/logo.png', link);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#080f09;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#080f09">
    <tr>
      <td align="center" style="padding:32px 12px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#101c12" style="max-width:520px;border:1px solid #3f6547;border-radius:22px;border-spacing:0;font-family:Arial,Helvetica,sans-serif;text-align:left;">
          <tr>
            <td style="padding:22px 24px;border-bottom:1px solid #3f6547;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="padding-right:12px;"><img src="${logo.href}" width="26" height="26" alt="" style="display:block;padding:8px;border:0;border-radius:12px;background-color:#9cdda9;"></td>
                  <td style="color:#9cdda9;font-size:15px;line-height:20px;font-weight:bold;letter-spacing:1px;">Pet Odyssey</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px 24px;">
              <h1 style="margin:0 0 12px;color:#f2f6f2;font-size:28px;line-height:34px;">Reset your password</h1>
              <p style="margin:0 0 24px;color:#c9d8cb;font-size:16px;line-height:24px;">Use the link below to choose a new password for your Pet Odyssey account.</p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td bgcolor="#9cdda9" style="border-radius:10px;mso-padding-alt:13px 22px;">
                    <a href="${link.href}" style="display:inline-block;padding:13px 22px;color:#122415;font-size:16px;line-height:22px;font-weight:bold;text-decoration:none;mso-padding-alt:0;">Reset password</a>
                  </td>
                </tr>
              </table>
              <p style="margin:18px 0 0;color:#9cdda9;font-size:14px;line-height:21px;">${expiryNote}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 24px;border-top:1px solid #3f6547;color:#c9d8cb;font-size:14px;line-height:21px;">${ignoreNote}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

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
      subject,
      text: `${subject}: ${link.href}\n\n${expiryNote} ${ignoreNote}`,
      html: passwordResetHtml(link),
    }),
  });
  await response.body?.cancel();
  if (!response.ok) {
    throw new Error(`Email provider returned HTTP ${response.status}`);
  }
};

module.exports = { isConfigured, deliveryTimeoutMs, resetLifetimeMinutes, sendPasswordResetEmail };
