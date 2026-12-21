import {test,expect} from '@playwright/test';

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
