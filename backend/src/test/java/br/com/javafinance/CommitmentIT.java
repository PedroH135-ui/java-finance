package br.com.javafinance;

import br.com.javafinance.accounts.Account;
import br.com.javafinance.accounts.AccountService;
import br.com.javafinance.banking.BankProperties;
import br.com.javafinance.banking.BankProvider;
import br.com.javafinance.banking.BankService;
import br.com.javafinance.budgets.BudgetService;
import br.com.javafinance.budgets.CommitmentService;
import br.com.javafinance.common.ApiException;
import br.com.javafinance.users.UserPrincipal;
import br.com.javafinance.users.UserService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"app.registration-enabled=true", "app.category-ai.enabled=false"})
@AutoConfigureMockMvc
class CommitmentIT {
    @DynamicPropertySource static void database(DynamicPropertyRegistry registry) {
        TestDatabase.configure(registry);
    }

    @Autowired CommitmentService commitments;
    @Autowired BudgetService budgets;
    @Autowired UserService users;
    @Autowired AccountService accounts;
    @Autowired BankService bank;
    @Autowired BankProperties config;
    @Autowired Clock clock;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @MockitoBean BankProvider provider;

    private UUID createUser() {
        return users.register(new UserService.Registration(UUID.randomUUID() + "@example.test",
            "Pessoa fictícia", "UmaSenhaSegura123!")).id();
    }

    private UUID bind(UUID owner, UUID external, LocalDate today) {
        var item = UUID.randomUUID();
        config.setOwnerId(owner);
        config.setItemIds(java.util.Set.of(item));
        config.setClientId("synthetic");
        config.setClientSecret("synthetic");
        when(provider.accounts(item)).thenReturn(new BankProvider.Snapshot(clock.instant(),
            List.of(new BankProvider.RemoteAccount(external, "Conta fictícia", "BANK", "BRL", new BigDecimal("1000.00")))));
        when(provider.transactions(eq(external), any(), any())).thenReturn(List.of());
        var account = accounts.create(owner, new AccountService.Create("Conta fictícia", "", Account.Kind.CHECKING,
            "1000", today.minusDays(5))).id();
        bank.bind(owner, new BankService.Bind(item, external, account, today.minusDays(3), true));
        return account;
    }

    private void sync(UUID owner, UUID external, LocalDate today, BankProvider.RemoteEntry... entries) {
        var link = bank.links(owner).getFirst().id();
        jdbc.update("UPDATE bank_link SET last_attempt_at=null WHERE owner_id=? AND id=?", owner, link);
        when(provider.transactions(eq(external), any(), any())).thenReturn(List.of(entries));
        bank.sync(owner, link, new BankService.Sync(today.minusDays(3), today));
    }

    @Test void twoSimilarTransfersNextMonthAreNotSubscriptionsOrWeeklyExpenses() {
        var owner=createUser();
        var today=LocalDate.of(2026,12,21);
        bind(owner,UUID.randomUUID(),LocalDate.now(clock));
        var link=bank.links(owner).getFirst().id();
        var fixed=Clock.fixed(today.atStartOfDay(clock.getZone()).toInstant(),clock.getZone());
        var service=new CommitmentService(jdbc,fixed,new br.com.javafinance.budgets.WeekForecast(
            jdbc,new br.com.javafinance.accounts.AccountBalanceService(jdbc,fixed)));
        for(var date:List.of(today.minusMonths(2),today.minusMonths(1).withDayOfMonth(8),today.withDayOfMonth(7))) {
            jdbc.update("""
                INSERT INTO bank_entry(id,owner_id,link_id,external_id,description,amount,date,direction,provider_status)
                VALUES(?,?,?,?,'Transferência enviada|Exemplo',27,?,'DEBIT','POSTED')
                """,UUID.randomUUID(),owner,link,date.toString(),date);
        }
        var week=service.upcoming(owner).week();
        assertThat(week.reserved()).isZero();
        assertThat(week.watch()).singleElement().satisfies(s->{
            assertThat(s.months()).isEqualTo(2);
            assertThat(s.nextDate()).isEqualTo(LocalDate.of(2027,1,8));
            assertThat(s.subscription()).isFalse();
        });
    }

    @Test void separatesHintsFromWeeklyChargesAndSimulatesWithoutSaving() {
        var owner=createUser();
        var today=LocalDate.now(clock);
        bind(owner,UUID.randomUUID(),today);
        var link=bank.links(owner).getFirst().id();
        var count=jdbc.queryForObject("SELECT count(*) FROM posting WHERE owner_id=?",Long.class,owner);
        String insert="""
            INSERT INTO bank_entry(id,owner_id,link_id,external_id,description,amount,date,direction,provider_status)
            VALUES(?,?,?,?,?,?,?,'DEBIT','POSTED')
            """;
        for(int n=1;n<=3;n++) {
            var date=today.minusMonths(n);
            jdbc.update(insert,UUID.randomUUID(),owner,link,"energy"+n,"Energia",90+n*5,date);
            jdbc.update(insert,UUID.randomUUID(),owner,link,"bill"+n,"Pagamento de fatura",300,date);
            if(n<=2)jdbc.update(insert,UUID.randomUUID(),owner,link,"pix"+n,"Transferência enviada|Exemplo",80,date);
            if(n==1) {
                jdbc.update(insert,UUID.randomUUID(),owner,link,"tv","Compra no débito|Netflix",20,date);
                jdbc.update(insert,UUID.randomUUID(),owner,link,"store","Loja",15,date);
                jdbc.update(insert,UUID.randomUUID(),owner,link,"note","PIX Netflix",5,date);
            }
        }
        var week=commitments.upcoming(owner).week();
        assertThat(week.recurring()).singleElement().satisfies(s->{
            assertThat(s.variable()).isTrue();
            assertThat(s.amount()).isEqualByComparingTo("100.00");
        });
        assertThat(week.watch()).hasSize(2);
        assertThat(week.watch()).filteredOn(CommitmentService.Suggestion::subscription)
            .singleElement().satisfies(s->assertThat(s.months()).isOne());
        assertThat(week.watch()).filteredOn(s->s.months()==2).singleElement()
            .satisfies(s->assertThat(s.probable()).isFalse());
        assertThat(week.available()).isEqualByComparingTo("900");
        assertThat(week.trend()).isNull();
        jdbc.update("""
            UPDATE bank_entry e SET category_id=c.id,category_description=e.description,
                category_direction='DEBIT',category_source='MANUAL',category_auto_blocked=true
            FROM category c WHERE e.owner_id=? AND c.owner_id=e.owner_id
              AND ((e.external_id='tv' AND c.name='Compras') OR (e.external_id='store' AND c.name='Assinaturas'))
            """,owner);
        assertThat(commitments.upcoming(owner).week().watch())
            .filteredOn(CommitmentService.Suggestion::subscription)
            .extracting(CommitmentService.Suggestion::description).containsExactly("loja");
        jdbc.update("UPDATE bank_link SET import_from=? WHERE id=?",today.minusDays(100),link);
        jdbc.update("UPDATE bank_entry SET hidden=true WHERE owner_id=?",owner);
        jdbc.update(insert,UUID.randomUUID(),owner,link,"cost","Mercado",100,today.minusDays(2));
        jdbc.update(insert,UUID.randomUUID(),owner,link,"today","Hoje",600,today);
        jdbc.update(insert,UUID.randomUUID(),owner,link,"bill","Pagamento de fatura",400,today.minusDays(1));
        var trend=commitments.upcoming(owner).week().trend();
        assertThat(trend.daily()).isEqualByComparingTo("3.33");
        assertThat(trend.beforePayday().get(today.plusDays(3).toString())).isEqualByComparingTo("990");
        assertThat(commitments.upcoming(createUser()).week().trend()).isNull();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM posting WHERE owner_id=?",Long.class,owner)).isEqualTo(count);
    }

    @Test void weekProjectsOnlyUnpaidMonthlyChargesAndNeverPosts() {
        var owner = createUser();
        var today = LocalDate.now(clock);
        var account = bind(owner, UUID.randomUUID(), today);
        var link = bank.links(owner).getFirst().id();
        var count = jdbc.queryForObject("SELECT count(*) FROM posting WHERE owner_id=?",Long.class,owner);
        String insert = """
            INSERT INTO bank_entry(id,owner_id,link_id,external_id,description,amount,date,direction,provider_status)
            VALUES (?,?,?,?,?,39.90,?,'DEBIT','POSTED')
            """;
        for (int i=1;i<=3;i++) {
            jdbc.update(insert,UUID.randomUUID(),owner,link,"charge"+i,
                i==2 ? "STREAMING   TESTE" : "Streaming teste",today.minusMonths(i));
            if (i==2) assertThat(commitments.upcoming(owner).week().recurring()).isEmpty();
        }
        var week = commitments.upcoming(owner).week();
        assertThat(week.recurring()).hasSize(1);
        assertThat(week.available()).isEqualByComparingTo("960.10");
        assertThat(commitments.upcoming(createUser()).week().available()).isNull();
        jdbc.update("""
            INSERT INTO movement(id,owner_id,description,amount,kind,status,account_id,category_id,
                operation_date,competence,due_date,request_key,created_at)
            SELECT ?,?,'Streaming teste',39.90,'EXPENSE','PLANNED',?,id,?,?,?,?,now()
            FROM category WHERE owner_id=? AND kind='EXPENSE' LIMIT 1
            """,UUID.randomUUID(),owner,account,today,today.withDayOfMonth(1),today,UUID.randomUUID(),owner);
        week = commitments.upcoming(owner).week();
        assertThat(week.planned()).hasSize(1);
        assertThat(week.recurring()).isEmpty();
        assertThat(week.reserved()).isEqualByComparingTo("39.90");
        commitments.create(owner,new CommitmentService.Create(account,"Assinatura","Streaming teste",today,"39.90"));
        week = commitments.upcoming(owner).week();
        assertThat(week.recurring()).isEmpty();
        assertThat(week.reserved()).isEqualByComparingTo("39.90");
        jdbc.update(insert,UUID.randomUUID(),owner,link,"paid","Streaming teste",today);
        assertThat(commitments.upcoming(owner).week().reserved()).isZero();
        commitments.create(owner,new CommitmentService.Create(account,"Fora","fora",today.plusDays(7),"50"));
        commitments.create(owner,new CommitmentService.Create(account,"Aluguel","aluguel",today.plusDays(6),"1250"));
        week = commitments.upcoming(owner).week();
        assertThat(week.available()).isZero();
        assertThat(week.shortfall()).isEqualByComparingTo("250");
        assertThat(week.balance()).isEqualByComparingTo("1000");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM posting WHERE owner_id=?",Long.class,owner)).isEqualTo(count);
        jdbc.update("UPDATE bank_link SET reported_balance=null WHERE owner_id=?",owner);
        assertThat(commitments.upcoming(owner).week().available()).isNull();
    }

    @Test void matchesTheSyncedStatementExactlyOnceAndPreservesBudgetAndBalances() throws Exception {
        var owner = createUser();
        var external = UUID.randomUUID();
        var today = LocalDate.now(clock);
        var account = bind(owner, external, today);
        var movementCount = jdbc.queryForObject("SELECT count(*) FROM movement WHERE owner_id=?", Long.class, owner);
        var postingCount = jdbc.queryForObject("SELECT count(*) FROM posting WHERE owner_id=?", Long.class, owner);
        var input = new CommitmentService.Create(account, "Assinatura fictícia", " streaming   exemplo ", today, "39.90");
        var principal = user(new UserPrincipal(owner, "", 0));
        mvc.perform(post("/api/budgets/commitments").with(principal).with(csrf())
            .contentType("application/json").content(mapper.writeValueAsString(input))).andExpect(status().isNoContent());
        assertThat(commitments.upcoming(owner).pendingTotal()).isEqualByComparingTo("39.90");
        assertThatThrownBy(() -> commitments.create(owner, input)).isInstanceOf(ApiException.class);
        var amount = new BigDecimal("39.90");
        sync(owner, external, today, new BankProvider.RemoteEntry("fixture", "STREAMING EXEMPLO", amount, today, "DEBIT", "PENDING"));
        assertThat(commitments.upcoming(owner).pendingTotal()).isEqualByComparingTo(amount);
        var posted = new BankProvider.RemoteEntry("fixture", "STREAMING EXEMPLO", amount, today, "DEBIT", "POSTED");
        sync(owner, external, today, posted);
        sync(owner, external, today, posted);

        var result = commitments.upcoming(owner);
        var row = result.items().getFirst();
        assertThat(result.through()).isEqualTo(today.plusDays(29));
        assertThat(result.pendingTotal()).isZero();
        assertThat(row.status()).isEqualTo(CommitmentService.Status.IDENTIFIED);
        assertThat(row.entryId()).isNotNull();
        mvc.perform(get("/api/banking/entries/{id}/record", row.entryId()).with(principal)).andExpect(status().isOk());
        var budget = budgets.month(owner, YearMonth.from(today)).totals();
        assertThat(budget.unbudgetedSpent()).isEqualByComparingTo(amount);
        assertThat(budget.unbudgetedPlanned()).isZero();
        assertThat(bank.links(owner).getFirst().reportedBalance()).isEqualByComparingTo("1000.00");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM movement WHERE owner_id=?", Long.class, owner)).isEqualTo(movementCount);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM posting WHERE owner_id=?", Long.class, owner)).isEqualTo(postingCount);

        var other = user(new UserPrincipal(createUser(), "", 0));
        mvc.perform(get("/api/budgets/commitments").with(other)).andExpect(status().isOk())
            .andExpect(jsonPath("$.items").isEmpty());
        mvc.perform(delete("/api/budgets/commitments/{id}", row.id()).with(other).with(csrf())).andExpect(status().isNotFound());
        mvc.perform(delete("/api/budgets/commitments/{id}", row.id()).with(principal).with(csrf())).andExpect(status().isNoContent());
        assertThat(budgets.month(owner, YearMonth.from(today)).totals()).isEqualTo(budget);
    }

    @Test void overdueAndMonthlyOccurrencesUseTheirOwnDates() {
        var owner=createUser();
        var today=LocalDate.now(clock);
        var account=bind(owner,UUID.randomUUID(),today);
        var first=today.withDayOfMonth(1).minusMonths(1);
        jdbc.update("""
            INSERT INTO budget_commitment(id,owner_id,account_id,description,statement_description,due_date,amount,monthly)
            VALUES(?,?,?,'Mensal','mensal',?,20,true)
            """,UUID.randomUUID(),owner,account,first);
        var items=commitments.upcoming(owner).items();
        assertThat(items).extracting(CommitmentService.Row::dueDate).contains(first,first.plusMonths(1));
        assertThat(items).allMatch(r->r.monthly() && r.status()==CommitmentService.Status.EXPECTED);
        assertThat(commitments.suggestions(owner)).isEmpty();
    }

    @Test void purchaseAndGoalPositionAreOwnerScopedAndPreserveBalances() throws Exception {
        var owner=createUser();
        var other=createUser();
        var principal=user(new UserPrincipal(owner,"",0));
        var position=UUID.randomUUID();
        var goal=UUID.randomUUID();
        jdbc.update("INSERT INTO savings_goal(id,owner_id,title,target,saved,months) VALUES(?,?,'Viagem',3000,0,6)",goal,owner);
        jdbc.update("""
            INSERT INTO bank_investment(id,owner_id,item_id,external_id,name,type,subtype,balance,status,checked_at)
            VALUES(?,?,?,?,'Reserva','FIXED_INCOME','RDB',600,'ACTIVE',now())
            """,position,owner,UUID.randomUUID(),UUID.randomUUID());
        var path="/api/goals/positions/"+position;
        String body=mapper.writeValueAsString(java.util.Map.of("goalId",goal));
        mvc.perform(put(path).with(principal).with(csrf()).contentType("application/json").content(body)).andExpect(status().isOk());
        mvc.perform(get("/api/goals/positions").with(principal)).andExpect(jsonPath("$[0].missing").value("2400.00"));
        mvc.perform(get("/api/goals/positions").with(user(new UserPrincipal(other,"",0)))).andExpect(jsonPath("$").isEmpty());
        UUID category=jdbc.queryForObject("SELECT id FROM category WHERE owner_id=? AND kind='EXPENSE' LIMIT 1",UUID.class,owner);
        jdbc.update("INSERT INTO planning_income_profile(owner_id,net_salary,monthly_expenses) VALUES(?,3000,1880)",owner);
        mvc.perform(post("/api/goals/simulate").with(principal).with(csrf()).contentType("application/json")
            .content(mapper.writeValueAsString(java.util.Map.of("categoryId",category,"amount","150"))))
            .andExpect(status().isOk()).andExpect(jsonPath("$.afterGoals").value("470.00"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM posting WHERE owner_id=?",Long.class,owner)).isZero();
    }

    @Test void groupedReviewIsAtomicAndLeavesPostingsAlone() throws Exception {
        var owner=createUser();
        var today=LocalDate.now(clock);
        var external=UUID.randomUUID();
        bind(owner,external,today);
        var amount=new BigDecimal("12.30");
        sync(owner,external,today,new BankProvider.RemoteEntry("one","Mercado fictício",amount,today,"DEBIT","POSTED"),
            new BankProvider.RemoteEntry("two","Mercado fictício",amount,today.minusDays(1),"DEBIT","POSTED"));
        var ids=jdbc.queryForList("SELECT id FROM bank_entry WHERE owner_id=? ORDER BY id",UUID.class,owner);
        var rows=jdbc.queryForList("SELECT id,version FROM bank_entry WHERE owner_id=? ORDER BY id",owner);
        var category=jdbc.queryForObject("SELECT id FROM category WHERE owner_id=? AND kind='EXPENSE' LIMIT 1",UUID.class,owner);
        var postings=jdbc.queryForObject("SELECT count(*) FROM posting WHERE owner_id=?",Long.class,owner);
        var path="/api/banking/category-groups";
        var principal=user(new UserPrincipal(owner,"",0));
        var valid=mapper.writeValueAsString(java.util.Map.of("categoryId",category,"entries",rows));
        String stale=mapper.writeValueAsString(java.util.Map.of("categoryId",category,"entries",List.of(rows.getFirst(),
            java.util.Map.of("id",ids.getLast(),"version",9999))));
        mvc.perform(post(path).with(principal).with(csrf()).contentType("application/json").content(stale)).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bank_entry WHERE owner_id=? AND category_source='MANUAL'",Long.class,owner)).isZero();
        mvc.perform(post(path).with(principal).with(csrf()).contentType("application/json").content(valid)).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bank_entry WHERE owner_id=? AND category_source='MANUAL' AND category_id=?",Long.class,owner,category)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM posting WHERE owner_id=?",Long.class,owner)).isEqualTo(postings);
    }

    @Test void statementAggregatesAllPagesAndAppliesAccountVisibilityAndDateFilters() throws Exception {
        var owner=createUser();
        var external=UUID.randomUUID();
        var day=LocalDate.now(clock);
        var account=bind(owner,external,day);
        var entries=new java.util.ArrayList<BankProvider.RemoteEntry>();
        for(int i=0;i<22;i++) {
            entries.add(new BankProvider.RemoteEntry("expense-"+i,"Mercado",new BigDecimal("10.25"),day,"DEBIT","POSTED"));
        }
        entries.add(new BankProvider.RemoteEntry("income","Trabalho",new BigDecimal("300.00"),day,"CREDIT","POSTED"));
        entries.add(new BankProvider.RemoteEntry("pending","Pendente",new BigDecimal("80.00"),day,"DEBIT","PENDING"));
        sync(owner,external,day,entries.toArray(BankProvider.RemoteEntry[]::new));
        jdbc.update("UPDATE bank_entry SET hidden=true WHERE owner_id=? AND external_id='expense-0'",owner);
        jdbc.update("UPDATE bank_entry SET date=? WHERE owner_id=? AND external_id='expense-1'",day.minusMonths(1),owner);
        var principal=user(new UserPrincipal(owner,"",0));
        String path="/api/movements/feed/periods";
        mvc.perform(get(path).with(principal)).andExpect(status().isOk())
            .andExpect(jsonPath("$.totals.income").value("300.00"))
            .andExpect(jsonPath("$.totals.expenses").value("215.25"))
            .andExpect(jsonPath("$.totals.result").value("84.75"))
            .andExpect(jsonPath("$.months[0].expenses").value("205.00"))
            .andExpect(jsonPath("$.months[1].expenses").value("10.25"));
        mvc.perform(get(path).with(principal).param("text","mercado").param("account",account.toString())
            .param("from",day.toString()).param("to",day.toString()))
            .andExpect(jsonPath("$.totals.result").value("-205.00"));
        mvc.perform(get(path).with(user(new UserPrincipal(createUser(),"",0))))
            .andExpect(jsonPath("$.totals.count").value(0)).andExpect(jsonPath("$.months").isEmpty());
        mvc.perform(get(path).with(principal).param("basis","invalid")).andExpect(status().isBadRequest());
    }

    @Test void overlappingPredictionsAndRepeatedChargesStayInReviewAndHiddenEntriesNeverMatch() {
        var owner = createUser();
        var external = UUID.randomUUID();
        var today = LocalDate.now(clock);
        var account = bind(owner, external, today);
        var amount = new BigDecimal("50.00");
        for (int days : List.of(0, 2, 29)) {
            commitments.create(owner, new CommitmentService.Create(account, "Conta " + days, "ASSINATURA", today.plusDays(days), "50"));
        }
        assertThatThrownBy(() -> commitments.create(owner,
            new CommitmentService.Create(account, "Fora da janela", "ASSINATURA", today.plusDays(30), "50")))
            .isInstanceOf(ApiException.class);
        var entry = new BankProvider.RemoteEntry("shared", "ASSINATURA", amount, today, "DEBIT", "POSTED");
        sync(owner, external, today, entry);
        var data = commitments.upcoming(owner);
        assertThat(data.items()).extracting(CommitmentService.Row::status).containsExactly(
            CommitmentService.Status.REVIEW, CommitmentService.Status.REVIEW, CommitmentService.Status.EXPECTED);
        assertThat(data.items()).allSatisfy(row -> assertThat(row.entryId()).isNull());
        assertThat(data.pendingTotal()).isEqualByComparingTo("50.00");
        assertThat(data.reviewTotal()).isEqualByComparingTo("100.00");
        assertThat(data.week().available()).isNull();
        assertThat(data.week().review()).isTrue();
        commitments.remove(owner, data.items().get(1).id());
        var second = new BankProvider.RemoteEntry("distinct", "ASSINATURA", amount, today.minusDays(1), "DEBIT", "POSTED");
        sync(owner, external, today, entry, second);
        assertThat(commitments.upcoming(owner).items().getFirst().status()).isEqualTo(CommitmentService.Status.REVIEW);
        jdbc.update("UPDATE bank_entry SET hidden=true WHERE owner_id=?", owner);
        assertThat(commitments.upcoming(owner).items()).allSatisfy(row ->
            assertThat(row.status()).isEqualTo(CommitmentService.Status.EXPECTED));
    }
}
