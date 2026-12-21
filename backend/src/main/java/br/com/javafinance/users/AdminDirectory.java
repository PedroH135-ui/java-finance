package br.com.javafinance.users;

import br.com.javafinance.common.ApiException;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Every projection has an explicit allowlist. No ledger, provider payload or authentication material. */
@RestController
@RequestMapping("/api/admin")
public class AdminDirectory {
    private final JdbcTemplate db;
    private final boolean sessions;
    @Value("${app.registration-enabled}") boolean signup;
    @Value("${app.category-ai.enabled}") boolean ai;
    @Value("${app.category-ai.automatic-cloud-enabled}") boolean cloud;

    public AdminDirectory(JdbcTemplate db, Environment env) {
        this.db=db;
        sessions=env.acceptsProfiles(Profiles.of("cloud","admin-demo"));
    }
    static void require(UserPrincipal p, boolean allowed) {
        if(p==null || !allowed) throw new ApiException(HttpStatus.FORBIDDEN,"Acesso restrito.");
    }
    static boolean manager(UserPrincipal p) {
        return p.role()==AppUser.Role.OWNER || p.role()==AppUser.Role.ADMIN;
    }
    private static final String HEALTH="""
        CASE WHEN NOT b.active THEN 'PAUSED'
          WHEN b.auto_error_at IS NOT NULL AND (b.last_checked_at IS NULL OR b.auto_error_at>b.last_checked_at) THEN 'ERROR'
          WHEN b.last_checked_at IS NULL THEN 'WAITING'
          WHEN b.last_checked_at<now()-interval '48 hours' THEN 'STALE'
          ELSE 'OK' END
        """;
    @GetMapping("/overview")
    Map<String,Object> overview(@AuthenticationPrincipal UserPrincipal p) {
        var summary=db.queryForMap("""
            SELECT count(*) total, count(*) FILTER(WHERE NOT blocked) enabled,
              count(*) FILTER(WHERE blocked) blocked,
              count(*) FILTER(WHERE created_at>=date_trunc('month',now(),'America/Sao_Paulo')) recent,
              count(*) FILTER(WHERE last_login_at>=now()-interval '30 days') logged FROM app_user
            """);
        summary.putAll(db.queryForMap("SELECT count(*) links, count(*) FILTER(WHERE ("+HEALTH+") IN ('ERROR','WAITING','STALE')) pending FROM bank_link b"));
        if(manager(p)) summary.putAll(db.queryForMap("""
            SELECT count(*) FILTER(WHERE requested_version>completed_version) queued FROM category_automation_job
            """));
        return summary;
    }
    record Search(String text) {}
    @GetMapping("/users")
    Map<String,Object> users(@AuthenticationPrincipal UserPrincipal p,
              @RequestParam(required=false) AppUser.Role role,@RequestParam(required=false) Boolean blocked,
              @RequestParam(defaultValue="0") int page) {
        return directory(p,"",role,blocked,page);
    }
    @PostMapping("/users/search")
    Map<String,Object> search(@AuthenticationPrincipal UserPrincipal p,@RequestBody Search search,
              @RequestParam(required=false) AppUser.Role role,@RequestParam(required=false) Boolean blocked,
              @RequestParam(defaultValue="0") int page) {
        return directory(p,Objects.toString(search.text(),""),role,blocked,page);
    }
    private Map<String,Object> directory(UserPrincipal p,String search,AppUser.Role role,Boolean blocked,int page) {
        if(search.length()>254 || page<0 || page>1000000) throw ApiException.bad("Filtro inválido.");
        var args=new ArrayList<Object>();
        String where=" WHERE true";
        if(!search.isBlank()){
            where+=" AND (strpos(lower(display_name),lower(?))>0";
            args.add(search.strip());
            if(manager(p)){
                where+=" OR strpos(lower(email),lower(?))>0";
                args.add(search.strip());
            }
            where+=")";
        }
        if(role!=null){where+=" AND access_role=?";args.add(role.name());}
        if(blocked!=null){where+=" AND blocked=?";args.add(blocked);}
        var total=db.queryForObject("SELECT count(*) FROM app_user"+where,Long.class,args.toArray());
        args.add(page*20);
        String email=manager(p)?"email":"left(email,1)||'***@'||split_part(email,'@',2)";
        return Map.of("total",total,"rows",db.queryForList("SELECT id,display_name AS name,"+email+
            " AS email,access_role AS role,blocked,created_at,last_login_at FROM app_user"+where+
            " ORDER BY lower(display_name),id LIMIT 20 OFFSET ?",args.toArray()));
    }
    @GetMapping("/users/{id}")
    Map<String,Object> detail(@AuthenticationPrincipal UserPrincipal p,@PathVariable UUID id) {
        var result=new HashMap<String,Object>();
        result.put("links",links(id));
        if(manager(p)) {
            result.put("events",events(p,id,0));
            result.put("sessions",sessions?db.queryForObject("SELECT count(*) FROM spring_session WHERE principal_name=? AND expiry_time>extract(epoch from now())*1000",Long.class,id.toString()):null);
            result.put("recoverable",Boolean.TRUE.equals(db.queryForObject("SELECT EXISTS(SELECT 1 FROM app_user WHERE id=? AND recovery_digest IS NOT NULL AND access_role='USER')",Boolean.class,id)));
        }
        return result;
    }
    @GetMapping("/integrations")
    List<Map<String,Object>> links(@RequestParam(required=false) UUID user) {
        return db.queryForList("SELECT u.display_name AS name, b.last_checked_at, b.auto_error_at, "+HEALTH+
            " AS status FROM bank_link b JOIN app_user u ON u.id=b.owner_id WHERE (?::uuid IS NULL OR u.id=?) ORDER BY status, lower(u.display_name),b.id",user,user);
    }
    @GetMapping("/ai")
    Map<String,Object> intelligence(@AuthenticationPrincipal UserPrincipal p) {
        require(p,manager(p));
        var stats=db.queryForMap("""
            WITH decisions AS (
              SELECT category_auto_method method,category_auto_resolution resolution,category_source source
              FROM bank_entry WHERE NOT hidden AND provider_status='POSTED'
              UNION ALL
              SELECT category_auto_method,category_auto_resolution,category_source FROM bank_card_charge
              WHERE present AND provider_status='POSTED'
            )
            SELECT count(*) FILTER(WHERE source='AUTO' AND method IN ('HISTORY','RULE','MEMORY')) reused,
             count(*) FILTER(WHERE source='AUTO' AND method='RAG') rag,
             count(*) FILTER(WHERE source='AUTO' AND method='LLM') llm,
             count(*) FILTER(WHERE resolution='NO_CATEGORY' AND source IS NULL) unresolved,
             (SELECT count(*) FROM category_automation_preference WHERE enabled) opted,
             (SELECT count(*) FROM category_automation_job WHERE requested_version>completed_version) queued
            FROM decisions
            """);
        stats.putAll(db.queryForMap("""
            SELECT coalesce(sum(responses),0) responses,coalesce(sum(model_used),0) models,
                   coalesce(sum(rag),0) retrievals,coalesce(sum(failures),0) failures
            FROM advisor_day WHERE day>=date_trunc('month',now() AT TIME ZONE 'America/Sao_Paulo')::date
            """));
        stats.put("configured",ai && cloud);
        return stats;
    }
    @GetMapping("/audit")
    List<Map<String,Object>> events(@AuthenticationPrincipal UserPrincipal p,@RequestParam(required=false) UUID user,
                                      @RequestParam(defaultValue="0") int page) {
        require(p,manager(p));
        if(page<0||page>1000000) throw ApiException.bad("Página inválida.");
        return db.queryForList("""
            SELECT e.id,a.display_name AS actor,s.display_name AS subject,e.action,e.detail,e.occurred_at
            FROM admin_event e JOIN app_user a ON a.id=e.actor LEFT JOIN app_user s ON s.id=e.subject
            WHERE (?::uuid IS NULL OR e.subject=?) ORDER BY e.id DESC LIMIT 20 OFFSET ?
            """,user,user,page*20);
    }
    @GetMapping("/policy")
    Map<String,Object> policy(@AuthenticationPrincipal UserPrincipal p) {
        require(p,p.role()==AppUser.Role.OWNER);
        var view=db.queryForMap("SELECT allow_signup,allow_invites,revision FROM admin_policy");
        view.put("signupAvailable",signup);
        return view;
    }
    @GetMapping("/invites")
    Map<String,Object> invites(@AuthenticationPrincipal UserPrincipal p) {
        require(p,manager(p));
        return Map.of("enabled",db.queryForObject("SELECT allow_invites FROM admin_policy",Boolean.class),
            "pending",db.queryForList("SELECT email,expires_at FROM admin_invitation WHERE expires_at>now() ORDER BY expires_at"));
    }
}
