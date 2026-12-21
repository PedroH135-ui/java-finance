import { test, expect } from '@playwright/test';
test.use({ serviceWorkers: 'block', trace: 'off' });
test.skip(
  process.env.E2E_URL !== 'http://127.0.0.1:4196' || !process.env.INVEST_DEMO_SECRET,
  'Somente na demonstração local descartável',
);
test('Investimentos · três abas, privacidade, período e vínculo reversível', async ({ page }, info) => {
  test.setTimeout(210000);
  const external: string[] = [],
    errors: string[] = [],
    writes: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.route('**/*', async (route) => {
    const req = route.request(),
      u = new URL(req.url());
    if (u.hostname !== '127.0.0.1') {
      external.push(u.hostname);
      return route.abort();
    }
    if (req.method() !== 'GET' && !u.pathname.startsWith('/api/auth/')) {
      if (req.method() !== 'PUT' || !u.pathname.startsWith('/api/goals/positions/')) return route.abort();
      writes.push(req.method());
    }
    await route.continue();
  });
  const base = process.env.E2E_URL!,
    api = page.context().request;
  const get = async (path: string) => {
    const res = await api.get(base + '/api/' + path);
    expect(res.ok()).toBeTruthy();
    return res.json();
  };
  const csrf = await get('auth/csrf');
  const login = await api.post(base + '/api/auth/login', {
    headers: { [csrf.headerName]: csrf.token },
    form: { username: 'luisa@invest.test', password: process.env.INVEST_DEMO_SECRET! },
  });
  expect(login.status()).toBe(204);
  const before = await get('accounts');
  const wallet = await get('investments/wallet');
  expect(wallet.invested).toBe('8450.00');
  expect(wallet.available).toBe('7200.00');
  expect(wallet.assigned).toBe('5800.00');
  await page.goto('/#/investments?month=2026-11');
  const screen = page.locator('main .inv');
  const go = async (name: string) => {
    await screen.locator('.tabs').getByText(name, { exact: true }).click();
  };
  const capture = async (name: string) => {
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1280, 905, 390, 320]) {
      await page.setViewportSize({ width, height: width < 500 ? 880 : 930 });
      await page.evaluate(() => window.scrollTo(0, 0));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      if (width !== 905) {
        await page.setViewportSize({
          width,
          height: await page.evaluate(() => document.documentElement.scrollHeight),
        });
        await page.screenshot({
          path: info.outputPath(name + '-' + width + '.png'),
          animations: 'disabled',
          fullPage: true,
        });
      }
    }
  };
  await expect(screen.getByText('R$ 8.450,00', { exact: true })).toBeVisible({ timeout: 30000 });
  await expect(screen.getByText('R$ 1.200,00', { exact: true })).toBeVisible();
  await capture('carteira');
  await screen.getByRole('button', { name: 'Ocultar valores' }).click();
  await expect(screen).not.toContainText('R$');
  await go('Movimentações');
  await expect(screen.locator('.flow')).toHaveCount(3);
  await expect(screen).not.toContainText('R$');
  await screen.getByRole('button', { name: 'Mostrar valores' }).click();
  await expect(screen.locator('.bar')).toHaveCount(6);
  await capture('movimentos');
  await screen.getByRole('button', { name: 'Mês anterior' }).click();
  await expect(screen.locator('.stats')).toContainText('630,00');
  await screen.getByRole('button', { name: 'Próximo mês' }).click();
  await expect(screen.locator('.stats')).toContainText('1.200,00');
  await screen.getByRole('button', { name: /Escolher mês/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'outubro' }).click();
  await expect(screen.locator('.stats')).toContainText('630,00');
  await screen.getByRole('button', { name: 'Próximo mês' }).click();
  await expect(screen.locator('.stats')).toContainText('1.200,00');
  await go('Metas');
  await expect(screen.getByText('Viagem', { exact: true })).toBeVisible();
  await expect(screen).toContainText('1.300,00');
  await capture('metas');
  await page.getByRole('button', { name: 'Usar tema escuro' }).click();
  await page.screenshot({ path: info.outputPath('escuro.png'), animations: 'disabled', fullPage: true });
  await page.getByRole('button', { name: 'Usar tema claro' }).click();
  await page.setViewportSize({ width: 390, height: 875 });
  const change = async (choice: string) => {
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').click();
    await page.getByRole('option', { name: choice, exact: true }).click();
    await dialog.getByRole('button', { name: 'Salvar vínculo com a meta' }).click();
    await expect(dialog).toHaveCount(0);
  };
  await screen.getByRole('button', { name: /Escolher meta/ }).click();
  await screen.getByRole('button', { name: /CDB liquidez/ }).click();
  await change('Estudos');
  await expect(screen.getByText('Estudos', { exact: true })).toBeVisible();
  await screen
    .locator('article')
    .filter({ hasText: 'Estudos' })
    .getByRole('button', { name: 'Alterar vínculo' })
    .click();
  await change('Sem vínculo');
  await expect(screen.locator('article')).toHaveCount(2);
  expect(await get('accounts')).toEqual(before);
  expect(await get('investments/wallet')).toEqual(wallet);
  expect(external).toEqual([]);
  expect(writes).toEqual(['PUT', 'PUT']);
  expect(errors).toEqual([]);
});
