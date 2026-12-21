import { test,expect } from '@playwright/test';

test('Caixinha separa saldo, aportes e rendimento e permite corrigir a natureza',async({page},info)=>{
  let ordinary=false;
  const writes:string[]=[];
  await page.route('**/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    if(req.method()!=='GET'){
      writes.push(path);
      expect(path).toBe('/api/banking/entries/entry-test/nature');
      expect(req.postDataJSON()).toMatchObject({nature:'ORDINARY',instrument:'NONE',bankPositionId:null,positionId:null,confirmed:true});
      ordinary=true;
      return route.fulfill({status:204});
    }
    const entry={id:'entry-test',bankEntryId:'entry-test',bankEntryVersion:0,description:'Aplicação RDB',source:'BANK',
      bankProviderStatus:'POSTED',status:'CONFIRMED',operationDate:'2026-12-12',kind:'EXPENSE',amount:'1000.00',
      automaticNature:!ordinary,financialNature:ordinary?'ORDINARY':'INVESTMENT_IN'};
    const fixtures:Record<string,unknown>={
      '/api/auth/me':{id:'demo',name:'Perfil fictício',email:'demo@example.test'},
      '/api/auth/csrf':{headerName:'X-Test-CSRF',token:'fixture'},
      '/api/reports/summary':{today:'2026-12-15',balance:'2200',accountCount:1,competence:{income:'5000',expenses:'2000',result:'3000',savingsRate:'60.00'},
       portfolio:{current:{accounts:'2200',invested:'800',total:'3000',reportedProfit:'16',checkedAt:'2026-12-15T16:00:00Z',partial:false,separateManual:false},
       contributions:'1000',withdrawals:'200',net:'800',automatic:2,history:[{day:'2026-11-30',total:'2800'}]},
       cashFlow:'2200',categories:[],evolution:[],upcoming:[]},
      '/api/accounts':[], '/api/categories':[], '/api/budgets':{categories:[]},'/api/budgets/commitments':{items:[]},
      '/api/goals/finances':{existingGoalContributions:'500',monthlyResult:'620'},
      '/api/banking/products':{connections:[],positions:[],cards:[],payments:[]},
      '/api/investments':{positions:[],flows:[{...entry,nature:'INVESTMENT_IN',instrument:'RDB',automatic:true,date:'2026-12-12'}],totalFlows:1,contributions:'1000',withdrawals:'200',netContributions:'800',suggestions:[]},
      '/api/investments/wallet':{banks:[],partial:true,checkedAt:null,invested:null,available:null,profit:null},'/api/investments/positions':[],
      '/api/banking/entries/entry-test/record':entry,
      '/api/banking/entries/entry-test/nature':{automatic:true,suggestion:{nature:'INVESTMENT_IN',instrument:'RDB'},
        bankOptions:[{id:'a',name:'Viagem',instrument:'RDB',status:'ACTIVE'},{id:'b',name:'Reserva',instrument:'RDB',status:'ACTIVE'}]},
      '/api/banking/category-automation':{enabled:false,available:false},
      '/api/movements/feed':{items:[entry],total:1,pages:1,page:0,size:20},
      '/api/movements/feed/periods':{totals:{income:'0.00',expenses:ordinary?'1000.00':'0.00',result:ordinary?'-1000.00':'0.00',count:1},months:[]},
    };
    if(!fixtures[path])return route.abort();
    return route.fulfill({json:fixtures[path]});
  });
  await page.goto('/#/?month=2026-12');
  const panel=page.getByRole('region',{name:'Patrimônio e investimentos'});
  await expect(panel.getByText('R$ 3.000,00',{exact:true})).toBeVisible();
  await expect(panel.getByText(/Aporte líquido R/)).toContainText('800,00');
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:930});
    await expect(panel).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
    await page.screenshot({path:info.outputPath('portfolio-'+width+'.png'),animations:'disabled'});
  }
  await panel.getByText('Evolução do patrimônio').click();
  const history=page.getByRole('dialog',{name:'Evolução do patrimônio'});
  await expect(history.getByText('R$ 2.800,00')).toBeVisible();
  await history.getByRole('button',{name:'Fechar'}).click();
  await panel.getByRole('link',{name:'Ver investimentos'}).click();
  await page.getByRole('link',{name:'Movimentações',exact:true}).click();
  await page.getByRole('link',{name:'Conferir ou corrigir'}).click();
  const dialog=page.getByRole('dialog',{name:'Registro bancário'});
  await expect(dialog.getByText(/Investimento reconhecido automaticamente/)).toBeVisible();
  await expect(dialog.getByText(/Há várias posições/)).toBeVisible();
  expect(writes).toHaveLength(0);
  await dialog.getByLabel('Natureza financeira do registro').click();
  await page.getByRole('option',{name:'Renda ou consumo comum'}).click();
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button',{name:'Confirmar natureza financeira'}).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('-R$ 1.000,00',{exact:true})).toBeVisible();
  expect(writes).toEqual(['/api/banking/entries/entry-test/nature']);
});
