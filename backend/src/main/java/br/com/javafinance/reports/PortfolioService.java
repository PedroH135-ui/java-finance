package br.com.javafinance.reports;

import br.com.javafinance.accounts.AccountBalanceService;
import br.com.javafinance.banking.BankProductsService;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** A flow never adds to the balance already reported by a bank. */
@Service
public class PortfolioService {
    public record History(LocalDate day,BigDecimal total) {}
    public record Snapshot(BigDecimal accounts,BigDecimal invested,BigDecimal total,BigDecimal reportedProfit,
                           Instant checkedAt,boolean partial,boolean separateManual) {}
    public record Overview(Snapshot current,BigDecimal contributions,BigDecimal withdrawals,
                           BigDecimal net,long automatic,List<History> history) {}
    private final JdbcTemplate jdbc;
    private final AccountBalanceService balances;
    private final Clock clock;

    public PortfolioService(JdbcTemplate jdbc,AccountBalanceService balances,Clock clock) {
        this.jdbc=jdbc; this.balances=balances; this.clock=clock;
    }

    private Snapshot current(UUID owner,Map<UUID,AccountBalanceService.Balance> amounts) {
        var excluded=jdbc.queryForList("SELECT id FROM account WHERE owner_id=? AND kind='INVESTMENT'",UUID.class,owner);
        BigDecimal accounts=new BigDecimal("0.00");
        Instant cutoff=clock.instant().minus(Duration.ofHours(48));
        boolean partial=false;
        for(var entry:amounts.entrySet()) {
            if(excluded.contains(entry.getKey()))continue;
            var b=entry.getValue();
            if(b.amount()==null){accounts=null; partial=true; break;}
            if(b.source()==AccountBalanceService.Source.BANK && (b.checkedAt()==null||b.checkedAt().isBefore(cutoff)))partial=true;
            accounts=accounts.add(b.amount());
        }
        var r=jdbc.queryForMap("""
            WITH links AS (
              SELECT item_id,bool_and(active) active FROM bank_link WHERE owner_id=? GROUP BY item_id
            ), coverage AS (
              SELECT l.item_id,s.investments_checked_at checked,
                (l.active AND coalesce(s.investments_status='READY',false) AND s.investments_checked_at IS NOT NULL) ready
              FROM links l LEFT JOIN bank_product_sync s ON s.owner_id=? AND s.item_id=l.item_id
            ), positions AS (
              SELECT p.*,row_number() OVER(PARTITION BY p.external_id ORDER BY p.checked_at DESC,p.id) rn
              FROM bank_investment p JOIN coverage c USING(item_id) WHERE p.owner_id=? AND p.present
            )
            SELECT sum(balance) FILTER(WHERE status='ACTIVE' AND rn=1) invested,
              CASE WHEN count(profit) FILTER(WHERE status='ACTIVE' AND rn=1)=count(*) FILTER(WHERE status='ACTIVE' AND rn=1)
                THEN sum(profit) FILTER(WHERE status='ACTIVE' AND rn=1) END profit,
              (SELECT min(checked) FROM coverage) checked,
              EXISTS(SELECT 1 FROM coverage WHERE NOT ready) OR
                EXISTS(SELECT 1 FROM positions WHERE rn>1 OR status NOT IN ('ACTIVE','TOTAL_WITHDRAWAL','REDEEMED'))
                OR NOT EXISTS(SELECT 1 FROM positions) incomplete,
              EXISTS(SELECT 1 FROM investment_position WHERE owner_id=?) manual
            FROM positions
            """,owner,owner,owner,owner);
        var stamp=(java.sql.Timestamp)r.get("checked");
        Instant checked=stamp==null?null:stamp.toInstant();
        var invested=(BigDecimal)r.get("invested");
        partial=partial||Boolean.TRUE.equals(r.get("incomplete"))||checked==null||checked.isBefore(cutoff);
        if(invested==null&&!partial)invested=new BigDecimal("0.00");
        return new Snapshot(accounts,invested,partial?null:accounts.add(invested),(BigDecimal)r.get("profit"),checked,
            partial,!excluded.isEmpty()||Boolean.TRUE.equals(r.get("manual")));
    }

    public Overview overview(UUID owner,YearMonth month,Map<UUID,AccountBalanceService.Balance> amounts) {
        var flows=jdbc.queryForMap("""
            SELECT coalesce(sum(e.amount) FILTER(WHERE n.nature='INVESTMENT_IN'),0.00) contributions,
                   coalesce(sum(e.amount) FILTER(WHERE n.nature='INVESTMENT_OUT'),0.00) withdrawals,
                   count(*) FILTER(WHERE n.automatic) automatic
            FROM effective_financial_nature n JOIN bank_entry e ON e.id=n.entry_id AND e.owner_id=n.owner_id
            WHERE e.owner_id=? AND NOT e.hidden AND n.nature IN ('INVESTMENT_IN','INVESTMENT_OUT')
              AND e.date BETWEEN ? AND ?
            """,owner,month.atDay(1),month.atEndOfMonth());
        var history=jdbc.query("""
            SELECT DISTINCT ON (date_trunc('month',day)) day,accounts+invested
            FROM financial_position_day WHERE owner_id=? AND day BETWEEN ? AND ?
            ORDER BY date_trunc('month',day) DESC,day DESC
            """,(rs,i)->new History(rs.getObject(1,LocalDate.class),rs.getBigDecimal(2)),
            owner,month.minusMonths(5).atDay(1),month.atEndOfMonth());
        var in=(BigDecimal)flows.get("contributions");
        var out=(BigDecimal)flows.get("withdrawals");
        return new Overview(current(owner,amounts),in,out,in.subtract(out),((Number)flows.get("automatic")).longValue(),history);
    }

    // Only a bank refresh saves a point. Reading a report never writes data.
    @EventListener
    public void afterRead(BankProductsService.ReadCompleted event) {
        try {
            UUID owner=event.owner();
            var snapshot=current(owner,balances.current(owner));
            if(snapshot.total()==null)return;
            jdbc.update("""
                INSERT INTO financial_position_day(owner_id,day,accounts,invested,checked_at) VALUES (?,?,?,?,?)
                ON CONFLICT(owner_id,day) DO UPDATE SET accounts=excluded.accounts,invested=excluded.invested,
                  checked_at=excluded.checked_at WHERE financial_position_day.checked_at<excluded.checked_at
                """,owner,LocalDate.now(clock),snapshot.accounts(),snapshot.invested(),java.sql.Timestamp.from(clock.instant()));
        } catch(RuntimeException ex) {
            org.slf4j.LoggerFactory.getLogger(getClass()).warn("portfolio_snapshot_deferred");
        }
    }
}
