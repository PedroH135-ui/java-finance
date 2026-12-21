import { expect, test, type Page } from '@playwright/test';
test.skip(
  process.env.E2E_URL !== 'http://127.0.0.1:4192' || !process.env.ADMIN_DEMO_PASSWORD,
  'Requer a demonstração administrativa local isolada',
);
const password = process.env.ADMIN_DEMO_PASSWORD ?? '';
async function login(page: Page, name: string) {
  await page.goto('/#/administration');
  await page.locator('input[name=email]').fill(name + '@demo.invalid');
  await page.locator('input[name=password]').fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}
async function shot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.ADMIN_SHOTS)
    await page.screenshot({
      path: process.env.ADMIN_SHOTS + '/' + name + '.png',
      fullPage: name !== 'detail' && name !== 'mobile' && name !== 'small',
    });
}
test('Proprietário percorre sete seções, filtra e corrige acesso', async ({ page, browser, baseURL }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.name));
  await page.setViewportSize({ width: 1440, height: 950 });
  await login(page, 'pedro');
  await expect(page.getByText(/de 7 com acesso ativo/)).toBeVisible({ timeout: 30000 });
  await shot(page, 'overview');
  const tab = (name: string) => page.getByRole('tab', { name, exact: true }).click();
  await tab('Perfis e permissões');
  await expect(page.getByText('Ver finanças de terceiros')).toBeVisible();
  await shot(page, 'roles');
  await tab('Integrações bancárias');
  await expect(page.getByText('Falha na leitura')).toBeVisible();
  await tab('Inteligência artificial');
  await expect(page.getByText('Decisões do modelo (LLM)')).toBeVisible();
  await tab('Configurações gerais');
  await expect(page.getByText('Entrada de pessoas')).toBeVisible();
  await tab('Auditoria');
  await expect(page.getByText('Primeiro proprietário definido')).toBeVisible();
  await tab('Usuários');
  await expect(page.getByText('7 cadastros')).toBeVisible();
  await shot(page, 'users');
  const search = page.getByLabel('Nome ou e-mail');
  await search.fill('ninguém');
  await search.press('Enter');
  await expect(page.getByText(/Nenhum cadastro/)).toBeVisible();
  await search.fill('juliana');
  await search.press('Enter');
  const person = page.getByRole('button', { name: /Juliana Ferreira/ });
  await person.click();
  await expect(page.getByText('Há mais de 48 h')).toBeVisible();
  const victim = await browser.newPage({ baseURL });
  await login(victim, 'juliana');
  await expect(victim.getByText('Página não encontrada.', { exact: false })).toBeVisible();
  await expect(victim.getByRole('link', { name: 'Administração' })).toHaveCount(0);
  expect((await victim.request.get('/api/admin/users')).status()).toBe(403);
  async function change(action: string) {
    await page.getByRole('button', { name: action, exact: true }).click();
    await page.getByLabel('Sua senha').fill(password);
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await expect(page.getByText(action + ' · Concluído.')).toBeVisible();
  }
  await change('Bloquear acesso');
  try {
    await expect(person).toContainText('Bloqueado');
    expect((await victim.request.get('/api/auth/me')).status()).toBe(401);
  } finally {
    await person.click();
    await change('Reativar acesso');
    await victim.close();
  }
  await search.clear();
  await expect(page.getByText('7 cadastros')).toBeVisible();
  await expect(page.getByText('Reativar acesso · Concluído.')).not.toBeVisible({ timeout: 8000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, 'mobile');
  await page.getByRole('button', { name: /Beatriz/ }).click();
  await expect(page.getByText('Falha na leitura')).toBeVisible();
  await shot(page, 'detail');
  await page.getByRole('button', { name: 'Voltar à lista' }).click();
  await page.setViewportSize({ width: 320, height: 710 });
  await shot(page, 'small');
  await page.setViewportSize({ width: 810, height: 1024 });
  await page.getByRole('button', { name: 'Usar tema escuro' }).click();
  await shot(page, 'tablet-dark');
  expect(errors).toEqual([]);
});
for (const [name, admin] of [
  ['maria', true],
  ['andre', false],
] as const) {
  test('Restrições do perfil ' + (admin ? 'Administrador' : 'Suporte'), async ({ page }) => {
    await login(page, name);
    await expect(page.getByRole('button', { name: 'Gerenciar usuários' })).toBeVisible({ timeout: 30000 });
    await expect(page.getByRole('tab', { name: 'Configurações gerais' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Auditoria' })).toHaveCount(admin ? 1 : 0);
    await page.getByRole('button', { name: 'Gerenciar usuários' }).click();
    await page.getByRole('button', { name: /Juliana Ferreira/ }).click();
    await expect(page.getByText('Há mais de 48 h')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bloquear acesso' })).toHaveCount(admin ? 1 : 0);
    await expect(page.getByLabel('Perfil de acesso')).toHaveCount(0);
  });
}
