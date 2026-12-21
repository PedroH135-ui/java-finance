package br.com.javafinance.budgets;

import br.com.javafinance.accounts.AccountBalanceService;
import java.math.BigDecimal;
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
                         List<CommitmentService.Suggestion> recurring) {}
    private final JdbcTemplate jdbc;
    private final AccountBalanceService balances;

    public WeekForecast(JdbcTemplate jdbc, AccountBalanceService balances) {
        this.jdbc = jdbc;
        this.balances = balances;
    }

    Result calculate(UUID owner, LocalDate today, List<CommitmentService.Row> commitments,
                     List<CommitmentService.Suggestion> patterns) {
        var end = today.plusDays(6);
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
            net==null ? null : net.negate().max(ZERO),review,planned,patterns);
    }

    private static boolean same(String left, String right) {
        return left.trim().replaceAll("\\s+"," ").equalsIgnoreCase(right.trim().replaceAll("\\s+"," "));
    }
}
