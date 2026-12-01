package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.backend.migration.V2__SeedLearningContent;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.util.UUID;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Each case migrates its own disposable schema; it never cleans the application database. */
@SpringBootTest(properties = "debug=false")
class DemoSeedMigrationTests {
    @Autowired DataSource applicationDataSource;
    @Autowired Environment environment;
    @Autowired PasswordEncoder passwordEncoder;

    @ParameterizedTest
    @ValueSource(strings = {"utf8mb4_0900_ai_ci", "utf8mb4_0900_as_cs"})
    void demoSeedWorksWithEitherDatabaseCollationAndCanBeRetried(String collation) throws Exception {
        String schema = "kids_migration_test_" + UUID.randomUUID().toString().replace("-", "");
        try (Connection admin = applicationDataSource.getConnection(); var statement = admin.createStatement()) {
            statement.execute("CREATE DATABASE `" + schema + "` CHARACTER SET utf8mb4 COLLATE " + collation);
            try {
                String url = environment.getRequiredProperty("spring.datasource.url");
                int queryStart = url.indexOf('?');
                int databaseEnd = queryStart < 0 ? url.length() : queryStart;
                int databaseStart = url.lastIndexOf('/', databaseEnd) + 1;
                var isolated = new DriverManagerDataSource(
                        url.substring(0, databaseStart) + schema + url.substring(databaseEnd),
                        environment.getRequiredProperty("spring.datasource.username"),
                        environment.getRequiredProperty("spring.datasource.password"));
                var seedEnvironment = new MockEnvironment()
                        .withProperty("app.bootstrap.admin.email", "migration@example.test")
                        .withProperty("app.bootstrap.admin.password", "test-fixture-" + UUID.randomUUID());
                Flyway flyway = Flyway.configure().dataSource(isolated)
                        .locations("classpath:db/migration")
                        .javaMigrations(new V2__SeedLearningContent(seedEnvironment, passwordEncoder))
                        // This regression covers the demo seed, independently of later feature migrations.
                        .target("7")
                        .cleanDisabled(true).load();

                assertThat(flyway.migrate().migrationsExecuted).isEqualTo(7);
                assertThat(flyway.validateWithResult().validationSuccessful).isTrue();
                var jdbc = new JdbcTemplate(isolated);
                assertDemoCounts(jdbc);
                assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM students s JOIN users u ON u.id=s.parent_id "
                        + "JOIN classroom_enrollments ce ON ce.student_id=s.id WHERE u.role='PARENT'", Integer.class))
                        .isEqualTo(67);

                // MySQL migrations may need retrying after a partial failure. Existing seed rows must be reused.
                try (Connection connection = isolated.getConnection()) {
                    ScriptUtils.executeSqlScript(connection, new EncodedResource(new ClassPathResource(
                            "db/migration/V7__Seed_demo_teachers_classrooms_and_parents.sql"), StandardCharsets.UTF_8));
                }
                assertDemoCounts(jdbc);
                assertThat(flyway.migrate().migrationsExecuted).isZero();
            } finally {
                statement.execute("DROP DATABASE `" + schema + "`");
            }
        }
    }

    private void assertDemoCounts(JdbcTemplate jdbc) {
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE role='TEACHER'", Integer.class)).isEqualTo(5);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE role='PARENT'", Integer.class)).isEqualTo(50);
        for (String table : new String[] {"students", "classroom_enrollments", "student_evaluations"}) {
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class)).as(table).isEqualTo(67);
        }
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM classrooms", Integer.class)).isEqualTo(5);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM review_batches", Integer.class)).isEqualTo(5);
    }
}
