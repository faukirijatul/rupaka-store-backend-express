const RESEND_API_URL = 'https://api.resend.com/emails';
const FROM_ADDRESS = process.env.EMAIL_FROM ?? 'Rupaka <no-reply@mail.fauki.com>';

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  from?: string;
  replyTo?: string;
}

export interface SendEmailResult {
  success: boolean;
  id?: string;
  message?: string;
}

export const sendEmail = async (input: SendEmailInput): Promise<SendEmailResult> => {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { success: false, message: 'RESEND_API_KEY is not configured; email skipped' };
  }

  try {
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: input.from ?? FROM_ADDRESS,
        to: input.to,
        subject: input.subject,
        text: input.text,
        html: input.html,
        reply_to: input.replyTo,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as { id?: string; message?: string };

    if (!response.ok) {
      return { success: false, message: data.message ?? `Resend API error (${response.status})` };
    }

    return { success: true, id: data.id };
  } catch (error) {
    return { success: false, message: (error as Error).message };
  }
};

export const sendEmailQuiet = async (input: SendEmailInput): Promise<void> => {
  const result = await sendEmail(input);
  if (!result.success) {
    console.error(`Email to ${Array.isArray(input.to) ? input.to.join(', ') : input.to} failed: ${result.message}`);
  }
};
