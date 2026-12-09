# Distributed ID Namespace (shared Redis isolation)

New in 6.0.15: `distribute-id-key-namespace` isolates the distributed-ID counters of **same-named tables when several applications or databases share one Redis**. Background: [Primary Key Strategies](/en/primarykey/sqltoy_primarykey.md).

## 1. The problem

The Redis-based distributed ID generator (`RedisIdGenerator`) uses only the table name and business signature as its counter key by default:

```text
SQLTOY_GL_ID:<tableName>[:<signature>]
```

When several applications or databases share one Redis, same-named tables land on the same key and share one `INCR` counter. Each database/application then sees interleaved, gapped sequences:

```text
db1.t_order -> 1, 3, 5 ...
db2.t_order -> 2, 4, 6 ...
```

`distribute-id-key-namespace` adds a logical namespace to the counter key so same-named tables count independently:

```text
SQLTOY_GL_ID:<namespace>:<tableName>[:<signature>]
```

For example, with `namespace=db1`:

```text
SQLTOY_GL_ID:db1:t_order:261203
```

## 2. Configuration

Spring Boot:

```yaml
spring:
  sqltoy:
    # final key: SQLTOY_GL_ID:db1:...
    distribute-id-key-namespace: db1
```

Solon:

```yaml
solon:
  sqltoy:
    distributeIdKeyNamespace: db1
```

When the namespace is not configured, the legacy key format is kept and existing data remains compatible.

Normalization rules:

- all whitespace is removed;
- trailing `:` characters are stripped, then exactly one `:` is appended;
- blank or colon-only values (e.g. `:` or `::`) normalize to empty and are treated as "not configured"; they do not claim the JVM-level first-owner slot.

## 3. Relation to the fixed framework label

The leading `SQLTOY_GL_ID:` is a **fixed label** owned by the framework/Redis implementation (meaning: "this key is a sqltoy distributed-ID counter"). The namespace is the **second segment** inside it — it is neither replaced nor reordered:

- `SCAN SQLTOY_GL_ID:*` still enumerates every counter the framework created, across all namespaces — auditing and cleanup entry points stay intact;
- empty namespace = fully compatible with existing keys; non-empty = one deployment-identity segment appended inside the framework label;
- analogy: two-level Java package names — `com.sagframe` (framework domain) + application domain.

## 4. Semantics and boundaries (important)

1. **A logical namespace, not automatic per-datasource isolation**

   `distributeIdKeyNamespace` is JVM-level static configuration. The first successfully initialized `SqlToyContext` wins; a later context with a different namespace is ignored with a warning.

   - One `SqlToyContext` with multiple DataSources: only one namespace, so same-named tables still share one counter.
   - Multiple `SqlToyContext`s in one JVM with different namespaces: only the first one takes effect.
   - Per-database isolation works only when each database is served by its own application/JVM with a distinct namespace.

2. **All instances of the same logical database/table must use the same namespace**

   If multiple application instances write to the same table with different namespaces, each counter starts at 1 and duplicate primary keys are produced. The namespace separates different logical databases/systems, not multiple instances of the same system.

3. **Different namespaces may generate identical ID values**

   The namespace only changes the Redis counter key; it is not part of the returned ID. The returned value is still "business signature + sequence":

   ```text
   db1: 26120300000001
   db2: 26120300000001
   ```

   This is fine if the databases stay isolated forever. If their data is later aggregated, cross-referenced or merged, primary keys will collide. When both per-database continuity and cross-database global uniqueness are required, do not rely on different namespaces alone: put the namespace into the ID value (for example, add a database code to the business signature), or switch to snowflake/UUID.

4. **Only framework-managed ID paths apply the namespace**

   These paths apply it automatically:

   - `IdUtil.getId(...)`: entity primary keys and `@BusinessId` business IDs (`RedisIdGenerator` also goes through this path);
   - `generateBizId(signature, increment)` / `generateBizId(tableName, signature, ...)`.

   Direct calls to `SpringRedisIdGenerator.generateId(...)` / `SolonRedisIdGenerator.generateId(...)` do not apply the namespace; the caller must compose the key.

5. **One namespace per JVM**

   The static value is written during `SqlToyContext.initialize()` and read directly at runtime. Calling `setDistributeIdKeyNamespace(...)` after initialization has no effect. `destroy()` does not release the first-owner slot, which matters for hot redeploys and multi-context setups.

## 5. Migration notes

Enabling or changing the namespace switches to a new Redis key that starts from 1; the old counter value is not migrated automatically.

If the ID contains `yyMMdd` (added automatically when no macro is present and the length allows), switching mid-day can collide with IDs already generated that day. If the ID has no date, it can collide with historical data.

Before switching, do one of the following:

1. Seed the new key with the old counter value:

   ```text
   SET SQLTOY_GL_ID:db1:t_order:261203 <current value of the old key>
   ```

2. Enable the new namespace on a date boundary (a new day) or on new tables, so the new ID range does not overlap existing data.

## 6. Recommendations

| Scenario | Recommendation |
| --- | --- |
| Several independent databases/applications share one Redis | Give each database/application a unique namespace; all instances of the same logical database must share the same namespace |
| One application with multiple DataSources | The static namespace cannot distinguish databases; split into separate applications/JVMs, or implement a custom `IdGenerator`/`DistributeIdGenerator` that puts the database identifier into the key |
| Cross-database globally unique IDs required | Do not use different namespaces; keep a shared counter, put the namespace into the ID value, or use snowflake/UUID |
| Enabling the namespace on an existing system | Seed/migrate the new key first to avoid collisions with historical IDs |