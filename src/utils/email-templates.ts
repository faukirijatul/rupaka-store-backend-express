export interface WelcomeEmailData {
  name: string;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getClientUrl = (): string => {
  const raw = process.env.CLIENT_URL?.split(',')[0]?.trim() || 'https://rupaka.fauki.com';
  return raw.replace(/\/+$/, '');
};

export const welcomeEmailText = ({ name }: WelcomeEmailData): string => {
  const clientUrl = getClientUrl();
  return [
    `Hello ${name},`,
    '',
    'Welcome to Rupaka! Your account has been created successfully.',
    '',
    'Discover our curated collection of timeless pieces designed for the modern fashion enthusiast.',
    `${clientUrl}/collection`,
    '',
    'Rupaka — your one-stop shop for stylish and affordable clothing.',
  ].join('\n');
};

export const welcomeEmailTemplate = ({ name }: WelcomeEmailData): string => {
  const safeName = escapeHtml(name);
  const clientUrl = getClientUrl();
  const collectionUrl = `${clientUrl}/collection`;
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge" />
    <title>Welcome to Rupaka</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
      Welcome to Rupaka — your account is ready. Explore our latest collection.
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f3f4f6;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
            <tr>
              <td style="padding:32px 40px 0;text-align:center;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
                  <tr>
                    <td style="width:40px;height:40px;background-color:#2563eb;border-radius:10px;text-align:center;vertical-align:middle;font-size:22px;font-weight:bold;color:#ffffff;line-height:40px;">R</td>
                    <td style="padding-left:10px;font-size:24px;font-weight:bold;color:#1f2937;letter-spacing:-0.5px;">Rupaka</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:32px 40px 0;text-align:center;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
                  <tr>
                    <td style="width:32px;height:2px;background-color:#38bdf8;"></td>
                    <td style="padding-left:8px;font-size:12px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:#6b7280;">Fashion &amp; Style</td>
                  </tr>
                </table>
                <h1 style="margin:16px 0 0;font-size:28px;line-height:36px;font-weight:bold;color:#2563eb;">Welcome, ${safeName}!</h1>
                <p style="margin:12px 0 0;font-size:15px;line-height:24px;color:#4b5563;">
                  Thank you for joining Rupaka. Your account is ready — discover our curated collection of timeless pieces designed for the modern fashion enthusiast.
                </p>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:28px 40px 0;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="center" style="background-color:#2563eb;border-radius:9999px;">
                      <a href="${collectionUrl}" target="_blank" style="display:inline-block;padding:14px 32px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">Shop Collection</a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:36px 40px 0;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #e5e7eb;">
                  <tr>
                    <td align="center" style="padding-top:24px;">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td width="33.33%" align="center" style="padding:0 8px;font-size:12px;line-height:18px;color:#4b5563;">
                            <strong style="display:block;color:#1f2937;font-size:13px;">Easy Exchange</strong>
                            Hassle-free exchanges to ensure your satisfaction.
                          </td>
                          <td width="33.33%" align="center" style="padding:0 8px;font-size:12px;line-height:18px;color:#4b5563;">
                            <strong style="display:block;color:#1f2937;font-size:13px;">7 Days Return</strong>
                            Return items within 7 days for a full refund or exchange.
                          </td>
                          <td width="33.33%" align="center" style="padding:0 8px;font-size:12px;line-height:18px;color:#4b5563;">
                            <strong style="display:block;color:#1f2937;font-size:13px;">24/7 Support</strong>
                            Our team is here to help with any questions or concerns.
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:32px 40px 36px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #e5e7eb;">
                  <tr>
                    <td align="center" style="padding-top:24px;font-size:12px;line-height:20px;color:#6b7280;">
                      <p style="margin:0;">Rupaka — your one-stop shop for stylish and affordable clothing.</p>
                      <p style="margin:8px 0 0;">
                        Need help? <a href="mailto:faukirijatul42@gmail.com" style="color:#2563eb;text-decoration:none;">faukirijatul42@gmail.com</a>
                      </p>
                      <p style="margin:12px 0 0;color:#9ca3af;">&copy; ${year} Rupaka. All rights reserved.</p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
};

export interface ResetPasswordEmailData {
  name: string;
  resetUrl: string;
}

export const resetPasswordEmailText = ({ name, resetUrl }: ResetPasswordEmailData): string =>
  [
    `Hello ${name},`,
    '',
    'We received a request to reset the password for your Rupaka account.',
    'Click the link below to set a new password. This link is valid for 1 hour.',
    resetUrl,
    '',
    'If you did not request a password reset, you can safely ignore this email — your password will remain unchanged.',
    '',
    'Rupaka — your one-stop shop for stylish and affordable clothing.',
  ].join('\n');

export const resetPasswordEmailTemplate = ({ name, resetUrl }: ResetPasswordEmailData): string => {
  const safeName = escapeHtml(name);

  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="X-UA-Compatible" content="IE=edge" />
    <title>Reset your Rupaka password</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
      Reset your Rupaka password — this link is valid for 1 hour.
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f3f4f6;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
            <tr>
              <td style="padding:32px 40px 0;text-align:center;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
                  <tr>
                    <td style="width:40px;height:40px;background-color:#2563eb;border-radius:10px;text-align:center;vertical-align:middle;font-size:22px;font-weight:bold;color:#ffffff;line-height:40px;">R</td>
                    <td style="padding-left:10px;font-size:24px;font-weight:bold;color:#1f2937;letter-spacing:-0.5px;">Rupaka</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:32px 40px 0;text-align:center;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center">
                  <tr>
                    <td style="width:32px;height:2px;background-color:#38bdf8;"></td>
                    <td style="padding-left:8px;font-size:12px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:#6b7280;">Account Security</td>
                  </tr>
                </table>
                <h1 style="margin:16px 0 0;font-size:28px;line-height:36px;font-weight:bold;color:#2563eb;">Reset your password</h1>
                <p style="margin:12px 0 0;font-size:15px;line-height:24px;color:#4b5563;">
                  Hi ${safeName}, we received a request to reset the password for your Rupaka account. Click the button below to set a new password.
                </p>
                <p style="margin:12px 0 0;font-size:13px;line-height:20px;color:#6b7280;">
                  This link is valid for 1 hour.
                </p>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding:28px 40px 0;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td align="center" style="background-color:#2563eb;border-radius:9999px;">
                      <a href="${resetUrl}" target="_blank" style="display:inline-block;padding:14px 32px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">Reset Password</a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 40px 0;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #e5e7eb;">
                  <tr>
                    <td align="center" style="padding-top:24px;font-size:13px;line-height:20px;color:#6b7280;">
                      <p style="margin:0;">
                        If you did not request a password reset, you can safely ignore this email — your password will remain unchanged.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:32px 40px 36px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #e5e7eb;">
                  <tr>
                    <td align="center" style="padding-top:24px;font-size:12px;line-height:20px;color:#6b7280;">
                      <p style="margin:0;">Rupaka — your one-stop shop for stylish and affordable clothing.</p>
                      <p style="margin:8px 0 0;">
                        Need help? <a href="mailto:faukirijatul42@gmail.com" style="color:#2563eb;text-decoration:none;">faukirijatul42@gmail.com</a>
                      </p>
                      <p style="margin:12px 0 0;color:#9ca3af;">&copy; ${new Date().getFullYear()} Rupaka. All rights reserved.</p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
};
