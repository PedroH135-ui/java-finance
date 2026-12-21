package br.com.javafinance.organization;

import br.com.javafinance.users.UserPrincipal;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.util.*;
import java.util.function.Function;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.*;
import org.springframework.web.bind.annotation.*;

/** Present bank positions only. Monthly cash flows and manual registrations never enter these totals. */
@RestController
public class InvestmentWallet {
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public InvestmentWallet(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    public record Goal(UUID id, String title, BigDecimal target, BigDecimal missing, BigDecimal percent) {}
    public record Holding(UUID id, String name, BigDecimal balance, LocalDate date, BigDecimal profit,
                          BigDecimal available, String status, Instant checkedAt, Goal goal) {}
    public record Product(String label, BigDecimal activeBalance, List<Holding> positions) {}
    public record Bank(String name, BigDecimal activeBalance, List<Product> products) {}
    public record Wallet(List<Bank> banks, Instant checkedAt, boolean partial, BigDecimal invested,
                         BigDecimal available, BigDecimal profit, BigDecimal assigned,
                         BigDecimal unassigned, BigDecimal assignedPercent) {}

    private static BigDecimal percent(BigDecimal part, BigDecimal total) {
        return total.signum() > 0 ? part.multiply(BigDecimal.valueOf(100)).divide(total,1,RoundingMode.HALF_UP) : null;
    }

    private static BigDecimal sum(List<Holding> positions, Function<Holding, BigDecimal> field) {
        var total = BigDecimal.ZERO;
        for (var position : positions) {
            if (!"ACTIVE".equals(position.status())) continue;
            var amount = field.apply(position);
            if (amount == null) return null;
            total = total.add(amount);
        }
        return total;
    }

    @GetMapping("/api/investments/wallet")
    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Wallet wallet(@AuthenticationPrincipal UserPrincipal user) {
        var owner = user.id();
        var names = new LinkedHashMap<UUID,String>();
        var grouped = new LinkedHashMap<UUID,Map<String,List<Holding>>>();
        var all = new ArrayList<Holding>();
        var cutoff = clock.instant().minus(Duration.ofHours(48));
        var seen = new HashSet<UUID>();
        boolean partial = false;
        Instant checked = null;
        var connections = jdbc.queryForList("""
            SELECT l.item_id,min(l.name) AS name,bool_and(l.active) AS active,
                   s.investments_status,s.investments_checked_at
            FROM bank_link l LEFT JOIN bank_product_sync s USING(owner_id,item_id)
            WHERE l.owner_id=? GROUP BY l.item_id,s.investments_status,s.investments_checked_at
            ORDER BY name,l.item_id
            """,owner);
        for (var row : connections) {
            names.put((UUID)row.get("item_id"), (String)row.get("name"));
            var ts = (java.sql.Timestamp)row.get("investments_checked_at");
            if (ts == null || !Boolean.TRUE.equals(row.get("active")) ||
                    !"READY".equals(row.get("investments_status")) || ts.toInstant().isBefore(cutoff)) partial = true;
            if (ts != null && (checked == null || ts.toInstant().isBefore(checked))) checked = ts.toInstant();
        }
        var rows = jdbc.queryForList("""
            SELECT p.id,p.item_id,p.external_id,p.name,p.type,p.subtype,p.balance,p.value_date,
                   p.profit,p.available,p.status,p.checked_at,g.id AS linked,g.title,g.target
              FROM bank_investment p LEFT JOIN savings_goal g ON g.id=p.goal_id AND g.owner_id=p.owner_id
             WHERE p.owner_id=? AND p.present ORDER BY p.balance DESC,p.id
            """,owner);
        for (var row : rows) {
            var item = (UUID)row.get("item_id");
            if (!names.containsKey(item)) continue;
            if (!seen.add((UUID)row.get("external_id"))) partial = true;
            var amount = (BigDecimal)row.get("balance");
            var target = (BigDecimal)row.get("target");
            var status = (String)row.get("status");
            boolean active = "ACTIVE".equals(status);
            var stamp = ((java.sql.Timestamp)row.get("checked_at")).toInstant();
            if (!active && !Set.of("REDEEMED","TOTAL_WITHDRAWAL").contains(status) || stamp.isBefore(cutoff)) partial = true;
            var goal = target == null ? null : new Goal((UUID)row.get("linked"),(String)row.get("title"),target,
                active ? target.subtract(amount).max(BigDecimal.ZERO) : null, active ? percent(amount,target) : null);
            var date = (java.sql.Date)row.get("value_date");
            var holding = new Holding((UUID)row.get("id"),(String)row.get("name"),amount,
                date==null ? null : date.toLocalDate(),(BigDecimal)row.get("profit"),
                (BigDecimal)row.get("available"),status,stamp,goal);
            all.add(holding);
            var label = ((String)row.get("subtype")).strip();
            if (label.isBlank()) label = (String)row.get("type");
            grouped.computeIfAbsent(item,k->new LinkedHashMap<>())
                .computeIfAbsent(label,k->new ArrayList<>()).add(holding);
        }
        partial |= all.isEmpty() || checked == null;
        List<Bank> banks = new ArrayList<>();
        for (var key : grouped.keySet()) {
            var products = new ArrayList<Product>();
            var bankTotal = BigDecimal.ZERO;
            for (var entry : grouped.get(key).entrySet()) {
                var total = sum(entry.getValue(),Holding::balance);
                products.add(new Product(entry.getKey(),total,entry.getValue()));
                bankTotal = bankTotal.add(total);
            }
            banks.add(new Bank(names.get(key),bankTotal,products));
        }
        if (partial) return new Wallet(banks,checked,true,null,null,null,null,null,null);
        var total = sum(all,Holding::balance);
        var assigned = sum(all,p->p.goal()!=null ? p.balance() : BigDecimal.ZERO);
        boolean active = all.stream().anyMatch(p->"ACTIVE".equals(p.status()));
        return new Wallet(banks,checked,false,total,active ? sum(all,Holding::available) : null,
            active ? sum(all,Holding::profit) : null,assigned,total.subtract(assigned),percent(assigned,total));
    }
}
