# SQL拦截加工、多租户过滤

## 介绍
随着 SaaS 化发展以及一些用户特殊的场景诉求，都需要对项目中的 SQL 做一些集中化的处理，如：
*   **租户过滤**：自动追加租户 ID 条件，防止数据越权。
*   **校验 SQL 注入**：增强安全性。
*   **修改 Schema**：根据需要替换实际的 Schema（例如 `select xxx from schema.table`）。

## 使用说明

### 1. 配置参数
通过配置 `spring.sqltoy.sqlInterceptors` 数组来注册拦截器。SQLToy 框架默认提供了 `TenantFilterInterceptor`，专门针对对象操作和 `findEntity` 等单表操作进行租户过滤。

**配置文件示例 (application.yml)：**

```yaml
spring:
  sqltoy:
    # 将 sqltoy 放于开始位置，避免很多开发者忽视了 spring.sqltoy 开头，变成了 sqltoy 开头导致无法加载
    # 多个路径用逗号分隔 (请务必看仔细)
    sqlResourcesDir: classpath:/sqltoy/quickstart
    # 默认为 classpath:sqltoy-translate.xml，一致则可以不用设置
    translateConfig: classpath:sqltoy-translate.xml
    # 针对 json 等特殊类型做处理 (可选配置)
    typeHandler: com.sqltoy.plugins.JsonTypeHandler
    # 可以填 default、defaultFormatter、defaultSqlFormatter 或者具体的类 (含包名)，sqltoy 提供的需要引入 druid jar
    sqlFormatter: defaultSqlFormatter

    # sql 拦截器，可以实现对 sql 的改写，比如多租户、sql 注入校验、改写的 schema 等
    sqlInterceptors:
      # 如果是具体的包路径和类名称，sqltoy 会自动实例化
      - org.sagacity.sqltoy.plugins.interceptors.TenantFilterInterceptor
      # 也可以注册一个 spring 的 bean，这里放入 bean 的名称
      # - yourInterceptorBeanName
```

### 2. 实体类标注
如果使用 SQLToy 自带的租户过滤，需在 POJO 上增加 `@Tenant` 注解，指定租户字段。

**实体类示例 (StaffInfoVO.java)：**

```java
/**
 * @project sqltoy-mssql
 * @author zhongxuchen
 * @version 1.0.0 Table: SQLTOY_STAFF_INFO
 */
// 指定租户字段为 tenantId
@Tenant(field = "tenantId")
@Entity(tableName = "SQLTOY_STAFF_INFO", comment = "", pk_constraint = "PK_SQLTOY_STAFF_INFO")
public class StaffInfoVO implements Serializable {
    // ... 字段定义
}
```

### 3. 拦截器逻辑与统一字段处理器
拦截器需要配合 **统一字段处理器 (`IUnifyFieldsHandler`)** 使用，以获取当前用户的授权租户信息。

#### A. 拦截器实现逻辑 (TenantFilterInterceptor.java)
框架会检查实体类是否包含租户字段，并获取授权租户信息进行过滤。

```java
public class TenantFilterInterceptor implements SqlInterceptor {

    @Override
    public SqlToyResult decorate(SqlToyContext sqlToyContext, SqlToyConfig sqlToyConfig,
                                 OperateType operateType, SqlToyResult sqlToyResult, Class entityClass, Integer dbType) {
        // 存在统一字段处理、且是对象实体操作
        if (sqlToyContext.getUnifyFieldsHandler() == null || entityClass == null) {
            return sqlToyResult;
        }
        
        EntityMeta entityMeta = sqlToyContext.getEntityMeta(entityClass);
        
        // 不存在租户过滤控制
        if (entityMeta.getTenantField() == null) {
            return sqlToyResult;
        }
        
        // 【可选】你也可以用这种模式判断是否有租户字段，而非 @Tenant 注解模式
        // if (entityMeta.getColumnName("tenantId") != null) { ... }

        // 授权租户信息为空不做过滤
        // 通过统一字段处理器获取当前用户的授权租户
        String[] tenants = sqlToyContext.getUnifyFieldsHandler().authTenants(entityClass, OperateType.QUERY); // 假设是查询操作
        
        if (tenants == null || tenants.length == 0) {
            return sqlToyResult;
        }
        
        // ... 后续进行 SQL 改写，追加 and tenant_id in (...)
        return sqlToyResult;
    }
}
```

#### B. 统一字段处理器实现 (SqlToyUnifyFieldsHandler.java)
需实现 `IUnifyFieldsHandler` 接口，在 `authTenants` 方法中返回当前登录用户的租户 ID。

```java
/**
 * @project sqltoy-showcase
 * @description 统一字段赋值范例
 * @author chenrenfei
 * @version id:SqlToyUnifyFieldsHandler.java, Revision:v1.0, Date:2018年1月18日
 */
public class SqlToyUnifyFieldsHandler implements IUnifyFieldsHandler {
    
    private String defaultUserName = "system-auto";

    /**
     * 获取当前用户的授权租户信息，用于数据操作过程中进行统一的租户过滤，
     * 例如：update xxxx set xx=xx where id=? and tenant_id='S0002'
     */
    @Override
    public String[] authTenants(Class entityClass, OperateType operType) {
        // 注意这里是模拟参数，实际要通过当前用户信息中动态获取
        // 例如从 SecurityContext 或 ThreadLocal 中获取当前登录用户的租户ID
        return new String[] { "S0002" };
    }
}
```

### 4. 覆盖边界：内置拦截器只管对象操作，复杂 sql 请自定义

`TenantFilterInterceptor` 的定位是**对象操作的兜底**，只有同时满足以下条件才会改写 SQL：

1. `entityClass != null`（对象 crud，或 `findEntity` / `findPageEntity` / `updateByQuery` / `deleteByQuery` 这类基于实体的单表操作）；
2. 应用配置了 `IUnifyFieldsHandler`，且能取到授权租户；
3. 实体上有 `@Tenant(field="tenantId")`，或实体元数据里能找到租户字段；
4. `operateType` 属于 `load` / `loadAll` / `update` / `updateAll` / `delete` / `deleteAll` / `unique` / `saveOrUpdate` / `singleTable`。

因此，下面这些场景**不会**自动追加租户条件，需要自己处理：

- xml 里手写的 `search` / `page` / `top` / `count`（含多表 join、子查询、`union`、报表 sql）；
- 需要追加非等值条件（机构路径 `like`、数据权限范围、`exists` 子查询等）；
- 一个 sql 里涉及多张表、租户字段需要带表别名。

> **6.0.19/6.0.20 收口**：①租户过滤适用的 SQL 含 `UNION/INTERSECT/EXCEPT/MINUS` 时**直接抛异常（fail-closed）**，不再只过滤第一个分支（跨租户泄漏风险）——请显式写租户条件或拆分查询；②顶层掩码 `maskTopLevel`：where/group by/order by/分页尾缀定位与"已有租户条件"判断只在顶层进行，select 列表子查询含租户列不再使主表失去过滤；③派生表/CTE 主数据源按顶层定位注入，内层完全无 where/group/order/分页尾缀时仍拼外层（投影须含租户列），标准实体 API 不受影响。自定义拦截器拼接 SQL 时请同样只在顶层定位，naive 拼接在 union/子查询下不安全。

**第一步：注册自己的拦截器（数组，按顺序执行）**

```yaml
spring:
  sqltoy:
    sqlInterceptors:
      # 内置：对象操作兜底
      - org.sagacity.sqltoy.plugins.interceptors.TenantFilterInterceptor
      # 自定义：全限定类名（框架反射实例化，不能注入 Spring bean）
      - com.yourpkg.security.MyTenantInterceptor
      # 或者写 Spring bean 名称（复用容器实例，可注入 Mapper/配置）
      # - myTenantInterceptor
```

```properties
# Solon：solon.sqltoy.sqlInterceptors[0]=com.yourpkg.security.MyTenantInterceptor
# Quarkus：quarkus.sqltoy.sql-interceptors[0]=com.yourpkg.security.MyTenantInterceptor
```

**第二步：参考内置实现编写自定义拦截器**

```java
public class MyTenantInterceptor implements SqlInterceptor {
    // 只处理这些 sqlId，避免误伤字典、系统表、健康检查 sql
    private static final Set<String> SCOPED = Set.of("order_search", "order_report");

    @Override
    public SqlToyResult decorate(SqlToyContext sqlToyContext, SqlToyConfig sqlToyConfig, OperateType operateType,
            SqlToyResult sqlToyResult, Class entityClass, Integer dbType) {
        // 对象操作交给内置拦截器，避免重复加条件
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
        String tenantId = currentTenantId(); // 从登录态/SecurityContext/ThreadLocal 取
        if (tenantId == null) {
            return sqlToyResult;
        }
        String sql = sqlToyResult.getSql();
        // 用掩码串判断是否已带租户条件，避免把字符串字面量里的 tenant_id 误判为已过滤（内置实现同口径）
        String masked = SqlConfigParseUtils.maskLiterals(sql, false);
        if (StringUtil.matches(masked, "(?i)\\Wtenant_id(\\s*=|\\s+in)")) {
            return sqlToyResult;
        }
        // 值与内置实现一样做单引号转义，防止逃出字面量破坏隔离
        String safe = tenantId.replace("'", "''");
        String condition = (StringUtil.matchIndex(masked, "(?i)\\Wwhere\\W") > 0 ? " and " : " where ")
                + "tenant_id='" + safe + "'";
        // insertBeforeTail 是自定义小工具：把条件插到 group by/order by/limit/fetch 之前
        sqlToyResult.setSql(insertBeforeTail(sql, condition));
        return sqlToyResult;
    }
}
```

几个必须注意的点：

- **插入位置**：条件要插在 `group by` / `order by` / `limit` / `offset ... rows` / `fetch first|next` 之前，直接 `sql + " and ..."` 在分页和排序 sql 上会报语法错。内置实现里的 `PAGE_TAIL_PATTERN` 和定位逻辑可以直接照抄。
- **值转义**：租户值来自登录态或外部系统编码，拼进字面量前必须把 `'` 转成 `''`。
- **参数形态**：拦截器拿到的 `sqlToyResult` 里 `?` 与 `paramsValue` 已按位置对齐，往中间插条件再手工插参数极易错位；需要绑定参数时，优先考虑把条件写在 sql 里（见下一条）。
- **saveOrUpdate 的 merge into**：Oracle 等库的 `merge into ... on (...)` 中，租户字段不能出现在 update set 里，自定义实现需要重写 `tenantFieldNames(...)` 回调。

**另一条更直观的路：条件写在 sql 里，显式传参**

```xml
<sql id="order_search">
    select t.order_id, t.tenant_id, t.amount
    from t_order t
    where 1=1
    #[and t.tenant_id = :tenantId]
    #[and t.create_time >= :beginTime]
</sql>
```

由 Service 层把当前登录租户显式传给 `tenantId`。条件形态固定、易于 code review，也不用担心 sql 改写位置；拦截器更适合"所有 sql 都必须带、兜底不能漏"的场景。两种方式可以并存：内置拦截器管对象操作，自定义拦截器和显式传参管复杂 sql。
