package br.com.javafinance.banking;

import java.time.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Best-effort, bounded in content. The worker never receives the financial request. */
@Component
public class AdvisorMeter {
    private final JdbcTemplate db;
    private final TaskExecutor worker;
    private final Clock clock;
    private static final org.slf4j.Logger log=org.slf4j.LoggerFactory.getLogger(AdvisorMeter.class);

    public AdvisorMeter(JdbcTemplate db,@Qualifier("applicationTaskExecutor") TaskExecutor worker,Clock clock){
        this.db=db;this.worker=worker;this.clock=clock;
    }
    public void track(boolean valid,boolean model,boolean rag) {
        var day=LocalDate.now(clock.withZone(ZoneId.of("America/Sao_Paulo")));
        try {
            worker.execute(()->{
                try {
                    db.update("""
                        INSERT INTO advisor_day(day,responses,model_used,rag,failures) VALUES(?,?,?,?,?)
                        ON CONFLICT(day) DO UPDATE SET responses=advisor_day.responses+excluded.responses,
                        model_used=advisor_day.model_used+excluded.model_used,rag=advisor_day.rag+excluded.rag,
                        failures=advisor_day.failures+excluded.failures
                        """,day,valid?1:0,valid&&model?1:0,valid&&rag?1:0,valid?0:1);
                }catch(RuntimeException unavailable){log.warn("advisor_metrics_unavailable");}
            });
        }catch(RuntimeException unavailable){log.warn("advisor_metrics_deferred");}
    }
}
