package br.com.javafinance.banking;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.*;
import java.text.Normalizer;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.slf4j.LoggerFactory;

/** Optional Python advisor on loopback or an explicitly allowed HTTPS Vercel host. */
@Component
public class CategoryAdvisor {
    private static String correlation(){String id=org.slf4j.MDC.get("correlation_id");return id==null?UUID.randomUUID().toString():id;}
    public record Category(String id,String name) {}
    public record Example(String description,String categoryId) {}
    public record Request(String description,List<Category> categories,List<Example> history,String counterpartyType) {
        public Request {counterpartyType=counterpartyType!=null&&Set.of("PERSON","BUSINESS","UNKNOWN").contains(counterpartyType)?counterpartyType:"UNKNOWN";}
        public Request(String description,List<Category> categories,List<Example> history){this(description,categories,history,"UNKNOWN");}
    }
    public record RetrievedExample(String description,String categoryId,double similarity) {}
    public record Retrieval(String method,String model,int dimensions,List<RetrievedExample> examples) {}
    public record Suggestion(String categoryId,String confidence,String method,String reason,int evidenceCount,boolean modelUsed,String provider,Retrieval retrieval) {
        public Suggestion(String categoryId,String confidence,String method,String reason,int evidenceCount,boolean modelUsed,String provider) {
            this(categoryId,confidence,method,reason,evidenceCount,modelUsed,provider,null);
        }
        public Suggestion(String categoryId,String confidence,String method,String reason,int evidenceCount,boolean modelUsed) {
            this(categoryId,confidence,method,reason,evidenceCount,modelUsed,"none");
        }
    }
    private final boolean enabled; private final URI endpoint; private final String token; private final ObjectMapper mapper;
    private final String previewOidc;
    private final boolean localVectorDemo;
    private boolean cloudRag;
    private AdvisorMeter meter;
    @Autowired void setMeter(AdvisorMeter meter){this.meter=meter;}
    @Autowired
    public void cloudRag(@Value("${app.category-ai.cloud-rag:false}") boolean cloudRag) {
        if(cloudRag && (!enabled || !"https".equals(endpoint.getScheme()) || token.length()<32 || localVectorDemo))
            throw new IllegalArgumentException("Cloud RAG requires a separate authenticated HTTPS advisor.");
        this.cloudRag=cloudRag;
    }
    public static class TemporarilyUnavailable extends RuntimeException {
        public TemporarilyUnavailable(){super("Category service temporarily unavailable.");}
    }
    public record GoalIntent(String target,String saved,Integer months,String title,String action,boolean modelUsed,String method) {}
    public GoalIntent interpretGoal(UUID owner,Map<String,Object> payload){
        if(!enabled || token.length()<32)throw new TemporarilyUnavailable();
        try{
            var b=HttpRequest.newBuilder(endpoint.resolve("/planning/interpret")).timeout(Duration.ofSeconds(8))
                .header("Content-Type","application/json").header("Authorization","Bearer "+token)
                .header("X-Correlation-ID",correlation()).header("X-Category-Owner",owner.toString());
            String oidc=VercelRuntimeIdentity.token();if(!oidc.isBlank())b.header("x-vercel-trusted-oidc-idp-token",oidc);
            var response=http.send(b.POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload))).build(),HttpResponse.BodyHandlers.ofInputStream());
            try(var stream=response.body()){
                byte[] bytes=stream.readNBytes(4097);if(response.statusCode()!=200||bytes.length>4096)throw new TemporarilyUnavailable();
                var intent=mapper.readValue(bytes,GoalIntent.class);
                if(intent==null||intent.modelUsed()||!"LANGCHAIN_RULES".equals(intent.method())||!Set.of("GOAL","PURCHASE","SUMMARY").contains(intent.action())||intent.title()==null||intent.title().length()>100)throw new TemporarilyUnavailable();
                return intent;
            }
        }catch(InterruptedException ex){Thread.currentThread().interrupt();throw new TemporarilyUnavailable();}
        catch(Exception ex){throw new TemporarilyUnavailable();}
    }
    private volatile long retryAfterNanos;
    private static final Set<String> STOP=Set.of("compra","pagamento","cartao","credito","debito","pix","recebido","enviado","para","de","do","da","via");
    private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).followRedirects(HttpClient.Redirect.NEVER).proxy(new java.net.ProxySelector() {
        public java.util.List<java.net.Proxy> select(URI uri) { return List.of(java.net.Proxy.NO_PROXY); }
        public void connectFailed(URI uri,java.net.SocketAddress sa,java.io.IOException ioe) {}
    }).build();
    public CategoryAdvisor(boolean enabled,String url,String token,ObjectMapper mapper) {
        this(enabled,url,token,mapper,"","");
    }
    public CategoryAdvisor(@Value("${app.category-ai.enabled:false}") boolean enabled,
        @Value("${app.category-ai.url:http://127.0.0.1:8123}") String url,@Value("${app.category-ai.token:}") String token,ObjectMapper mapper,
        @Value("${app.category-ai.allowed-host:}") String allowedHost,@Value("${app.category-ai.preview-oidc:}") String previewOidc) {
        this(enabled,url,token,mapper,allowedHost,previewOidc,"development");
    }
    public CategoryAdvisor(boolean enabled,String url,String token,ObjectMapper mapper,String allowedHost,String previewOidc,String runtimeEnvironment) {
        this(enabled,url,token,mapper,allowedHost,previewOidc,runtimeEnvironment,false,"local");
    }
    @Autowired
    public CategoryAdvisor(@Value("${app.category-ai.enabled:false}") boolean enabled,
        @Value("${app.category-ai.url:http://127.0.0.1:8123}") String url,@Value("${app.category-ai.token:}") String token,ObjectMapper mapper,
        @Value("${app.category-ai.allowed-host:}") String allowedHost,@Value("${app.category-ai.preview-oidc:}") String previewOidc,
        @Value("${VERCEL_ENV:development}") String runtimeEnvironment,
        @Value("${app.category-ai.local-vector-demo:false}") boolean localVectorDemo,
        @Value("${app.hosting:local}") String hosting) {
        this.enabled=enabled; this.token=token; this.mapper=mapper;
        URI base=URI.create(url);
        boolean local="http".equals(base.getScheme()) && "127.0.0.1".equals(base.getHost());
        boolean remote="https".equals(base.getScheme()) && base.getHost()!=null && base.getHost().equals(allowedHost)
            && allowedHost.endsWith(".vercel.app") && (base.getPort()==-1 || base.getPort()==443);
        if(!(local || remote) || base.getUserInfo()!=null || base.getQuery()!=null || base.getFragment()!=null
            || !(base.getPath().isEmpty() || base.getPath().equals("/"))) throw new IllegalArgumentException("Category advisor requires loopback HTTP or the explicitly allowed HTTPS Vercel host.");
        if(enabled && "production".equals(runtimeEnvironment) && (!remote || token.length()<32 || !previewOidc.isBlank()))
            throw new IllegalArgumentException("Production AI requires authenticated HTTPS and cannot use a development OIDC token.");
        if(localVectorDemo && (!local || !"local".equals(hosting) || "production".equals(runtimeEnvironment) || !previewOidc.isBlank() || token.length()<32))
            throw new IllegalArgumentException("The vector demonstration requires authenticated loopback and local hosting only.");
        this.localVectorDemo=localVectorDemo;
        this.previewOidc=remote?previewOidc:"";
        endpoint=base.resolve("/suggest");
    }
    public static String sanitize(String value) {
        return Normalizer.normalize(value,Normalizer.Form.NFD).replaceAll("\\p{M}","").toLowerCase(Locale.ROOT)
            .replaceAll("\\S+@\\S+"," ").replaceAll("https?://\\S+"," ").replaceAll("[^a-z ]"," ").replaceAll("\\s+"," ").strip();
    }
    public static String memoryKey(String value) {
        // Preserve digits, accents and punctuation: different identifiers must not collapse into one memo.
        return value.toLowerCase(Locale.ROOT).strip().replaceAll("\\s+"," ");
    }
    private static Set<String> terms(String text) {
        var words=new HashSet<>(Arrays.asList(text.split(" +")));words.removeAll(STOP);words.remove("");return words;
    }
    static Request minimize(Request request) {
        record Hit(Example example,double score) {}
        var target=terms(request.description());
        var hits=request.history().stream().map(e->{
            var words=terms(e.description());var union=new HashSet<>(target);union.addAll(words);words.retainAll(target);
            return new Hit(e,union.isEmpty()?0:(double)words.size()/union.size());
        }).filter(h->h.score()>=0.45).sorted(Comparator.comparingDouble(Hit::score).reversed().thenComparing(h->h.example().categoryId()).thenComparing(h->h.example().description())).toList();
        var selected=new ArrayList<Example>();var strongCategories=new HashSet<String>();
        for(var hit:hits)if(hit.score()>=0.8 && strongCategories.add(hit.example().categoryId()) && selected.size()<5)selected.add(hit.example());
        for(var hit:hits)if(selected.size()<5 && !selected.contains(hit.example()))selected.add(hit.example());
        var relevant=selected.stream().map(Example::categoryId).collect(java.util.stream.Collectors.toSet());
        var categories=request.categories().stream().sorted(Comparator.<Category,Boolean>comparing(c->!relevant.contains(c.id()))
            .thenComparing(c->-terms(c.name()).stream().filter(target::contains).count()).thenComparing(Category::id)).limit(20).toList();
        var allowed=categories.stream().map(Category::id).collect(java.util.stream.Collectors.toSet());
        return new Request(request.description(),categories,selected.stream().filter(e->allowed.contains(e.categoryId())).toList(),request.counterpartyType());
    }
    public Suggestion suggest(Request raw) {
        return suggest(null,null,raw);
    }
    public Suggestion suggest(UUID owner,String kind,Request raw) {
        return suggest(owner,kind,raw,List.of());
    }
    /** Original AI decisions are a memo, never promoted to confirmed human RAG examples. */
    public Suggestion suggest(UUID owner,String kind,Request raw,List<Example> modelDecisions) {
        if((localVectorDemo || cloudRag) && (owner==null || kind==null || !Set.of("EXPENSE","INCOME").contains(kind)))
            throw new IllegalArgumentException("The local vector demonstration requires the authenticated owner and direction.");
        var request=new Request(sanitize(raw.description()),raw.categories().stream().map(c->new Category(c.id(),sanitize(c.name()))).filter(c->!c.name().isBlank()).toList(),raw.history().stream().map(h->new Example(sanitize(h.description()),h.categoryId())).toList(),raw.counterpartyType());
        var allowed=new HashSet<>(request.categories().stream().map(Category::id).toList());
        var words=terms(request.description());
        if(words.stream().anyMatch(t->Set.of("emprestimo","aplicacao","resgate","investimento","estorno","fatura").contains(t)) || request.description().contains("mercado pago") || words.contains("transferencia") && !(words.contains("pix")&&Set.of("PERSON","BUSINESS").contains(request.counterpartyType())))
            return new Suggestion(null,"NONE","NONE","Confira a natureza financeira antes de escolher uma categoria.",0,false);
        var exact=request.history().stream().filter(e->e.description().equals(request.description()) && allowed.contains(e.categoryId())).toList();
        var ids=exact.stream().map(Example::categoryId).distinct().toList();
        if(!request.description().isBlank() && ids.size()==1)return new Suggestion(ids.getFirst(),exact.size()>=3?"HIGH":"MEDIUM","HISTORY",reason("HISTORY"),Math.min(100,exact.size()),false);
        if(ids.size()>1)return new Suggestion(null,"NONE","NONE","Seu histórico contém classificações conflitantes; escolha uma categoria.",0,false);
        if(words.contains("pix") && "PERSON".equals(request.counterpartyType())){
            var pix=request.categories().stream().filter(c->c.name().equals("pix")).toList();
            return pix.size()==1?new Suggestion(pix.getFirst().id(),"HIGH","RULE","PIX com pessoa identificada pelo provedor, sem LLM.",0,false):new Suggestion(null,"NONE","NONE","Categoria PIX não disponível.",0,false);
        }
        var remembered=modelDecisions.stream().filter(e->allowed.contains(e.categoryId()) && memoryKey(raw.description()).equals(memoryKey(e.description()))).toList();
        var rememberedIds=remembered.stream().map(Example::categoryId).distinct().toList();
        if(rememberedIds.size()>1)return new Suggestion(null,"NONE","NONE","As decisões anteriores da IA são conflitantes; escolha uma categoria.",0,false);
        if(rememberedIds.size()==1)return new Suggestion(rememberedIds.getFirst(),"LOW","MEMORY","Reutilizou uma decisão anterior da IA para a mesma descrição; sem nova chamada ao LLM.",Math.min(100,remembered.size()),false);
        // Only the opt-in, loopback-only synthetic demo sends the bounded history for semantic indexing.
        var outgoing=(localVectorDemo || cloudRag)?new Request(request.description(),request.categories().stream().limit(100).toList(),request.history().stream().limit(100).toList(),request.counterpartyType()):minimize(request);
        var sentIds=new HashSet<>(outgoing.categories().stream().map(Category::id).toList());
        if(enabled && token.length()>=32 && (retryAfterNanos==0 || System.nanoTime()-retryAfterNanos>=0)) {
            String correlation=correlation();long start=System.nanoTime();int status=0;
            boolean valid=false,model=false,rag=false;
            try {
                var builder=HttpRequest.newBuilder(endpoint).timeout(Duration.ofSeconds(10)).header("Content-Type","application/json").header("Authorization","Bearer "+token).header("X-Correlation-ID",correlation);
                if(!previewOidc.isBlank())builder.header("x-vercel-trusted-oidc-idp-token",previewOidc);
                else if(cloudRag && !VercelRuntimeIdentity.token().isBlank())
                    builder.header("x-vercel-trusted-oidc-idp-token",VercelRuntimeIdentity.token());
                if(localVectorDemo)builder.header("X-Local-Demo-Owner",owner.toString()).header("X-Local-Demo-Direction",kind);
                if(cloudRag)builder.header("X-Category-Owner",owner.toString()).header("X-Category-Direction",kind);
                var response=http.send(builder.POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(outgoing))).build(),HttpResponse.BodyHandlers.ofInputStream());
                status=response.statusCode();
                if(status!=200)retryAfterNanos=System.nanoTime()+Duration.ofSeconds(30).toNanos();
                try(var stream=response.body()) {
                    byte[] bytes=stream.readNBytes(8193);
                    if(response.statusCode()==200 && bytes.length<=8192) {
                        var result=mapper.readValue(bytes,Suggestion.class);
                        String provider=result.provider()==null?"none":result.provider();
                        if((result.categoryId()==null || sentIds.contains(result.categoryId())) && Set.of("HIGH","MEDIUM","LOW","NONE").contains(result.confidence())
                            && Set.of("HISTORY","RULE","RAG","LLM","NONE").contains(result.method()) && Set.of("none","ollama","groq").contains(provider) && result.evidenceCount()>=0 && result.evidenceCount()<=100) {
                            valid=true;model=result.modelUsed();rag="RAG".equals(result.method());
                            return new Suggestion(result.categoryId(),result.confidence(),result.method(),reason(result.method()),result.evidenceCount(),result.modelUsed(),provider,safeRetrieval(result.retrieval(),sentIds));
                        }
                    }
                }
            } catch(InterruptedException e) { Thread.currentThread().interrupt(); }
            catch(Exception ignored) {retryAfterNanos=System.nanoTime()+Duration.ofSeconds(30).toNanos();}
            finally {
                if(meter!=null)meter.track(valid,model,rag);
                LoggerFactory.getLogger(CategoryAdvisor.class).info("category_ai_request correlation_id={} status={} duration_ms={}",correlation,status,(System.nanoTime()-start)/1_000_000);}
        }
        if(cloudRag)throw new TemporarilyUnavailable();
        return new Suggestion(null,"NONE","NONE","Sem uma sugestão segura agora. Você pode escolher a categoria manualmente.",0,false);
    }
    private Retrieval safeRetrieval(Retrieval value,Set<String> allowed) {
        if(!(localVectorDemo || cloudRag) || value==null || !"PGVECTOR".equals(value.method()) || value.dimensions()!=384 || value.model()==null || value.model().length()>120
            || value.examples()==null || value.examples().size()>5) return null;
        for(var example:value.examples())if(example==null || !allowed.contains(example.categoryId()) || example.description()==null
            || example.description().length()>200 || !example.description().equals(sanitize(example.description()))
            || !Double.isFinite(example.similarity()) || example.similarity()<0.6 || example.similarity()>1.00001)return null;
        return value;
    }
    private static String reason(String method) {
        return switch(method) {
            case "HISTORY" -> "Sugestão baseada em classificações anteriores semelhantes deste perfil.";
            case "RULE" -> "Sugestão por descrição do estabelecimento; confirme se faz sentido.";
            case "RAG" -> "Exemplos semelhantes e consistentes deste perfil, sem chamar o LLM.";
            case "LLM" -> "Sugestão de IA com contexto limitado; confirme antes de aplicar.";
            default -> "Sem evidência suficiente para sugerir uma categoria.";
        };
    }
}
