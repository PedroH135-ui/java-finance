package br.com.javafinance.users;

import br.com.javafinance.common.ApiException;
import com.github.benmanes.caffeine.cache.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import static br.com.javafinance.users.AdminDirectory.*;
import static br.com.javafinance.users.AppUser.Role.*;

@RestController
@RequestMapping("/api")
@Transactional
public class AdminActions {
    enum Action { BLOCK, UNBLOCK, SIGNOUT, ROLE, RECOVER }
    record Change(@NotNull Action action,AppUser.Role role,@NotBlank @Size(max=100) String password) {}
    record Policy(boolean signup,boolean invites,long revision,@NotBlank @Size(max=100) String password) {}
    record Invite(@NotBlank @Email @Size(max=254) String email,boolean revoke,@NotBlank @Size(max=100) String password) {}
    record Accept(@Valid @NotNull UserService.Registration user,@NotBlank @Size(max=80) String code) {}
    record Confirm(@NotBlank @Size(max=100) String password) {}
    record Recover(@NotBlank @Email @Size(max=254) String email,@NotBlank @Size(max=80) String code,
                   @NotBlank @Size(min=10,max=64) String password) {}
    private final JdbcTemplate db;
    private final UserRepository repo;
    private final PasswordEncoder encoder;
    private final UserService users;
    private final SecureRandom random=new SecureRandom();
    private final Cache<UUID,AtomicInteger> attempts=Caffeine.newBuilder().maximumSize(10000)
        .expireAfterWrite(Duration.ofMinutes(5)).build();

    public AdminActions(JdbcTemplate db,UserRepository repo,PasswordEncoder encoder,UserService users) {
        this.db=db;this.repo=repo;this.encoder=encoder;this.users=users;
    }
    private String code(){
        byte[] bytes=new byte[24];random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
    private String digest(String code){
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(code.strip().getBytes(StandardCharsets.UTF_8))); }
        catch(NoSuchAlgorithmException e){ throw new IllegalStateException(e); }
    }
    private void event(UUID actor,UUID subject,String action,String detail){
        db.update("INSERT INTO admin_event(actor,subject,action,detail) VALUES (?,?,?,?)",actor,subject,action,detail);
    }
    private void confirm(UserPrincipal p,String password) {
        var actor=repo.lockById(p.id()).orElseThrow(ApiException::missing);
        require(p,!actor.blocked && actor.credentialVersion==p.credentialVersion() && actor.accessRole==p.role());
        if(attempts.get(p.id(),k->new AtomicInteger()).incrementAndGet()>5)
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,"Espere cinco minutos antes de tentar novamente.");
        if(password.getBytes(StandardCharsets.UTF_8).length>72 || !encoder.matches(password,actor.passwordHash))
            throw ApiException.bad("Confira a sua senha.");
        attempts.invalidate(p.id());
    }
    private void invalidate(UUID id) {
        db.update("UPDATE app_user SET credential_version=credential_version+1,recovery_until=NULL WHERE id=?",id);
        db.update("DELETE FROM spring_session WHERE principal_name=?",id.toString());
    }
    @PostMapping("/admin/users/{id}")
    void change(@AuthenticationPrincipal UserPrincipal p,@PathVariable UUID id,@RequestBody @Valid Change input) {
        require(p,manager(p) && !id.equals(p.id()));
        confirm(p,input.password());
        var target=repo.lockById(id).orElseThrow(ApiException::missing);
        require(p,target.accessRole!=OWNER && (p.role()==OWNER || target.accessRole==USER));
        String detail=switch(input.action()) {
            case BLOCK,UNBLOCK -> {
                boolean block=input.action()==Action.BLOCK;
                if(target.blocked==block) throw ApiException.conflict("Situação já alterada. Atualize a lista.");
                db.update("UPDATE app_user SET blocked=? WHERE id=?",block,id);
                yield block?"Acesso bloqueado":"Acesso reativado";
            }
            case ROLE -> {
                require(p,p.role()==OWNER && input.role()!=null && input.role()!=OWNER);
                if(target.blocked || target.accessRole==input.role()) throw ApiException.conflict("Confira o perfil e a situação.");
                db.update("UPDATE app_user SET access_role=?,recovery_digest=NULL WHERE id=?",input.role().name(),id);
                yield target.accessRole.name()+" → "+input.role().name();
            }
            case SIGNOUT -> "Sessões encerradas";
            case RECOVER -> {
                require(p,target.accessRole==USER && !target.blocked);
                if(db.update("UPDATE app_user SET recovery_until=now()+interval '15 minutes' WHERE id=? AND recovery_digest IS NOT NULL",id)!=1)
                    throw ApiException.bad("O titular precisa ter um código de recuperação.");
                yield "Recuperação liberada por 15 minutos";
            }
        };
        if(input.action()!=Action.RECOVER) {
            invalidate(id);
            db.update("DELETE FROM admin_invitation WHERE issuer=?",id);
        }
        event(p.id(),id,input.action().name(),detail);
    }
    @PostMapping("/admin/policy")
    void policy(@AuthenticationPrincipal UserPrincipal p,@Valid @RequestBody Policy input) {
        require(p,p.role()==OWNER);
        confirm(p,input.password());
        if(db.update("UPDATE admin_policy SET allow_signup=?,allow_invites=?,revision=revision+1 WHERE revision=?",
            input.signup(),input.invites(),input.revision())!=1)throw ApiException.conflict("Configuração já alterada. Atualize.");
        if(!input.invites()) db.update("DELETE FROM admin_invitation");
        event(p.id(),null,"POLICY","Cadastro "+(input.signup()?"permitido pelo painel":"pausado")+" · convites "+(input.invites()?"ativos":"desativados"));
    }
    @PostMapping("/admin/invites")
    Map<String,String> invite(@AuthenticationPrincipal UserPrincipal p,@Valid @RequestBody Invite input) {
        require(p,manager(p));
        confirm(p,input.password());
        String email=input.email().strip().toLowerCase(Locale.ROOT);
        if(!Boolean.TRUE.equals(db.queryForObject("SELECT allow_invites FROM admin_policy FOR SHARE",Boolean.class)))
            throw ApiException.bad("Convites desativados.");
        if(input.revoke()){
            if(db.update("DELETE FROM admin_invitation WHERE email=?",email)==0)throw ApiException.missing();
            event(p.id(),null,"REVOKE","Convite cancelado");
            return Map.of();
        }
        if(repo.findByEmail(email).isPresent()) throw ApiException.conflict("Já existe um cadastro com este e-mail.");
        String code=code();
        db.update("""
            INSERT INTO admin_invitation(email,digest,issuer,expires_at) VALUES (?,?,?,now()+interval '24 hours')
            ON CONFLICT(email) DO UPDATE SET digest=excluded.digest,issuer=excluded.issuer,expires_at=excluded.expires_at
            """,email,digest(code),p.id());
        event(p.id(),null,"INVITE","Convite de usuário criado por 24 horas");
        return Map.of("code",code);
    }
    @PostMapping("/auth/accept-invite")
    void accept(@Valid @RequestBody Accept input) {
        String email=input.user().email().strip().toLowerCase(Locale.ROOT);
        if(!Boolean.TRUE.equals(db.queryForObject("SELECT allow_invites FROM admin_policy FOR SHARE",Boolean.class)) ||
           db.update("DELETE FROM admin_invitation WHERE email=? AND digest=? AND expires_at>now()",email,digest(input.code()))!=1)
            throw ApiException.bad("Convite inválido ou expirado.");
        var profile=users.createUser(input.user());
        event(profile.id(),profile.id(),"ACCEPT","Cadastro por convite");
    }
    @PostMapping("/auth/recovery-code")
    Map<String,String> createCode(@AuthenticationPrincipal UserPrincipal p,@RequestBody @Valid Confirm input) {
        require(p,p.role()==USER);
        confirm(p,input.password());
        String code=code();
        db.update("UPDATE app_user SET recovery_digest=?,recovery_until=NULL WHERE id=?",digest(code),p.id());
        return Map.of("code",code);
    }
    @PostMapping("/auth/recover")
    void recover(@RequestBody @Valid Recover input) {
        users.validatePassword(input.password());
        var ids=db.queryForList("""
            SELECT id FROM app_user WHERE email=? AND recovery_digest=? AND recovery_until>now()
            AND NOT blocked AND access_role='USER' FOR UPDATE
            """,UUID.class,input.email().strip().toLowerCase(Locale.ROOT),digest(input.code()));
        if(ids.isEmpty()) throw ApiException.bad("Confira o código e a liberação da recuperação.");
        UUID id=ids.getFirst();
        db.update("UPDATE app_user SET password_hash=?,recovery_digest=NULL WHERE id=?",encoder.encode(input.password()),id);
        invalidate(id);
        event(id,id,"RECOVERED","Senha recuperada pelo titular");
    }
}
