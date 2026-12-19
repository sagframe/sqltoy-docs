# Quarkus Integration

Since 6.0.16, `sagacity-sqltoy-quarkus` is a proper Quarkus extension (runtime + deployment modules; no such module existed in 6.0.15 or earlier). It follows an **independent version line** (first release `1.0.0`) instead of the core version: CDI (ArC) + Agroal + Narayana JTA, providing the same out-of-the-box experience as the Spring Boot starter, with GraalVM native image support.

## Dependency

```xml
<dependency>
    <groupId>com.sagframe</groupId>
    <artifactId>sagacity-sqltoy-quarkus</artifactId>
    <!-- the extension has its own version line (first 1.0.0, current 1.0.5); it does not follow the core version -->
    <version>1.0.5</version>
</dependency>
```

Requirements: **Quarkus 4.0.2.1 / Java 21+**, a JDBC datasource extension (e.g. `quarkus-jdbc-h2`). Optional: `lettuce-core` (distributed ID), `caffeine` (translate cache), `mongodb-driver-sync` or `io.quarkus:quarkus-mongodb-client` (Mongo queries), `co.elastic.clients:elasticsearch-rest5-client` (Elasticsearch queries — core routes all elastic queries through Rest5Client).

## Zero-Config Entity Discovery

Classes annotated with `@Entity` or `@SqlToyEntity` are automatically discovered at build time via Jandex indexing — no `packages-to-scan` needed. Works identically in JVM and native modes.

> Entities in dependency jars require the jar to carry a Jandex index, or configure `quarkus.index-dependency`, or use `packages-to-scan` as a supplement.

## Usage

```properties
quarkus.datasource.db-kind=h2
quarkus.datasource.username=sa
quarkus.datasource.jdbc.url=jdbc:h2:mem:demo
quarkus.sqltoy.sql-resources-dir=classpath:sqltoy
quarkus.sqltoy.auto-ddl=true
quarkus.sqltoy.translate-config=classpath:sqltoy-translate.xml
```

```java
@ApplicationScoped
public class StaffService {
    @Inject LightDao lightDao;

    @Transactional
    public void create(StaffInfo staff) { lightDao.save(staff); }
}
```

Transactions use standard Quarkus `@Transactional` (Narayana) — all sqltoy operations share one connection per transaction, returned at `beforeCompletion` (no Agroal close-timing warnings).

> Once the transaction is marked rollback-only (typically: an inner `REQUIRED` method throws, the caller catches the exception and continues) or has entered the commit/rollback completion phase, sqltoy stops acquiring new connections and throws a `DataAccessException` explaining why; connections **already acquired** by this transaction stay usable (the transaction still rolls back as a whole). If you really need to write after a rollback (for example an audit log), run that operation in a separate transaction (`@Transactional(Transactional.TxType.REQUIRES_NEW)`).

Injectable beans: `LightDao`, `SqlToyDao`, `SqlToyLazyDao`, `SqlToyCRUDService`, `SqlToyContext`. All are `@DefaultBean` — application-defined beans of the same type automatically take precedence (equivalent to Spring's `@ConditionalOnMissingBean`).

## Configuration

All keys use prefix `quarkus.sqltoy.*` with the same semantics as `spring.sqltoy.*` (kebab-case).

### Runtime keys (selected)

| Key | Description |
| --- | --- |
| `sql-resources-dir` / `sql-resources[0]` | sql.xml resource locations |
| `auto-ddl` / `ddl-lower-or-upper` | Automatic DDL |
| `debug` / `print-sql-timeout-millis` | Debug and slow-SQL threshold |
| `sql-formater` / `sql-highlight` | SQL log formatter (bean name or class name; `default` needs druid on the classpath) and ANSI highlighting of debug SQL (default false) |
| `default-page-size` / `batch-size` / `fetch-size` | Pagination and batching |
| `unify-fields-handler` / `type-handler` / `sql-interceptors[0]` | Extension points (bean name or class name) |
| `translate-config` / `cache-type` / `translate-cache-manager` | Translate cache |
| `function-converts` / `dialect-map.xxx` / `dialect-config.xxx` | Cross-database |
| `ignore-entity-schema` | Ignore entity schema |
| `distribute-id-key-namespace` / `distribute-id-cache-expire-days` | Distributed ID |
| `redis.uri` / `redis.timeout-seconds` | Built-in Lettuce generator connection |
| `task-executor.thread-name-prefix` / `core-pool-size` / `max-pool-size` | Parallel query pool |
| `task-executor.target-pool-name` | Use an existing Executor bean |
| `task-executor.await-termination-seconds` | Seconds to wait for tasks on shutdown, default **30** (`<=0` = no wait); forcibly `shutdownNow` on timeout/interrupt. Intentionally different from Spring, whose `ThreadPoolTaskExecutor` only logs a warning on timeout |
| `mongo-query-class` / `mongo-database` / `mongo-connection-string` | Mongo implementation, database name, self-managed client connection string |
| `elastic.default-id` / `elastic.endpoints[0].url` | Elasticsearch default endpoint and addresses (comma-separated for multi-node) |
| `elastic.endpoints[0].id` / `username` / `password` / `auth-caching` | Endpoint identity and authentication |
| `elastic.endpoints[0].socket-timeout` / `connect-timeout` / `request-timeout` / `charset` | Endpoint timeouts and charset (statement-level config wins) |
| `elastic.endpoints[0].sql-path` / `key-store` / `key-store-pass` / `key-store-type` / `key-store-self-sign` | Native SQL path and TLS keystore |
| `sql-injection-regexes[0]` | Injection validation (use indexed form for regexes containing commas) |

### Build-time keys

| Key | Description |
| --- | --- |
| `entity-discovery-enabled` | Auto-discover entities (default true) |
| `native-reflection-classes` | Non-entity reflection registration (VO/DTO class names) |
| `native-reflection-packages` | Package-wide reflection registration |
| `native-entity-proxies` | Pre-generate updateSaveFetch entity proxies |

## Distributed ID (Redis)

With `lettuce-core` on the classpath, the built-in Lettuce generator is enabled automatically:

```properties
quarkus.sqltoy.redis.uri=redis://127.0.0.1:6379
quarkus.sqltoy.distribute-id-key-namespace=app1
```

Counter key format: `SQLTOY_GL_ID:[namespace:]tableName[:signature]`. See [Distributed ID namespace](/primarykey/distribute_id_namespace.md).

## GraalVM Native Image

The extension automatically registers at build time:
- Reflection: entities + superclass chains + cascade types + ID generators + XML models + conditional integrations
- Resources: sql.xml, translate configs, secure keys
- Lambda serialization mirrors (`SerializedLambda`)
- Entity proxies for `native-entity-proxies` configured entities

Application-side requirements:
- Non-entity VO/DTO as `resultType`: configure `native-reflection-classes` or `native-reflection-packages`
- `updateSaveFetch(entity, callback)`: configure `native-entity-proxies`
- Lambda conditions: annotate with `@LambdaDescriptor` (Quarkus 4.x requirement)

## MongoDB

With `mongodb-driver-sync` (or the `quarkus-mongodb-client` extension) on the classpath, the built-in `QuarkusMongoQuery` is enabled automatically (same pattern as Solon, using the raw sync driver). Queries are defined with `<mql>` and executed via `lightDao.mongo()`:

```xml
<mql id="mongo_find_staff" collection="staff_info"
     fields="staffId,staffName,status,status:statusName">
    <translate cache="dictKeyNameCache" cache-type="STATUS" columns="statusName" original-columns="status"/>
    <value><![CDATA[
    {
        staffId:{$ne:null}
        <#>,staffName:@(:staffName)</#>
        <#>,status:@(:status)</#>
    }
    ]]></value>
</mql>
```

`fields` supports `field:alias` (the same field stored under an extra alias for translate-cache mapping); a `<#>...</#>` block is dropped when its parameters are null. `findTop`, `findPage`, `getOne` and aggregation pipelines (`aggregate="true"`) are supported.

**Connection sources, in priority order:**

1. A `MongoDatabase` CDI bean (produced by the application) — used directly, no sqltoy-side Mongo config needed;
2. A `MongoClient` CDI bean + database name;
3. Otherwise a **self-managed** `MongoClient` built from configuration, registered in the extension's resource registry and released on application shutdown (container-provided connections are never closed by sqltoy).

```properties
# Database name for paths 2/3; falls back to quarkus.mongodb.database
quarkus.sqltoy.mongo-database=mydb
# Connection string for path 3; falls back to quarkus.mongodb.connection-string, then mongodb://127.0.0.1:27017
quarkus.sqltoy.mongo-connection-string=mongodb://127.0.0.1:27017
```

> **Sharing the pool with `quarkus-mongodb-client`**: its `MongoClient` is a synthetic bean and is **not registered** when the application has no `MongoClient` injection point and `quarkus.mongodb.force-default-clients=true` is not set. sqltoy then takes path 3 — functionality is unaffected, only the pool is not shared. Set `quarkus.mongodb.force-default-clients=true` (or inject `MongoClient` once) to share it.
>
> Self-managed clients are cached per connection string: core's `lightDao.mongo()` creates a new `MongoQuery` implementation per call, while `MongoClient` is thread-safe and designed to be shared — the extension reuses one client per connection string and releases it via the resource registry on shutdown. Container-provided connections are never closed by sqltoy.

## Elasticsearch

With `co.elastic.clients:elasticsearch-rest5-client` on the classpath (core routes all elastic queries through Rest5Client, single- and multi-address alike), queries are defined with `<eql>` and executed via `lightDao.elastic()`. A JSON provider (`fastjson2` / `jackson3` / `jackson2`) is also required — without one, startup warns and JSON columns plus the Elasticsearch integration stay unavailable:

```properties
quarkus.sqltoy.elastic.default-id=es1
quarkus.sqltoy.elastic.endpoints[0].id=es1
quarkus.sqltoy.elastic.endpoints[0].url=http://127.0.0.1:9200
quarkus.sqltoy.elastic.endpoints[1].id=es2
quarkus.sqltoy.elastic.endpoints[1].url=http://127.0.0.1:9201
quarkus.sqltoy.elastic.endpoints[1].socket-timeout=5000
```

The mode is determined by the `<value>` content:

- **DSL mode**: `<value>` is a query DSL; parameters are inlined with `@value(:name)` (quote strings yourself), `#[...]` blocks are dropped when their parameters are null. `findTop`/`findPage` rewrite `from`/`size`; the total comes from `hits.total`. `aggregate="true"` supports terms and other aggregations (`fields="key:status,doc_count:count"`).
- **Native SQL mode**: a `<value>` starting with `select` uses ES's native `_sql` API, with the same conditional syntax as relational sql (`#[and status = :status]`). ES native SQL has no `limit/offset`, so `findPage` uses **`fetch_size + cursor` sequential paging**: pass the previously returned `Page` back to fetch the next page; an empty page is returned once exhausted (the server provides no total, `recordCount` stays 0).

```java
List<StaffVO> rows = lightDao.elastic().sql("es_find_staff").resultType(StaffVO.class).find();
// Endpoint switch: an endpoint id, or a custom URL when not registered as an id (client built lazily on first query)
List<StaffVO> viaEs2 = lightDao.elastic().sql("es_find_staff").endPoint("es2").resultType(StaffVO.class).find();
Page page = lightDao.elastic().sql("es_staff_sql").resultType(StaffVO.class).findPage(new Page(2, 1));
Page next = lightDao.elastic().sql("es_staff_sql").resultType(StaffVO.class).findPage(page);
```

`<translate>` works in both modes (dictionary data comes from the relational database). Server error responses are turned into a `DataAccessException` carrying the error message.

## Extension Points

Class-name extension points accept either a **CDI bean name** (reuses container instance, preserves injection) or a **fully-qualified class name** (prefers same-type container bean, otherwise reflective instantiation). Configuration errors fail at startup with clear messages.

## Boundaries

- Quarkus 4.0.2 / Java 21 baseline; Quarkus 3.x LTS not adapted
- Named datasources via `quarkus.datasource."name".*`; sql.xml `dataSource="name"` routing
- Dev-mode hot restart: since 6.0.17 the holder's `destroy()` releases the JVM-static first claims and restores defaults, so a new context can re-claim them (`default-page-size`, `distribute-id-key-namespace`, `function-converts`, etc. take effect with the new configuration); overlapping applications in the same ClassLoader are not supported
- Sharding strategy bean-style config not applicable; use `data-source-selector` extension point
- `mongo-query-class` can be overridden; built-in `QuarkusMongoQuery` requires mongodb-driver-sync
- **Deprecated API pending migration**: `@DefaultBean` is `@Deprecated(forRemoval)` since Quarkus 4.0; the official replacement is `@Reserve + @Priority` (equivalent to `@Reserve @Priority(0)`). The `@Reserve` migration waits until the baseline arc/CDI artifacts provide it; the extension keeps `@DefaultBean` for now (yield semantics unchanged). Datasource resolution already uses `AgroalDataSourceUtil` instead of the equally for-removal `DataSources`.

## Demo

[sqltoy-quarkus-demo](https://gitee.com/sagacity/sqltoy-quarkus-demo): H2 + embedded Redis, REST CRUD + translate cache + distributed ID. Run `mvn clean test` with zero external dependencies.

## Test Coverage

**43 runtime unit tests**: config-mapping binding semantics, the Lettuce generator (embedded Redis verifying real keys/namespaces/batching/expiry), Caffeine translate cache, the parallel query pool, and `QuarkusMongoQuery`'s three connection sources plus resource release.

**161 deployment integration tests** (H2 mode: 155 `@QuarkusTest` real-runtime + 6 `QuarkusExtensionTest` extension unit tests): startup wiring and autoDDL, zero-config entity discovery (Jandex), CRUD round-trips (inherited fields/unified field filling), `@OneToOne` cascade loading, custom ID generators (including **declared on a superclass** and `@bean(name)` container reuse), `@Transactional` commit/rollback (entity + xml sql mixed), named-datasource resolution and sql-level routing, default pagination, the parallel query pool, extension points (bean name/class name/type validation), translate cache (ehcache + caffeine profiles), embedded Redis distributed ID, `updateSaveFetch` entity proxy pre-generation, `@DefaultBean` override semantics, config type validation, startup log health checks, application-provided `function-converts` classes, and **14 item-by-item assertions on the native registration probe** (the probe result is a generated resource isolated per application archive, so interleaved multi-profile augmentation cannot overwrite it).

**Resource-name end-to-end** (`ResourceNameE2ETest`): 11 tricky-named sql.xml files in the classes directory (spaces, Chinese, `[]`, `{}`, `^`, `#`, literal `%20`/`%23`, accents, Cyrillic, nested dirs) and two concrete-file forms (Chinese with a space, and one containing `#`) all resolve to their real names through the Quarkus build-time expansion plus runtime loading chain.

**Docker real-service verification** (`sqltoy-orm-quarkus-deployment/docker`: PostgreSQL / MongoDB / Elasticsearch; tests skip automatically when a service is unreachable):

- **MongoDB 8.0**: `<mql>` conditional-block dropping, `fields` aliases with translate cache, `$gt` operator, parameter-object matching, `getOne`/`findTop`/`findPage`, aggregation pipelines, and **no connection pool per call** (observed black-box via the server's `serverStatus.connections.current`) — all cases run once per connection source (container `MongoDatabase` bean / container `MongoClient` bean / self-managed client), 30 tests.
- **Elasticsearch 9.5.7**: endpoint wiring (multi/single address, timeouts, auth-caching), DSL queries with conditional blocks, `findTop`/`findPage`, terms aggregation, native SQL with cursor paging, endpoint switching and custom URLs, error responses turned into `DataAccessException` — 10 tests.
- **`mvn test -Prealdb`**: the whole suite runs against PostgreSQL 18 (both databases' schemas are reset before each application start, then rebuilt by autoDDL), plus PostgreSQL-specific cases — jsonb column type/path extraction/conditional queries/update round-trip, sequence primary keys written back, batch save and `saveOrUpdate` insert/update branches, `updateSaveFetch` reading the current database row, and pgvector/postgis extension types (skipped when the image lacks them). **168 tests pass in this mode** (162 `@QuarkusTest` + 6 extension unit tests).

**Native build**: registration completeness is asserted item by item at the JVM level by the build-step probe (14 items); a real native image has also been built and smoke-run in a mandrel jdk-25 container (see core changelog item 8). The local verification baseline is GraalVM CE 25.0.5.1.