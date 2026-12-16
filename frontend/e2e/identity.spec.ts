import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test('login local, painel e navegação com um perfil fictício', async ({ page, baseURL }, info) => {
  expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
  await page.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
  const api = page.request;
  const email = 'painel-' + randomUUID() + '@example.test',
    password = 'Teste-' + randomUUID();
  async function write(path: string, data: object, method = 'POST') {
    const csrf = await (await api.get('/api/auth/csrf')).json();
    const response = await api.fetch('/api/' + path, {
      method,
      headers: { [csrf.headerName]: csrf.token },
      data,
    });
    expect(response.ok(), path + ' ' + response.status()).toBeTruthy();
    return path === 'accounts' ? response.json() : null;
  }
  await write('auth/register', { name: 'Ana Silva', email, password });
  await page.goto('/#/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const shot = async (label: string, width: number) => {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    if (label !== 'login') {
      // Recharts applies the new width asynchronously through ResizeObserver.
      await page.waitForFunction(() => {
        const container = document.querySelector('.recharts-responsive-container');
        const chart = container?.querySelector('.recharts-surface');
        return !!container && !!chart && container.clientWidth > 0 &&
          Math.abs(chart.getBoundingClientRect().width - container.clientWidth) <= 1;
      }, undefined, { timeout: 3000 });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: info.outputPath(label + '-' + width + '.png'), animations: 'disabled' });
  };
  await expect(button('Entrar')).toBeVisible();
  for (const width of [1440, 775, 390, 320]) await shot('login', width);
  await page.getByLabel('E-mail').fill(email);
  await page
    .getByLabel('Senha', { exact: false })
    .filter({ visible: true })
    .and(page.locator('input'))
    .fill(password);
  await button('Mostrar senha').click();
  await button('Ocultar senha').click();
  await button('Entrar').click();
  await expect(page.getByText('Olá, Ana!')).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole('link', { name: 'Cadastrar conta', exact: true })).toBeVisible();
  const account = await write('accounts', {
    name: 'Conta principal',
    institution: '',
    kind: 'CHECKING',
    openingBalance: '0',
    openingDate: '2025-01-01',
  });
  const categories = await (await api.get('/api/categories')).json();
  const plan = await (await api.get('/api/goals/finances')).json();
  await write(
    'goals/finances',
    { netSalary: '5200', monthlyExpenses: '3900', version: plan.profile.version },
    'PUT',
  );
  for (const month of ['07', '08', '09', '10', '11', '12']) {
    const items = [
      ['Salário', 'Salário', month === '12' ? '5200' : '4800'],
      ['Aluguel', 'Moradia', '1600'],
      ['Mercado Central', 'Mercado', String(350 + Number(month) * 36)],
      ['Delivery', 'Restaurantes e delivery', month === '12' ? '285' : '405'],
      ['Metrô', 'Transporte', month === '12' ? '120' : '310'],
    ];
    for (const [description, category, amount] of items) {
      const c = categories.find((item: { name: string }) => item.name === category);
      const day = '2026-' + month + '-05';
      await write('movements', {
        requestKey: randomUUID(),
        description,
        amount,
        kind: c.kind,
        status: 'CONFIRMED',
        accountId: account.id,
        categoryId: c.id,
        operationDate: day,
        competence: day.slice(0, 7) + '-01',
        dueDate: day,
        settledDate: day,
        notes: '',
      });
    }
  }
  await page.reload();
  await expect(page.getByRole('link', { name: 'Despesas R$ 2.787,00', exact: true })).toBeVisible();
  await expect(page.getByText('R$ 1.300,00', { exact: true })).toBeVisible();
  await expect(page.getByText(/Despesas equivalem a 54%/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Detalhes de / })).toHaveCount(4);
  await page.getByRole('button', { name: 'Comparar Mercado', exact: true }).click();
  await expect(page.getByText(/R. 36,00 a mais/)).toBeVisible();
  await page.getByRole('button', { name: 'Comparar Mercado', exact: true }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.recharts-surface').first()).toBeVisible();
  for (const width of [1440, 1024, 775, 390, 320]) await shot('hoje', width);
  await button('Ocultar valores do painel').click();
  await expect(page.getByText('R$ 2.787,00')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('R$');
  await button('Mostrar valores do painel').click();
  await button('Mês anterior').click();
  await expect(page.getByRole('link', { name: 'Receitas R$ 4.800,00', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mercado', exact: true })).toHaveAttribute(
    'href',
    /month=2026-11.*kind=EXPENSE/,
  );
  await button('Próximo mês').click();
  await expect(page.getByRole('link', { name: 'Despesas R$ 2.787,00', exact: true })).toBeVisible();
  await button('Usar tema escuro').click();
  await shot('escuro', 390);
  await shot('escuro', 1440);
  await button('Usar tema claro').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: 'Assistente', exact: true }).click();
  await expect(page.getByLabel('Converse sobre sua meta')).toBeInViewport();
  await button('Quanto posso gastar este mês?').click();
  await expect(page.getByText(/Margem mensal estimada após gastos e metas de/)).toBeVisible();
  await button('Quero planejar uma viagem').click();
  await expect(page.getByLabel('Converse sobre sua meta')).toHaveValue(/3000 em 6 meses/);
  await button('Abrir menu').click();
  await page.getByRole('link', { name: 'Metas', exact: true }).click();
  await expect(page.getByText('Metas e planejamento', { exact: true })).toBeVisible();
  await button('Abrir menu').click();
  await button('Sair').click();
  await expect(button('Entrar')).toBeVisible();
});
