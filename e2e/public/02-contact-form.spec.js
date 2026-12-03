import { expect, test } from '../fixtures.js';

test.use({ storageState: { cookies: [], origins: [] } });

const announced = (page) => page.evaluate(
    () => (window.dataLayer || []).filter((entry) => entry?.event === 'enquiry_sent'),
);

test('a sent enquiry shows the confirmation and tells Tag Manager, and a refused one does neither', async ({ page }) => {
    const problems = [];
    page.on('pageerror', (error) => problems.push(error.message));

    await page.goto('/contact', { waitUntil: 'domcontentloaded' });

    const section = page.locator('.contact-form');
    await section.getByRole('button', { name: /send enquiry/i }).click();

    await expect(section.locator('.contact-form__error').first()).toBeVisible();
    await expect(section.locator('.contact-form__sent')).toHaveCount(0);
    expect(await announced(page)).toEqual([]);

    await section.getByLabel('Your name').fill('Playwright Contact');
    await section.getByLabel('Email address').fill('contact-form@example.invalid');
    await section.getByLabel('Phone number').fill('0412 345 678');
    await section.getByLabel('How can we help?').fill('Sent by the end-to-end suite.');
    await section.getByRole('button', { name: /send enquiry/i }).click();

    await expect(section.locator('.contact-form__sent')).toBeVisible();
    await expect(section.locator('form')).toHaveCount(0);
    expect(await announced(page)).toEqual([{ event: 'enquiry_sent', form: 'contact-form' }]);

    expect(problems, 'the contact form must raise no errors').toEqual([]);
});
