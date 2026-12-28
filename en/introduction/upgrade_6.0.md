# Upgrade to 6.0.x

Changes and notes for upgrading from 5.6.x to the 6.0 line (currently 6.0.24). All changes have been verified against the 6.0 source code.

## 1. Environment Requirements

| Item | Requirement |
| --- | --- |
| JDK | **17+** (targeting Spring Boot 3/4); JDK 8 projects should use `5.6.104.jre8` (maintained on its own branch; core synced through 6.0.24, including the API/package changes in sections 2/3 of this guide; also works with the quickvo-maven-plugin) |
| Dependency coordinates | Unchanged: `com.sagframe:sagacity-sqltoy` (plus spring / spring-starter / solon-plugin); only the version number is upgraded to 6.0.24; Quarkus users additionally add `sagacity-sqltoy-quarkus:1.0.7` (independent version line) |
| Configuration parameters | Two parameters are added on top of the 58 `spring.sqltoy.*` parameters of 6.0.2: `realDialectFirst` (new in 6.0.3) and `ddlLowerOrUpper` (exposed as a starter property since 6.0.3); all other parameters are unchanged (parameters added in later versions are covered in their respective sections below and are all optional), and existing configuration files need no adjustment |

## 2. API Changes (Code Changes Required)

| Change | 5.6.x | 6.0.x |
| --- | --- | --- |
| Parallel query | `lightDao.parallQuery(List<ParallQuery>, ...)` | `lightDao.parallelQuery(List<ParallelQuery>, ...)` (the model class is renamed accordingly: `ParallQuery` → `ParallelQuery`) |
| Connection callback | `doConnection(Connection conn, Integer dbType, String dialect)` | `doConnection(Connection conn, DBProfile profile)` — `DBProfile` provides the complete database execution profile |

`DBProfile` (`org.sagacity.sqltoy.model.DBProfile`) provides `getDbType()` / `getDialect()` / `getUrl()` / `getProductName()` / `getMajorVersion()`, plus convenience checks such as `isMysqlFamily()` / `isOracleFamily()` / `isOceanBase()` / `isBackslashEscape()`; see [Other Features](/en/tools/other_features.md) for details.

> The other frequently used APIs (the remaining 71 LightDao method names — 109 declarations in total — the Link chain API, QueryExecutor/EntityQuery/EntityUpdate, and the existing configuration parameters) are **all unchanged**; the upgrade cost is concentrated in the two items above.

## 3. Package Structure Changes (Adjust imports If You Reference Framework Internal Classes)

| Class | 5.6.x Location | 6.0.x Location |
| --- | --- | --- |
| `PageOptimizeUtils` | `dialect.utils` | `dialect` |
| `ParallelUtils` | `utils` | `dialect.executor` |
| `QueryExecutorBuilder` | `utils` | `dialect` |
| `CrossDbAdapter` | `plugins` | `dialect` |
| `MacroIfLogic` | `utils` | `config` |
| `ParamFilterUtils` | `utils` | `config` (renamed to `ParamFilterProcessor`) |
| `TranslateUtils` | `utils` | `translate` |
| `HttpClientUtils` | `utils` | `plugins.nosql` |
| `MongoElasticUtils` | `utils` | `plugins.nosql` (renamed to `MongoElasticOperations`) |
| `SavePKStrategy` | `dialect.model` | `model` |

## 4. New Capabilities

- **SAP HANA dialect**: the total number of dialects reaches 24; see [Supported Databases](/en/introduction/db_list.md);
- Internal model enhancements: `ExecuteParams`, `ResultColumnMeta`, etc. (used internally by the framework; no impact on existing APIs).

> For more complete version evolution details, refer to `sqltoy-orm-core/changelog.md` in the source repository.

## 5. What's New in 6.0.3

6.0.3 builds on 6.0.2 with additional capabilities — all incremental, requiring **no changes to existing code**:

**SQL dialect system**

- The `<sql>` element gains a `dialect` attribute: it declares that the sql is parsed and solidified in the specified dialect form — at load time function/reserved-word conversion is done once against that dialect; at execution time, if the current database dialect matches the declaration, conversion is skipped, otherwise lazy conversion adapts it (`mql`/`eql` do not support it). See [Dialect Self-Adaption & Function Extension](/en/dialect/sqltoy_function.md);
- New `spring.sqltoy.realDialectFirst` configuration (default `false`): when enabled, sqlId dialect variant lookup first follows the **real dialect detected from the connection** (`DBProfile.realDialect` — typical cases: OceanBase configured with the mysql dialect, proxied databases); if the real-dialect variant does not exist, the original configured-dialect lookup chain is used as fallback.

**POJO-to-DDL generation (see [POJO-to-DDL](/en/primarykey/sqltoy_ddl.md))**

- New `@Partition` / `@PartitionDef` / `@MppTable` entity annotations: describe table partitioning strategies and MPP analytical-database (ClickHouse/Doris/StarRocks) table-engine metadata; quickvo generates them automatically from the database partition/table definitions;
- `PARTITION BY` clauses (RANGE/LIST/HASH/RANGE COLUMNS/LIST COLUMNS, with partition details) are now rendered automatically in create-table statements;
- Dedicated DDL generators added for Doris, StarRocks, ClickHouse, DB2, HANA and SQLite (previously Doris/StarRocks reused the MySQL generator and the rest fell through to the default generator);
- `@Foreign`'s `deleteRestict`/`updateRestict` now support the full set of referential actions (`ReferentialAction`: CASCADE/RESTRICT/SET_NULL/NO_ACTION/SET_DEFAULT), trimmed automatically per database compatibility;
- JSON column types degrade gracefully per database (HANA→NCLOB, SQL Server→NVARCHAR(MAX), DB2/Oracle11→CLOB).

**Fixes and optimizations**

- Sharded parallel execution: `ShardingResult` gains a `cause` field preserving the original exception, and the exception thrown on global rollback carries the root-cause stack; `@Sharding.maxConcurrents` semantics fixed (0 = unlimited, 1 = serial);
- `executeSql`/`batchUpdateByJdbc` now force a rollback when a manual commit fails, and `autoCommit` restoration moved into `finally`, preventing connections from being returned to the pool with a rewritten commit mode after an error;
- Result mapping: numeric strings with thousands separators produced by `number-format` (e.g. `8,888.0000`) have the grouping commas stripped automatically when mapped back to numeric properties;
- SqlServer pagination: the WITH section is now stripped and placed first, and the union derived-table wrapping order is fixed.

## 6. What's New in 6.0.4

6.0.4 builds on 6.0.3 with further enhancements — likewise **incremental, requiring no changes to existing code**:

**Cache translate REST authentication enhancement (see [Cache Translate](/en/quickstart/translates.md))**

- `rest-translate` / `rest-checker` / `rest-increment-checker` gain the `auth-type` authentication mode: `basic` (default, backward-compatible with the existing `username`/`password`) and `jwt`;
- For jwt, the token is obtained in one of three ways (priority order applies when multiple are configured): `token-url` login endpoint that posts username/password as a form and extracts the token from the JSON response via `token-path` (dot paths like `data.token` supported), then caches it; `token-secure-key` local self-signed jwt (HS256/384/512 shared secrets and RS256/384/512 PKCS#8 private keys, no login endpoint needed); or `authorization` with a directly configured long-lived static token;
- Companion attributes: `token-header` (default `Authorization`), `token-prefix` (default `Bearer`, set to `none` to send the bare token), `token-expire` (default 1800 seconds; when the response contains `expires_in` the response value wins). Tokens are cached and reused, refreshed proactively when close to expiry, and on a 401 the token is invalidated and re-login (or re-signing) plus one retry happens automatically.

**Cross-database function adaptation improvements (see [Dialect Self-Adaption & Function Extension](/en/dialect/sqltoy_function.md))**

- New source-function recognition: `nvl2(a,b,c)` (non-oracle databases convert to a case-when null-check), single-argument `isnull(x)` (mysql returns 0/1 semantics), `sys_timestamp` (passthrough on oracle-family, fractional-second precision kept on mysql-family, sysdatetime on sqlserver), `strpos(str,sub)` (passthrough on pg-family/clickhouse, converted to instr elsewhere), `substr(s,-n)` with a negative start, and the `curdate()`/`CURRENT_DATE` function class (oracle-family converts to `TRUNC(CURRENT_DATE)`, db2 uses the CURRENT DATE keyword form, sqlite uses the local clock);
- `group_concat`/`listagg`/`string_agg` now support the trailing `within group (order by ...)` clause, an order by embedded in the arguments, and DISTINCT prefix recognition;
- `datediff(month,...)` is unified to the year/month component difference (no longer registered with the oracle MONTHS_BETWEEN decimal semantics); `to_char` conversion to sqlserver is now based on FORMAT, fixing wrong output for uppercase format tokens (e.g. `YYYY-MM-DD HH24:MI:SS`); on sqlite targets `now()`/`CURRENT_DATE`/`CURRENT_TIMESTAMP` uniformly use the local clock.

**Fixes**

- Fixed silent wrong results of `SubStr` with a negative start that deviated from the mysql contract (pg-family/sqlserver/h2/db2/hana: when the computed start is less than 1 an empty string is now returned uniformly);
- Fixed standalone HH hour tokens in minute-less formats (e.g. `yyyy-MM-dd HH`) being interpreted as 12-hour clock on pg/oracle-family targets, which skewed hour-bucket boundaries.

**Companion tooling**

- The companion quickvo-maven-plugin is upgraded to **2.0.2**.

## 7. What's New in 6.0.5

6.0.5 builds on 6.0.4 with further enhancements — likewise **incremental, requiring no changes to existing code**:

**New database support (dialect total 24 → 25; see [Supported Databases](/en/introduction/db_list.md))**

- **HighGo**: PG12 kernel + Oracle compatibility layer; the SQL-generation layer reuses the PostgreSQL family (`HighgoDialect extends PostgreSqlDialect`), with differences concentrated on the function side (no `uuid()`/`gen_random_uuid()` but has `sys_guid()`; `last_day`/`add_months`/`trunc` native; no `listagg` but `string_agg` native), carried by the HIGHGO branch of the function adapters; supports both the official driver URL `jdbc:highgo://` and the vanilla pg driver (distinguished via `version()` kernel probing).

**Cross-database function adaptation improvements (see [Dialect Self-Adaption & Function Extension](/en/dialect/sqltoy_function.md))**

- 11 new function classes (all registered into default): `find_in_set`, `uuid` (unique-id generation), `year/month/day` component extraction, `last_day/eomonth`, `add_months`, `date_add/date_sub/dateadd` interval arithmetic, `left/right`, `lpad/rpad`, `extract/date_part`, `trunc/date_trunc` date truncation, and `mod`;
- Source-spelling expansion for existing functions: `instr` adds `locate/posstr`, `length` adds `character_length/octet_length`, `now` adds `current_timestamp`, `if` adds `iif`, `substr` adds `mid`, `to_date` adds `str_to_date`;
- All verified by real-database probing across multiple databases; forms that cannot be converted safely are kept "loud" (passed through for the target database to error on), avoiding silent wrong values.

**Lowercase primary-key insert return (PostgreSQL family)**

- The case conversion of the primary-key column name when returning the key value on single-row inserts (`getReturnPrimaryKeyColumnCase`) is expanded from PostgreSQL/PostgreSQL14 only to the entire **PG-folding family**: OpenGauss, GaussDB, MogDB, Vastbase, StarDB, Oscar, Kingbase and HighGo are now lowercased as well. Reason: `getGeneratedKeys` column hints are case-sensitive on PG-folding kernels (e.g. opengauss/vastbase/highgo report "column does not exist" for "ID"/"Id", and kingbase errors on mixed case), so lowercasing is safe for the whole family; the mysql family/tidb/oceanbase/sqlserver/db2/dm/oracle keep DEFAULT (the driver ignores the hint or folds consistently). This can still be overridden per dialect via the `dialectReturnPrimaryColumnCase` configuration.

**Other optimizations and fixes**

- Fixed bare functions at the very start of a string never being converted (when the whole sql is a function expression, the adaptation regex `\W(funcName)\(` never matches; a space sentinel is added at the entry);
- Completed TO_DATE/TO_TIMESTAMP cast-family handling for HIGHGO/H2/SQLITE.

## 8. What's New in 6.0.6

6.0.6 builds on 6.0.5 with further enhancements — likewise **incremental, requiring no changes to existing code**:

**Virtual-table macro @virtualTable() (see [Dialect Self-Adaption & Function Extension](/en/dialect/sqltoy_function.md))**

- Solves the cross-database dilemma of "select constant-row union real-query" SQL (dictionary dropdown fallback rows, fixed report total rows, etc.): oracle/db2/hana require a pseudo-table (`from dual` / `from sysibm.sysdummy1` / `from dummy`), while mysql/pg/sqlserver etc. natively support FROM-less select (writing `from dual` actually errors there);
- Unified form: `select '0' id,'Global' name @virtualTable() union select id,name from t` — expanded per dialect at SQL parse time: oracle family (oracle/oracle11/dm/oceanbase) → `from dual`, db2 → `from sysibm.sysdummy1`, hana → `from dummy`, stripped elsewhere;
- Compatible aliases `@dual()` / `@dummyTable()` — all three names are equivalent, case-insensitive, tolerant of spaces inside the parentheses; may appear multiple times in one SQL (one per constant select);
- Works in xml-configured SQL, `@Sql` annotation SQL and code SQL (`findBySql` etc.) alike (unified parse pipeline); SQL without the macro is completely unaffected (plain SQL containing `@` such as emails is not touched);
- Expansion happens at parse time and is solidified with SqlToyConfig (same timing as function/reserved-word conversion), zero runtime overhead; with `realDialectFirst` the macro is expanded by the parse dialect — the runtime lazy layer does not re-expand it.

**Companion tooling**

- The companion quickvo-maven-plugin is upgraded to **2.0.3**.

## 9. What's New in 6.0.7

6.0.7 builds on 6.0.6 with further enhancements — likewise **incremental, requiring no changes to existing code**:

**Pluggable JSON library (JsonProvider SPI)**

- sqltoy is no longer hard-bound to fastjson2: JSON/JSONB column mapping, the rest/service paths of cache translation, and the whole Elasticsearch stack (including jwt authentication) now delegate to `org.sagacity.sqltoy.plugins.json.JsonProvider`, with three built-in implementations — fastjson2, jackson3 (`tools.jackson`) and jackson2 (`com.fasterxml`);
- Resolution order: an explicit `spring.sqltoy.jsonProvider` wins, otherwise the classpath is probed in the order fastjson2 → jackson3 → jackson2. fastjson2 comes first so that projects whose JSON columns already worked keep behaving exactly as before;
- The configuration value accepts a built-in alias — `fastjson2` / `jackson3` / `jackson2` (case, hyphens and surrounding whitespace insensitive) — or the fully qualified class name of a custom implementation;
- A probed candidate must pass a smoke parse before it is accepted: being on the classpath is not the same as being usable (for instance jackson3's databind needs `jackson-annotations` 2.20+, and when jackson2 is also present an older annotations version can win the conflict resolution and cause `NoSuchFieldError: POJO`). An unusable candidate is logged as a warning and the next one is tried; a missing marker class is skipped silently;
- Initialization is attempted at startup: an illegal or unusable explicit configuration **fails immediately and preserves the root cause** (it does not silently fall back, which would make the configuration meaningless); when no usable JSON library is present it only logs a warning and does not block startup — **projects that use neither JSON columns nor Elasticsearch now need no JSON library at all**, and a clear guided exception is thrown only when a JSON feature is actually touched, replacing the former `NoClassDefFoundError`;
- The jackson2 / jackson3 dependencies in core are both `provided + optional` and are not transitive;
- See [Configuration](/en/config/sqltoy_config.md) and [Elasticsearch](/en/nosql/sqltoy_elasticsearch.md).

**Field-list joining macro @joinFields() (see [Tags & Expressions](/en/appendix/tags.md))**

- For page-configurable reports and API services where the configuration decides the `select` / `group by` / `order by` columns. Written as `@joinFields(:fields,default)`, or directly in positional form `@joinFields(?,default)` — it is processed at the same stage as `@value`, so once named parameters have become `?` the two forms are exactly equivalent; the consumed parameter is removed from the parameter set, leaving the remaining `?` placeholders aligned;
- When `fields` is null, empty or all-blank, `default` is emitted. `default` comes from the SQL text (author-written, trusted) and is emitted verbatim without identifier validation, so it may be `t.*` or `sum(t.amount)`; wrap it with `{}`, `''` or `""` when it contains commas or parentheses. Without a `default` the result is an empty string;
- Input normalization: a single string or a 1-element array is split on commas (page multi-selects often serialize to `["a,b,c"]`); with more than one element the elements are the fields and no further splitting occurs, so `["a,b","c"]` fails on `"a,b"` instead of being silently split into three fields; blank fragments are skipped to tolerate trailing commas;
- Security: field names go through a character whitelist (letters including Chinese, digits, underscore, at most two dots for `schema.table.column`). `$` and `#` are explicitly excluded (they collide with the `#[]` dynamic segments and the `${}`/`#{}` placeholders), as are whitespace, quotes, brackets, parentheses, semicolons, commas, comment markers and backslashes. An illegal value throws immediately and names the offending value — it is never silently sanitized (the DAO layer wraps it into a `DataAccessException`, so inspect the root cause when catching);
- Legal fields are quoted per dialect **only when reserved words** (backticks for the mysql family, double quotes for oracle/pg, square brackets for sqlserver); non-reserved identifiers stay bare, avoiding the case sensitivity that quoting introduces on oracle/pg. Dotted names are handled segment by segment, so the column part of `t.order` is quoted too;
- **Prerequisite**: reserved-word quoting depends on the `spring.sqltoy.reservedWords` configuration, which has **no default**. Without it the reserved-word set is empty and `convertWord` returns names unchanged, so a field list containing a reserved word (`order`/`desc`/`level`/`group` ...) produces a bare identifier that the database rejects — verified to raise a syntax error on PostgreSQL, MySQL 9 and SQL Server 2025;
- Plain identifiers only: expressions such as `sum(col)` or `col as alias` still belong to `@value` (safety then on you); operator forms (`a % b`, `a || b`) are not function calls and are likewise out of scope;
- Verified end to end against three real databases — PostgreSQL, MySQL 9 and SQL Server 2025 (plain columns, default fallback, group-by aggregation, reserved-word columns, injection rejection).

**Dangling and/or connectors inside brackets are cleaned up after `#[]` removal**

- For a construct like `#[and ( #[t.a=:a] #[or t.b=:b] )]`, when `a` is null the previous behaviour expanded to the broken `and ( or t.b=:b )`; after removal, a trimmed leading/trailing `and`/`or` inside brackets is now cleaned up, so each member of a bracket group is independently optional (`and|or` only matches when followed by `\s+` or `)`, so keywords such as `( order by ...)` that start with `or` are left alone). See [Dynamic SQL Guide](/en/query/dynamic_sql.md).

## 10. What's New in 6.0.8

6.0.8 is the **heaviest release in the 6.0 line**: the lambda condition API moved into core and the GraalVM AOT support was rewritten. **Projects running on the JVM need no code changes**; projects using sqltoy-plus should follow item 2; projects building native images should check their build environment against item 4.

**1. The lambda condition API is now part of core (see [Lambda Conditions](/en/query/lambda_query.md))**

- New package `org.sagacity.sqltoy.lambda`: `LambdaQuery` / `LambdaUpdate` / `LambdaDelete` plus `JoinCol` / `ExcludeCols` / `LambdaFn` / `OuterRef`, expressing conditions through entity property method references (`User::getStatus`);
- `LightDao` gains three default factories `lambdaQuery/lambdaUpdate/lambdaDelete(Class)`; execution is driven by the builder terminals (`find/getOne/findPage/count/exists/update/delete`), or build first and execute later with `LambdaQuery.create(entityClass).bind(lightDao)`;
- **A single-table query is just the degenerate form of a join**: without a join step the single-table channel converts conditions into `EntityQuery`/`EntityUpdate` and reuses `findEntity`/`findPageEntity`/`getCount`/`deleteByQuery`/`updateByQuery`, so sharding / cache translate / encryption-masking / tenant filtering are all inherited; calling `leftJoin/rightJoin/innerJoin` + `on` switches to the join channel, which assembles full SQL and goes through `find`/`findPage`/`getCount`, supporting `select/selectAll(ExcludeCols...)/JoinCol.of|avg|count|sum|min|max|distinct().as()` as well as CTE / `@fast` pushdown / UNION;
- Behavioural differences to watch: `getOne()` now has **strict semantics** — 0 rows returns null, more than 1 row throws `DataAccessException` (it no longer silently takes the first row); a conditional `update/delete` with no where clause throws by default and requires an explicit `matchAll()`;
- Condition parameters are renamed from sqltoy-plus's `type.valuePairs.MPG1` form to `:p1…:pN`, unique across the whole builder and shared across nesting — **unit tests that assert SQL text must be updated**; external parameters of `having`/`inSql` should avoid the `p` + pure-digit form;
- Value filtering changes from sqltoy-plus's global static strategy to a **builder-instance** `valueFilter(...)` (nulls are filtered by default; set it before adding conditions);
- `LambdaUpdate.setExpr(field, expression[, value])` supports expression updates based on the field's current value (e.g. `setExpr(User::getLoginCount, "loginCount + 1")`), reusing the existing "field = expression" form of `updateByQuery`.

**2. Migration checklist for sqltoy-plus users**

| Migration point | Action |
| --- | --- |
| Dependency | Remove the `sqltoy-plus` dependency (the capability is in core); `@EnableSqlToyPlus` and the mapping-strategy beans are no longer needed |
| Imports | `com.sagframe.sagacity.sqltoy.plus.*` → `org.sagacity.sqltoy.lambda.*` |
| Class names | `LambdaQueryWrapper`/`LambdaUpdateWrapper` → `LambdaQuery`/`LambdaUpdate`; `LambdaColumn` → `JoinCol`; `SFunction` → `LambdaFn`; `FiledNature` → `record FieldNature(entityClass, fieldName)` |
| DAO | `SqlToyPlusDao.findList/findOne/findPage/count/exists/delete/update(wrapper)` → builder terminals; `SqlToyHelperDao` has been deleted |
| Entry points | `Wrappers.lambdaQuery(cls)` → `LambdaQuery.create(cls)` or `lightDao.lambdaQuery(cls)`; `lambdaQueryChain/lambdaUpdateChain` → `lightDao.lambdaQuery/lambdaUpdate` |
| Multi-table | `Wrappers.lambdaMultiWrapper(toClass).select(...).from(...)` → `lightDao.lambdaQuery(toClass)[.select(JoinCol...)].from(...).leftJoin(...).on(...)`; `lambdaUpdateMultiWrapper/lambdaDeleteMultiWrapper` → `lightDao.lambdaUpdate/lambdaDelete` plus join steps |
| Parameter names | `type.valuePairs.MPG1` → `:p1…` |
| String wrappers | `QueryWrapper` and friends are no longer provided: use `EntityQuery` for single-table string conditions and SQL mode for complex dynamic SQL |

> For the full field-by-field table see [Lambda Conditions · 9. Migrating from sqltoy-plus](/en/query/lambda_query.md).

**3. Multi-table join update and delete**

Join updates and deletes are folded into `lambdaUpdate()/lambdaDelete()` (the same "no join means single table" rule as for queries): a join update generates `UPDATE main alias JOIN ... SET alias.column=:p WHERE ...`, a join delete generates `DELETE alias[,...] FROM main alias JOIN ... WHERE ...` (`deleteTables` defaults to the main table), and both run through `executeSql`. Relational databases use a portable EXISTS-over-derived rewrite, verified on real mysql/postgresql/sqlserver/oracle/db2 databases; clickhouse/doris/starrocks and other databases without transactional row-level DML do not support it. **Merging a whole entity into an update is not supported on the join channel** — use `lightDao.update(entity)`.

**4. GraalVM native / AOT rewritten (see [GraalVM Native Image Guide](/en/tools/graalvm_native.md))**

- Fixed the defect, present since 5.6, that **AOT entity reflection hints were always empty**: during AOT Spring registers no `BeanPostProcessor` and pre-instantiates no singletons, so the `SqlToyContextProperties` obtained from `getBean` was an unbound empty instance and every entity hint was lost. The processor now binds `spring.sqltoy` straight from the `Environment` through `Binder` and scans entities with `EntityScanner` according to `packagesToScan`/`annotatedClasses`. **`packagesToScan` is mandatory in native scenarios**;
- Registers **dynamically from the configuration**: resource patterns (`sqlResourcesDir` with multiple directories / `sqlResources` / `translateConfig` / key files), reflection for 15 extension points (`unifyFieldsHandler`, `typeHandler`, `sqlInterceptors`, `sqlFormater`, `translateCacheManager`, `dataSourceSelector`, `connectionFactory`, `fieldsSecureProvider`, `desensitizeProvider`, `customFilterHandler`, `overTimeSqlHandler`, `dialectDDLGenerator`, `firstBizCodeTrace`, `dynamicCacheFetch`, `dynamicFecthCacheManager`), the `functionConverts` function classes resolved by `FunctionUtils.resolveFunctionClassNames`, lambda's `SerializedLambda`/mirror-class serialization, and the 8 model classes populated reflectively by XML parsing (without them `<unpivot>`/chain-relative/`<tree-sort>` tag attributes are **silently dropped**);
- Registers **conditionally on the classpath** (a native image is frozen at build time, so nothing can be switched at runtime): the caffeine/ehcache manager for `cacheType`, the mongo/redis integration classes, the three JSON providers, the five driver-isomorphic `PGobject` classes for the PG family (postgresql/opengauss/vastbase/gaussdb/kingbase), mssql `Geometry`/`Vector`, and `oracle.jdbc.OracleTypes`;
- New settings `native-reflection-classes` / `native-reflection-packages` (for non-entity DTO/VOs) and `native-entity-proxies` (pre-generates `updateSaveFetch` proxies at build time; the application must add `net.bytebuddy:byte-buddy`);
- The four `@Bean`s `sqlToyLazyDao`/`sqlToyDao`/`lightDao`/`sqlToyCRUDService` in the starter changed their return types from interfaces to **concrete implementation classes**, with an explicit `@ConditionalOnMissingBean(interface.class)`: Spring AOT infers bean types from the declared type, and an interface declaration prevents the transactional CGLIB proxy from being pre-generated at build time, which fails at native runtime with "CGLIB runtime enhancement not supported on native image". Application-side `@Bean`s declared with an interface return type plus `initMethod` should likewise be switched to concrete types;
- **The build environment requires GraalVM 25+** (verified matrix: 17 and 23 do not understand the new reachability-metadata schema — native-maven-plugin rejects them outright; 21 does not support `typeReached` conditional metadata, so spring-aop's AspectJ serialization entries get registered wrongly; 25.0.4 verified with the full matrix on both stacks);
- Known limitation: the `EntityUpdateCallback` path of `updateSaveFetch` relies on byte-buddy generating entity subclasses at runtime; under native it needs `native-entity-proxies` to pre-generate the proxy, and entities not listed there remain unavailable (the insert branch is unaffected).

**5. Companion verification project**

Added [sqltoy-aot-verify](https://github.com/sagframe/sqltoy-aot-verify) (one matrix shared by the spring and solon stacks, PostgreSQL pgvector + postgis): it covers CRUD × json/vector/geometry in three shapes, `functionConverts` dialect conversion, cache translate on ehcache and caffeine, the `updateSaveFetch` proxy path, and lambda single-table/join/setExpr/matchAll-guard/delete; the JVM matrix is 17/17 PASS on both stacks and, with `native-entity-proxies` configured, the native smoke run is 17 PASS + 0 KNOWN-LIMITATION.

## 11. What's New in 6.0.9

6.0.9 is mostly a batch of cross-database empirically verified fixes with no breaking changes — upgrading only requires the version bump.

**1. CTE materialization hint kept/stripped by target database**

`WITH xx AS [NOT] MATERIALIZED (..)` is only natively supported by the PostgreSQL family (including openGauss, Kingbase, Vastbase, GAUSSDB and HighGo); on other databases (mysql, sqlserver, oracle, db2, ...) the framework strips the hint at parse time — only the materialization optimization is lost, the query semantics are unchanged, so you no longer need one sqlId per dialect. The rendering gate of `.with(name, q, Boolean.TRUE/FALSE)` on the lambda side shares the same source (see [Lambda Queries and Updates](/en/query/lambda_query.md)).

**2. Function adaptation fixes verified on real databases**

- The bare `HH` token of `to_char`/`to_date`/`str_to_date` is unified to the **24-hour** convention across databases (lowercase `hh` is 12-hour, `HH24` is always 24) — on DB2 and H2 it previously rendered as 12 hours, silently corrupting values (verified on real databases);
- When `to_date` targets the pg family / HANA / ClickHouse and the format contains time tokens, it is rewritten to `to_timestamp`/`toDateTime` to avoid the time part being silently truncated (pg's `to_date` only returns a date, verified on a real database);
- `trim(from x)` (the form omitting the trim character) raises error 1064 on mysql 9.3 and ORA-30000 on oracle 23ai; it is now rewritten to the equivalent `trim(x)`/`ltrim`/`rtrim`;
- `substr` start position 0 is unified as "from the beginning"; `mid` targeting sqlite is converted to `substr` (sqlite has no native `mid`); mysql's `left/right(str,0)` and negative lengths align on "return an empty string";
- `instr` supports the four-argument form `instr(str,sub,pos,occurrence)`;
- `find_in_set` comparisons extend to any position convention: `=1/=2/>1/<3` are rewritten as integer-position expressions (the existing `>0/=0` boolean family is unchanged);
- `datediff` for oceanbase joins the oracle branch (OB oracle-mode tenants have no datediff; mysql mode uses `dialect=mysql` by convention).

**3. Pagination count cache isolated per dialect**

The pageOptimize total-count cache key is upgraded from sqlId to `sqlId@dialect`: when the same sql runs on different dialect databases via `redoDataSources`/multiple datasources, the count results are cached separately instead of cross-contaminating; `PageOptimizeUtils.remove(sqlId)` also clears all dialect caches of that sql. The accompanying fix prevents the cross-db adapter from rewriting the shared `SqlToyConfig` instance when a custom countSql is present, which polluted subsequent queries of the same sqlId.

**4. Lambda condition refinements**

- Added `likeExact/likeExactLeft/likeExactRight`: `%` inside the value is first escaped as a literal and then padded by direction — user input containing `%` matches as an ordinary character instead of being treated as a wildcard that widens matches (`like/likeLeft/likeRight` semantics unchanged);
- `setExpr` fails fast when a quoted literal `?` appears inside the expression (the update channel replaces `?` textually, so a quoted `?` would be mistaken for a parameter slot);
- Empty groupBy columns and empty having conditions are skipped during assembly (previously illegal `GROUP BY `/`HAVING ` fragments could be produced).

**5. Others**

- SqlScriptLoader initialization/destruction thread-safety hardening (flags made volatile, methods synchronized).

## 12. What's New in 6.0.10

6.0.10 is dominated by a **major expansion of the cross-database function adaptation system** and a **batch of fixes verified on real databases**, plus a new TDengine dialect. **This release contains 3 behavioural convention changes** (see point 7 below) — review them before upgrading; everything else is fixes and enhancements that require no code changes.

**1. Cross-database function adaptation, greatly expanded** (all verified against real databases via docker multi-database cross-checking, 300+ new tests; built-in function classes 28 → 33, see the complete source-name mapping table in [Dialect Adaptation & Functions](/en/dialect/sqltoy_function.md))

- Five new converter families: `substring_index` (including the pg spelling `split_part`, with full-fidelity negative-index and out-of-range semantics); the `unix_timestamp` / `from_unixtime` inverse family (all target databases aligned on the MySQL session-timezone convention, with Oracle applying the session named timezone's DST rules); `truncate` (numeric truncation, round-trips with oracle `trunc`, sqlserver `round(x,d,1)`); the parenthesised `current_date()` form; and the `week` / `weekday` / `dayofweek` family (anchored on the MySQL convention — independent of sqlserver `@@datefirst` and oracle NLS session parameters, consistent across databases);
- Reverse dialect crossing now accepts multiple source spellings, not just MySQL forms: `datepart` (the sqlserver habit), single-argument `to_timestamp` (the pg epoch habit), `split_part`, and numeric `trunc` are all recognised and converted.

**2. New TDengine 3.3.x dialect**

Positioned as "queries + object inserts": pagination / count / random fetch go through the generic path; the time-series-typical "auto-create child table + tags" write passes through sql xml named parameters (`insert into :tb using super_table tags(...) values(...)`); read operations ignore lock modes with a warning. See [TDengine Time-Series Support](/en/dialect/sqltoy_tdengine.md).

**3. sqlite dialect enhancements**

`FOR UPDATE`-style lock requests are uniformly downgraded to plain reads (under sqlite's single-writer model the lock predicate is always false — no more exceptions blocking ordinary test usage); date functions distinguish TEXT/INTEGER column shapes at runtime (fixes silently wrong week-family / `unix_timestamp` values on TEXT columns).

**4. DB2 constant queries without FROM get a dummy table**

`select 99`-style custom countSql is automatically appended with `SYSIBM.SYSDUMMY1` (only the top-level FROM counts, `from` inside literals is never misjudged, and an existing `with ur` is not duplicated).

**5. Pagination count and multi-tenancy fixes** (verified on real databases)

- The count rewriter recognises `minus` / `except` / `intersect` (previously it did not, silently corrupting pagination totals);
- The schema/catalog of the pagination count cache is now read from the current connection each time — a connection pool switching tenants via `setSchema`/`setCatalog` no longer pins the first session and cross-contaminates counts;
- The SQL preparation of parallel pagination count (parameter evaluation + tenant/permission interceptors) moves back to the calling thread — plain ThreadLocal tenant contexts are no longer lost (previously counts were wrong and polluted the cross-tenant cache);
- For entity pagination SQL without a where clause, the tenant condition is inserted before limit / offset rows / fetch first (previously it was appended after limit, causing syntax errors).

**6. DDL generator fixes**

DB2 primary-key columns are emitted with explicit `NOT NULL` (otherwise table creation fails with SQLCODE=-542); Doris / StarRocks TIMESTAMP mapping and key-model handling (Doris UNIQUE KEY / StarRocks PRIMARY KEY + hash distribution, key columns reordered into an ordered schema prefix); StarRocks PRIMARY-model key columns are forced `NOT NULL` (the real database rejects nullable primary-key columns).

**7. ⚠️ Behavioural convention changes (read before upgrading)**

1. **Single-argument `to_timestamp`**: on Oracle / DM / OB (Oracle mode), `to_timestamp(column/placeholder)` is passed through for native text parsing (same as 6.0.9), while numeric literals (including quoted numerics) keep the epoch conversion; **for epoch columns/placeholders switch to `from_unixtime`** (e.g. `from_unixtime(:epoch)`), otherwise Oracle raises ORA-00932 and DM -6118; DB2 keeps the epoch conversion (native single-argument parsing verified unusable on a real database); MySQL / PG family unchanged;
2. **Integer-text conversion narrowed**: `BeanUtil` integer-text conversion no longer round-trips through Double — out-of-range values (e.g. `"99999999999"` into int, previously silently saturated to 2147483647), NaN (previously silent 0) and `"10d"`-style suffixes (previously silently parsed) now throw NumberFormatException explicitly; snowflake IDs and other integers > 2^53 keep full precision. **Existing data containing out-of-range / NaN values turns "silently wrong values" into errors — clean it up before upgrading**;
3. **RSA field decryption failures now throw** (introduced in 6.0.6): historical plaintext / re-keyed data in the database hard-fails the query path (previously it silently returned `""`, indistinguishable from empty); complete re-encryption with the new key or clean the historical data before upgrading; encryption failures likewise throw and block writes (previously `""` was stored, permanently losing the original).

**8. Others**

Spring Boot fat-jar duplicate sql loading fixed (nested jar and outer root both matched, falsely blocking startup with `breakWhenSqlRepeat` on); loadAll cascade assembly O(n×m) → O(n+m); the Class-keyed two-level caches are now carried by `ClassValue` (entries reclaimed when application classes unload); `CollectionUtil.putBounded` eviction gained a CAS single-flight latch (concurrent bursts no longer nearly empty the cache); pagination / random fetch on set-operation statements (union / intersect / except / minus) now wrap in derived tables correctly (including the CH/Impala issue where `limit` only modified the trailing SELECT); all dependencies upgraded to the latest releases with database drivers consolidated into test scope (no longer transitive); deprecated methods systematically wound down (behaviour-equivalent, zero API removals, no framework-internal callers of deprecated methods remain).

The companion quickvo-maven-plugin is upgraded to **2.0.6**.

## 13. What's New in 6.0.11

6.0.11 focuses on **resource governance for multi-context / hot-reload scenarios**, **empirically verified LIKE-escaping and SQL-parsing fixes**, and **unified Elasticsearch rest5 client handling**, plus completed Solon plugin configuration. There are no breaking API changes, but **5 behavioural changes** (see point 5) should be reviewed before upgrading.

**1. Multi-context / hot-reload resource governance**

- Translation cache managers (ehcache/caffeine), the dynamic cache manager (FIFO) and ID generators are no longer JVM-shared — each `SqlToyContext` owns its instance: no more cross-context data bleed, no destroy side effects; the dynamic-cache watcher starts on demand;
- Class/class-name-keyed static caches are unified on `ClassValue` (BeanUtil/EnumUtil method matching, mapping plans, no-arg constructors, MapperUtils field aliases, `@Translate` annotation config) — entries are reclaimed when classes unload; `enumClassMap` resolves via TCCL;
- JVM-level static config claim-on-first-use (`functionConverts`/`keywordSign`) is deferred to initialize and rolled back on initialization failure;
- insert/merge static SQL cache keys now include context/connection dimensions (no more SQL bleed across contexts or multi-datasource setups such as MySQL + OceanBase).

**2. Unified Elasticsearch rest5 client**

Single/multi-address and eql custom-url behaviour is now identical; keep-alive connection reuse with a one-time retry for stale connections; base paths carried by pathPrefix with `/_sql` / `/_search` suffixes stripped; **timeouts and charset follow "endpoint default + statement override"** — fixing the silent split where "XML attributes only worked for single addresses and ElasticConfig.charset had no effect".

**3. LIKE escaping and SQL parsing**

- New `<like>` filter element: `mode` (both/left/right), `escape-mode` (raw/legacy), `escape-percent`, `append-str` (see [Dynamic SQL](/en/query/dynamic_sql.md)); unified LIKE escaping with the dialect-correct ESCAPE clause appended;
- LIKE parameter counting ignores `?` inside literals; backslash-parity detection distinguishes wildcard `%` from literal `%`; the lambda LIKE family doubles backslashes before appending `%` — filter chain / lambda / central parser now share one convention (verified by an H2 real-database matrix);
- Backslash dialect system for SQL parsing: CTE bracket pairing and function-argument splitting distinguish `\'` escaping by dialect; `hasOrderBy` no longer misjudges `order by nvl(a,0)` as having no outer ordering.

**4. Solon plugin and virtual-table macro**

- New `solon.sqltoy.jsonProvider`; all 8 `taskExecutor` pool parameters now take effect (a dedicated pool is built when unconfigured; an explicit `none` builds none); `DbManager` hardened on context switch;
- `@virtualTable()` supports a preceding `from` (`select 1 from @virtualTable()` renders exactly one `from` on the dummy-table family and removes the `from` on the no-`from` family).

**5. ⚠️ Behavioural changes (read before upgrading)**

1. **Short/Byte text conversion**: now aligned with Integer/Long (`toIntegerText` normalization then exact parsing) — out-of-range / NaN / illegal suffixes throw NumberFormatException instead of silently wrapping or throwing raw exceptions; clean existing out-of-range data first;
2. **`functionConverts` / `keywordSign` must be configured before initialize**: calling the setters at runtime no longer changes the JVM globals immediately (later contexts carrying different config get a warning and are ignored);
3. **Translation cache managers' `cacheManager` field changed from static to instance**: previously compiled third-party subclasses must be recompiled (interfaces and public methods unchanged; explicit `translateCacheManager` injection semantics unchanged);
4. **Solon default thread pool**: when targetPoolName is unconfigured a dedicated named pool is built (replacing the commonPool fallback, avoiding contention with parallel streams); an explicit `none` builds none;
5. **`@loop` / `@secure-loop` blank filtering**: null/blank elements of referenced collections (`:ids[i]`, `:items[i].prop`) now skip the whole iteration (same convention as the loop variable) — `#[..] or #[..]` patterns no longer leave dangling connectors.

**6. Others**

JWT token cache: proactive expiry cleanup + size cap (fixes the refresh-window overwrite issue); DATE/TIME/TIMESTAMP string-parameter parse failures now raise clear exceptions with value context; Boot fat-jar nested roots compared in both raw and URL-encoded forms (paths with spaces/CJK no longer double-load and block startup); derived-table wrapping for set-operation statements in pagination/random fetch, tenant-interceptor page-tail placement and more (full list in the source changelog v6.0.11).

The companion quickvo-maven-plugin is upgraded to **2.0.7**.

## 14. What's New in 6.0.12

6.0.12 continues the no-breaking-changes line — upgrading only requires bumping the version number.

**1. Single-entity programmatic updateFetch**

`LightDao`/`SqlToyDao`/`SqlToyLazyDao` add a single-entity overload `updateFetch(entity, callback)`: lock-query by the entity's unique properties → modify inside the callback → **update only, never insert**; a missing record returns `null` (the existing collection-form "insert when absent" semantics are unchanged). Suited to short lock-modify interactions such as stock deduction and balance payment — usage and caveats in [Object CRUD chapter 11](/en/crud/sqltoy_crud.md).

**2. Programmatic cache translation for lambda queries**

Lambda queries previously relied on `@Translate` annotations on entities; since 6.0.12 translations can be **declared per query** (`.translate(...)`), and the two styles coexist. **Programmatic translation is unaffected by channel switching**: the single-table channel auto-appends the translation columns, and the join/SQL channels translate result columns in place — see [Lambda chapter 6-2](/en/query/lambda_query.md).

**3. Array/collection fields and parameters**

- Entities support array/collection fields: the **element component type** is extracted at parse time (component class for typed arrays, generic actual argument for `List`/`Set`; `byte[]` is treated as binary and skipped), together with parse-time `nativeType` normalization of the special-type families (json/jsonb/bson/vector/geometry etc.) that promotes the JDBC type;
- Array/collection parameters render as **element lists** in SQL log fitting (dispatch at comparison positions is enabled).

**4. Geometry-family DDL types converted by target database**

During DDL generation a `nativeType` that matches the target database's geometry type is used directly (preserving precision forms like `geometry(Point,4326)`); external spellings are normalized on pg-kernel databases (only geometry/geography are recognized), aligned with `specialCastType`.

## 15. What's New in 6.0.13

6.0.13 has no API breakage, but it carries **3 output-visible behaviour changes** (item 6 below) — regression-test tree sorting, chain-relative/reverse calculators and cascade mapping after upgrading.

**1. Tree and collection calculations: O(n²) → O(n)**

`CollectionUtil.sortTreeList` extracts roots and attaches children by grouping on pid and walking once in pre-order; `TreeDataSort` locates parents during roll-up by "probe the preceding 16 rows first, build an id index only on a miss"; pivot builds a "category text → index list" map for the single-category-column case. Pre-order, sibling order and "attach once per id" are all unchanged; the index is enabled only for ordinary immutable JDK types where "same text means equal", every hit is still re-checked, and non-ordinary types fall back to a full scan.

**2. Tolerant id/pid value types in tree data**

Root detection and parent/child attachment now use lenient comparison (equals for identical types, text comparison across types), fixing the silent failure where **a bigint id against an int pid made every row a root, so neither the tree structure nor the roll-up actually happened**. "No root found" and "node id is null" now raise a descriptive `IllegalArgumentException` instead of an opaque index/null error; rows that cannot be attached (cycles or a missing parent) are still dropped as before, but now logged.

**3. Composite keys no longer collide through concatenation**

Multi-column link keys, pivot category dedup keys, one-to-many grouping keys and `in`-parameter dedup keys all move from "concatenated column text" to "a list of per-column text". This fixes collisions when values contain underscores or commas (e.g. `(1,23)` and `(12,3)` treated as the same category, losing data columns; one-to-many cascade master grouping going wrong). null is still handled as the string `"null"`; text-comparison semantics are unchanged.

**4. Sorting no longer throws on mixed types**

`ResultUtils.sortList` and `CollectionUtil.compareValue` now determine the type **per compared pair**: typed comparison only when both sides share the type, otherwise falling back to text comparison (length first). The old code fixed the type from the first non-null value and then cast unconditionally, throwing `ClassCastException` on a column mixing strings and numbers; results for homogeneous columns are byte-identical.

**5. MapperUtils mapping fixes and cache consolidation**

- Three fixes for dropped values / exceptions: walking the parent chain of an interface target threw NPE because `getSuperclass()` is null; values already assignable to the field type (subclass/implementation) were silently dropped (`Map←HashMap`, `Number←Integer`, `Object←String`, raw `List←ArrayList`); when recursive mapping yields nothing (`Locale`, collections and other classes without paired getters/setters) an assignable value is now assigned directly;
- **Copy-semantics guarantee**: when the value type equals the field type, recursive mapping still produces an **independent copy** (the result never shares nested objects with the source); direct assignment happens only for strict subclasses or field types without a no-arg constructor (immutable objects, non-static inner classes);
- Caching and regex (no change to resulting values): enum conversion memoizes hits by raw key text, getter cache keys simplified, setter metadata and raw parameter types cached, `@fast` and `splitRegex` patterns precompiled.

**6. Behaviour changes (regression required)**

| Change | Before | Now |
| --- | --- | --- |
| Negative `end-row` / `end-column` | Off by one, pointing at the second-to-last row/column | Python-style from the end: `-1` is the last row/column, consistent with `${dataWidth}-x` |
| `reverse` swap count | Even-length ranges missed the middle pair; **2 rows were not reversed at all** | Half the range length — reverses correctly |
| `rows-chain-relative` first/last row | With the default `group-size=1` the row stayed at its default/null | The last row (ascending) and first row (descending) now take part (`groupSize=2` results unchanged) |

Three boundary behaviours were also tightened: with `groupSize>=3` an incomplete first/last group is skipped (previously it read outside the range and threw); a `relative-index` outside `[0, groupSize)` is skipped with a one-off warn log (previously silent, showing up as missing values); and the **infinite loop** caused by `group-size=0` when no data lies between the start and end rows is fixed (clamped to 1).

## 16. What's New in 6.0.14

A single capability top-up — **no core changes, no dependency changes**.

**Solon plugin: `@Db` can inject `SqlToyDao`**

`DbManager` adds `getSqlToyDao`, cached per DataSource (cleared together with the other caches when the context is switched), and `SqlToyDbInjector` handles the `SqlToyDao` type. Previously `@Db` supported only `SqlToyLazyDao` / `LightDao` / `SqlToyCRUDService`.

```java
@Db
private SqlToyDao sqlToyDao;
```

The JDK 8 counterpart is **5.6.100.jre8**, which mirrors this release and additionally fills the long-missing `SqlToyDao` bean in the spring-boot-starter (Boot 2 users can now `@Autowired SqlToyDao` directly).

## 17. What's New in 6.0.15

Two new configurations (**off/empty by default — zero behaviour change**) plus routine dependency upgrades; no API changes and no behavioural changes, so existing projects need no upgrade actions.

**1. `ignore-entity-schema`: ignore entity-configured schema for cross-database deployments**

Entities often hard-wire the source database schema via `@Entity(schema="xxx")` or `tableName="schema.table"`, and that schema ends up inside every SQL the framework generates — after a database switch the names no longer match and you get "table not found". When enabled, the schema is stripped at entity parse time; object operations, cascades, sharding, lambda joins, autoDDL existence checks and foreign-key ordering all rely on the **connection default schema**; multi-tenant setups that switch schemas per connection work the same way. It only affects entity annotations — hand-written SQL must be adjusted on your own. Full story: [Database Migration Guide](/en/introduction/db_migration.md).

```yaml
spring:
   sqltoy:
      ignore-entity-schema: true   # solon: solon.sqltoy.ignoreEntitySchema
```

**2. `distribute-id-key-namespace`: namespace for distributed-ID counter keys**

Isolates the counters of same-named tables when several apps/databases share one Redis. Final key shape `SQLTOY_GL_ID:<namespace>:<tableName>[:<signature>]` (the `SQLTOY_GL_ID:` label is fixed and kept); an empty namespace keeps the legacy key. Full story: [Distributed ID namespace](/en/primarykey/distribute_id_namespace.md).

```yaml
spring:
   sqltoy:
      distribute-id-key-namespace: db1   # solon: solon.sqltoy.distributeIdKeyNamespace
```

**3. Routine dependency upgrades**

- `solon` 4.1.1 → 4.2.0 (solon-plugin; redisx stays 1.8.6);
- `clickhouse-jdbc` 0.11.2 → 0.11.3 (test-scope smoke driver);
- `vastbase-jdbc` stays 2.16.1v: since 2.17.1p the upstream driver shades the whole `org.postgresql.*` class set, shadowing the real postgresql driver; upgrade once upstream restores its own package names;
- all other dependencies verified against Maven Central as already at the latest stable releases.

## 18. What's New in 6.0.16

This release has **one breaking API change, one default-value change and one new platform requirement**; everything else is fixes. No SQL semantics changed.

**1. Official Quarkus extension (new modules, requires Java 21)**

Two artifacts are added: `sagacity-sqltoy-quarkus` (runtime) and `sagacity-sqltoy-quarkus-deployment` (deployment). The extension follows an **independent version line** (first release `1.0.0`, not the core version) and targets Quarkus 4.0.1 / **Java 21**; Quarkus 3.x LTS (Java 17) is not supported. Spring and Solon projects need no action — there is simply one more optional platform. See [Quarkus Integration](/en/config/quarkus.md).

**2. Breaking change: `SqlUtil.SQL_INJECTION_KEY_WORDS` is now private**

The public `static String[]` could be re-pointed or mutated at runtime, bypassing the `SqlToyContext` "first initialisation wins" guard and weakening the SQL-injection keyword validation. It is now a private volatile field with `getSqlInjectionKeyWords()` / `setSqlInjectionKeyWords()` (defensive copies on both read and write) plus a test-only `restoreDefaultSqlInjectionKeyWords()`.

Upgrade action: if your code assigned the field or modified its elements, call the setter or use the `sqlInjectionRegexes` configuration instead:

```java
SqlUtil.setSqlInjectionKeyWords(new String[] { "keyword1", "keyword2" });
```

```properties
# Spring / Solon / Quarkus respectively: sqlInjectionRegexes, sqlInjectionRegexes, sql-injection-regexes
spring.sqltoy.sqlInjectionRegexes[0]=^(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE)\b
```

Note: a regex that itself contains commas must use the indexed `[0]` form; the comma-separated form splits it into several regexes.

**3. New `sqlHighlight`: ANSI syntax highlighting of the debug execution report (off by default)**

```properties
# Spring: spring.sqltoy.sqlHighlight / Solon: solon.sqltoy.sqlHighlight / Quarkus: quarkus.sqltoy.sql-highlight
#spring.sqltoy.sqlHighlight=true
```

When enabled, the "internal sql / sql with parameters inlined" sections of the execution report are coloured by dialect family (mysql/oracle/pg/sqlserver/clickhouse/generic) — keywords, strings, numbers and comments. The `NO_COLOR` environment variable turns it off. Boundaries:

- default `false`; when off, the output is byte-for-byte unchanged;
- it only affects **terminal display**: files and CI logs will contain ANSI escape codes, so enable it only in debug + console environments;
- highlighting applies to the displayed text only; structured models such as slow SQL (`OverTimeSql`) always keep the ANSI-free original;
- it stacks with `sqlFormater` (format first, then highlight);
- JVM-wide static setting: the first `SqlToyContext` to initialise wins. For the colouring rules, the separate keys per framework and the caveats, see [Configuration - Syntax highlighting for debug SQL](/en/config/sqltoy_config.md).

**4. Default change: task pool `await-termination-seconds` from -1 to 30**

On shutdown the framework now waits up to 30 seconds for parallel-query / batch tasks to finish. What happens on timeout differs by framework:

| Framework | Behaviour after timeout |
| --- | --- |
| Spring | Handled by `ThreadPoolTaskExecutor`: only logs a warning, does not interrupt running tasks |
| Solon / Quarkus | Forcibly `shutdownNow()`, interrupting running tasks |

To keep the old behaviour (no wait on shutdown) set `-1` or `0`:

```properties
#spring.sqltoy.taskExecutor.awaitTerminationSeconds=-1
```

**5. Fixes (no code changes required)**

- **Class loading under child class loaders**: nine `Class.forName` call sites now go through the TCCL-first `BeanUtil.loadClass` (custom ID generators, distributed-ID generators, JSON providers, `functionConverts` custom function classes, translate `service="class name"`, Mongo query implementations, JSON column POJO types, etc.). Quarkus / DevTools style environments where application classes live in a child class loader could previously fail to load them, sometimes silently.
- **AOT / native**: Spring and Solon entity registration now walks the superclass chain and `@OneToOne`/`@OneToMany` cascade types recursively, and writes the build-time entity list into a resource merged at runtime (previously inherited fields were lost under native and autoDDL created no tables); a single `.sql.xml` in `sqlResources` is registered as an exact resource; keys are registered as resources only in `classpath:` form.
- **Function adaptation**: the legacy package-path normalisation in `FunctionUtils` now only applies to built-in function classes, so an application's own function class is no longer rewritten to a non-existent class and the whole `functionConverts` list silently dropped.
- **Formatter**: without druid on the classpath `sqlFormater` no longer throws `NoClassDefFoundError` (reflective call; missing or failing formatting falls back to the raw SQL).
- **Dynamic SQL**: cleanup of dangling `and`/`or` after `#[...]` removal now uses explicit Unicode character classes, so JDK 17 and JDK 21 produce identical results (`\b` is ASCII-only from JDK 21).
- **DDL**: column names, primary keys, indexes, foreign keys and partition keys are quoted consistently for reserved words; Oracle multi-statement table creation now probes support and falls back to executing statements one by one.
- **Quarkus**: single-file `translate-config` inside jars being missed at build time, `@Startup` initialisation ordering, Lettuce clients shared per URI with reference counting, build-time collection parsing aligned with runtime, etc. — details in `changelog.md` item 7 in the core project.

## 19. What's New in 6.0.17

This release focuses on **correctness hardening**: several places that used to "silently fall back" now **fail fast by default** (throwing exceptions), so errors are no longer swallowed into SQL that contradicts the author's intent or widens the query range. **These behavior changes take effect from 6.0.17** (the published 6.0.16 artifact did not actually contain them); verify by **actually executing the affected SQL** when upgrading — a successful startup is not enough. It also includes a cache-arg exact-match performance optimization and Quarkus extension 1.0.1.

**1. `@if` macro evaluation failures now throw (no fallback switch)**

Mixing `&&`/`||`, invalid date arithmetic, or parameter type mismatches now throw `IllegalArgumentException` instead of silently returning `true/false`. Errors are raised at **SQL execution time** (not evaluated at startup). Empty array/collection parameters still return false, but no longer let an invalid mixed-operator expression bypass validation.

Upgrade action: search all `@if`/`@elseif` expressions that mix `&&` and `||` and rewrite them (the only switch-less, always-breaking change). Note: code literals such as `HR-01` and `1-A` (including numeric-leading and quoted forms) are no longer misread as arithmetic and aborting the query; compound parenthesized arithmetic like `(1+2)-3` still evaluates.

**2. `cache-arg` failures fail fast by default**

On cache miss or matching errors, instead of "swallow the exception and keep the original parameter (possibly widening the query range)", the default is now `fail-policy=fail-fast` (throw); optionally `fail-policy="tighten"` sets the match result to a single-null sentinel (`in` renders `in (null)`, always 0 rows) to tighten the condition.

```xml
<cache-arg cache-name="staffIdName" param="staffName" alias-name="staffIds" fail-policy="tighten"/>
```

- **Permission conditions must be in their own segment**: if another parameter in the same `#[...]` segment is null, the whole segment is still dropped (known limitation); data-permission cache-arg conditions should occupy a separate `#[...]` segment;
- `tighten` applies to cache miss/empty, matching errors, and translate-cache fetch failures; an unrecognized policy value falls back to fail-fast with a warning;
- The normal "no key matched" path still uses `unmatched-return-self` / `cache-not-matched-value`.

**3. Translate-cache fetch failures fail fast by default**

`getCacheData` / `getServiceData` now default to `translateFetchFailPolicy=fail-fast` (throw with full cause) instead of "swallow and return empty"; optionally `warn` logs the stack and returns null. Translate caches are lazy-loaded, so **startup is unaffected**; the risk is a first-fetch failure at runtime. REST translate-cache 4xx/5xx responses (including empty bodies) are no longer treated as "success with no data".

```properties
# For availability-first scenarios set warn explicitly (Spring/Solon camelCase; Quarkus: quarkus.sqltoy.translate-fetch-fail-policy)
#spring.sqltoy.translateFetchFailPolicy=warn
```

**4. Hot-path calculation / column-slicing failures now throw**

`ExpressionUtil.calculate`, `CollectionUtil.hashList` / `sliceColumn` now throw `IllegalArgumentException` on failure instead of returning the original expression / empty Map / null. `hashList` with `keyToStr=true` throws on a null key (previously silently dropped rows); existing tree/association data with null primary keys goes from "silently incomplete" to an explicit error.

**5. JVM-level static config "first-claim" hardening**

Items not explicitly configured no longer claim first-ownership; when the owner is `destroy()`ed or initialization fails, ownership is released and framework defaults restored. Only affects multi-context deployments in one JVM (test suites, parent/child containers, multi-tenancy); single-context apps see no change. Snowflake worker initialization failure now throws and rolls back constants + clears the cached idWorker, avoiding half-initialized collisions.

**6. cache-arg exact-match inverted index (performance)**

With `priorMatchEqual=true`, exact matching no longer full-scans the translate/dictionary cache; it lazily builds a lowercase inverted index per column and looks up candidate rows by hash (the like path is unchanged), dropping CPU by orders of magnitude for large dictionaries. The index is invalidated in step with cache write paths, and live rows are re-verified before a hit to guard against stale false positives; semantics are bit-for-bit identical to the old full scan. **Large-dictionary XML must set `prior-match-equal="true"` to use hash exact matching.**

**7. Quarkus extension 1.0.1**

Build-time info bean production migrated to the officially recommended `ServiceRegistrar` (removing deprecated `@Recorder`/`RuntimeValue` usage); Redis shared client per-URI segment locking, atomic drain of the resource registry with shutdown lifecycle hardening, and cache-arg index invalidation after dynamic write-back. Coordinate: `sagacity-sqltoy-quarkus:1.0.1` (depends on core 6.0.17 internally).

**8. Fixes (no code changes required)**

- cache-arg tighten bypass gap (translate-layer fail-fast no longer bypasses the outer tighten); cache-arg empty match changed from an empty array (which widened to the full table under `#[...]`) to a single-null sentinel (always 0 rows);
- `clearSymMarkContent` single-pass scan cross-boundary marker omission fixed; JDBC resource release unified to `closeQuietly`/`rollbackQuietly` (connection-level failures warn, ResultSet/Statement debug);
- Parallel query failures retain the cause; `IdleConnectionMonitor` restores the interrupt flag; `getBean` failures log the full cause; `@bean` primary-key generator missing/wrong type fails loudly at startup; DB2 GSE probe failure favors the built-in form; Kingbase URL prefix fallback dialect detection.

## 20. What's New in 6.0.18

No public API change and no breaking behavior change: one performance change on the SQL-processing path, plus two correctness fixes (the comment-stripping regression from 6.0.8 and `@include` re-expansion under dialect variants).

**1. `processSql` structural cache (performance, on by default)**

Statements are parsed once at startup, but `processSql` still runs on every call: loop expansion, named-parameter extraction, `#[...]` null-condition pruning, `@blank(?)` replacement. Those structure results depend only on *whether a parameter is present*, not on its value. `ProcessSqlStructureCache` keys on "expanded SQL text + presence signature + dialect + backslash convention" and stores "trimmed SQL + surviving parameter names"; on a hit, live values are re-bound through `matchNamedParam` and the value-sensitive phases (`like` / `@value` / `@joinFields` / `@split` / `in` / null replacement) still run per request, followed by question-mark restoration — inlined `@loop` values and like wildcards are never frozen.

Excluded: `@if/@elseif/@else`, `@loop` (including `@secure-loop` / `@loop-full`), `#[… is :param]`; static SQL with neither `#[` nor `@blank(:name)` is not cached. The cache is bounded at 2,048 entries, cleared by `destroy()`, and preserves the `Object[0]` shape when every parameter is pruned. To turn it off: `ProcessSqlStructureCache.setEnabled(false)` (JVM-level API, no configuration key). `@include` expands before `processSql`, so the expanded text is part of the key by construction.

> Two refinements since 6.0.20: SQL containing indexed named parameters such as `:ids[0]` is excluded from the cache entirely (same presence signature, different structure); `destroy()` no longer clears the JVM-shared cache (entries are context-independent, so contexts no longer affect each other). See section 21.

**2. Comment-stripping fix (a 6.0.8 regression)**

The char-by-char `clearMark` from 6.0.8 closed a `#[...]` segment at the first `]`. With `@loop(:ids, " find_in_set(':ids[i]', ...) ")` inside, `[:ids[i]]` ended the segment early; the closing quote of `':ids[i]'` was then read as a string start, so `--` / `/* */` comments after the segment and in the trailing `ORDER BY` survived. A trailing line comment also swallowed the `limit` / `top` appended by pagination. Fixed by pairing `[`/`]` for `#[...]` segments (non-`#[` brackets keep SQL Server identifier semantics), stripping comments recursively inside the segment (depth capped at 64), degrading unclosed markers to ordinary characters so later comments are still removed, adding newline guards for trailing line comments (`sqlTailSeparator` / `markOriginalSql`), and clearing a custom `count-sql` once per dialect before attaching it.

**Visible change**: generated SQL text differs (previously leaked comments are gone); no API change. Update tests that assert SQL strings.

**3. `@include` re-expands per query dialect**

Previously the first expansion was written back under the parent `sqlId`, freezing the first query dialect's fragment; later queries in other dialects silently reused it (e.g. `nvl` vs `coalesce`). `Include` now tracks dialect sensitivity: when the expansion hits a variant, or any known variant exists for that id, the loader does not write back and re-expands lazily per dialect (base SQL still parsed with the original dialect, `count-sql` converted lazily); `@include(:param)` is always dynamic; `codeSqlCache` skips dialect-sensitive entries.

**4. Quarkus extension 1.0.2**

Independent version line, depends on core 6.0.18, baseline Quarkus 4.0.1 / Java 21+; Quarkus 3.x LTS is not adapted.

## 21. What's New in 6.0.19 / 6.0.20 (combined)

> 6.0.19 (Quarkus extension 1.0.3) was published on 2026-12-14; 6.0.20 (extension 1.0.4) followed. The two releases are documented together — **upgrade directly to 6.0.20**. Full item-by-item detail: [combined release note](https://github.com/sagframe/sagacity-sqltoy/blob/6.0/announce-6.0.19-6.0.20.en.md).

**1. New capabilities & performance**

- **Date-function parameter typing**: adapter-boundary `cast(? as timestamp)` plus a PG-family value-sensitive pass typing by the runtime argument type, covering `year/month/day/hour/minute/second/week/weekday/dayofweek`, `last_day/add_months/date_add/date_sub/dateadd`, `trunc/date_trunc`, `extract/date_part`, etc.; dialects: PG/PG14, Kingbase (PG-like mode), openGauss, GaussDB/MogDB/Vastbase/StarDB/Oscar/HighGo, DB2, DM, MySQL, SQL Server, H2; binds LocalDate/LocalDateTime/Timestamp/ISO strings/OffsetDateTime and types literals; time-component parameterization fixed (`hour(:d)`, `extract(hour from :d)`, `date_trunc('hour',:d)`, ...); PG interval arguments are not mis-cast; re-parsing idempotent. Verified on a 4-database × 134-case real-DB matrix (PG 18 / openGauss / HighGo / Vastbase);
- **Custom count SQL goes through dialect function adaptation**: XML `<count-sql>` / `QueryExecutor.countSql()` get the same comment stripping + function conversion as the main query; counts keep their expanded source for cross-dialect re-parsing (realDialectFirst / CrossDbAdapter); `@include` counts fixed likewise; positional counts are numbered from source before adaptation so parameter order matches the main query (fixes silent wrong totals with argument-swapping functions such as two-argument `datediff`); pagination count cache keys use type + length-prefix encoding; call-level counts join the optimize key and are clone-isolated;
- **Dialect cache isolation & source retention**: code-SQL cache keys carry dialect/sqlType/whitespace policy/full text; `sourceSql`/`sourceCountSql` retained; cross-dialect reuse no longer mismatches;
- **Function scanner guards**: qualified `schema.func(` names and `insert into concat(` / CTE definition names are no longer mis-rewritten;
- **DM `unix_timestamp` / SQL Server `from_unixtime` epoch rework**: DM8 has no native function — adapter implementation (column-inline GROUP BY support, NULL-safe nvl+case, 2040/negative/timezone adaptation); SQL Server year-2040 overflow fixed (subquery-free inline day-splitting; `sqltoy_args` single evaluation for literal `?`);
- **FindInSet list-parameter rework**: projection returns the position, condition returns a boolean; Oracle/DB2/Kingbase list `?` adaptation;
- **union-all-count precise branch classification**: branches with GROUP BY/HAVING/aggregates/DISTINCT/LIMIT are no longer truncated-and-summed (silent wrong totals); they fall back to whole-branch wrapping;
- **Oracle native identity (12c+)**: `strategy="identity"` with the PK field's `defaultValue` left empty → insert omits the PK column, the database generates it and the key is retrieved via column hints (fixes ORA-01400); a `defaultValue` holding a sequence expression keeps the legacy sequence simulation; Oracle11/DM/OceanBase unchanged;
- **SpringRedisIdGenerator hot path**: a dedicated counter template is built once at initialize (compatible with existing `SQLTOY_GL_ID:` keys); `generateId` increments directly — no more per-call `new RedisAtomicLong` and extra `setIfAbsent` round trip;
- **processSql structural cache refinements** (introduced in 6.0.18): `:ids[0]` indexed-parameter SQL excluded; `destroy()` no longer clears the shared cache;
- **Tenant interceptor top-level awareness**: maskTopLevel fixes select-list subqueries stripping the main table's tenant filter (security-grade); top-level OR parenthesization; Oracle11 pagination injects at the original query level;
- **Other**: `@fast` tail positional parameters merged into paramsName; sqlTailSeparator newline guards extended (mysql `\'` / PG dollar / Oracle q-quote); cascade-delete child EXISTS authorization; cache-checker failures no longer advance the cursor; FIFOMap putAll/containsKey synchronization; DB2 GSE version-aware fallback; inverted-index build snapshot; multi-level translation NULL short-circuit; `clear(cacheName,null)` clears all grouped types; `removeCache` clears dynamic caches.

**2. Behavior changes (upgrade attention)**

1. **SQL Server floor raised to 2016+**: `datediff`/`timestampdiff` second/millisecond differences and `unix_timestamp` use `DATEDIFF_BIG`; results change Integer → **Long** (check casts); 2012/2014 must upgrade the database first;
2. **XML `<count-sql>` + `QueryExecutor.countSql()` coexistence throws `DataAccessException`** (previously overrode); pick one, or use `page.setSkipQueryCount`;
3. **Named main query + positional count is unsupported** (Parameter #1 not set is by design); keep count and main-query parameter styles consistent and in the same order;
4. **Tenant SQL with UNION/INTERSECT/EXCEPT/MINUS is fail-closed** (previously only the first branch was filtered — cross-tenant leak risk); write tenant conditions explicitly or split the query;
5. **Invalid cache-arg aliases fail loudly**: aliases are validated against **the SQL's own declared parameters** (aliases merged into the full parameter set at parse time no longer make the check trivially true); invalid alias + tighten + null-containing parameters no longer silently widen the query;
6. **Date-function pre-processing contract**: Oracle/DM String date parameters, DB2 three-argument negative-start substr, ClickHouse bare-string date arguments and PG compound expressions with parameters are not auto-adapted — pass Date/Timestamp or use explicit to_date/cast in SQL;
7. **Kingbase/OceanBase dialect routing**: Kingbase is treated as PostgreSQL (`dialect=kingbase`); MySQL/Oracle compatibility modes must configure `dialect=mysql/oracle`; OceanBase likewise; target-database compatibility gaps are not worked around in the framework;
8. **Conservative function pass-through**: DateDiff positional parameters pass through when binding order cannot be preserved (named forms keep converting); SQL Server decode-with-positional-in-aggregate passes through as IGNORE and multi-field IN is disabled (OR fallback); Instr four-argument occurrence passes through on MySQL-family and is carried via derived columns on Oracle-family;
9. **Cache API contract**: `getCacheData` returns a live map **for reading only** (never modify in place; the framework adds no traversal protection); `putCacheData` replaces wholesale for static caches and **merges via putAll for dynamic caches** (semantics unchanged);
10. **Oracle identity explicit ids are no longer assigned manually** (aligned with PostgreSQL identity semantics);
11. **JDK 23+ builds** need annotation processing enabled (the core pom sets `<proc>full</proc>`; from source use `-Dmaven.compiler.proc=full`).

**3. Dependency upgrades**

mongo driver **5.17.0** (all modules; starter/quarkus add driver-core/bson/bson-record-codec alignment against BOM-managed mixed versions), elasticsearch-rest5-client **9.6.0**, httpclient5 **5.6.6**, jackson2 **2.23.1** / jackson3 **3.3.1**, sqlite-jdbc 3.55.0.0 (test); Quarkus extension baseline **4.0.2** (Java 21+ unchanged); spring-boot 4.2.0 / solon 4.2.0 unchanged; vastbase-jdbc stays 2.16.1v (upstream shades the postgresql class set).

**4. Quarkus extension 1.0.3 / 1.0.4**

1.0.3: `SqlToyLifecycleObserver` StartupEvent fallback open + producer/observer open-once per lifecycle (fixes resources closed after application-defined SqlToyContext beans and dev-mode restarts). 1.0.4: baseline 4.0.2, mongo four-artifact alignment, depends on core 6.0.20. Erratum: the ServiceRegistrar migration actually shipped in **1.0.2** (the "1.0.1" claim in the 6.0.16/6.0.17 note was wrong); the `@DefaultBean` → `@Reserve` migration waits until the baseline artifacts provide it.

**5. Main fixes (no code change required)**

Instr positional-parameter order preservation (`charindex/position/locate(?,?)` silent mis-binding fixed, verified on 17 real databases); DateAdd DM decimal division for time units (`2/24=0` fixed); OpenGauss A-compat datediff natural-day difference; ClickHouse DateDiff full-unit semantics + bare current_date→today(); concat_ws named NULL-separator guard (Oracle/DB2/DM/HANA) and DB2 three-argument null check (-418); function idempotency (CurrentDate TRUNC nesting, SubStr DB2 guard re-wrapping, Extract CAST dedup); translate null guards (multi-level NULL short-circuit, dynamic batch null, warn with null values); inverted-index orderOf==null live-scan fallback; pagination count cache-key encoding; REST detection parse-failure propagation; Locale.ROOT / FileUtil URI fallback decoding / Blob stream release.

## 22. What's New in 6.0.21 (2026-12-19)

1. **updateByQuery direct-set JDBC type misalignment fixed (data correctness)**: paramsTypes are passed per the target field type again (previously disabled for IN-array expansion, so CLOB-like types fell back to OTHER guessed from the runtime value — Oracle 11g CLOB threw ORA-01461); the type array covers only the surviving SET-clause parameter prefix, and types are dropped along with parameters removed by inlined nulls / blank-to-null; the DialectFactory length guard now falls back to auto-inference only when the type array is longer than the final parameter values.
2. **ConcatWs positional-placeholder guard**: NULL-skipping concat templates duplicate positional `?` placeholders causing JDBC binding misalignment; conversions are guarded by placeholder count and keep the original SQL when the count changes (named parameters unaffected).
3. **Duplicate-CAST collapse in date converters**: new `isTopLevelCastTo` check — already-typed `CAST` arguments are not wrapped in the same-type CAST again (H2 DateDiff, Oracle/DB2/DM unix_timestamp).
4. **New Apache IoTDB 2.0 table-model dialect** (the JDK 8 line carries the dialect classes but not the iotdb-jdbc driver; the dialect is unreachable without it).
5. **Behavior changes**: ClickHouse rejects saving with an empty primary key (`rejectEmptyPKOnSave()`; it used to write NULL/0-PK rows silently); TDengine single save auto-fills an empty primary timestamp with the current time; core log/exception messages are now English (~60 messages — adjust log scraping if it matched Chinese keywords).
6. **Dependency upgrades**: httpclient5 5.7, HANA ngdbc 2.31.8, mongo 5.17.0, sqlite 3.55.0.0, jackson 2.23.1/3.3.1; starter on spring-boot 4.2.1; Quarkus extension **1.0.5** (baseline 4.0.2.1).

## 23. What's New in 6.0.22 (2026-12-24)

1. **`extract/date_part` supports `EPOCH`**: rewritten per dialect as an epoch-seconds difference, covering PostgreSQL/openGauss/Kingbase, Oracle/DM, MySQL, SQL Server, H2, SQLite, DB2, ClickHouse, HANA and others; compact `from(` and multi-line arguments are supported, and DB2 uses BIGINT to avoid 2038 overflow.
2. **Kingbase MySQL-mode function compatibility**: improved `date_add/date_sub/add_months`, `datediff`, `trunc/date_trunc`, `to_date`, `year` and `substr`; literal intervals are quoted correctly, week units fold to seven days and dynamic intervals use `TIMESTAMPADD`; negative-start `substr` now keeps multibyte, NULL and positional-placeholder semantics correct.
3. **Oracle/DM text and binary LOB writes fixed**: quickvo mappings such as `VARCHAR/OTHER + nativeType=LONGTEXT/TEXT/CLOB/NCLOB/LONGBLOB` bind as `CLOB/NCLOB/BLOB` according to field metadata in `save/saveAll/update/updateAll/saveOrUpdate`, avoiding Oracle 11g long-text ORA-01461, binary ORA-22835, NCLOB `nvl` ORA-12704 and truncation; Oracle IDENTITY/SEQUENCE binding alignment and DB2/H2/openGauss/PostgreSQL merge using-select type alignment are also fixed.
4. **DDL LOB type translation**: text/binary `nativeType` mappings now emit valid `CLOB/TEXT/NCLOB/BLOB/BYTEA` types for the target database; MySQL keeps LOB length precision and drops illegal parenthesized length modifiers.
5. **openGauss-family boolean updates**: elastic updates for `OPENGAUSS/GAUSSDB/MOGDB/STARDB` use `cast(? as boolean)` to avoid `COALESCE` type mismatches; plain INSERT needs no cast, as verified on a real database.
6. **SQL Server `substr` fixed**: the two-argument negative-start form uses the constant length `substring(s,n,2147483647)` to avoid duplicated positional-placeholder binding; related H2/HANA derived-table column references are fixed too.
7. **Translate-cache service-check callbacks**: the first parameter of a service check method may now be `LocalDate`/`LocalDateTime`; existing `Date`/`Timestamp` behavior is unchanged.
8. **Verification**: real-database regression coverage was added for Oracle 11g/23ai, DM, Kingbase Oracle/MySQL modes, MySQL, PostgreSQL 18.6 and openGauss, together with a 60-template × 26-dialect function adaptation matrix.

**Upgrade notes**: no breaking API changes requiring business-code edits were found; Oracle/DM LOB binding and DDL output now follow the actual field type, so projects using quickvo LOB mappings or automatic DDL should regression-test entity writes and DDL scripts. Quarkus extension **1.0.6** depends on core 6.0.22 and targets Quarkus 4.0.2.1 / Java 21+.

## 24. What's New in 6.0.23 (2026-12-25)

1. **New `date-diff` parameter filter**: computes the difference of two date parameters in Java and binds it as a single parameter, so the SQL references only the target parameter instead of relying on dialect `datediff` conversion — avoiding the two-positional-placeholder binding/overload ambiguity of `datediff(?,?)` on Kingbase and similar databases. XML: `<date-diff param="days" params="beginDate,endDate" increment-unit="days"/>`; fluent: `QueryExecutor.dateDiff(target, first, second[, unit])` / `ParamsFilter.dateDiff(target[, unit])`. Supports `days/hours/minutes/seconds/milliseconds/months/years` (default `days`; months/years use calendar-component differences, matching SQL `datediff`). The value is `params[1] - params[0]` (signed); if either source is null/blank or unparseable the target is set to null. Exactly two source params are required, the target must be a declared SQL parameter and must not share a name with a source; invalid units and other configuration errors fail loudly at parse time; registered in the XSD.
2. **`to-date` quarter keywords**: `format` gains `first_of_quarter`/`last_of_quarter` (aliases `first_quarter_day`, `first_day_of_quarter`, `last_quarter_day`, `last_day_of_quarter`), computing quarter boundaries in the framework timezone; the XSD enumerations `FIRST_OF_QUARTER`/`LAST_OF_QUARTER` are registered.
3. **Date/timezone handling unified on `sqltoy.default_zone` (cross-timezone deployment behaviour fix — upgrade attention)**: DateUtil conversions/`now()`/`getSdf`, the parameter-filter week branch, IdUtil business dates, dialect defaults, and BeanUtil/SqlUtil/SqlUtilsExt/XMLUtil all follow the framework timezone (falling back to the JVM default when unset — **zero behaviour change when unset**); fixes week start/end being off by a day and current-time defaults shifting when `default_zone` ≠ JVM zone.
4. **JDBC wall-clock semantics aligned**: `java.sql.Date/Time/Timestamp` are treated as wall-clock containers rendered by the JDBC driver in the JVM default zone; conversions with `java.util.Date`/`java.time` take wall-clock fields first and then encode, removing double-conversion offsets across timezones; `TIMESTAMP_WITH_TIMEZONE` columns keep instant semantics; translate-cache SQL time-argument detection uses the same convention, and service-check first-parameter type resolution matches the first-pick rule of `BeanUtil.invokeMethod`.
5. **Pre-1901 historical timestamp drift fixed**: instant↔wall-clock conversion goes through the legacy calendar (GregorianCalendar) model, eliminating the 5m43s wall-clock skew caused by mixing JDBC raw offset (+08:00) with java.time LMT (+08:05:43) before the first transition in zones such as Asia/Shanghai (verified on a real MySQL server); after 1901 results match java.time to the millisecond.
6. **`getZoneId` hot-path cache**: a volatile immutable snapshot (config string → ZoneId) cuts a call from ~103ns to 16–19ns; runtime config changes are followed immediately, and invalid zones still fail loudly.
7. **DM elastic BLOB update fix**: null parameters in elastic updates of BLOB columns (including `VARBINARY + nativeType=blob` quickvo mappings) are coalesced with `cast(? as BLOB)`, matching text LOB and merge conventions and avoiding "invalid data type" errors (verified on a real DM database); plain VARBINARY is unaffected.
8. **MySQL LOB DDL length modifiers stripped**: forms such as `LONGTEXT(100)`/`LONGBLOB(100)` drop the parenthesized length modifier (MySQL LONG/MEDIUM/TINY TEXT/BLOB do not accept `(M)` syntax), preventing invalid CREATE TABLE statements.
9. **Kingbase MySQL-mode function compatibility continues**: `date_trunc/trunc` MySQL-family `DATE(x)` becomes the standard `CAST(x AS DATE)` (Kingbase rejects `DATE(x)`); the H2 week-truncation positional placeholder becomes a single-binding scalar subquery; `trunc/date_trunc` gain positional-placeholder count guards; `add_months`/`date_add` families protect the binding order of two positional placeholders; quoted units in `dateadd` convert normally to the target dialect on non-H2 dialects.
10. **Verification**: core full regression 3828 cases — 0 failures, 1 error (the pre-existing H2 mixed-shape `substr` probe, not introduced here), 159 skipped; cross-timezone and pre-1901 fixes verified on a real MySQL server, DM elastic BLOB updates on a real DM server, and Kingbase MySQL-mode function shapes on a real Kingbase server; new regression tests cover the full `date-diff` path, bidirectional cross-timezone conversion, the legacy calendar model, the ZoneId cache and XMLUtil type conversion.

**Upgrade notes**: upgrade the core dependency to `6.0.23` and, for Quarkus projects, the extension to `1.0.7`. Projects that set `sqltoy.default_zone` to a zone other than the JVM default: the week branch, current-time defaults and `java.sql` type conversions now follow the configured zone as intended — regression-test date queries and writes after upgrading. Entities with pre-1901 dates should have read/write round-trips regression-tested. `date-diff` is a new capability; existing SQL `datediff` usage is unaffected. No breaking API changes requiring business-code edits were found in this release.

## 25. What's New in 6.0.24 (2026-12-28)

1. **lambda fluent API correctness fix release**: aggregate terminals (max/min/sum/avg) restore the injected temporary aggregate column after execution so builders stay reusable (previously the residue made later `find()` return shell entities, `count()`=1 and `exists()` always true); single-table aggregation no longer switches to the join channel, keeping the table-qualified `exists(Outer.of(...))` form consistent; `Query.getValue()` reuses `build()`, fixing loss of `.entity(params)` condition parameters and passing `lockMode`.
2. **Condition engine and reuse robustness**: `strict()` rejects empty IN collections (in/notIn/inb empty collections, inSql blank sub-query) to avoid widening DML scope; an explicit pending OR is no longer swallowed by intermediate rendering; where-assemble failure rolls back already-materialized fragments and keeps pending assemblers for a clean retry (symmetric with the set-channel rollback); `inSql/having/last/JoinCol.raw` uniformly reject bare `:pN` (preventing silent mis-binding of internal parameters), while literal `':p1'` is not falsely rejected; `having` guards are uniformly gated by `condition`; the channel-switch guard now sees OuterRef frozen inside nested `and(n -> n.exists(...Outer...))`.
3. **Type checker aligned with the binding layer**: `byte[]` binary columns are accepted as whole-scalar bindings for eq/ne/in (previously rejected); String fields accept enum values; Integer 0/1 bound to a BOOLEAN column is normalized to Boolean (==1→true) at assembly, fixing PostgreSQL `operator does not exist: boolean = integer`; BIT (MySQL tinyint(1)) keeps Integer and binds via `setInt`, so arbitrary status codes are unaffected.
4. **Join rendering guards**: `on()` must correlate the newly joined entity (preventing cartesian products that widen join DML to the whole table), validated before commit; `from(other-entity)` forces the join channel; `selectAll(Class)` projection-translate anti-no-op; `fromFast` aliases may not use the `sqN/sqd` namespace and a failure no longer silently replaces the inner query; join `set` of non-`@Column` properties fails at assembly; select aliases are deduplicated case-insensitively; SQLServer recursive-CTE outer-join guard; `ExcludeCols`/`getDeleteClasses` immutable views.
5. **Update/delete reuse failure atomicity**: setExpr's `:name` is normalized to a unique internal parameter to prevent collision mis-binding (mixing `?` with `:name`, or multiple `:name`, is rejected); a single-table same-column `set`+`setExpr` keeps the last one; single-table/join `set` assemble failure rolls back by content snapshot (no more silently applying only the first half of the sets, or silently persisting a wrong value on retry); `deleteTables` validates at registration and self-cleans on failure; the single-table update/delete root `orderBy` guard now rejects on the first assemble; nested exists NPE fixed.
6. **API symmetry**: `notInIfPresent` gains the varargs overload matching `inIfPresent`.
7. **Verification**: 633 lambda tests green (failure atomicity / reuse two-channel parity / type-binding contract / raw entry uniformity); MySQL 9.7 / PostgreSQL 18 / SQLServer 2022 real-db dialect matrix (8 features) green on all three.

**Upgrade notes**: core dependency upgraded to `6.0.24`; the Quarkus extension stays `1.0.7` (internal core dependency 6.0.24). This release turns several previously-silent misuse cases into loud rejections (`on()` cartesian product, raw bare `:pN`, aggregation combined with orderBy, select aliases differing only by case, etc.) — a new `DataAccessException` after upgrading usually exposes a previously hidden defect. Projects using lambda join update/delete, aggregate terminals, or builder reuse (append conditions/set after execution, then execute again) should regression-test those paths. On PostgreSQL, Boolean columns bound to Integer 0/1 now compare as booleans; BIT/tinyint(1) status-code queries are unchanged. No breaking API changes were found.

## 26. Recommended Upgrade Steps

1. Upgrade the dependency version numbers uniformly to 6.0.24 (starter / spring / solon-plugin use the same version as core); for Quarkus add `sagacity-sqltoy-quarkus:1.0.7` (independent version line, requires Java 21);
2. Search globally for `parallQuery` / `ParallQuery` and change them to `parallelQuery` / `ParallelQuery` (an IDE rename is enough);
3. If you have custom `DataSourceCallbackHandler` implementations, adjust the `doConnection` signature to take a `DBProfile` parameter;
4. If you reference the framework internal utility classes listed in the table above, adjust the imports to their new package locations;
5. **Projects using sqltoy-plus**: migrate to `org.sagacity.sqltoy.lambda` following the checklist in section 10.2, remove the sqltoy-plus dependency and `@EnableSqlToyPlus`, and regression-test the two behaviour changes (`getOne()` with multiple matches, unconditional update/delete);
6. **Projects building native images**: confirm GraalVM 25+, configure `packagesToScan`, register `native-reflection-classes/packages` as needed, and add entities that use `updateSaveFetch` to `native-entity-proxies`; on GitHub Actions set `distribution: graalvm` in `actions/setup-java` (`graalvm-community` was removed by setup-java v4, see the [GraalVM Native Image guide](/en/tools/graalvm_native.md));
7. Startup verification: watch the SQL output in debug mode and run business regression tests (prioritize cache translate, pagination, parallel query and lambda conditions); unit tests that assert SQL text must be updated to the `:p1…` parameter names.
