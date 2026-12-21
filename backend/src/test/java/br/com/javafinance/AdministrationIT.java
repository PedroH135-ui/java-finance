package br.com.javafinance;

import br.com.javafinance.users.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.*;
import org.springframework.transaction.annotation.Transactional;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={"app.registration-enabled=true","app.category-ai.enabled=false"})
@AutoConfigureMockMvc
@Transactional
class AdministrationIT {
    @DynamicPropertySource static void db(DynamicPropertyRegistry registry){TestDatabase.configure(registry);}
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired UserService users;
    private final String password=UUID.randomUUID().toString();
    private UserPrincipal owner,admin,support,member;
    private UserPrincipal create(AppUser.Role role) {
        var u=users.register(new UserService.Registration(UUID.randomUUID()+"@example.invalid",role.name(),password));
        assertThat(u.role()).isEqualTo(AppUser.Role.USER);
        db.update("UPDATE app_user SET access_role=? WHERE id=?",role.name(),u.id());
        return new UserPrincipal(u.id(),"",0,role);
    }
    @Autowired jakarta.persistence.EntityManager em;
    @BeforeEach void setup(){
        owner=create(AppUser.Role.OWNER);admin=create(AppUser.Role.ADMIN);
        support=create(AppUser.Role.SUPPORT);member=create(AppUser.Role.USER);
        em.clear();
    }
    ResultActions write(UserPrincipal who,String path,Object body)throws Exception{
        var request=post("/api/"+path).with(csrf()).contentType("application/json").content(json.writeValueAsString(body));
        if(who!=null)request.with(user(who));
        var response=mvc.perform(request);
        em.clear();
        return response;
    }
    String path(UserPrincipal p){return "admin/users/"+p.id();}
    Map<String,String> action(String name){return Map.of("action",name,"password",password);}
    @Test void anonymousMeterCountsResponsesSeparately()throws Exception{
        var meter=new br.com.javafinance.banking.AdvisorMeter(db,Runnable::run,java.time.Clock.systemUTC());
        db.update("DELETE FROM advisor_day");
        meter.track(true,true,false);meter.track(true,false,true);meter.track(false,false,false);
        mvc.perform(get("/api/admin/ai").with(user(owner))).andExpect(status().isOk())
            .andExpect(jsonPath("$.responses").value(2)).andExpect(jsonPath("$.models").value(1))
            .andExpect(jsonPath("$.retrievals").value(1)).andExpect(jsonPath("$.failures").value(1));
    }
    @Test void permissionsAndProjections()throws Exception{
        for(String path:List.of("overview","users","integrations","audit","ai","invites","policy")){
            mvc.perform(get("/api/admin/"+path)).andExpect(status().isUnauthorized());
            mvc.perform(get("/api/admin/"+path).with(user(member))).andExpect(status().isForbidden());
            mvc.perform(get("/api/admin/"+path).with(user(owner))).andExpect(status().isOk());
        }
        mvc.perform(get("/api/admin/ai").with(user(support))).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/audit").with(user(support))).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/policy").with(user(admin))).andExpect(status().isForbidden());
        String body=mvc.perform(get("/api/admin/users?role=USER").with(user(support))).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        assertThat(body).contains("***@").doesNotContain("hash","digest","balance","credential");
        mvc.perform(get("/api/"+path(member)).with(user(support))).andExpect(jsonPath("$.events").doesNotExist());
    }
    @Test void directorySearchRespectsMaskedFieldsAndCsrf()throws Exception{
        var search=Map.of("text",users.get(member.id()).email);
        write(support,"admin/users/search",search).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
        write(owner,"admin/users/search",search).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
        write(member,"admin/users/search",search).andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/users/search").with(user(owner)).contentType("application/json")
            .content(json.writeValueAsString(search))).andExpect(status().isForbidden());
    }
    @Test void deniesEscalationAndRequiresProof()throws Exception{
        write(owner,path(owner),action("BLOCK")).andExpect(status().isForbidden());
        write(support,path(member),action("BLOCK")).andExpect(status().isForbidden());
        write(admin,path(support),action("SIGNOUT")).andExpect(status().isForbidden());
        write(admin,path(member),Map.of("action","ROLE","role","ADMIN","password",password)).andExpect(status().isForbidden());
        write(owner,path(member),Map.of("action","ROLE","role","OWNER","password",password)).andExpect(status().isForbidden());
        write(owner,path(member),Map.of("action","BLOCK","password","wrong")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/"+path(member)).with(user(owner))).andExpect(status().isForbidden());
    }
    @Test void changesInvalidateSessionsAndRetainFinancialRecords()throws Exception{
        var before=db.queryForMap("SELECT (SELECT count(*) FROM posting) p,(SELECT count(*) FROM movement) m,(SELECT count(*) FROM category_correction) c");
        write(admin,path(member),action("BLOCK")).andExpect(status().isOk());
        mvc.perform(get("/api/auth/me").with(user(member))).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").with(csrf()).param("username",users.get(member.id()).email)
            .param("password",password)).andExpect(status().isUnauthorized());
        write(admin,path(member),action("UNBLOCK")).andExpect(status().isOk());
        write(owner,path(member),Map.of("action","ROLE","role","SUPPORT","password",password)).andExpect(status().isOk());
        write(admin,path(member),action("BLOCK")).andExpect(status().isForbidden());
        write(owner,path(member),action("SIGNOUT")).andExpect(status().isOk());
        assertThat(db.queryForObject("SELECT count(*) FROM admin_event WHERE subject=?",Long.class,member.id())).isEqualTo(4);
        assertThat(db.queryForMap("SELECT (SELECT count(*) FROM posting) p,(SELECT count(*) FROM movement) m,(SELECT count(*) FROM category_correction) c")).isEqualTo(before);
    }
    @Test void invitationIsSingleUseWithPublicSignupPaused()throws Exception{
        write(owner,"admin/policy",Map.of("signup",false,"invites",true,"revision",0,"password",password)).andExpect(status().isOk());
        var email=UUID.randomUUID()+"@example.invalid";
        var details=Map.of("email",email,"name","Teste","password",password);
        write(null,"auth/register",details).andExpect(status().isForbidden());
        var response=write(admin,"admin/invites",Map.of("email",email,"password",password)).andExpect(status().isOk()).andReturn();
        var code=json.readTree(response.getResponse().getContentAsString()).get("code").asText();
        var input=Map.of("user",details,"code",code);
        write(null,"auth/accept-invite",input).andExpect(status().isOk());
        write(null,"auth/accept-invite",input).andExpect(status().isBadRequest());
        assertThat(db.queryForObject("SELECT access_role FROM app_user WHERE email=?",String.class,email)).isEqualTo("USER");
    }
    @Test void recoveryNeedsIndependentCodeAndWindow()throws Exception{
        var response=write(member,"auth/recovery-code",Map.of("password",password)).andExpect(status().isOk()).andReturn();
        var code=json.readTree(response.getResponse().getContentAsString()).get("code").asText();
        var body=Map.of("email",users.get(member.id()).email,"password",UUID.randomUUID().toString(),"code",code);
        write(null,"auth/recover",body).andExpect(status().isBadRequest());
        write(admin,path(member),action("RECOVER")).andExpect(status().isOk());
        write(null,"auth/recover",body).andExpect(status().isOk());
        write(null,"auth/recover",body).andExpect(status().isBadRequest());
        mvc.perform(get("/api/auth/me").with(user(member))).andExpect(status().isUnauthorized());
    }
}
