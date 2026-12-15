import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test('extrato por mês, ano e histórico, com filtros em diálogo', async ({ page, baseURL }, info) => {
  expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
  await page.clock.setFixedTime(new Date('2026-12-15T15:00:00Z'));
  const api = page.request;
  const email = 'extrato-' + randomUUID() + '@example.test',
    password = 'Teste-' + randomUUID();
  async function write(path: string, data: object, method = 'POST') {
    const csrf = await (await api.get('/api/auth/csrf')).json();
    const response = await api.fetch('/api/' + path, {
      method,
      headers: { [csrf.headerName]: csrf.token },
      ...(path === 'auth/login' ? { form: { username: email, password } } : { data }),
    });
    expect(response.ok(), path + ' ' + response.status()).toBeTruthy();
    return response.status() === 204 ? null : response.json();
  }
  await write('auth/register', { name: 'Perfil de teste', email, password });
  await write('auth/login', {});
  const account = await write('accounts', {
    name: 'Conta principal',
    institution: '',
    kind: 'CHECKING',
    openingBalance: '0',
    openingDate: '2025-01-01',
  });
  const categories = await (await api.get('/api/categories')).json();
  for (const [day, description, amount, category] of [
    ['2025-12-12', 'Passagem de ônibus', '100', 'Transporte'],
    ['2026-11-06', 'Pagamento mensal', '4900', 'Salário'],
    ['2026-11-08', 'Mercado Central', '800', 'Mercado'],
    ['2026-12-04', 'Pagamento mensal', '5200', 'Salário'],
    ['2026-12-07', 'Aluguel', '1600', 'Moradia'],
    ['2026-12-10', 'Supermercado Central', '420', 'Mercado'],
    ['2026-12-12', 'Café da Praça', '35', 'Restaurantes e delivery'],
    ['2026-12-13', '99 Food', '48', 'Restaurantes e delivery'],
  ]) {
    const c = categories.find((item: { name: string }) => item.name === category);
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
  await page.goto('/#/movements?month=2026-12');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(page.getByText('R$ 3.097,00', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Filtrar pela data de')).toHaveCount(0);
  for (const width of [1440, 775, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByText('99 Food', { exact: true }).filter({ visible: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: info.outputPath('extrato-' + width + '.png') });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await button('Análise e simulação').click();
  await expect(page.getByText(/cerca de 40%/)).toBeVisible();
  await page.getByLabel('Valor da compra').fill('45');
  await page.getByLabel('Categoria da compra').click();
  await page.getByRole('option', { name: 'Mercado', exact: true }).click();
  await button('Simular').click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Margem após os aportes');
  await button('Fechar').click();
  await button('Filtros').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Filtros e ordenação' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('filtros.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(button('Filtros')).toBeFocused();
  await button('Filtros').click();
  await page.getByLabel('Situação', { exact: true }).click();
  await page.getByRole('option', { name: 'Efetivado', exact: true }).click();
  await button('Aplicar filtros').click();
  await expect(page).toHaveURL(/status=CONFIRMED/);
  await button('Limpar filtros').click();
  await page.getByRole('button', { name: /^Despesas R/ }).click();
  await expect(page).toHaveURL(/consumption=true/);
  await expect(page.getByText('-R$ 2.103,00', { exact: true })).toBeVisible();
  await button('Limpar filtros').click();
  await button('Mês anterior').click();
  await expect(page).not.toHaveURL(/consumption=true|status=CONFIRMED|kind=EXPENSE/);
  await expect(page.getByText('R$ 4.100,00', { exact: true })).toBeVisible();
  await button('Ano').click();
  await expect(page.getByText('R$ 7.197,00', { exact: true })).toBeVisible();
  await button('Todos').click();
  await expect(page.getByText('R$ 7.097,00', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('historico.png'), animations: 'disabled' });
  await button('Ver análise').click();
  await expect(page.getByText(/cerca de 30%/)).toBeVisible();
  await expect(page.getByText(/Maior gasto mensal/)).toContainText('R$ 2.103,00');
  await button('Fechar').click();
  const december = page.getByRole('button', { name: /Dezembro de 2025/ });
  await december.click();
  await expect(page.getByText('Passagem de ônibus', { exact: true }).filter({ visible: true })).toBeVisible();
  await december.click();
  await expect(page.getByText('Passagem de ônibus', { exact: true })).toHaveCount(0);
  await page.getByLabel('Pesquisar descrição').fill('Mercado');
  await expect(page.getByText('-R$ 1.220,00', { exact: true })).toBeVisible();
});
