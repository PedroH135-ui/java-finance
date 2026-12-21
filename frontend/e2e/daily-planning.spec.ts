import {test,expect} from '@playwright/test';

test('Sessão expirada abre login e recupera o painel no mês selecionado', async ({page}) => {
  let expired = false;
  let logins = 0;
  const months: string[] = [];
  await page.route('**/api/**', route => {
    const {pathname,searchParams} = new URL(route.request().url());
    const unauthorized = () => route.fulfill({status:401,json:{message:'Entre na sua conta para continuar.'}});
    if(pathname==='/api/auth/me') return expired ? unauthorized() :
      route.fulfill({json:{id:'demo',name:'Perfil fictício',email:'demo@example.test'}});
    if(pathname==='/api/auth/csrf') return route.fulfill({json:{headerName:'X-Test-CSRF',token:'fixture'}});
    if(pathname==='/api/auth/login'){
      logins++;
      expired=false;
      return route.fulfill({status:204});
    }
    if(pathname==='/api/reports/summary'){
      months.push(searchParams.get('month') ?? '');
      if(!logins){expired=true;return unauthorized();}
      return route.fulfill({json:{today:'2026-12-21',balance:'100',accountCount:1,competence:{income:'0',expenses:'0',result:'0',savingsRate:null},cashFlow:'0',categories:[],evolution:[],upcoming:[]}});
    }
    if(pathname==='/api/budgets/commitments') return route.fulfill({json:{items:[]}});
    if(pathname==='/api/budgets') return route.fulfill({json:{categories:[]}});
    if(pathname==='/api/movements/feed') return route.fulfill({json:{items:[]}});
    if(pathname==='/api/goals/finances') return route.fulfill({json:{existingGoalContributions:'0',monthlyResult:null}});
    return route.fulfill({json:[]});
  });
  await page.goto('/#/?month=2026-11');
  await expect(page.getByText('Entrar no Java Finance')).toBeVisible({timeout:30000});
  await expect(page.getByText('Tentar novamente')).toHaveCount(0);
  await page.getByLabel(/^E-mail/).fill('demo@example.test');
  await page.getByLabel(/^Senha/).fill('TesteLocal123!');
  await page.getByRole('button',{name:'Entrar',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Próximos 7 dias'})).toBeVisible();
  expect(months).toEqual(['2026-11','2026-11']);
  expect(logins).toBe(1);
});

test('Semana sem contas separa sugestões, média diária e simulação de salário', async ({page}) => {
  const writes: string[] = [];
  const beforePayday = Object.fromEntries(Array.from({length:31}, (_, index) => [
    new Date(Date.UTC(2026,11,22+index)).toISOString().slice(0,10), String(1000-20*(index+1)),
  ]));
  const fixtures:Record<string,unknown>={
    '/api/auth/csrf':{headerName:'X-Test-CSRF',token:'fixture'},
    '/api/auth/me':{id:'demo',name:'Perfil fictício',email:'demo@example.test'},
    '/api/reports/summary':{today:'2026-12-21',balance:'1000.00',accountCount:1,competence:{income:'0',expenses:'0',result:'0',savingsRate:null},cashFlow:'0',categories:[],evolution:[],upcoming:[]},
    '/api/categories':[], '/api/movements/feed':{items:[]}, '/api/accounts':[], '/api/budgets':{categories:[]},
    '/api/goals/finances':{existingGoalContributions:'0',monthlyResult:null},
    '/api/budgets/commitments':{from:'2026-12-21',items:[],week:{
      through:'2026-12-27',balance:'1000',reserved:'0',available:'1000',shortfall:'0',
      review:false,planned:[],recurring:[],trend:{daily:'20',beforePayday},watch:[
        {accountId:'demo',description:'Streaming fictício',amount:'39.90',nextDate:'2026-12-24',subscription:true,months:1},
        {accountId:'demo',description:'Pagamento de demonstração com descrição longa',amount:'40',nextDate:'2027-01-06',months:2},
      ],
    }},
  };
  await page.route('**/api/**', route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    if(req.method()!=='GET') writes.push(path);
    return fixtures[path]?route.fulfill({json:fixtures[path]}):route.abort();
  });
  await page.goto('/#/');
  const week=page.locator('section').filter({has:page.getByRole('heading',{name:'Próximos 7 dias'})}).last();
  await expect(week.getByText('R$ 860,00',{exact:true})).toBeVisible({timeout:30000});
  await expect(week.getByText(/A conferir · 30 dias/)).toBeVisible();
  await expect(week.getByText(/Possível assinatura/)).toBeVisible();
  await expect(week.getByText(/Pagamento repetido/)).toBeVisible();
  await expect(week.getByLabel('Data do próximo salário')).toBeVisible();
  await week.getByLabel('Data do próximo salário').fill('2027-01-05');
  await expect(week.getByRole('status')).toContainText('R$ 700,00');
  for(const width of [1280,905,375]){
    await page.setViewportSize({width,height:1100});
    await expect.poll(()=>week.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await week.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await week.screenshot({path:test.info().outputPath('trend-'+width+'.png')});
  }
  await week.getByLabel('Data do próximo salário').fill('2027-03-01');
  await expect(week.getByText(/Escolha uma data/)).toBeVisible();
  await expect(week.getByRole('status')).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('Hoje mostra vencidos e permite simular um gasto adicional',async({page})=>{
  const requests:string[]=[];
  await page.route('**/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    requests.push(req.method()+' '+path);
    const fixtures:Record<string,unknown>={
      '/api/auth/csrf':{headerName:'X-Test-CSRF',token:'fixture'},
      '/api/auth/me':{id:'demo',name:'Perfil fictício',email:'demo@example.test'},
      '/api/reports/summary':{today:'2026-11-26',balance:'1000.00',accountCount:1,competence:{income:'0',expenses:'0',result:'0',savingsRate:null},cashFlow:'0',categories:[],evolution:[],upcoming:[]},
      '/api/categories':[], '/api/movements/feed':{items:[]}, '/api/accounts':[], '/api/budgets':{categories:[{categoryId:'delivery',name:'Delivery',remaining:'180',archived:false}]},
      '/api/goals/finances':{existingGoalContributions:'500',monthlyResult:'620'},
      '/api/budgets/commitments':{week:{
        through:'2026-12-02',balance:'1000',reserved:'138.90',available:'861.10',shortfall:'0.00',
        review:false,planned:[],recurring:[{accountId:'demo',description:'Streaming fictício',amount:'39.90',nextDate:'2026-12-01'}],
      },items:[{id:'one',dueDate:'2026-11-25',status:'EXPECTED',description:'Internet fictícia',amount:'99'},
        {id:'two',dueDate:'2026-11-26',status:'IDENTIFIED',description:'Conta já paga',amount:'49'}]},
    };
    if(path==='/api/goals/simulate'){
      expect(req.postDataJSON()).toEqual({amount:'150',categoryId:'delivery'});
      return route.fulfill({json:{remainingBudget:'30.00',afterGoals:'470.00'}});
    }
    return fixtures[path]?route.fulfill({json:fixtures[path]}):route.abort();
  });
  await page.goto('/#/');
  await expect(page.getByText(/Internet fictícia.*Vencido/)).toBeVisible({timeout:30000});
  await expect(page.getByText('Conta já paga')).toHaveCount(0);
  for (const width of [1280, 905, 375]) {
    await page.setViewportSize({width,height:900});
    const week = page.locator('section').filter({has:page.getByRole('heading',{name:'Próximos 7 dias'})}).last();
    await expect(week.getByText('R$ 861,10',{exact:true})).toBeVisible();
    await expect(week.getByText('Streaming fictício')).toBeVisible();
    await expect(week.getByText('Recorrência provável')).toBeVisible();
    await week.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await week.screenshot({path:test.info().outputPath('overview-'+width+'.png')});
    const details=week.getByText('Ver cálculo, saldos e limites');
    await details.focus();
    await page.keyboard.press('Enter');
    await expect(week.getByText(/Nenhum dinheiro foi reservado/)).toBeVisible();
    await expect.poll(()=>week.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await week.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await week.screenshot({path:test.info().outputPath('week-'+width+'.png')});
    await details.click();
  }
  await page.setViewportSize({width:1280,height:900});
  await page.route('**/api/budgets/commitments', route=>route.fulfill({json:{
    items:[],week:{through:'2026-12-02',balance:'50',reserved:'100',available:'0',shortfall:'50',
      planned:Array.from({length:4},(_,i)=>({description:'Assinatura mensal de demonstração com nome longo '+i,amount:'25',dueDate:'2026-11-29'})),
      recurring:[],review:false},
  }}));
  await page.reload();
  await expect(page.getByText(/Falta para cobrir/)).toBeVisible();
  await page.getByRole('button',{name:'Ver todos os pagamentos (4)'}).click();
  await expect(page.getByText(/nome longo 3/)).toBeVisible();
  await page.getByRole('button',{name:'Mostrar menos',exact:true}).click();
  await expect(page.getByText(/nome longo 3/)).toHaveCount(0);
  await page.unroute('**/api/budgets/commitments');
  await page.reload();
  await page.getByText('Simular uma compra',{exact:true}).click();
  await page.getByLabel('Valor da compra').fill('150');
  await page.getByLabel('Categoria da compra').click();
  await page.getByRole('option',{name:'Delivery'}).click();
  await page.getByRole('button',{name:'Simular',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('R$ 470,00');
  expect(requests.filter(r=>!r.startsWith('GET'))).toEqual(['POST /api/goals/simulate']);
});
