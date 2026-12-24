import {
  resetPasswordEmailTemplate,
  resetPasswordEmailText,
  welcomeEmailTemplate,
  welcomeEmailText,
} from '../../src/utils/email-templates.js';

describe('email-templates - welcome (onboarding)', () => {
  it('renders an HTML welcome email with the user name and CTA', () => {
    const html = welcomeEmailTemplate({ name: 'Budi' });
    expect(html).toContain('Welcome, Budi!');
    expect(html).toContain('Shop Collection');
    expect(html).toContain('/collection');
    expect(html).toContain('Rupaka');
  });

  it('escapes HTML in the user name', () => {
    const html = welcomeEmailTemplate({ name: '<script>alert(1)</script>' });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('renders a plain-text welcome email', () => {
    const text = welcomeEmailText({ name: 'Budi' });
    expect(text).toContain('Hello Budi,');
    expect(text).toContain('/collection');
  });
});

describe('email-templates - reset password', () => {
  it('renders an HTML reset password email with the reset link', () => {
    const html = resetPasswordEmailTemplate({
      name: 'Budi',
      resetUrl: 'https://rupaka.fauki.com/reset-password?token=abc123',
    });
    expect(html).toContain('Reset your password');
    expect(html).toContain('Hi Budi');
    expect(html).toContain('https://rupaka.fauki.com/reset-password?token=abc123');
    expect(html).toContain('1 hour');
  });

  it('renders a plain-text reset password email', () => {
    const text = resetPasswordEmailText({
      name: 'Budi',
      resetUrl: 'https://rupaka.fauki.com/reset-password?token=abc123',
    });
    expect(text).toContain('Hello Budi,');
    expect(text).toContain('https://rupaka.fauki.com/reset-password?token=abc123');
  });
});
