# sqltoy Configuration

- Spring projects use the `spring.sqltoy.` prefix;
- Solon projects use the `solon.sqltoy.` prefix;
- In traditional Spring XML mode, set properties with the same names via `<property>` on the `SqlToyContext` bean.

Below are **all configuration parameters** grouped by purpose (based on the spring-boot-starter's `SqlToyContextProperties` and `SqlToyContext`, including default values). The vast majority of projects only need to set 3~5 of them; see [Typical Project Usage](#typical-project-usage) at the end.

---

## 1. Resource Loading and Debug Mode

```properties
# Path to sql.xml resources, comma-separated for multiple values; supports AntPath patterns such as classpath*:com/**/*.sql.xml (5.6.75+)
spring.sqltoy.sqlResourcesDir=classpath:com/nebula/crm/modules
# Directly specify concrete sql.xml file resources (array); use alone or together with sqlResourcesDir
spring.sqltoy.sqlResources[0]=classpath:com/nebula/system.sql.xml
# Entity scan packages (array), based on the @Entity/@SqlToyEntity annotations; no configuration needed by default (loaded on first use)
spring.sqltoy.packagesToScan[0]=com.yourproject.modules
# Extra annotated classes (array); generally no longer necessary
#spring.sqltoy.annotatedClasses[0]=com.yourproject.SomeEntity
# Encoding of sql files
spring.sqltoy.encoding=UTF-8
# Whether to enable debug mode, default false; when true, executed sql and elapsed time are logged, and the sql file change check interval becomes 2 seconds (15 seconds when false)
spring.sqltoy.debug=true
# Interval for detecting sql file script changes (seconds); <0 or >86400 (one day) disables change detection
spring.sqltoy.scriptCheckIntervalSeconds=2
# Delay in seconds before detection of cache updates and sql script updates starts
spring.sqltoy.delayCheckSeconds=300
# Whether to throw an exception and terminate when a duplicate sqlId is found, default true; if false, the later definition overrides the earlier one
spring.sqltoy.breakWhenSqlRepeat=true
# sql log output formatter: defaultSqlFormater or default (uses druid's sql formatting, requires druid on the classpath;
# if druid is missing the reflective call fails and the raw SQL is printed, without affecting business code)
spring.sqltoy.sqlFormater=defaultSqlFormater
# ANSI syntax highlighting for the debug execution report (6.0.16+), default false; see the "Syntax highlighting for debug SQL" section below
#spring.sqltoy.sqlHighlight=false
```

### Syntax highlighting for debug SQL (sqlHighlight, 6.0.16+)

The execution report printed when `debug=true` can be syntax-highlighted with ANSI colours, so keywords, strings and comments stand apart on the console.

| Framework | Key | Default |
| --- | --- | --- |
| Spring | `spring.sqltoy.sqlHighlight` | `false` |
| Solon | `solon.sqltoy.sqlHighlight` | `false` |
| Quarkus | `quarkus.sqltoy.sql-highlight` | `false` |

```properties
spring.sqltoy.debug=true
spring.sqltoy.sqlHighlight=true
```

**What gets coloured**

- Four element types: keywords (cyan), strings (green), numbers (yellow) and comments (grey);
- Identifiers in `"..."`, `` `...` `` or `[...]` are left untouched, so column and table names are never mistaken for keywords;
- Dialect aware: keywords come from the mysql / oracle / pg / sqlserver / clickhouse lists, and an unknown dialect falls back to the generic list; string escaping matches the sql parser, i.e. only the mysql family honours the backslash.

**How it combines with other settings**

- It stacks with `sqlFormater`: format first, then highlight. With highlighting on but no formatter, the sql in the report still moves to its own line, which reads better;
- A mere presence of the `NO_COLOR` environment variable disables colouring (an empty value counts), which suits CI and container environments;
- It only affects the displayed text: structured models such as slow sql (`OverTimeSql`) always keep the ANSI-free original, so escape codes never reach alerts, reporting or persisted records.

**Two things to watch**

- This is a JVM-wide static switch (`SqlExecuteStat`): with multiple datasources or multiple `SqlToyContext` instances the **first one initialised** wins, it is not per datasource;
- Writing to a file or a CI log keeps the escape codes, so enable it only for local debug on a console. To change the colouring rules, implement the `SqlHighlighter` interface and call `SqlExecuteStat.setSqlHighlighter(...)`; there is no configuration key for that implementation.
## 2. Datasources and Dialects

```properties
# In multiple-datasource scenarios, specify the default datasource; same effect as Spring's @Primary
spring.sqltoy.defaultDataSource=crmDataSource
# Custom datasource selector (implements DataSourceSelector) for dynamic datasource routing
#spring.sqltoy.dataSourceSelector=com.yourproject.MyDataSourceSelector
# Connection management implementation extension (implements ConnectionFactory); commonly used in pure Java environments
#spring.sqltoy.connectionFactory=org.sagacity.sqltoy.integration.impl.SimpleConnectionFactory
# Database dialect; generally no need to set it (auto-detected by the framework)
#spring.sqltoy.dialect=mysql
# Whether sqlId dialect-variant lookup prefers the real dialect detected from the connection (new in 6.0.3, default false)
# Typical cases: OceanBase configured with the mysql dialect while the real database is oceanbase, proxied databases, etc.;
# when enabled, if the real-dialect variant does not exist the original configured-dialect lookup chain is used as fallback,
# and behavior is unchanged when the real dialect equals the configured one
#spring.sqltoy.realDialectFirst=false
# Database dialect parameter configuration (Map), used to override/supplement dialect behavior
#spring.sqltoy.dialectConfig.xxx=yyy
# Dialect mapping for different databases (Map), e.g. treat a non-built-in database as a certain dialect: OSCAR-->oracle
#spring.sqltoy.dialectMap.OSCAR=oracle
# Kingbase is natively supported (treated as PostgreSQL): dialect=kingbase; MySQL/Oracle compatibility modes require dialect=mysql/oracle explicitly (OceanBase likewise)
# Cross-database migration (6.0.15+): ignore the schema configured on entities (@Entity(schema=..) and the
# implicit "schema.table" prefix in tableName); everything relies on the connection default schema.
# Takes effect at entity parse time; autoDDL existence checks and foreign-key ordering fall back to the
# connection's current schema. See the "Cross-database migration guide"
#spring.sqltoy.ignore-entity-schema=false
# Cross-database adaptation verification: any query is replayed once on these datasources (array), for productized multi-database testing
#spring.sqltoy.redoDataSources[0]=oracleDB
# Database reserved words, comma-separated (object operations handle them automatically; custom sql adapts accordingly when running across databases)
spring.sqltoy.reservedWords=maxvalue,minvalue,name
# Default query timeout (seconds)
#spring.sqltoy.defaultStatementTimeout=30
```

## 3. Batch, Pagination and Execution

```properties
# Batch size for batch operations (saveAll/updateAll etc.), default 200
spring.sqltoy.batchSize=200
# Default number of records fetched on the database side (fetchSize), default -1; generally no need to set it
#spring.sqltoy.fetchSize=1000
# Maximum records per page, default 100000; <0 means unlimited. Prevents full data extraction when pageNo=-1
spring.sqltoy.pageFetchSizeLimit=100000
# Default records per page, default 10
spring.sqltoy.defaultPageSize=10
# For unmatched database types, whether pagination uses the limit ? offset ? pattern or the limit ?,? pattern
#spring.sqltoy.defaultPageOffset=false
# Whether to return to the first page when paging beyond the last page
spring.sqltoy.overPageToFirst=true
# Record-count threshold above which a log reminder is printed for large-volume data modifications, default 2000
spring.sqltoy.updateTipCount=2000
# Split merge into into two steps: updateAll + saveAllIgnoreExist (seata distributed transactions do not support merge)
#spring.sqltoy.splitMergeInto=false
# For change-type sql executed via executeSql, whether blank parameters are converted to null by default
#spring.sqltoy.executeSqlBlankToNull=true
```

## 4. Cache Translate

```properties
# Cache translate config file, default classpath:sqltoy-translate.xml;classpath:translates
# (classpath:translates means files under that path ending with .trans.xml/.translates.xml/-translate.xml/-translates.xml)
spring.sqltoy.translateConfig=classpath:sqltoy-translate.xml
# Cache component used by cache translate, default ehcache, caffeine also available
spring.sqltoy.cacheType=caffeine
# Custom cache manager (implements TranslateCacheManager)
#spring.sqltoy.translateCacheManager=com.yourproject.MyTranslateCacheManager
# Implementation for dynamically fetching the cache (usually redis-based), for very large master data; see FIFO dynamic cache for details
#spring.sqltoy.dynamicCacheFetch=com.yourproject.MyDynamicCacheFetch
# Cache manager for dynamically fetched cache; the framework provides a default implementation (FIFODynamicFetchCacheManager)
#spring.sqltoy.dynamicFecthCacheManager=...
# Number of days to cache distributed id keys (usually redis-based, to avoid long-term space usage); expires after that many days
#spring.sqltoy.distributeIdCacheExpireDays=30
# Namespace for distributed id counter keys (6.0.15+): isolates same-named tables when several
# apps/databases share one Redis. Final key: SQLTOY_GL_ID:<namespace>:<tableName>[:<signature>];
# SQLTOY_GL_ID is the fixed framework label and is not replaced. All instances of the same logical
# database must use the same namespace. See "Distributed ID namespace"
#spring.sqltoy.distribute-id-key-namespace=app1
```

## 5. Function Adaptation (Cross-Database)

```properties
# Enable automatic adaptation of database sql functions; custom functions can also be attached: default,com.yourpackage.Instr
# (with an identical class name, a custom implementation overrides the framework default; close disables it)
spring.sqltoy.functionConverts=default
```

## 6. Field Processing and Types

```properties
# Unified field assignment handler (unifyFieldsHandler): fills createBy/createTime/updateBy/updateTime etc. only when they are empty
spring.sqltoy.unifyFieldsHandler=com.sqltoy.plugins.SqlToyUnifyFieldsHandler
# Custom TypeHandler (SPECIAL cases only!). JSON/JSONB, vector, geometry columns
# and enum conversion are all handled by the framework out of the box — no config needed;
# this is only for genuinely special value objects, e.g. Money(CNY,88000) <-> "CNY:88000"
spring.sqltoy.typeHandler=com.sqltoy.plugins.MoneyTypeHandler
# The JSON library behind JSON columns is pluggable: by default it is auto-detected from the
# classpath in the order fastjson2 -> jackson3 -> jackson2. A detected library must also pass a
# smoke parse before it is accepted — being on the classpath is not enough (e.g. jackson3's
# databind needs jackson-annotations 2.20+ and throws NoSuchFieldError when an older one wins
# the version conflict); an unusable candidate is logged as a warning and the next one is tried.
# When none is usable, touching a JSON column fails with a clear pointer instead of a
# NoClassDefFoundError. Pin one explicitly when you need to (e.g. both fastjson2 and jackson are
# on the classpath but you want jackson): the value is either a built-in alias
# (fastjson2 / jackson3 / jackson2) or the fully qualified class name of a custom
# org.sagacity.sqltoy.plugins.json.JsonProvider implementation.
#spring.sqltoy.jsonProvider=jackson2
#spring.sqltoy.jsonProvider=com.xxx.MyJsonProvider
# When queries return List<Map>, whether map labels are converted to camelCase, default true
spring.sqltoy.humpMapResultTypeLabel=true
# Strategy for obtaining ResultSetMetaData column labels: default (no processing)/upper (uppercase)/lower (lowercase)
spring.sqltoy.columnLabelUpperOrLower=default
#
# Order of execution and scope of the two settings above (easily confused — read carefully):
# 1. Execution order: columnLabelUpperOrLower (case normalization) runs first, then humpMapResultTypeLabel (snake_case to camelCase).
#    For example, a column named "USER_NAME" is first normalized to "USER_NAME" (upper), then converted to "userName".
# 2. Scope: these two settings affect ONLY the keys of a List<Map> result.
#    When returning a VO / Entity / single Map<String,Object>, field mapping relies on @Column(name="...") and property-name matching; these settings do not apply.
#    If you find that findVO(UserVO.class) returns null fields, do not tune these two settings — check the @Column annotations and SQL column aliases.
# 3. Per-query override: QueryExecutor.humpMapLabel(false) only turns off the camelCase step; it does not affect columnLabelUpperOrLower's case normalization.
#    lightDao.query().humpMapLabel(false).find(...) yields Map keys that are the raw column labels (possibly uppercase) without snake_case→camelCase conversion.
#    mongo() and elastic() chain queries also support humpMapLabel().
# Format of LocalDateTime in sql log output; can be set to auto or yyyy-MM-dd HH:mm:ss.SSSSSS etc.
spring.sqltoy.localDateTimeFormat=yyyy-MM-dd HH:mm:ss.SSSSSS
# Format of LocalTime in sql log output; can be set to auto or HH:mm:ss.SSSSSS etc.
spring.sqltoy.localTimeFormat=HH:mm:ss.SSSSSS
# Default locale (e.g. zh_CN, en-US), affects the locale symbols used for date/number formatting and parsing; when null, the JVM default locale is used
#spring.sqltoy.defaultLocale=zh_CN
# Whether the like query ESCAPE clause uses double backslashes: true=ESCAPE '\\', false=ESCAPE '\', null=decided automatically by dialect
#spring.sqltoy.backslashEscaping=
```

## 7. Security (Encryption/Decryption and Masking)

```properties
# RSA keys for field encryption/decryption
spring.sqltoy.securePrivateKey=classpath:mock/rsa_private.key
spring.sqltoy.securePublicKey=classpath:mock/rsa_public.key
# Custom encryption/decryption implementation (RSA by default, no need to set it); interface org.sagacity.sqltoy.plugins.secure.FieldsSecureProvider
#spring.sqltoy.fieldsSecureProvider=com.yourproject.FieldsSecureProvider
# Custom masking implementation (provided by default, no need to set it); interface org.sagacity.sqltoy.plugins.secure.DesensitizeProvider
#spring.sqltoy.desensitizeProvider=com.yourproject.DesensitizeProvider
```

**SQL injection validation regexes (`sqlInjectionRegexes`)**

```properties
# Custom regexes (array) for SQL injection detection, replacing the built-in default function/comment/condition/keyword patterns
# Mainly used by the <valid-sqlInjection> parameter validation in <filters>; can also be used with custom interceptors
#spring.sqltoy.sqlInjectionRegexes[0]=^(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE)\\b
```

> Note: when not configured, the framework's built-in defaults apply (four pattern groups: function calls, comments, always-true conditions, and SQL keywords). The configuration takes effect in the **first initialized SqlToyContext within the JVM** and cannot be weakened by later contexts (security-related). The solon-plugin supports the same property.

## 8. Automatic DDL Table Creation

```properties
# Whether to automatically create/update table structures from POJOs, default false; requires packagesToScan
spring.sqltoy.autoDDL=true
# Whether table/column names in generated DDL are converted to lowercase or uppercase (configurable via the spring.sqltoy prefix since 6.0.3)
#spring.sqltoy.ddlLowerOrUpper=lower
# Custom database DDL generator (implements DialectDDLGenerator)
#spring.sqltoy.dialectDDLGenerator=com.yourproject.MyDDLGenerator
# When a single-record save uses the identity/sequence primary-key strategy and returns the primary key value, the case handling of the field name (Map: lower/upper)
#spring.sqltoy.dialectReturnPrimaryColumnCase.mysql=lower
```

## 9. Interceptors, Slow SQL and Extensions

```properties
# sql execution interceptors (array), can modify the current sql, e.g. unified tenant isolation/overreach filtering
# NOTE: the built-in TenantFilterInterceptor only covers object operations; implement your own for complex xml SQL (see Multi-Tenancy section 4)
spring.sqltoy.sqlInterceptors[0]=org.sagacity.sqltoy.plugins.interceptors.TenantFilterInterceptor
#spring.sqltoy.sqlInterceptors[1]=com.yourpkg.security.MyTenantInterceptor
# Custom filter handler (reserved for future use)
#spring.sqltoy.customFilterHandler=...
# Slow sql duration threshold (milliseconds); beyond it the sql is logged and put into the slow sql queue, default 8000 (8 seconds)
spring.sqltoy.printSqlTimeoutMillis=3000
# Slow sql collection handler, default DefaultOverTimeHandler
# Access: lightDao.getSqlToyContext().getOverTimeSqlHandler().getSlowest(100, true)
spring.sqltoy.overTimeSqlHandler=org.sagacity.sqltoy.plugins.overtime.DefaultOverTimeHandler
# Capture of the business code call site (FirstBizCodeTrace), used to trace the business origin of a sql
#spring.sqltoy.firstBizCodeTrace=...
```

### Thread Pool (taskExecutor)

The thread pool used by parallel query, parallel pagination, parallel batch, etc., with the prefix `spring.sqltoy.taskExecutor.`:

```properties
# Specify a thread pool name; once set, that pool becomes the default; default none (uses sqltoy's built-in thread pool)
#spring.sqltoy.taskExecutor.targetPoolName=none
# Thread name prefix, default sqltoyThreadPool
spring.sqltoy.taskExecutor.threadNamePrefix=sqltoyThreadPool
# Core thread count, default CPU cores/2+1
spring.sqltoy.taskExecutor.corePoolSize=8
# Maximum thread count, default CPU cores*3
spring.sqltoy.taskExecutor.maxPoolSize=24
# Buffer queue capacity, default 200
spring.sqltoy.taskExecutor.queueCapacity=200
# Thread idle keep-alive time (seconds), default 60
spring.sqltoy.taskExecutor.keepAliveSeconds=60
# Whether to wait for tasks to complete on shutdown, default true
spring.sqltoy.taskExecutor.waitForTasksToCompleteOnShutdown=true
# Seconds to wait for tasks to finish on shutdown, default 30 (6.0.16; previously -1); <=0 means do not wait
# Spring delegates to ThreadPoolTaskExecutor: on timeout it only logs a warning and does not interrupt running tasks
# Solon/Quarkus forcibly shutdownNow() on timeout or interrupt
#spring.sqltoy.taskExecutor.awaitTerminationSeconds=30
```

## 10. NoSQL (Elasticsearch)

ES node configuration uses the prefix `spring.sqltoy.elastic.` (multiple nodes/clusters supported); for full details see [Elasticsearch Support](/en/nosql/sqltoy_elasticsearch.md):

```properties
spring.sqltoy.elastic.defaultId=default
spring.sqltoy.elastic.endpoints[0].id=default
spring.sqltoy.elastic.endpoints[0].url=http://192.168.56.101:9200
spring.sqltoy.elastic.endpoints[0].username=elastic
spring.sqltoy.elastic.endpoints[0].password=skyline
spring.sqltoy.elastic.endpoints[0].sqlPath=_nlpcn/sql
```

> MongoDB reuses spring-data's `spring.data.mongodb.*` configuration; see [MongoDB Support](/en/nosql/sqltoy_mongo.md).

---

## 11. GraalVM native build-time parameters (since 6.0.8)

These three parameters **only take effect while building a native image**; JVM mode ignores them entirely. They fill in the reflection and proxy needs the framework cannot infer from configuration. Background and verification results are in the [GraalVM Native Image Guide](/en/tools/graalvm_native.md).

```properties
# Reflection registration for non-entity DTO/VOs (packagesToScan only sees @Entity)
# Register by package: every class under the package is scanned recursively
spring.sqltoy.native-reflection-packages[0]=com.yourcorp.project.dto
spring.sqltoy.native-reflection-packages[1]=com.yourcorp.project.vo
# Register by class: a few special classes, classes referenced by name
spring.sqltoy.native-reflection-classes[0]=com.yourcorp.project.report.TreeModel
# Pre-generate proxy subclasses at build time for entities that use updateSaveFetch(EntityUpdateCallback)
# The application must add net.bytebuddy:byte-buddy itself (optional, not transitive, in the starter)
spring.sqltoy.native-entity-proxies[0]=com.yourcorp.project.entity.StockVO
```

| Parameter | Value | Purpose |
| --- | --- | --- |
| `native-reflection-packages` | array of packages | Registers reflection for every class in the package recursively (plain DTO/VOs, records, enums) |
| `native-reflection-classes` | array of fully qualified class names | Registers individual classes (DTO/VOs, classes referenced by name) |
| `native-entity-proxies` | array of fully qualified class names | Pre-generates the `updateSaveFetch` proxy for the listed entities at build time (the entity must not be `final` and needs an accessible no-arg constructor) |

> On Solon the prefix is `solon.sqltoy.*` with the same parameter names. For YAML forms and complete examples on both stacks see section 3 of the [GraalVM Native Image Guide](/en/tools/graalvm_native.md).

---

## Typical Project Usage

Don't be intimidated by the long list — the vast majority of projects only need to set 3~5 parameters:

```properties
# Recommended to put complex queries in xml files
spring.sqltoy.sqlResourcesDir=classpath:com/nebula/crm/modules
# Output executed sql, parameters and elapsed time to help locate problems
spring.sqltoy.debug=true
# Unified field assignment for common fields
spring.sqltoy.unifyFieldsHandler=com.sqltoy.plugins.SqlToyUnifyFieldsHandler
# Definition of the duration standard for slow sql
spring.sqltoy.printSqlTimeoutMillis=3000
# Custom TypeHandler (SPECIAL cases only). JSON/vector/geometry/enum are built in;
# only for special value objects — see CustomTypeHandlerTest in sqltoy-showcase
spring.sqltoy.typeHandler=com.sqltoy.plugins.MoneyTypeHandler
```
