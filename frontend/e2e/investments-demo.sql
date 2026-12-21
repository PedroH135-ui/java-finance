-- Only on a fresh disposable local database, after registering the sole test user.
DO $$
DECLARE
 u uuid; a uuid; item uuid; l uuid; g1 uuid:=gen_random_uuid();g2 uuid:=gen_random_uuid(); m date; n int;
BEGIN
 IF current_database()<>'investments_demo' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet OR inet_server_port()<>55439 OR EXISTS(SELECT 1 FROM bank_link) OR (SELECT count(*) FROM app_user)<>1 THEN RAISE EXCEPTION 'DB'; END IF;
 SELECT id INTO STRICT u FROM app_user WHERE email='luisa@invest.test';
 INSERT INTO savings_goal(id,owner_id,title,target,saved,months) VALUES(g1,u,'Viagem',3000,200,8),(g2,u,'Reserva de emergência',10000,100,12),(gen_random_uuid(),u,'Estudos',7000,0,18);
 FOR idx IN 1..2 LOOP
  a:=gen_random_uuid();item:=gen_random_uuid();l:=gen_random_uuid();
  INSERT INTO account(id,owner_id,name,institution,kind,opening_date) VALUES(a,u,CASE idx WHEN 1 THEN 'Nubank' ELSE 'Inter' END,'','CHECKING','2026-01-01');
  INSERT INTO bank_link(id,owner_id,item_id,external_account_id,account_id,name,import_from,last_checked_at,reported_balance) VALUES(l,u,item,gen_random_uuid(),a,CASE idx WHEN 1 THEN 'Nu Pagamentos S.A. - Instituição de Pagamento' ELSE 'Banco Inter' END,'2026-01-01',now(),CASE idx WHEN 1 THEN 2900 ELSE 1100 END);
  INSERT INTO bank_product_sync(owner_id,item_id,investments_status,investments_checked_at) VALUES(u,item,'READY',now());
  IF idx=1 THEN
   INSERT INTO bank_investment(id,owner_id,item_id,external_id,name,type,subtype,balance,value_date,profit,available,status,checked_at,goal_id)
   VALUES(gen_random_uuid(),u,item,gen_random_uuid(),'RDB · Reserva','FIXED_INCOME','RDB',4100,current_date,85,4100,'ACTIVE',now(),g2),
   (gen_random_uuid(),u,item,gen_random_uuid(),'RDB · Viagem','FIXED_INCOME','RDB',1700,current_date,50,1700,'ACTIVE',now(),g1),
   (gen_random_uuid(),u,item,gen_random_uuid(),'CDB - NU FINANCEIRA S.A. - SOCIEDADE DE CRÉDITO, FINANCIAMENTO E INVESTIMENTO','FIXED_INCOME','CDB',700,current_date,null,700,'ACTIVE',now(),null),
   (gen_random_uuid(),u,item,gen_random_uuid(),'CDB encerrado','FIXED_INCOME','CDB',900,current_date,null,null,'TOTAL_WITHDRAWAL',now(),null);
  ELSE
   INSERT INTO bank_investment(id,owner_id,item_id,external_id,name,type,subtype,balance,value_date,profit,available,status,checked_at)
   VALUES(gen_random_uuid(),u,item,gen_random_uuid(),'CDB liquidez diária','FIXED_INCOME','CDB',1950,current_date,100,700,'ACTIVE',now());
  END IF;
  FOR n IN 1..6 LOOP
   m:=make_date(2026,n+5,1);
   INSERT INTO bank_entry(id,owner_id,link_id,external_id,description,amount,date,direction,provider_status)
   VALUES(gen_random_uuid(),u,l,gen_random_uuid()::text,CASE idx WHEN 1 THEN 'Aplicação RDB' ELSE 'Resgate CDB' END,
     CASE idx WHEN 1 THEN (ARRAY[750,1200,900,1670,1050,1000])[n] ELSE (ARRAY[160,400,550,280,420,300])[n] END,
     m+CASE idx WHEN 1 THEN 5 ELSE 11 END, CASE idx WHEN 1 THEN 'DEBIT' ELSE 'CREDIT' END,'POSTED');
  END LOOP;
  IF idx=1 THEN
   INSERT INTO bank_entry(id,owner_id,link_id,external_id,description,amount,date,direction,provider_status)
   VALUES(gen_random_uuid(),u,l,gen_random_uuid()::text,'Aplicação RDB',500,'2026-11-25','DEBIT','POSTED');
  END IF;
 END LOOP;
END $$;
