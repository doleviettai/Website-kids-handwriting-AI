package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import com.example.backend.migration.V2__SeedLearningContent;
import java.sql.Connection;
import java.util.*;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Upgrade V11 -> V12 on its own disposable schema; never repairs/cleans application history. */
@SpringBootTest(properties="debug=false")
class StoryMigrationTests {
    @Autowired DataSource dataSource;
    @Autowired Environment environment;
    @Autowired PasswordEncoder passwords;

    @Test void indexUpgradePreservesExistingFamiliesSessionsAndAnswerRows() throws Exception {
        String schema="kids_story_migration_"+UUID.randomUUID().toString().replace("-","");
        assertThat(schema).matches("kids_story_migration_[a-f0-9]{32}");
        try(Connection admin=dataSource.getConnection();var statement=admin.createStatement()) {
            statement.execute("CREATE DATABASE "+schema+" CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs");
            try {
                String url=environment.getRequiredProperty("spring.datasource.url");
                int query=url.indexOf('?'),end=query<0?url.length():query,start=url.lastIndexOf('/',end)+1;
                var isolated=new DriverManagerDataSource(url.substring(0,start)+schema+url.substring(end),
                    environment.getRequiredProperty("spring.datasource.username"),environment.getRequiredProperty("spring.datasource.password"));
                var seed=new MockEnvironment().withProperty("app.bootstrap.admin.email","migration-story@example.test")
                    .withProperty("app.bootstrap.admin.password",UUID.randomUUID().toString());
                var migration=new V2__SeedLearningContent(seed,passwords);
                Flyway.configure().dataSource(isolated).locations("classpath:db/migration").javaMigrations(migration)
                    .target("11").cleanDisabled(true).load().migrate();
                var jdbc=new JdbcTemplate(isolated);
                long child=jdbc.queryForObject("SELECT MIN(id) FROM students",Long.class);
                String id=UUID.randomUUID().toString();
                jdbc.update("""
                    INSERT INTO learning_sessions
                    (id,student_id,request_id,payload_sha256,domain,activity_type,age_band,difficulty,plan_json)
                    VALUES (?,?,?,?,'NUMBERS','COUNT','3-4',1,'{"rounds":[]}')
                    """,id,child,UUID.randomUUID().toString(),"a".repeat(64));
                jdbc.update("""
                    INSERT INTO learning_answers
                    (session_id,question_index,request_id,payload_sha256,item_key,answer_json,is_correct)
                    VALUES (?,0,?,?,'number-1','{"answer":"1"}',true)
                    """,id,UUID.randomUUID().toString(),"b".repeat(64));
                Map<String,Long> before=new LinkedHashMap<>();
                for(String table:List.of("users","students","submissions","learning_sessions","learning_answers"))
                    before.put(table,jdbc.queryForObject("SELECT COUNT(*) FROM "+table,Long.class));
                var upgrade=Flyway.configure().dataSource(isolated).locations("classpath:db/migration")
                    .javaMigrations(migration).cleanDisabled(true).load();
                assertThat(upgrade.migrate().migrationsExecuted).isEqualTo(1);
                assertThat(upgrade.validateWithResult().validationSuccessful).isTrue();
                for(var entry:before.entrySet())
                    assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM "+entry.getKey(),Long.class)).as(entry.getKey()).isEqualTo(entry.getValue());
                assertThat(jdbc.queryForObject("SELECT JSON_UNQUOTE(JSON_EXTRACT(answer_json,'$.answer')) FROM learning_answers WHERE session_id=?",String.class,id)).isEqualTo("1");
                assertThat(jdbc.queryForList("""
                    SELECT column_name FROM information_schema.statistics
                    WHERE table_schema=DATABASE() AND table_name='learning_sessions' AND index_name='ix_learning_story_history'
                    ORDER BY seq_in_index
                    """,String.class)).containsExactly("student_id","domain","activity_type","started_at");
                assertThat(upgrade.migrate().migrationsExecuted).isZero();
            } finally {statement.execute("DROP DATABASE "+schema);}
        }
    }
}
