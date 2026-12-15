package br.com.javafinance.movements;

import br.com.javafinance.common.ApiException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FinancialRecordService {
    public record Record(UUID id,String description,BigDecimal amount,String kind,String status,UUID accountId,
        UUID destinationId,UUID categoryId,LocalDate operationDate,LocalDate competence,LocalDate dueDate,
        LocalDate settledDate,String source,String notes,long version,UUID bankEntryId,UUID bankLinkId,
        Long bankEntryVersion,String bankProviderStatus,String bankState,boolean hidden,String categorySource,String financialNature,String categoryResolution,String suggestedNature,String categoryPendingReason,boolean automaticNature) {}
    public record Page(List<Record> items,long total,int page,int size,long pages) {}
    private final NamedParameterJdbcTemplate jdbc;
    private final br.com.javafinance.organization.FinancialNatureService natures;
    public FinancialRecordService(NamedParameterJdbcTemplate jdbc,br.com.javafinance.organization.FinancialNatureService natures) { this.jdbc=jdbc;this.natures=natures; }

    @Transactional(readOnly=true,isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Page list(UUID owner,LocalDate from,LocalDate to,UUID account,String category,Movement.Kind kind,
        Movement.Status status,String text,int page,int size,String sort,String direction,String basis,boolean hidden) {
        return list(owner,from,to,account,category,kind,status,text,page,size,sort,direction,basis,hidden,false);
    }
    @Transactional(readOnly=true,isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public Page list(UUID owner,LocalDate from,LocalDate to,UUID account,String category,Movement.Kind kind,
        Movement.Status status,String text,int page,int size,String sort,String direction,String basis,boolean hidden,boolean consumption) {
        String relation=consumption?"recognized_consumption":"financial_record";
        if(from==null || to==null || to.isBefore(from) || to.isAfter(from.plusYears(10)) || page<0 || page>10000
            || size<1 || size>100 || !FIELDS.containsKey(sort) || !Set.of("asc","desc").contains(direction)
            || !Set.of("operationDate","competence","settledDate").contains(basis) || text.length()>200)
            throw ApiException.bad("Filtros inválidos.");
        var args=new HashMap<String,Object>();
        String where=filters(owner,from,to,account,category,kind,status,text,basis,hidden,relation,args);
        long total=jdbc.queryForObject("SELECT count(*) FROM "+relation+" WHERE "+where,args,Long.class);
        args.put("limit",size); args.put("offset",page*size);
        var rules=natures.rules();
        var rows=jdbc.query("SELECT f.*,COALESCE(b.category_source,x.category_source) category_source,COALESCE(b.category_auto_resolution,x.category_auto_resolution) category_auto_resolution,b.direction bank_direction,b.counterparty_type,b.category_auto_blocked,n.nature financial_nature,n.automatic automatic_nature FROM (SELECT * FROM "+relation+" WHERE "+where+" ORDER BY "+FIELDS.get(sort)+" "+direction+",id LIMIT :limit OFFSET :offset) f LEFT JOIN bank_entry b ON b.id=f.bank_entry_id AND b.owner_id=f.owner_id LEFT JOIN bank_card_charge x ON x.id=f.id AND x.owner_id=f.owner_id AND f.source='CARD' LEFT JOIN effective_financial_nature n ON n.entry_id=f.bank_entry_id AND n.owner_id=f.owner_id ORDER BY f."+FIELDS.get(sort)+" "+direction+",f.id",args,
            (rs,n)->map(rs,rules));
        return new Page(rows,total,page,size,(total+size-1)/size);
    }

    private static final Map<String,String> FIELDS=Map.of("operationDate","operation_date","competence","competence","settledDate","settled_date",
            "dueDate","due_date","amount","amount","description","description");

    private String filters(UUID owner, LocalDate from, LocalDate to, UUID account, String category,
                           Movement.Kind kind, Movement.Status status, String text, String basis,
                           boolean hidden, String relation, Map<String,Object> args) {
        args.put("owner",owner);
        args.put("hidden",hidden);
        String where="owner_id=:owner AND hidden=:hidden AND "+FIELDS.get(basis)+" IS NOT NULL";
        if(from!=null) {
            args.put("from",from);
            args.put("to",to);
            where+=" AND "+FIELDS.get(basis)+" BETWEEN :from AND :to";
        }
        if(account!=null) { where+=" AND (account_id=:account OR destination_id=:account)"; args.put("account",account); }
        if(category!=null && !category.isBlank()) {
            if(category.equals("uncategorized")) where+=" AND category_id IS NULL AND kind IN ('INCOME','EXPENSE')"+(relation.equals("recognized_consumption")?"":" AND EXISTS(SELECT 1 FROM recognized_consumption cr WHERE cr.id="+relation+".id AND cr.owner_id="+relation+".owner_id)");
            else { try { args.put("category",UUID.fromString(category)); } catch(IllegalArgumentException ex) { throw ApiException.bad("Categoria inválida."); }
                where+=" AND category_id=:category"; }
        }
        if(kind!=null) { where+=" AND kind=:kind"; args.put("kind",kind.name()); }
        if(status!=null) { where+=" AND status=:status"; args.put("status",status.name()); }
        if(!text.isBlank()) { where+=" AND position(lower(:text) in lower(description))>0"; args.put("text",text.strip()); }
        return where;
    }

    public record Period(String month,BigDecimal income,BigDecimal expenses,BigDecimal result,long count) {}
    public record History(Period totals,List<Period> months) {}

    @Transactional(readOnly=true,isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public History periods(UUID owner,LocalDate from,LocalDate to,UUID account,String category,Movement.Kind kind,
                           Movement.Status status,String text,String basis,boolean hidden,boolean consumption) {
        if ((from==null)!=(to==null) || (from!=null && (to.isBefore(from) || to.isAfter(from.plusYears(1))))
                || !Set.of("operationDate","competence","settledDate").contains(basis) || text.length()>200)
            throw ApiException.bad("Período ou filtro inválido.");
        var args=new HashMap<String,Object>();
        var relation=consumption?"recognized_consumption":"financial_record";
        var entries=filters(owner,from,to,account,category,kind,status,text,basis,hidden,relation,args);
        var eligible=filters(owner,from,to,account,category,kind,status,text,basis,hidden,"recognized_consumption",args);
        // A reconciled card can have several charges in place of one bank payment.
        // Keep statement counts independent of recognized consumption and include months with only transfers.
        String sql="""
            WITH activity AS (
              SELECT %1$s AS day, 1 AS records, 0 AS income, 0 AS expenses FROM %2$s WHERE %3$s
              UNION ALL
              SELECT %1$s, 0, CASE WHEN kind='INCOME' THEN amount ELSE 0 END,
                     CASE WHEN kind='EXPENSE' THEN amount ELSE 0 END
              FROM recognized_consumption WHERE %4$s AND NOT hidden AND status='CONFIRMED' AND kind IN ('INCOME','EXPENSE')
            )
            SELECT to_char(date_trunc('month',day),'YYYY-MM') AS month,
                   coalesce(sum(income),0) AS income, coalesce(sum(expenses),0) AS expenses,
                   coalesce(sum(records),0) AS records
            FROM activity GROUP BY GROUPING SETS ((date_trunc('month',day)),())
            ORDER BY month DESC NULLS FIRST
            """.formatted(FIELDS.get(basis),relation,entries,eligible);
        var rows=jdbc.query(sql,args,(rs,n)->{
            var income=rs.getBigDecimal("income").setScale(2);
            var expenses=rs.getBigDecimal("expenses").setScale(2);
            return new Period(rs.getString("month"),income,expenses,income.subtract(expenses),rs.getLong("records"));
        });
        return new History(rows.getFirst(),rows.subList(1,rows.size()));
    }

    public Record entry(UUID owner,UUID id){
        var rules=natures.rules();
        var rows=jdbc.query("SELECT f.*,b.category_source,b.category_auto_resolution,b.direction bank_direction,b.counterparty_type,b.category_auto_blocked,n.nature financial_nature,n.automatic automatic_nature FROM financial_record f JOIN bank_entry b ON b.id=f.bank_entry_id AND b.owner_id=f.owner_id LEFT JOIN effective_financial_nature n ON n.entry_id=b.id AND n.owner_id=b.owner_id WHERE b.id=:id AND b.owner_id=:owner",Map.of("id",id,"owner",owner),(rs,n)->map(rs,rules));
        return rows.stream().findFirst().orElseThrow(ApiException::missing);
    }
    private Record map(java.sql.ResultSet rs,List<br.com.javafinance.organization.FinancialNatureService.Rule> rules) throws java.sql.SQLException {
                var suggested=rs.getString("bank_direction")==null?null:natures.recognize(rs.getString("description"),rs.getString("bank_direction"),rules);
                String pending=null;
                if(rs.getObject("category_id")==null&&rs.getObject("bank_entry_id")!=null){
                    if("RULE".equals(rs.getString("category_source")))pending="RULE_REVIEW";
                    else if(rs.getBoolean("category_auto_blocked"))pending="USER_CHOICE";
                    else if(suggested!=null&&rs.getString("financial_nature")==null)pending="NEEDS_NATURE";
                    else if(rs.getString("description").toLowerCase(Locale.ROOT).contains("pix")&&"UNKNOWN".equals(rs.getString("counterparty_type")))pending="UNKNOWN_COUNTERPARTY";
                    else if("NO_CATEGORY".equals(rs.getString("category_auto_resolution")))pending="INSUFFICIENT_CONTEXT";
                    else pending="NOT_CLASSIFIED";
                }
                return new Record(rs.getObject("id",UUID.class),rs.getString("description"),rs.getBigDecimal("amount"),rs.getString("kind"),
                rs.getString("status"),rs.getObject("account_id",UUID.class),rs.getObject("destination_id",UUID.class),rs.getObject("category_id",UUID.class),
                rs.getObject("operation_date",LocalDate.class),rs.getObject("competence",LocalDate.class),rs.getObject("due_date",LocalDate.class),
                rs.getObject("settled_date",LocalDate.class),rs.getString("source"),rs.getString("notes"),rs.getLong("version"),
                rs.getObject("bank_entry_id",UUID.class),rs.getObject("bank_link_id",UUID.class),rs.getObject("bank_entry_version",Long.class),
                rs.getString("bank_provider_status"),rs.getString("bank_state"),rs.getBoolean("hidden"),rs.getString("category_source"),rs.getString("financial_nature"),rs.getString("category_auto_resolution"),suggested==null||rs.getString("financial_nature")!=null?null:suggested.nature(),pending,rs.getBoolean("automatic_nature"));
    }
}
