package br.com.javafinance.budgets;

import br.com.javafinance.accounts.AccountBalanceService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Read-only projection. Predicted charges never become movements or postings. */
@Service
public class WeekForecast {
    private static final BigDecimal ZERO = new BigDecimal("0.00");
    public record Planned(String description, LocalDate dueDate, BigDecimal amount) {}
    public record Result(LocalDate through, BigDecimal balance, BigDecimal reserved, BigDecimal available,
                         BigDecimal shortfall, boolean review, List<Planned> planned,
                         List<CommitmentService.Suggestion> recurring, List<CommitmentService.Suggestion> watch,
                         Trend trend) {}
    public record Trend(BigDecimal daily, Map<String,BigDecimal> beforePayday) {}
    private final JdbcTemplate jdbc;
    private final AccountBalanceService balances;

    public WeekForecast(JdbcTemplate jdbc, AccountBalanceService balances) {
        this.jdbc = jdbc;
        this.balances = balances;
    }

    Result calculate(UUID owner, LocalDate today, List<CommitmentService.Row> commitments,
                     List<CommitmentService.Suggestion> candidates) {
        var end = today.plusDays(6);
        var patterns = candidates.stream().filter(s -> s.probable() && !s.nextDate().isAfter(end)).toList();
        var watch = candidates.stream().filter(s -> !s.probable() || s.nextDate().isAfter(end)).toList();
        var accounts = jdbc.query("""
            SELECT id FROM account WHERE owner_id=? AND NOT archived AND kind<>'INVESTMENT'
            """, (rs,n) -> rs.getObject(1,UUID.class), owner);
        var positions = balances.current(owner);
        BigDecimal balance = accounts.isEmpty() ? null : ZERO;
        for (var id : accounts) {
            var position = positions.get(id);
            if (position == null || position.amount() == null ||
                (position.source() == AccountBalanceService.Source.BANK && !position.readActive())) {
                balance = null;
                break;
            }
            balance = balance.add(position.amount());
        }

        var planned = jdbc.query("""
            SELECT m.description,m.due_date,m.amount,m.account_id FROM movement m
            WHERE m.owner_id=? AND m.kind='EXPENSE' AND m.status='PLANNED' AND m.due_date<=?
              AND NOT EXISTS (
                SELECT 1 FROM bank_link l JOIN bank_entry e ON e.link_id=l.id AND e.owner_id=l.owner_id
                WHERE l.owner_id=m.owner_id AND l.account_id=m.account_id
                  AND e.date BETWEEN m.due_date-3 AND m.due_date+3 AND e.amount=m.amount
                  AND e.direction='DEBIT' AND e.provider_status='POSTED' AND NOT e.hidden
                  AND e.state NOT IN ('IGNORED','CHANGED') AND e.transfer_id IS NULL
                  AND lower(regexp_replace(trim(e.description),'[[:space:]]+',' ','g')) =
                      lower(regexp_replace(trim(m.description),'[[:space:]]+',' ','g'))
              )
            ORDER BY m.due_date,m.id
            """, (rs,n) -> Map.entry(rs.getObject("account_id",UUID.class),
                new Planned(rs.getString(1),rs.getObject(2,LocalDate.class),rs.getBigDecimal(3))),owner,end)
            .stream().filter(entry -> commitments.stream().noneMatch(c ->
                c.representedByMovement() && c.accountId().equals(entry.getKey())
                && c.dueDate().equals(entry.getValue().dueDate()) && c.amount().compareTo(entry.getValue().amount())==0
                && (same(c.statement(),entry.getValue().description()) || same(c.description(),entry.getValue().description()))))
            .map(Map.Entry::getValue).toList();
        var due = commitments.stream().filter(c -> !c.dueDate().isAfter(end)).toList();
        boolean review = due.stream().anyMatch(c -> c.status()==CommitmentService.Status.REVIEW);
        var reserved = due.stream().filter(c -> c.status()==CommitmentService.Status.EXPECTED)
            .map(CommitmentService.Row::amount).reduce(ZERO,BigDecimal::add)
            .add(planned.stream().map(Planned::amount).reduce(ZERO,BigDecimal::add))
            .add(patterns.stream().map(CommitmentService.Suggestion::amount).reduce(ZERO,BigDecimal::add));
        var net = balance == null || review ? null : balance.subtract(reserved);
        return new Result(end,balance,reserved,net==null ? null : net.max(ZERO),
            net==null ? null : net.negate().max(ZERO),review,planned,patterns,watch,
            net==null ? null : spendingTrend(owner,today,balance));
    }

    // Alternate scenario only. The historical average already contains regular expenses.
    // The date is selected locally, so no new request or salary information is persisted.
    private Trend spendingTrend(UUID owner, LocalDate today, BigDecimal balance) {
        var start=today.minusDays(30);
        var total=jdbc.queryForObject("""
            WITH links AS (
              SELECT l.id,l.import_from FROM bank_link l
              JOIN account a ON a.owner_id=l.owner_id AND a.id=l.account_id
              WHERE l.owner_id=? AND l.active AND NOT a.archived AND a.kind<>'INVESTMENT'
            )
            SELECT sum(e.amount)
            FROM bank_entry e JOIN links l ON l.id=e.link_id
            JOIN recognized_consumption f ON f.owner_id=e.owner_id AND f.bank_entry_id=e.id
            WHERE e.owner_id=? AND e.date>=? AND e.date<? AND NOT e.hidden
              AND e.direction='DEBIT' AND e.provider_status='POSTED' AND e.transfer_id IS NULL
              AND e.state NOT IN ('IGNORED','CHANGED') AND NOT f.hidden AND f.kind='EXPENSE'
              AND f.status='CONFIRMED' AND (SELECT max(import_from) FROM links)<=?
              AND lower(trim(e.description)) !~ '^(pagamento (de |da )?fatura|aplica[çc][aã]o (rdb|cdb))'
            """,BigDecimal.class,owner,owner,start,today,start);
        if(total==null) return null;
        var days=BigDecimal.valueOf(30);
        Map<String,BigDecimal> projection=new LinkedHashMap<>();
        for(int n=1;n<=31;n++) {
            var cost=total.multiply(BigDecimal.valueOf(n)).divide(days,2,RoundingMode.HALF_UP);
            projection.put(today.plusDays(n).toString(),balance.subtract(cost));
        }
        return new Trend(total.divide(days,2,RoundingMode.HALF_UP),projection);
    }

    private static boolean same(String left, String right) {
        return left.trim().replaceAll("\\s+"," ").equalsIgnoreCase(right.trim().replaceAll("\\s+"," "));
    }
}
