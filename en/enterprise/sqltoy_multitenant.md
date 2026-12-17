# Multi-Tenancy

## Introduction
With the growth of SaaS adoption and some users' special scenario requirements, it often becomes necessary to centrally process the SQL in a project, for example:
*   **Tenant filtering**: automatically append the tenant ID condition to prevent data privilege escalation.
*   **SQL injection validation**: enhances security.
*   **Schema modification**: replace the actual schema as needed (e.g. `select xxx from schema.table`).

## Usage

### 1. Configuration Parameters
Register interceptors by configuring the `spring.sqltoy.sqlInterceptors` array. The SQLToy framework provides `TenantFilterInterceptor` out of the box, which performs tenant filtering specifically for object operations and single-table operations such as `findEntity`.

**Configuration file example (application.yml):**

```yaml
spring:
  sqltoy:
    # Keep sqltoy at the start, so developers do not overlook the spring.sqltoy prefix and write sqltoy instead, which would prevent loading
    # Separate multiple paths with commas (please read carefully)
    sqlResourcesDir: classpath:/sqltoy/quickstart
    # Defaults to classpath:sqltoy-translate.xml; no need to set it if identical
    translateConfig: classpath:sqltoy-translate.xml
    # Handles special types such as json (optional configuration)
    typeHandler: com.sqltoy.plugins.JsonTypeHandler
    # Can be default, defaultFormatter, defaultSqlFormatter, or a concrete class (with package name); the ones provided by sqltoy require the druid jar
    sqlFormatter: defaultSqlFormatter

    # SQL interceptors, which can rewrite SQL, e.g. multi-tenancy, SQL injection validation, schema rewriting, etc.
    sqlInterceptors:
      # If a concrete package path and class name is given, sqltoy will instantiate it automatically
      - org.sagacity.sqltoy.plugins.interceptors.TenantFilterInterceptor
      # You can also register a spring bean by putting the bean name here
      # - yourInterceptorBeanName
```

### 2. Entity Class Annotation
If you use SQLToy's built-in tenant filtering, you need to add the `@Tenant` annotation on the POJO to specify the tenant field.

**Entity class example (StaffInfoVO.java):**

```java
/**
 * @project sqltoy-mssql
 * @author zhongxuchen
 * @version 1.0.0 Table: SQLTOY_STAFF_INFO
 */
// Specify the tenant field as tenantId
@Tenant(field = "tenantId")
@Entity(tableName = "SQLTOY_STAFF_INFO", comment = "", pk_constraint = "PK_SQLTOY_STAFF_INFO")
public class StaffInfoVO implements Serializable {
    // ... field definitions
}
```

### 3. Interceptor Logic and the Unified Fields Handler
The interceptor must be used together with the **unified fields handler (`IUnifyFieldsHandler`)** to obtain the current user's authorized tenant information.

#### A. Interceptor Implementation Logic (TenantFilterInterceptor.java)
The framework checks whether the entity class contains a tenant field, then obtains the authorized tenant information to perform filtering.

```java
public class TenantFilterInterceptor implements SqlInterceptor {

    @Override
    public SqlToyResult decorate(SqlToyContext sqlToyContext, SqlToyConfig sqlToyConfig,
                                 OperateType operateType, SqlToyResult sqlToyResult, Class entityClass, Integer dbType) {
        // A unified fields handler exists and the operation targets an entity object
        if (sqlToyContext.getUnifyFieldsHandler() == null || entityClass == null) {
            return sqlToyResult;
        }
        
        EntityMeta entityMeta = sqlToyContext.getEntityMeta(entityClass);
        
        // No tenant filtering configured
        if (entityMeta.getTenantField() == null) {
            return sqlToyResult;
        }
        
        // [Optional] You can also use this approach to check for a tenant field, instead of the @Tenant annotation
        // if (entityMeta.getColumnName("tenantId") != null) { ... }

        // Skip filtering when the authorized tenant information is empty
        // Get the current user's authorized tenants via the unified fields handler
        String[] tenants = sqlToyContext.getUnifyFieldsHandler().authTenants(entityClass, OperateType.QUERY); // assuming a query operation
        
        if (tenants == null || tenants.length == 0) {
            return sqlToyResult;
        }
        
        // ... then rewrite the SQL, appending and tenant_id in (...)
        return sqlToyResult;
    }
}
```

#### B. Unified Fields Handler Implementation (SqlToyUnifyFieldsHandler.java)
Implement the `IUnifyFieldsHandler` interface and return the current logged-in user's tenant IDs in the `authTenants` method.

```java
/**
 * @project sqltoy-showcase
 * @description unified fields assignment example
 * @author chenrenfei
 * @version id:SqlToyUnifyFieldsHandler.java, Revision:v1.0, Date:2018-01-18
 */
public class SqlToyUnifyFieldsHandler implements IUnifyFieldsHandler {
    
    private String defaultUserName = "system-auto";

    /**
     * Get the current user's authorized tenant information, used for unified tenant filtering
     * during data operations,
     * e.g.: update xxxx set xx=xx where id=? and tenant_id='S0002'
     */
    @Override
    public String[] authTenants(Class entityClass, OperateType operType) {
        // Note: this is a simulated value; in practice, obtain it dynamically from the current user's information
        // e.g. get the logged-in user's tenant ID from SecurityContext or ThreadLocal
        return new String[] { "S0002" };
    }
}
```

### 4. Coverage limits: the built-in interceptor only covers object operations

`TenantFilterInterceptor` is a **safety net for object operations**. It rewrites the SQL only when all of the following hold:

1. `entityClass != null` (object CRUD, or entity-based single-table operations such as `findEntity` / `findPageEntity` / `updateByQuery` / `deleteByQuery`);
2. the application configures an `IUnifyFieldsHandler` and it can resolve the authorized tenants;
3. the entity carries `@Tenant(field="tenantId")`, or the tenant field can be found in the entity metadata;
4. `operateType` is one of `load` / `loadAll` / `update` / `updateAll` / `delete` / `deleteAll` / `unique` / `saveOrUpdate` / `singleTable`.

These cases therefore get **no** automatic tenant condition and must be handled by you:

- hand-written xml `search` / `page` / `top` / `count` (multi-table joins, sub-queries, `union`, reporting SQL);
- non-equality conditions (org-path `like`, data-scope ranges, `exists` sub-queries);
- SQL over several tables, where the tenant column needs a table alias.

> **Hardening in 6.0.19/6.0.20**: (1) tenant-filtered SQL containing `UNION/INTERSECT/EXCEPT/MINUS` now **throws (fail-closed)** instead of filtering only the first branch (cross-tenant leak risk) — write tenant conditions explicitly or split the query; (2) the `maskTopLevel` top-level mask: where/group by/order by/pagination-tail location and the 'already has a tenant condition' check consider the top level only, so a tenant column inside a select-list subquery no longer strips the main table's filter; (3) derived-table/CTE main sources are located at the top level; with no inner where/group/order/pagination tail the condition is still appended outermost (the projection must include the tenant column); standard entity APIs are unaffected. Custom interceptors should likewise locate at the top level — naive concatenation is unsafe under unions/subqueries.

**Step 1: register your own interceptor (array, executed in order)**

```yaml
spring:
  sqltoy:
    sqlInterceptors:
      # built-in: safety net for object operations
      - org.sagacity.sqltoy.plugins.interceptors.TenantFilterInterceptor
      # custom: fully qualified class name (instantiated by reflection, cannot inject Spring beans)
      - com.yourpkg.security.MyTenantInterceptor
      # or a Spring bean name (reuses the container instance, so Mappers/config can be injected)
      # - myTenantInterceptor
```

```properties
# Solon: solon.sqltoy.sqlInterceptors[0]=com.yourpkg.security.MyTenantInterceptor
# Quarkus: quarkus.sqltoy.sql-interceptors[0]=com.yourpkg.security.MyTenantInterceptor
```

**Step 2: implement it following the built-in one**

```java
public class MyTenantInterceptor implements SqlInterceptor {
    // Only handle these sqlIds, so dictionaries/system tables/health-check SQL are never touched
    private static final Set<String> SCOPED = Set.of("order_search", "order_report");

    @Override
    public SqlToyResult decorate(SqlToyContext sqlToyContext, SqlToyConfig sqlToyConfig, OperateType operateType,
            SqlToyResult sqlToyResult, Class entityClass, Integer dbType) {
        // object operations are left to the built-in interceptor to avoid duplicate conditions
        if (entityClass != null) {
            return sqlToyResult;
        }
        if (!SCOPED.contains(sqlToyConfig.getId())) {
            return sqlToyResult;
        }
        if (!(operateType == OperateType.search || operateType == OperateType.page
                || operateType == OperateType.top || operateType == OperateType.count)) {
            return sqlToyResult;
        }
        String tenantId = currentTenantId(); // from SecurityContext / ThreadLocal / login context
        if (tenantId == null) {
            return sqlToyResult;
        }
        String sql = sqlToyResult.getSql();
        // Judge on the masked SQL, so a tenant_id inside a string literal is not taken for an existing filter
        // (same approach as the built-in implementation)
        String masked = SqlConfigParseUtils.maskLiterals(sql, false);
        if (StringUtil.matches(masked, "(?i)\\Wtenant_id(\\s*=|\\s+in)")) {
            return sqlToyResult;
        }
        // Escape single quotes exactly like the built-in implementation, so the value cannot break the isolation
        String safe = tenantId.replace("'", "''");
        String condition = (StringUtil.matchIndex(masked, "(?i)\\Wwhere\\W") > 0 ? " and " : " where ")
                + "tenant_id='" + safe + "'";
        // insertBeforeTail is your own helper that inserts before group by/order by/limit/fetch
        sqlToyResult.setSql(insertBeforeTail(sql, condition));
        return sqlToyResult;
    }
}
```

Points that matter:

- **Insertion point**: the condition must go before `group by` / `order by` / `limit` / `offset ... rows` / `fetch first|next`. A plain `sql + " and ..."` breaks paged and ordered SQL. The `PAGE_TAIL_PATTERN` and positioning logic in the built-in implementation can be copied as-is.
- **Escaping**: tenant values usually come from the login context or an external system code; escape `'` to `''` before concatenating.
- **Parameter shape**: by the time an interceptor runs, the `?` placeholders in `sqlToyResult` are already aligned with `paramsValue`; inserting a condition in the middle and patching the parameter array by hand easily goes out of sync, so prefer writing the condition in the SQL (next point).
- **`merge into` in saveOrUpdate**: for Oracle-style `merge into ... on (...)` the tenant column must not appear in the update set; a custom implementation has to override the `tenantFieldNames(...)` callback.

**A more explicit alternative: write the condition in the SQL and pass the value in**

```xml
<sql id="order_search">
    select t.order_id, t.tenant_id, t.amount
    from t_order t
    where 1=1
    #[and t.tenant_id = :tenantId]
    #[and t.create_time >= :beginTime]
</sql>
```

The service layer passes the current tenant to `tenantId`. The condition is fixed, easy to review, and there is no SQL rewriting to get wrong; an interceptor is better for "every SQL must carry it, nothing may be missed". The two can coexist: the built-in interceptor handles object operations, while custom interceptors and explicit parameters handle complex SQL.
