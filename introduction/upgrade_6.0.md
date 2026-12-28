# 6.0 升级指南

从 5.6.x 升级到 6.0 线（当前 6.0.24）的变更点与注意事项。变更内容均对照 6.0 源码核实。

## 一、环境要求

| 项 | 要求 |
| --- | --- |
| JDK | **17+**（面向 Spring Boot 3/4）；JDK 8 项目请使用 `5.6.104.jre8`（独立分支维护，已同步至 6.0.24 核心，含本指南第二/三节的 API 与包变更，支持 quickvo-maven-plugin 插件） |
| 依赖坐标 | 不变：`com.sagframe:sagacity-sqltoy`（及 spring / spring-starter / solon-plugin），仅版本号升级为 6.0.24；Quarkus 用户另加 `sagacity-sqltoy-quarkus:1.0.7`（扩展独立版本线） |
| 配置参数 | `spring.sqltoy.*` 在 6.0.2 的 58 个参数基础上新增 2 个：`realDialectFirst`（6.0.3 新增）、`ddlLowerOrUpper`（6.0.3 起暴露为 starter 属性），其余参数无增减（后续版本新增参数见下文各版本章节，均为可选项），存量配置无需调整 |

## 二、API 变更（需要改代码）

| 变更点 | 5.6.x | 6.0.x |
| --- | --- | --- |
| 并行查询 | `lightDao.parallQuery(List<ParallQuery>, ...)` | `lightDao.parallelQuery(List<ParallelQuery>, ...)`（模型类同步更名 `ParallQuery` → `ParallelQuery`） |
| 连接反调 | `doConnection(Connection conn, Integer dbType, String dialect)` | `doConnection(Connection conn, DBProfile profile)`——`DBProfile` 提供完整的数据库执行档案 |

`DBProfile`（`org.sagacity.sqltoy.model.DBProfile`）提供：`getDbType()` / `getDialect()` / `getUrl()` / `getProductName()` / `getMajorVersion()`，以及 `isMysqlFamily()` / `isOracleFamily()` / `isOceanBase()` / `isBackslashEscape()` 等便捷判断，详见[其他特性](/tools/other_features.md)。

> 其余高频 API（LightDao 其余 71 个方法名、共 109 个声明，Link 链式 API、QueryExecutor/EntityQuery/EntityUpdate、既有配置参数）**均无变化**，升级成本主要集中在上面两处。

## 三、包结构调整（引用了框架内部类时需调整 import）

| 类 | 5.6.x 位置 | 6.0.x 位置 |
| --- | --- | --- |
| `PageOptimizeUtils` | `dialect.utils` | `dialect` |
| `ParallelUtils` | `utils` | `dialect.executor` |
| `QueryExecutorBuilder` | `utils` | `dialect` |
| `CrossDbAdapter` | `plugins` | `dialect` |
| `MacroIfLogic` | `utils` | `config` |
| `ParamFilterUtils` | `utils` | `config`（更名为 `ParamFilterProcessor`） |
| `TranslateUtils` | `utils` | `translate` |
| `HttpClientUtils` | `utils` | `plugins.nosql` |
| `MongoElasticUtils` | `utils` | `plugins.nosql`（更名为 `MongoElasticOperations`） |
| `SavePKStrategy` | `dialect.model` | `model` |

## 四、新增能力

- **SAP HANA 方言**：方言总数达到 24 种，见[支持的数据库](/introduction/db_list.md)；
- 内部模型补强：`ExecuteParams`、`ResultColumnMeta` 等（框架内部使用，不影响既有 API）。

> 更完整的版本演进细节可参阅源码仓库的 `sqltoy-orm-core/changelog.md`。

## 五、6.0.3 更新说明

6.0.3 在 6.0.2 基础上进一步增强，均为**增量能力，无需改动既有代码**：

**SQL 方言体系**

- `<sql>` 元素新增 `dialect` 属性：声明本条 sql 按指定方言形态解析固化，加载时按该方言做函数/保留字转换；执行期当前库方言与声明一致时跳过转换，不一致时惰性转换适配（`mql`/`eql` 不支持），详见[方言自适配与函数扩展](/dialect/sqltoy_function.md)；
- 新增 `spring.sqltoy.realDialectFirst` 配置（默认 `false`）：开启后 sqlId 方言变体查找优先按**连接探测的真实方言**（`DBProfile.realDialect`，典型如 OceanBase 按 mysql 方言配置、代理库场景），真实方言变体不存在时回退原配置方言查找链。

**POJO 生成 DDL（详见[POJO生成表结构DDL](/primarykey/sqltoy_ddl.md)）**

- 新增 `@Partition` / `@PartitionDef` / `@MppTable` 实体注解：描述表分区策略与 MPP 分析库（ClickHouse/Doris/StarRocks）表引擎元数据，配合 quickvo 依据数据库分区/表定义自动产生；
- 建表语句自动渲染 `PARTITION BY` 分区子句（RANGE/LIST/HASH/RANGE COLUMNS/LIST COLUMNS 及分区明细）；
- 新增 Doris、StarRocks、ClickHouse、DB2、HANA、SQLite 专用 DDL 生成器（此前 Doris/StarRocks 复用 MySQL 生成器，其余落入默认生成器）；
- `@Foreign` 外键的 `deleteRestict`/`updateRestict` 支持完整参照动作（`ReferentialAction`：CASCADE/RESTRICT/SET_NULL/NO_ACTION/SET_DEFAULT），并按数据库兼容性自动裁剪；
- JSON 列类型按数据库降级承载（HANA→NCLOB、SQL Server→NVARCHAR(MAX)、DB2/Oracle11→CLOB）。

**修复与优化**

- 分库分表并行执行：`ShardingResult` 新增 `cause` 字段保留原始异常，全局回滚抛出的异常携带根因堆栈；`@Sharding.maxConcurrents` 语义修正（0 表示不限制、1 表示串行）；
- `executeSql`/`batchUpdateByJdbc` 手动提交场景失败时强制回滚，`autoCommit` 恢复移入 finally，避免异常连接带着被改写的提交方式归还连接池；
- 查询结果映射：`number-format` 格式化后的带千分位逗号数值（如 `8,888.0000`）再映射到数值属性时自动剥离分组逗号；
- sqlserver 分页 WITH 部分剥离置前、union 派生表包装拼接顺序修复。

## 六、6.0.4 更新说明

6.0.4 在 6.0.3 基础上进一步增强，同样为**增量能力，无需改动既有代码**：

**缓存翻译 rest 模式认证增强（详见[缓存翻译使用](/quickstart/translates.md)）**

- `rest-translate` / `rest-checker` / `rest-increment-checker` 新增 `auth-type` 认证模式：`basic`（默认，兼容既有 `username`/`password`）与 `jwt`；
- jwt 获取 token 三种方式三选一（同配按优先级生效）：`token-url` 登录接口表单提交 username/password 获取 token（响应 json 按 `token-path` 提取，支持 `data.token` 点路径）并缓存、`token-secure-key` 本地自签名 jwt（支持 HS256/384/512 共享密钥与 RS256/384/512 的 PKCS#8 私钥，无需登录接口）、`authorization` 直接配置静态长效 token；
- 配套 `token-header`（默认 `Authorization`）、`token-prefix`（默认 `Bearer`，设为 `none` 发裸 token）、`token-expire`（默认 1800 秒，响应含 `expires_in` 时以响应为准）；token 缓存复用、临近过期自动刷新、请求遇 401 自动失效重登（或重新签名）并重试一次。

**跨数据库函数适配完善（详见[方言自适配与函数扩展](/dialect/sqltoy_function.md)）**

- 新增源函数识别：`nvl2(a,b,c)`（非 oracle 系转 case when 判空）、单参 `isnull(x)`（mysql 返回 0/1 语义）、`sys_timestamp`（oracle 系透传、mysql 系保留小数秒精度、sqlserver 用 sysdatetime）、`strpos(str,sub)`（pg 系/clickhouse 透传，其余转 instr）、`substr(s,-n)` 负起点、`curdate()`/`CURRENT_DATE` 新函数类（oracle 系转 `TRUNC(CURRENT_DATE)`，db2 用 CURRENT DATE 关键字体，sqlite 取本地时钟）；
- `group_concat`/`listagg`/`string_agg` 支持 `within group (order by ...)` 尾部子句、参数内嵌 order by 与 DISTINCT 前缀识别；
- `datediff(month,...)` 月差口径统一为年月分量差（不再按 oracle MONTHS_BETWEEN 小数口径注册）；`to_char` 转 sqlserver 改以 FORMAT 承担，修复大写格式 token（如 `YYYY-MM-DD HH24:MI:SS`）的错值；sqlite 目标 `now()`/`CURRENT_DATE`/`CURRENT_TIMESTAMP` 统一取本地时钟。

**修复**

- 修复 SubStr 负起点与 mysql 契约偏离的静默错值（pg 系/sqlserver/h2/db2/hana 四处：起点算出小于 1 时统一返回空串）；
- 修复无分钟格式（如 `yyyy-MM-dd HH`）的独立 HH 时间 token 在 pg/oracle 系按 12 小时制解释导致分桶边界错乱的问题。

**配套工具**

- 配套的 quickvo-maven-plugin 升级至 **2.0.2**。

## 七、6.0.5 更新说明

6.0.5 在 6.0.4 基础上进一步增强，同样为**增量能力，无需改动既有代码**：

**新增数据库支持（方言总数 24 → 25，详见[支持的数据库](/introduction/db_list.md)）**

- **瀚高 HighGo**：PG12 内核 + oracle 兼容层，SQL 生成层复用 PostgreSQL 系（`HighgoDialect extends PostgreSqlDialect`），差异集中在函数面（无 `uuid()`/`gen_random_uuid()` 但有 `sys_guid()`、`last_day`/`add_months`/`trunc` 原生、无 `listagg` 而 `string_agg` 原生），由函数适配器 HIGHGO 分支承担；同时支持官方驱动 URL `jdbc:highgo://` 与 vanilla pg 驱动（经 `version()` 内核探测区分）。

**跨数据库函数适配完善（详见[方言自适配与函数扩展](/dialect/sqltoy_function.md)）**

- 新增 11 个函数类（均默认注册进 default）：`find_in_set`、`uuid`（唯一 id 生成）、`year/month/day` 分量提取、`last_day/eomonth`、`add_months`、`date_add/date_sub/dateadd` 日期区间加减、`left/right`、`lpad/rpad`、`extract/date_part`、`trunc/date_trunc` 日期截断、`mod` 取模；
- 既有函数源拼写扩充：`instr` 补 `locate/posstr`、`length` 补 `character_length/octet_length`、`now` 补 `current_timestamp`、`if` 补 `iif`、`substr` 补 `mid`、`to_date` 补 `str_to_date`；
- 均经多数据库真库探针验证，无法安全转换的形态保持"响亮保留"（原样交目标库报错），避免静默错值。

**主键插入返回值转小写（PostgreSQL 系）**

- 单行插入返回主键值时的主键列名大小写转换（`getReturnPrimaryKeyColumnCase`）由原仅 PostgreSQL/PostgreSQL14 扩展到 **PG 折叠家族**全量：OpenGauss、GaussDB、MogDB、Vastbase、StarDB、Oscar、Kingbase、HighGo 一并转小写。原因：`getGeneratedKeys` 列提示在 PG 折叠内核上大小写敏感（如 opengauss/vastbase/highgo 的 "ID"/"Id" 报 column does not exist、kingbase 混合大小写报错），转小写对全家族安全；mysql 系/tidb/oceanbase/sqlserver/db2/dm/oracle 维持 DEFAULT（驱动忽略提示或折叠一致）。仍可通过 `dialectReturnPrimaryColumnCase` 配置按方言覆盖。

**其他优化与修复**

- 修复串首裸函数永不转换的缺陷（整条 sql 即函数表达式时适配正则 `\W(函数名)\(` 恒不命中，入口加空格哨兵）；
- 补齐 HIGHGO/H2/SQLITE 的 TO_DATE/TO_TIMESTAMP cast 族处理。

## 八、6.0.6 更新说明

6.0.6 在 6.0.5 基础上进一步增强，同样为**增量能力，无需改动既有代码**：

**虚表宏 @virtualTable()（详见[方言自适配与函数扩展](/dialect/sqltoy_function.md)）**

- 解决"select 常量行 union 真实查询"类 sql（字典下拉兜底行、报表固定合计行等）跨数据库无法统一编写的问题：oracle/db2/hana 必须挂伪表（`from dual` / `from sysibm.sysdummy1` / `from dummy`），而 mysql/pg/sqlserver 等原生支持无 from 的 select（写 `from dual` 反而语法错）；
- 统一写法：`select '0' id,'全局公共' name @virtualTable() union select id,name from t`，sql 解析期按方言自动展开——oracle 系（oracle/oracle11/dm/oceanbase）→ `from dual`、db2 → `from sysibm.sysdummy1`、hana → `from dummy`、其余方言直接剔除；
- 兼容别名 `@dual()` / `@dummyTable()`，三名等价、大小写不敏感、括号内空白容错；同一条 sql 可出现多次（每个常量 select 各写一个）；
- xml 配置 sql、`@Sql` 注解 sql、代码 sql（`findBySql` 等）同样有效（统一解析管线）；不含宏的 sql 零影响（含 `@` 的普通 sql 如 email 不受影响）；
- 展开发生在解析期并随 SqlToyConfig 固化（与函数/保留字转换同一时机），运行期零开销；`realDialectFirst` 场景宏按解析方言展开，运行期惰性层不再重复展开。

**配套工具**

- 配套的 quickvo-maven-plugin 升级至 **2.0.3**。

## 九、6.0.7 更新说明

6.0.7 在 6.0.6 基础上进一步增强，同样为**增量能力，无需改动既有代码**：

**JSON 库可插拔（JsonProvider SPI）**

- sqltoy 不再硬绑 fastjson2：JSON/JSONB 列映射、缓存翻译的 rest/service 路径、以及 Elasticsearch 全栈（含 jwt 认证）统一改为委托 `org.sagacity.sqltoy.plugins.json.JsonProvider`，内置 fastjson2 / jackson3（`tools.jackson`）/ jackson2（`com.fasterxml`）三个实现；
- 解析顺序为 `spring.sqltoy.jsonProvider` 显式配置 > classpath 自动探测 fastjson2 → jackson3 → jackson2。fastjson2 居首是为了让此前就跑通 JSON 列的存量项目行为完全不变；
- 配置取值支持内置别名 `fastjson2` / `jackson3` / `jackson2`（大小写、连字符、首尾空格不敏感），或自定义实现的全限定类名；
- 探测到的候选须先通过一次冒烟解析才被采纳——库在 classpath 上并不等于可用（例如 jackson3 的 databind 需要 `jackson-annotations` 2.20+，与 jackson2 共存时旧版本会在冲突仲裁中胜出并抛 `NoSuchFieldError: POJO`），不可用时记 WARN 并降级到下一个候选，marker 类不存在时静默跳过；
- 启动期即尝试初始化：显式配置非法或不可用时**直接失败并保留根因**（不静默回落，否则配置形同虚设）；仅缺可用 JSON 库时只记 WARN、不阻断启动——**不用 JSON 列与 ES 特性的项目现在无需引入任何 JSON 库**，触及 JSON 功能时才抛出带明确指引的异常，替代原先的 `NoClassDefFoundError`；
- core 的 jackson2 / jackson3 依赖均为 `provided + optional`，不传递给使用方；
- 详见[配置说明](/config/sqltoy_config.md)与 [Elasticsearch](/nosql/sqltoy_elasticsearch.md)。

**字段名列表拼接宏 @joinFields()（详见[补充说明：标签与表达式参考](/appendix/tags.md)）**

- 面向页面配置化的报表与接口服务：由配置决定 `select` / `group by` / `order by` 的列。写法 `@joinFields(:fields,default)`，也可在 sql 里直写位置参数形态 `@joinFields(?,default)`——它与 `@value` 处于同一处理位置，命名参数转成 `?` 后两种写法完全等价，被消费的参数会从参数集合中剔除、不影响其余 `?` 的对位；
- `fields` 为 null、空集合或全空白时输出 `default`；`default` 取自 sql 文本（开发者编写，可信）原样输出、不做标识符校验，因此可写 `t.*` 或 `sum(t.amount)`，含逗号或括号时用 `{}`、`''` 或 `""` 包裹；未提供 `default` 则输出空串；
- 入参归一：单个字符串或长度为 1 的数组按逗号切割（页面多选常序列化成 `["a,b,c"]`），长度大于 1 时元素即字段、不做二次切割，因此 `["a,b","c"]` 会因 `"a,b"` 非法而报错，而不是被静默拆成三个字段；空白段跳过以容忍尾逗号；
- 安全：字段名走字符白名单（字母含中文、数字、下划线，最多三段点号限定 `schema.table.column`），显式排除 `$` 与 `#`（与自身的 `#[]` 动态段和 `${}`/`#{}` 参数占位冲突）以及空白、引号、括号、分号、逗号、注释符、反斜杠；非法值直接抛异常并带上具体值，不做静默清洗（经 DAO 层会被包装成 `DataAccessException`，捕获时取根因）；
- 合法字段按方言仅对**保留字**加引用符（mysql 系反引号、oracle/pg 系双引号、sqlserver 方括号），非保留字保持裸标识符，以规避 oracle/pg 上引号引入的大小写敏感；点号限定名逐段处理，`t.order` 的列段同样会被引用；
- **前提**：保留字引用依赖 `spring.sqltoy.reservedWords` 配置，而该配置**无默认值**；未配置时保留字集合为空、`convertWord` 原样返回不加引用符，字段列表含保留字（`order`/`desc`/`level`/`group` 等）会产出裸标识符并被数据库拒绝——PostgreSQL、MySQL 9、SQL Server 2025 三库实测均报语法错误；
- 只受理纯标识符，`sum(col)`、`col as alias` 这类表达式仍用 `@value`（安全自负）；运算符写法（`a % b`、`a || b`）不是函数调用，同样不在受理范围；
- 已在 PostgreSQL、MySQL 9、SQL Server 2025 三个真实数据库上完成端到端验证（普通列、default 回退、group by 聚合、保留字列、注入拦截）。

**`#[]` 剔除后自动清理括号组内悬挂的 and/or**

- 形如 `#[and ( #[t.a=:a] #[or t.b=:b] )]` 的写法，在 `a` 为 null 时既往会展开成 `and ( or t.b=:b )` 的残缺 SQL；现剔除完成后统一清理括号内 trim 后的、以 `and`/`or` 开头或结尾的悬挂连接符，使括号组各成员可独立可选（`and|or` 后紧跟 `\s+` 或 `)` 才命中，`( order by ...)` 这类以 `or` 开头的关键字不受影响），详见[动态 SQL 编写规范](/query/dynamic_sql.md)。

## 十、6.0.8 更新说明

6.0.8 是 6.0 线里**变更最重的一个版本**：lambda 条件体系并入核心、GraalVM AOT 重写。**纯 JVM 运行的项目无需改动代码**；使用 sqltoy-plus 的项目按第 2 条迁移；构建 native 镜像的项目需按第 4 条检查构建环境。

**1. lambda 条件体系并入核心（详见[Lambda 条件查询与更新](/query/lambda_query.md)）**

- 新增包 `org.sagacity.sqltoy.lambda`：`LambdaQuery` / `LambdaUpdate` / `LambdaDelete` + `JoinCol` / `ExcludeCols` / `LambdaFn` / `OuterRef` 等，以实体属性方法引用（`User::getStatus`）表达条件；
- `LightDao` 新增三个 default 工厂 `lambdaQuery/lambdaUpdate/lambdaDelete(Class)`，执行全部由构建器终端完成（`find/getOne/findPage/count/exists/update/delete`），也可 `LambdaQuery.create(entityClass).bind(lightDao)` 先构建后执行；
- **单表只是 join 的退化形态**：不调用 join 步骤即走单表通道（条件转 `EntityQuery`/`EntityUpdate`，复用 `findEntity`/`findPageEntity`/`getCount`/`deleteByQuery`/`updateByQuery` 链路，分片/缓存翻译/加解密脱敏/租户过滤全部继承）；调用 `leftJoin/rightJoin/innerJoin` + `on` 即切换 join 通道（生成完整 SQL 走 `find`/`findPage`/`getCount`，支持 `select/selectAll(ExcludeCols...)/JoinCol.of|avg|count|sum|min|max|distinct().as()`、CTE/`@fast` 下推/UNION）；
- 行为差异（**需要留意**）：`getOne()` 严格语义——0 条返回 null、多于 1 条抛 `DataAccessException`（不再静默取第一条）；按条件 `update/delete` 无任何 where 时默认抛异常，需显式 `matchAll()` 放行；
- 条件参数名由 sqltoy-plus 的 `type.valuePairs.MPG1` 形式改为全构建器唯一且跨嵌套共享序号的 `:p1…:pN`——**断言 SQL 文本的单元测试需同步**；`having`/`inSql` 的外部参数请避开 `p` + 纯数字形式；
- 值过滤由 sqltoy-plus 的全局静态策略改为**构建器实例级** `valueFilter(...)`（默认滤 null，须在添加条件之前设置）；
- `LambdaUpdate.setExpr(字段, 表达式[, value])` 支持基于字段当前值的表达式更新（如 `setExpr(User::getLoginCount, "loginCount + 1")`），复用 `updateByQuery` 既有的"字段=表达式"形态。

**2. 自 sqltoy-plus 迁移清单**

| 迁移点 | 动作 |
| --- | --- |
| 依赖 | 移除 `sqltoy-plus` 依赖（能力已内置 core），不再需要 `@EnableSqlToyPlus` 与映射策略 Bean |
| import | `com.sagframe.sagacity.sqltoy.plus.*` → `org.sagacity.sqltoy.lambda.*` |
| 类名 | `LambdaQueryWrapper`/`LambdaUpdateWrapper` → `LambdaQuery`/`LambdaUpdate`；`LambdaColumn` → `JoinCol`；`SFunction` → `LambdaFn`；`FiledNature` → `record FieldNature(entityClass, fieldName)` |
| DAO | `SqlToyPlusDao.findList/findOne/findPage/count/exists/delete/update(wrapper)` → 构建器终端；`SqlToyHelperDao` 已删除 |
| 入口 | `Wrappers.lambdaQuery(cls)` → `LambdaQuery.create(cls)` 或 `lightDao.lambdaQuery(cls)`；`lambdaQueryChain/lambdaUpdateChain` → `lightDao.lambdaQuery/lambdaUpdate` |
| 多表 | `Wrappers.lambdaMultiWrapper(toClass).select(...).from(...)` → `lightDao.lambdaQuery(toClass)[.select(JoinCol...)].from(...).leftJoin(...).on(...)`；`lambdaUpdateMultiWrapper/lambdaDeleteMultiWrapper` → `lightDao.lambdaUpdate/lambdaDelete` + join 步骤 |
| 参数名 | `type.valuePairs.MPG1` → `:p1…` |
| 字符串 wrapper | `QueryWrapper` 等不再提供：单表字符串条件用 `EntityQuery`，复杂动态用 SQL 模式 |

> 更完整的字段级对照见 [Lambda 条件查询与更新 · 九、自 sqltoy-plus 迁移对照](/query/lambda_query.md)。

**3. 多表 join 更新与删除**

join 更新/删除并入 `lambdaUpdate()/lambdaDelete()`（与查询同款"不调 join 即单表"判定）：join 更新生成 `UPDATE 主表 别名 JOIN ... SET 别名.字段=:p WHERE ...`、join 删除生成 `DELETE 别名[,...] FROM 主表 别名 JOIN ... WHERE ...`（`deleteTables` 缺省主表），均经 `executeSql` 执行。关系型库采用可移植的 EXISTS-over-derived 改写，已在 mysql/postgresql/sqlserver/oracle/db2 等真库验证；clickhouse/doris/starrocks 等无事务性行级 DML 能力的库不支持。**整对象并入更新不支持 join 通道**（用 `lightDao.update(entity)`）。

**4. GraalVM native / AOT 重写（详见[GraalVM Native Image 指引](/tools/graalvm_native.md)）**

- 修复 5.6 以来 **AOT 实体反射 hints 恒为空**的缺陷：AOT 期 Spring 不注册 `BeanPostProcessor`、不预实例化单例，原先从 `getBean` 拿到的 `SqlToyContextProperties` 是未绑定的空实例，导致实体 hints 全丢；现改为经 `Binder` 从 `Environment` 直接绑定 `spring.sqltoy` 配置，按 `packagesToScan`/`annotatedClasses` 用 `EntityScanner` 扫描实体。**native 场景必须配置 `packagesToScan`**；
- 按配置**动态注册**：资源 pattern（`sqlResourcesDir` 多目录/`sqlResources`/`translateConfig`/密钥文件）、15 类扩展点反射（`unifyFieldsHandler`、`typeHandler`、`sqlInterceptors`、`sqlFormater`、`translateCacheManager`、`dataSourceSelector`、`connectionFactory`、`fieldsSecureProvider`、`desensitizeProvider`、`customFilterHandler`、`overTimeSqlHandler`、`dialectDDLGenerator`、`firstBizCodeTrace`、`dynamicCacheFetch`、`dynamicFecthCacheManager`）、经 `FunctionUtils.resolveFunctionClassNames` 解析后的 `functionConverts` 函数类、`lambda` 的 `SerializedLambda`/镜像类序列化，以及 XML 解析反射赋值的 8 个模型类（unpivot/环比/tree-sort 等标签属性，缺失时会**静默丢失**）；
- 按 **classpath 条件注册**（native 镜像构建期冻结，运行期无法再切换）：`cacheType` 对应的 caffeine/ehcache 管理器、mongo/redis 集成类、JSON 三个 provider、PG 系 `PGobject` 的 5 个驱动同构类（postgresql/opengauss/vastbase/gaussdb/kingbase）、mssql `Geometry`/`Vector`、`oracle.jdbc.OracleTypes`；
- 新增配置 `native-reflection-classes` / `native-reflection-packages`（登记非实体 DTO/VO）与 `native-entity-proxies`（构建期预生成 `updateSaveFetch` 代理，需应用自行引入 `net.bytebuddy:byte-buddy`）；
- starter 的 `sqlToyLazyDao`/`sqlToyDao`/`lightDao`/`sqlToyCRUDService` 四个 `@Bean` 返回类型由接口改为**具体实现类**并显式 `@ConditionalOnMissingBean(接口.class)`：Spring AOT 按声明类型预判 bean 类型，接口声明会使事务 CGLIB 代理无法在构建期预生成，native 运行期报 "CGLIB runtime enhancement not supported on native image"；应用侧如有"接口返回类型 + `initMethod`"的 `@Bean`，同样应改为具体类型声明；
- **构建环境要求 GraalVM 25+**（实测矩阵：17 与 23 不识别新版 reachability-metadata schema，被 native-maven-plugin 直接拒绝；21 不支持 `typeReached` 条件元数据，条件恒真导致 spring-aop 的 AspectJ 序列化条目被误注册；25.0.4 双框架全矩阵验证）；
- 已知限制：`updateSaveFetch` 的 `EntityUpdateCallback` 路径依赖 byte-buddy 运行期生成实体子类，native 下需配置 `native-entity-proxies` 预生成代理，未列出的实体不可用（insert 分支不受影响）。

**5. 配套验证工程**

新增 [sqltoy-aot-verify](https://github.com/sagframe/sqltoy-aot-verify)（spring + solon 双栈共用矩阵，PostgreSQL pgvector + postgis）：覆盖 CRUD × json/vector/geometry 三形态、`functionConverts` 方言转换、ehcache/caffeine 双缓存翻译、`updateSaveFetch` 代理路径、lambda 单表/join/setExpr/matchAll 守卫/删除；JVM 双框架 17/17 PASS，配置 `native-entity-proxies` 后 native 冒烟 17 PASS + 0 KNOWN-LIMITATION。

## 十一、6.0.9 更新说明

6.0.9 以跨库实证修补为主，无破坏性变更，升级只需改版本号。

**1. CTE 物化 hint 按目标库保留/剔除**

`WITH xx AS [NOT] MATERIALIZED (..)` 仅 PostgreSQL 系（含 openGauss/金仓/Vastbase/GAUSSDB/瀚高）原生支持；其余库（mysql/sqlserver/oracle/db2 等）执行时框架在解析期自动剔除 hint——只失去物化优化、不改查询语义，无需再按方言各写一份 sqlId。lambda 侧 `.with(name, q, Boolean.TRUE/FALSE)` 的渲染门禁与之同源（详见[Lambda 条件查询与更新](/query/lambda_query.md)）。

**2. 函数适配真库实证修正**

- `to_char`/`to_date`/`str_to_date` 的裸 `HH` 全库统一为 **24 小时制**口径（小写 `hh` 为 12 小时、`HH24` 恒为 24）——DB2/H2 真库实测原先按 12 小时输出致静默错值；
- `to_date` 目标为 pg 系/HANA/ClickHouse 且格式含时间 token 时自动改写 `to_timestamp`/`toDateTime`，规避时间部分被静默截断（真库实证 pg 的 `to_date` 只返回 date）；
- `trim(from x)`（省略剔除字符形态）在 mysql 9.3 报 1064、oracle 23ai 报 ORA-30000，自动改写为等价的 `trim(x)`/`ltrim`/`rtrim`；
- `substr` 起点 0 统一按"从开头截取"；sqlite 目标下 `mid` 自动转 `substr`（sqlite 原生无 mid）；mysql 的 `left/right(str,0)` 与负数长度按"返回空串"对齐；
- `instr` 支持四参形态 `instr(str,sub,pos,occurrence)`；
- `find_in_set` 比较符扩展为任意位置口径：`=1/=2/>1/<3` 按整数位置表达式改写（原 `>0/=0` 布尔口径族不变）；
- `datediff` 的 oceanbase 并入 oracle 分支（OB oracle 模式租户无 datediff；mysql 模式按约定配 `dialect=mysql`）。

**3. 分页 count 缓存按方言隔离**

`pageOptimize` 的总数缓存键由 sqlId 升级为 `sqlId@dialect`：同一 sql 经 `redoDataSources`/多数据源在不同方言库上执行时，count 结果分别缓存、不再互相串用；`PageOptimizeUtils.remove(sqlId)` 连带清除该 sql 全部方言缓存。配套修复跨库适配自定义 countSql 时直接改写共享 `SqlToyConfig` 实例、污染同 sqlId 后续查询的缺陷。

**4. lambda 条件体系细化**

- 新增 `likeExact/likeExactLeft/likeExactRight`：值中的 `%` 先转义为字面量再按方向补 `%`——用户输入含 `%` 时按普通字符匹配而非被当通配符放大命中范围（`like/likeLeft/likeRight` 语义不变）；
- `setExpr` 表达式引号内含字面量 `?` 时快速失败（更新通道做全量 `?` 文本替换，引号内 `?` 会被误当参数位）；
- 空 groupBy 列与空 having 条件跳过组装（原会生成 `GROUP BY `/`HAVING ` 非法片段）。

**5. 其他**

- SqlScriptLoader 初始化/销毁线程安全加固（标志 volatile 化、方法 synchronized）。

## 十二、6.0.10 更新说明

6.0.10 以**函数跨库适配体系大扩充**与**多库真库实证缺陷修复**为主，并新增 TDengine 方言。**本版有 3 处行为口径变化**（见下文第 7 点），升级前请对照评估；其余均为修复与增强，无需改代码。

**1. 函数跨库适配体系大扩充**（全部经 docker 多库真库对拍实证，新增测试超 300 例；内置函数类 28 → 33 个，完整源名映射表见[方言自适配与函数扩展](/dialect/sqltoy_function.md)）

- 新增五族转换器：`substring_index`（含 pg 写法 `split_part`，负索引与超界语义全保真）、`unix_timestamp` / `from_unixtime` 互逆族（各目标库统一按 MySQL 会话时区口径对齐，Oracle 应用会话命名时区的 DST 规则）、`truncate`（数值截断，oracle `trunc` 反向互转、sqlserver `round(x,d,1)`）、`current_date()` 带括号形态、`week` / `weekday` / `dayofweek` 族（按 MySQL 锚点精确实现，不依赖 sqlserver `@@datefirst` 与 oracle NLS 会话参数，跨库结果一致）；
- 反向方言交叉多源化：源函数拼写不再只认 mysql 形态——`datepart`（sqlserver 习惯）、单参 `to_timestamp`（pg 的 epoch 习惯）、`split_part`、数值 `trunc` 均可被识别转换。

**2. 新增 TDengine 3.3.x 方言**

定位「查询 + 对象插入」：分页 / count / 随机取数走通用路径；时序典型的「自动建子表 + 标签」写入经 sql xml 命名参数透传（`insert into :tb using 超表 tags(...) values(...)`）；读操作忽略行锁并告警。详见[TDengine 时序数据库支持](/dialect/sqltoy_tdengine.md)。

**3. sqlite 方言增强**

`FOR UPDATE` 类锁请求统一降级为普通读（sqlite 单写者模型下锁谓词恒为假，不再抛异常挡住常规测试用法）；日期函数对 TEXT/INTEGER 双形态列运行时判别（修复对 TEXT 列数值化导致 week 族 / `unix_timestamp` 静默错值）。

**4. DB2 无 FROM 常量查询自动补虚表**

`select 99` 类自定义 countSql 自动补 `SYSIBM.SYSDUMMY1`（只认顶层 FROM、字面量内的 from 不误判、已带 `with ur` 不重复追加）。

**5. 分页 count 与多租户修复**（真库实证）

- count 改写器识别 `minus` / `except` / `intersect`（此前不识别致分页记录数静默失真）；
- 分页 count 缓存的 schema/catalog 改为每次从当前连接读取——同一连接池 `setSchema`/`setCatalog` 切换多租户时不再钉死首次会话致 count 串用；
- 并行分页 count 的 SQL 准备（参数求值 + 租户/权限拦截器）移回调用线程完成——普通 ThreadLocal 租户上下文不再丢失（修复前 count 值失真且污染跨租户缓存）；
- 无 where 的实体分页 SQL，租户条件插在 limit / offset rows / fetch first 之前（原拼到 limit 之后报语法错）。

**6. DDL 生成器修复**

DB2 主键列显式 `NOT NULL`（否则建表 SQLCODE=-542）；Doris / StarRocks 的 TIMESTAMP 映射与键模型收口（Doris UNIQUE KEY / StarRocks PRIMARY KEY + hash 分布，键列按键序前置为 schema 有序前缀）；StarRocks PRIMARY 模型键列强制 `NOT NULL`（真库实测报 "primary key column cannot be nullable"）。

**7. ⚠️ 行为口径变化（升级必读）**

1. **`to_timestamp` 单参口径**：Oracle / DM / OB（Oracle 模式）的 `to_timestamp(列/占位符)` 按原生文本解析透传（与 6.0.9 一致），数值字面量（含引号数值）保留 epoch 转换；**epoch 列/占位符场景请改用 `from_unixtime`**（如 `from_unixtime(:epoch)`），否则 Oracle 报 ORA-00932、DM 报 -6118；DB2 保留 epoch 转换（真库实测单参原生解析不可用）；MySQL / PG 系行为不变；
2. **整型文本转换口径收窄**：`BeanUtil` 整型文本转换不再经 Double 中转——越界值（如 `"99999999999"` 转 int 原静默饱和为 2147483647）、NaN（原静默为 0）、`"10d"` 类后缀（原静默解析）现显式抛 NumberFormatException；雪花 ID 等 > 2^53 大整数保精度。**存量数据含越界 / NaN 值时，查询将由"静默错值"变"报错"，升级前请清洗或调整字段类型**；
3. **RSA 字段解密失败抛异常**（6.0.6 引入）：库中未加密历史明文 / 换钥数据会使查询链路硬失败（原静默返回 `""` 与空值不可区分），升级前须完成新密钥重加密迁移或清洗历史数据；加密失败同样抛异常阻断写入（原返回 `""` 落库致原文永久丢失）。

**8. 其他**

Spring Boot fat-jar 重复 sql 加载修复（嵌套 jar 与外层根双命中，`breakWhenSqlRepeat` 默认开启时误阻断启动）；loadAll 级联装配 O(n×m) → O(n+m)；按 Class 对象的两级缓存改用 `ClassValue` 承载（应用类卸载即条目回收）；`CollectionUtil.putBounded` 回收加 CAS 单飞门闩（并发突发不再近乎清空缓存）；分页与随机取数对 union / intersect / except / minus 集合运算语句的派生表包裹修复（CH/Impala 上 limit 只修饰尾部 SELECT 的问题一并修复）；依赖全部升级至当前最新正式版、数据库驱动收口 test 作用域（不再传递给使用方）；废弃方法体系化收口（行为等价、零 API 移除，框架内部不再调用任何废弃方法）。

配套的 quickvo-maven-plugin 升级至 **2.0.6**。

## 十三、6.0.11 更新说明

6.0.11 聚焦**多上下文/热部署场景的资源治理**、**LIKE 转义与 SQL 解析的实证修复**、**Elasticsearch rest5 客户端统一**，并补齐 Solon 插件参数配置。无破坏性 API 变更，但**有 5 处行为变化**（见下文第 5 点），升级前请对照评估。

**1. 多上下文 / 热部署资源治理**

- 翻译缓存管理器（ehcache/caffeine）、动态缓存管理器（FIFO）、主键生成器去 JVM 级共享，随 `SqlToyContext` 实例隔离——多上下文/热部署不再串用数据、互不销毁影响；动态缓存检测线程按需启动；
- 按类/类名的静态缓存统一改 `ClassValue`（BeanUtil/EnumUtil 方法匹配、映射计划、无参构造器、MapperUtils 字段别名、`@Translate` 注解配置）——条目随 Class 卸载回收；`enumClassMap` 改用 TCCL 解析；
- JVM 级静态配置首占口径（`functionConverts`/`keywordSign`）延迟到 initialize 生效，初始化失败自动释放首占权；
- insert/merge 静态 SQL 缓存 key 补齐上下文/连接维度（多上下文、MySQL 与 OceanBase 共存等多数据源场景不再串用 SQL）。

**2. Elasticsearch rest5 客户端统一**

单/多地址/eql 自定义 url 行为一致；连接池 keep-alive 复用、陈旧连接自动重试一次；base path 由 pathPrefix 承载，url 已带 `/_sql`、`/_search` 尾缀自动剥离；**超时与字符集"endpoint 默认 + 语句覆盖"**（eql 显式配置优先，未配置取 ElasticConfig）——修复此前"XML 属性只对单地址生效、charset 完全无效"的静默分叉。

**3. LIKE 转义与 SQL 解析**

- 新增 `<like>` 过滤元素：`mode`（both/left/right）、`escape-mode`（raw/legacy）、`escape-percent`、`append-str`（详见[动态 SQL 规范](/query/dynamic_sql.md)）；统一 LIKE 转义并按方言追加正确的 ESCAPE 子句；
- like 参数计数忽略字面量内 `?`；反斜杠奇偶判定区分通配符 `%` 与字面量 `%`；lambda like 族补 `%` 前先双写反斜杠——过滤器链/lambda/中央解析链三方口径统一（H2 真库矩阵验证）；
- SQL 解析反斜杠方言体系：CTE 括号配对、函数参数切分按方言区分 `\'` 转义语义；`hasOrderBy` 不再把排序表达式自带括号误判为无排序。

**4. Solon 插件与虚表宏**

- `solon.sqltoy.jsonProvider` 新增；`taskExecutor` 线程池 8 项参数全部生效（未配置构建专属池、显式 `none` 不建池）；`DbManager` 上下文切换加固；
- `@virtualTable()` 兼容前置 from 写法（`select 1 from @virtualTable()` 在伪表族只输出一个 from、无 from 族连 from 一并剔除）。

**5. ⚠️ 行为变化（升级必读）**

1. **Short/Byte 整型文本口径**：与 Integer/Long 同口径（`toIntegerText` 归一后精确解析），越界 / NaN / 非法后缀显式抛 NumberFormatException，不再静默回绕或抛裸异常——存量数据含越界值时请先清洗；
2. **`functionConverts` / `keywordSign` 需在 initialize 前配置**：运行中调用 setter 不再即时改变 JVM 全局（后初始化上下文携带不同配置时告警并忽略）；
3. **翻译缓存管理器的 `cacheManager` 字段由 static 改为实例字段**：已编译的第三方子类需重新编译（接口与公共方法不变，显式注入 `translateCacheManager` 的语义不变）；
4. **Solon 默认线程池**：未配置 targetPoolName 时构建专属命名线程池（替代原 commonPool 兜底，不与并行流争抢）；显式 `none` 不建池；
5. **`@loop` / `@secure-loop` 空白过滤**：循环内引用集合（`:ids[i]`、`:items[i].prop`）的 null/空白元素现在跳过整个迭代（与循环变量同口径）——`#[..] or #[..]` 模式不再残留孤立连接符。

**6. 其他**

JWT token 缓存过期主动清理 + 容量上限（修复刷新窗口内旧 token 无法覆盖）；DATE/TIME/TIMESTAMP 字符串参数解析失败改为带值上下文的明确异常；Boot fat-jar 嵌套根按原始/URL 编码双形态比对（空格/中文路径不再重复加载阻断启动）；分页/随机取数对集合运算语句的派生表包裹、租户拦截器分页尾缀等系列修复（完整列表见源码仓库 changelog v6.0.11）。

配套的 quickvo-maven-plugin 升级至 **2.0.7**。

## 十四、6.0.12 更新说明

6.0.12 延续无破坏性变更路线，升级只需改版本号。

**1. 单实体对象化 updateFetch**

`LightDao`/`SqlToyDao`/`SqlToyLazyDao` 新增单实体重载 `updateFetch(entity, callback)`：按实体唯一属性锁查询→回调内修改→**只更新、不插入**，记录不存在返回 `null`（原集合形态的"不存在则插入"语义不变）。适合库存扣减、余额支付这类"查一行、改一行"的短交互场景，用法与注意事项见[对象 CRUD 第十一章](/crud/sqltoy_crud.md)。

**2. lambda 编程式缓存翻译**

lambda 查询此前只能靠实体上的 `@Translate` 注解做缓存翻译；6.0.12 起支持**按查询临时声明**（`.translate(...)`），注解式与编程式可共存。**编程式翻译不受通道切换影响**：单表通道自动补查询列，join/SQL 通道支持结果列原地翻译，用法见[Lambda 第六章之二](/query/lambda_query.md)。

**3. 数组/集合字段与参数体系**

- 实体支持数组/集合字段：解析期提取**元素组件类型**（定型数组取组件类，`List`/`Set` 取泛型实参；`byte[]` 按二进制语义处理、不提取），配合 `nativeType` 解析期归一特殊类型族（json/jsonb/bson/vector/geometry 等）上调 JDBC 类型；
- 数组/集合参数在 SQL 日志拟合中按**元素列表**渲染（比较位置的分派已启用）。

**4. geometry 族 DDL 类型按目标库匹配转化**

DDL 生成时 `nativeType` 与目标库几何类型匹配则直接采用（保留 `geometry(Point,4326)` 这类精度形态）；pg 内核系外部拼写归一（仅 geometry/geography 认定），与 `specialCastType` 同口径。

## 十五、6.0.13 更新说明

6.0.13 无 API 破坏，但**有 3 处产物可见的行为变更**（见本节第 6 条），升级后请对树形排序、环比/反转计算、级联映射做回归。

**1. 树形与集合计算由 O(n²) 改 O(n)**

`CollectionUtil.sortTreeList` 的根节点提取与子节点挂接改为按 pid 分组、前序一次挂接；`TreeDataSort` 逐层汇总找父节点改为"先向前探测 16 行、未命中再建 id 索引"；数据旋转单类别列建立"类别文本→下标集合"索引。前序顺序、兄弟顺序、同一 id 只挂一次均与原先一致；索引只对"文本相同即相等"的常规 JDK 不可变类型启用，命中后仍逐项复核，遇非常规类型自动退回全扫描。

**2. 树形 id/pid 取值类型容错**

根节点判定与父子挂接改为宽松比较（类型相同按 equals、类型不同按文本），修复 **id 为 bigint 而 pid 为 int 时整批数据被当作根节点、树形结构与逐层汇总实际不发生**的静默错误。取不到根节点、节点 id 为 null 由无说明的越界/空指针改为带说明的 `IllegalArgumentException`；挂不到树的行（成环/父不存在）仍按既有行为丢弃，但给出告警。

**3. 复合键消除拼接歧义**

多列 link 键、行转列类别判重键、一对多分组键、in 参数判重键，一律由"各列文本拼接"改为"逐列文本组成的列表"。修复值含下划线/逗号时不同组合撞键（如 `(1,23)` 与 `(12,3)` 被判为同一类别导致数据列丢失、一对多级联主对象分组错乱）。null 仍按字符串 `"null"` 处理，按文本比较的语义不变。

**4. 排序不再因混合类型抛异常**

`ResultUtils.sortList` 与 `CollectionUtil.compareValue` 改为按**当前比较对**判型：两侧同类型才走类型化比较，否则退回文本比较（长度优先）。原实现仅由首个非空值定死类型后无条件强转，同一列混有字符串与数字即 `ClassCastException`；同构列结果逐字不变。

**5. MapperUtils 映射修复与缓存收口**

- 修复三处丢值/异常：目标类型是接口时 `getSuperclass()` 为 null 导致遍历父类抛空指针；值已是字段类型的子类/实现时被静默丢弃（`Map←HashMap`、`Number←Integer`、`Object←String`、raw `List←ArrayList`）；递归映射无结果（`Locale`、集合等无成对 get/set 属性的类）而值可赋值时兜底直赋；
- **副本语义承诺**：值类型与字段类型相同时仍走递归映射产生**独立副本**（映射结果不与源对象共用嵌套对象），仅严格子类或字段类型无无参构造（不可变对象、非静态内部类）时直赋；
- 缓存与正则（不改变取值结果）：枚举转换按原始 key 文本记忆命中结果、getter 缓存键简化、setter 元数据与原始参数类型缓存、`@fast` 与 `splitRegex` 正则预编译。

**6. 行为变更（升级需回归）**

| 变更点 | 原行为 | 现行为 |
| --- | --- | --- |
| 负数 `end-row` / `end-column` | 差 1，指向倒数第二行/列 | Python 式从末尾计，`-1` 即最后一行/列，与 `${dataWidth}-x` 表达式一致 |
| `reverse` 反转交换次数 | 偶数长度漏换最中间一对，**2 行时完全不反转** | 取区间长度的一半，正确反转 |
| `rows-chain-relative` 首/末行 | 默认 `group-size=1` 时该行恒为默认值/null | 升序末行、降序首行参与计算（`groupSize=2` 结果不变） |

另有三处边界收敛：`groupSize>=3` 且首/末分组不完整时跳过该组（原先取到区间外的行抛越界）；`relative-index` 超出 `[0, groupSize)` 时跳过并给出一次性 warn 告警（原为静默跳过，表现为少算值）；起止行之间无数据致 `group-size=0` 的**死循环**已修复（钳到 1）。

## 十六、6.0.14 更新说明

仅一处功能补齐，**无 core 改动、无依赖变更**。

**solon 插件 `@Db` 支持注入 `SqlToyDao`**

`DbManager` 新增按数据源缓存的 `getSqlToyDao`（上下文切换时随其余缓存一并清空），`SqlToyDbInjector` 补齐 `SqlToyDao` 注入分支。此前 `@Db` 仅支持 `SqlToyLazyDao` / `LightDao` / `SqlToyCRUDService`。

```java
@Db
private SqlToyDao sqlToyDao;
```

JDK 8 线对应 **5.6.100.jre8**，同步本版内容，并补齐了 spring-boot-starter 的 `SqlToyDao` bean（Boot2 用户可直接 `@Autowired SqlToyDao`）。

## 十七、6.0.15 更新说明

两个新增配置（**默认关闭/空，零行为变化**）+ 依赖例行升级；无 API 变更、无行为变更，存量项目升级零动作。

**1. `ignore-entity-schema`：切库部署忽略实体 schema**

实体常用 `@Entity(schema="xxx")` 或 `tableName="schema.table"` 把源库 schema 固化进框架生成的 SQL，切库后 schema 对不上即报"表不存在"。开启后解析期直接剥离，对象操作、级联、分表、lambda join、autoDDL 存在性检查与外键排序统一走**连接默认 schema**；多租户按连接切 schema 的场景同样适用。只影响实体注解，手写 SQL 需自行调整。完整说明见[换库迁移适配指引](/introduction/db_migration.md)。

```yaml
spring:
   sqltoy:
      ignore-entity-schema: true   # solon: solon.sqltoy.ignoreEntitySchema
```

**2. `distribute-id-key-namespace`：分布式 ID 计数 key 命名空间**

多应用/多库共用同一个 Redis 时，隔离同名表的计数器。最终 key 形态 `SQLTOY_GL_ID:<namespace>:<tableName>[:<signature>]`（`SQLTOY_GL_ID:` 为固定框架标签，不被替代）；空命名空间保持历史 key 不变。完整说明见[分布式 ID 命名空间](/primarykey/distribute_id_namespace.md)。

```yaml
spring:
   sqltoy:
      distribute-id-key-namespace: db1   # solon: solon.sqltoy.distributeIdKeyNamespace
```

**3. 依赖例行升级**

- `solon` 4.1.1 → 4.2.0（solon-plugin；redisx 1.8.6 不变）；
- `clickhouse-jdbc` 0.11.2 → 0.11.3（test scope 冒烟驱动）；
- `vastbase-jdbc` 保持 2.16.1v：2.17.1p 起上游把整个 `org.postgresql.*` 类集内嵌进驱动 jar，会遮蔽真正的 postgresql 驱动，待上游恢复独立包名后再升级；
- 其余依赖经 Maven Central 核对均已是最新正式版。

## 十八、6.0.16 更新说明

本版有**一处破坏性 API 变更、一处默认值调整、一个新平台要求**，其余均为修复；无 SQL 语义变化。

**1. Quarkus 正式扩展（新模块，要求 Java 21）**

新增 `sagacity-sqltoy-quarkus`（runtime）与 `sagacity-sqltoy-quarkus-deployment`（deployment）两个构件，走**独立版本线**（首发 `1.0.0`，不与 core 版本号同步），编译基线 Quarkus 4.0.1 / **Java 21**；Quarkus 3.x LTS（Java 17）未适配。Spring / Solon 项目零动作，只是多了一个可选平台，完整用法见[Quarkus 集成参考](/config/quarkus.md)。

**2. 破坏性变更：`SqlUtil.SQL_INJECTION_KEY_WORDS` 公有字段改为私有**

原 `public static String[]` 可被运行期直接换引用或修改数组槽位，绕过 `SqlToyContext` 的"首个初始化生效"守卫，削弱注入关键词校验。现改为私有 volatile 字段，提供 `getSqlInjectionKeyWords()` / `setSqlInjectionKeyWords()`（读写均做防御性拷贝）与测试用 `restoreDefaultSqlInjectionKeyWords()`。

升级动作：代码中若直接给该字段赋值或修改数组元素，改为调用 setter，或改用配置项 `sqlInjectionRegexes`：

```java
SqlUtil.setSqlInjectionKeyWords(new String[] { "关键词1", "关键词2" });
```

```properties
# Spring / Solon / Quarkus 分别对应 sqlInjectionRegexes、sqlInjectionRegexes、sql-injection-regexes
spring.sqltoy.sqlInjectionRegexes[0]=^(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE)\b
```

注意：正则本身含逗号时必须使用 `[0]` 索引形态，逗号分隔形态会被拆成多条正则。

**3. 新增 `sqlHighlight`：debug 执行报告的 ANSI 语法高亮（默认关闭）**

```properties
# Spring: spring.sqltoy.sqlHighlight / Solon: solon.sqltoy.sqlHighlight / Quarkus: quarkus.sqltoy.sql-highlight
#spring.sqltoy.sqlHighlight=true
```

开启后，执行报告的"内部 sql / 模拟入参后 sql"按方言族（mysql/oracle/pg/sqlserver/clickhouse/generic）给关键字、字符串、数字、注释着色；支持 `NO_COLOR` 环境变量整体关闭。几点边界：

- 默认 `false`，不开启时输出与之前逐字节一致；
- 只影响**终端展示**：写入文件或 CI 日志会带 ANSI 转义码，建议只在 debug + 控制台环境开启；
- 高亮只作用于展示文本，慢 SQL（`OverTimeSql`）等结构化模型始终持有不含 ANSI 的原文；
- 与 `sqlFormater` 可叠加（先格式化再高亮）；
- JVM 级静态配置，首个初始化的 `SqlToyContext` 生效。参数含义、着色规则与注意事项见[配置参数 - debug SQL 语法高亮](/config/sqltoy_config.md)。

**4. 默认值调整：线程池 `await-termination-seconds` 由 -1 改为 30**

应用关闭时最多等待 30 秒让并行查询/批量任务结束，超时或被中断后的处理按框架不同：

| 框架 | 超时后的行为 |
| --- | --- |
| Spring | 由 `ThreadPoolTaskExecutor` 处理，仅记录告警，不中断已在执行的任务 |
| Solon / Quarkus | 强制 `shutdownNow()`，中断仍在执行的任务 |

想保持旧行为（关闭时不等待）设 `-1` 或 `0`：

```properties
#spring.sqltoy.taskExecutor.awaitTerminationSeconds=-1
```

**5. 修复项（不需改代码）**

- **子加载器环境下的类加载**：9 处 `Class.forName` 统一改为 TCCL 优先的 `BeanUtil.loadClass`（自定义主键生成器、分布式 ID 生成器、JSON provider、`functionConverts` 自定义函数类、翻译 `service="类名"`、Mongo 查询实现、JSON 列 POJO 类型等）。Quarkus / DevTools 这类"应用类位于子加载器"的环境此前可能加载失败，个别场景静默失效。
- **AOT / native**：Spring 与 Solon 的实体登记补父类链与 `@OneToOne`/`@OneToMany` 级联类型递归，并把构建期实体清单写入资源供运行期合并（此前 native 下继承字段丢失、autoDDL 无表）；`sqlResources` 指向单个 `.sql.xml` 时按精确资源登记；密钥仅在 `classpath:` 形态下登记为资源。
- **函数适配**：`FunctionUtils` 的旧包路径归一仅对内置函数类生效，应用自定义函数类不再被改写成不存在的类，避免整份 `functionConverts` 被丢弃、所有函数转换静默失效。
- **格式化器**：未引入 druid 时 `sqlFormater` 不再抛 `NoClassDefFoundError`（反射调用，缺失或失败回退输出原文）。
- **动态 SQL**：`#[...]` 剔除后的悬挂 `and/or` 清理正则改为显式 Unicode 字符类，JDK 17 与 JDK 21 结果一致（`\b` 在 JDK 21 默认 ASCII 语义）。
- **DDL**：列名、主键、索引、外键、分区键统一按保留字口径加引号；Oracle 多语句建表增加能力探测，探测失败自动逐条执行。
- **Quarkus 侧**：jar 内单文件 `translate-config` 构建期展开漏失、`@Startup` 初始化顺序、Lettuce 客户端按 URI 共享与引用计数释放、构建期集合配置解析与运行期同口径等，逐条细节见 core 工程 `changelog.md` 第 7 条。

## 十九、6.0.17 更新说明

本版以**正确性收口**为主：多处把"静默兜底"改为默认 **fail-fast 抛异常**，避免错误被吞掉后产出与意图不符的 SQL 或扩大查询范围。**这些行为变更自 6.0.17 起生效**（已发布的 6.0.16 制品实际不含），升级须**实际执行相关 SQL** 验证，不能只凭启动成功。另含 cache-arg 等值匹配性能优化与 Quarkus 扩展 1.0.1。

**1. `@if` 宏求值失败改为抛异常（无回退开关）**

表达式混用 `&&`/`||`、非法日期加减、参数类型不匹配时，由静默 `true/false` 改为抛 `IllegalArgumentException`。错误在 **SQL 执行期**抛出（启动期不求值）。空数组/空集合参数仍返回 false，但不再让非法混用表达式绕过校验。

升级动作：全量检索 `@if`/`@elseif` 中混用 `&&` 与 `||` 的表达式并改写（唯一无开关、必现破坏的变更）。补充：`HR-01`、`1-A` 等编码字面量（含数字开头、带引号）不再被加减切割误判为算术式而中止查询；`(1+2)-3` 等复合括号算术仍正常求值。

**2. `cache-arg` 失败默认 fail-fast**

缓存缺失或匹配异常时，由"吞异常保留原参数（可能扩大查询范围）"改为默认 `fail-policy=fail-fast` 抛异常；可选 `fail-policy="tighten"` 将匹配结果置为单 null 哨兵（`in` 渲染 `in (null)` 恒 0 行）收紧条件。

```xml
<cache-arg cache-name="staffIdName" param="staffName" alias-name="staffIds" fail-policy="tighten"/>
```

- **权限条件须单独成段**：同一 `#[...]` 段内还有其它 null 参数时整段仍会被剔除（已知限制），数据权限类 cache-arg 务必让权限条件单独一个 `#[...]` 段；
- `tighten` 对缓存缺失/为空、匹配异常、翻译缓存拉取失败均生效；策略值无法识别会回落 fail-fast 并告警；
- 正常"未匹配到 key"仍走 `unmatched-return-self` / `cache-not-matched-value`。

**3. 翻译缓存拉取失败默认 fail-fast**

`getCacheData` / `getServiceData` 由"吞异常返回空"改为默认 `translateFetchFailPolicy=fail-fast` 抛异常（带完整 cause）；可选 `warn` 记堆栈后返回 null。翻译缓存懒加载，**不影响应用启动**，风险在运行期首次拉取失败。REST 翻译缓存 4xx/5xx（含空 body）不再被当成"成功但无数据"。

```properties
# 可用性优先场景显式配 warn（Spring/Solon 驼峰，Quarkus: quarkus.sqltoy.translate-fetch-fail-policy）
#spring.sqltoy.translateFetchFailPolicy=warn
```

**4. 热路径计算/切列失败改为抛异常**

`ExpressionUtil.calculate`、`CollectionUtil.hashList` / `sliceColumn` 失败由"返回原表达式/空 Map/null"改为抛 `IllegalArgumentException`。`hashList` 在 `keyToStr=true` 遇 null key 会抛错（旧行为静默丢行），存量树形/关联数据含 null 主键的由"静默不完整"变为显式报错。

**5. JVM 级静态配置"首占"收口**

未显式配置的项不再认领首占权；持有者 `destroy()`/初始化失败时释放首占并还原框架默认。仅影响同 JVM 多 context 部署（测试套件、父子容器、多租户），单 context 应用无可见变化。雪花 worker 初始化失败改为抛异常并回滚常量 + 清空缓存 idWorker，避免半初始化撞号。

**6. cache-arg 等值匹配倒排索引（性能）**

`priorMatchEqual=true` 时不再对翻译/字典缓存全表扫描，改为按列懒建小写倒排、Hash 直查候选行，like 路径不变；大字典场景 CPU 数量级下降。索引与缓存写路径同生命周期失效，命中前对 live 行复验防陈旧假阳性，语义与旧全表扫逐位一致。**大字典 XML 须配 `prior-match-equal="true"` 才走 Hash 等值**。

**7. Quarkus 扩展 1.0.1**

构建期信息 bean 产出迁移到官方推荐的 `ServiceRegistrar`（消除 `@Recorder`/`RuntimeValue` 弃用用法）；Redis 共享客户端按 URI 分段锁、资源登记表原子 drain 与关闭生命周期收口、动态回写后失效 cache-arg 倒排。依赖坐标 `sagacity-sqltoy-quarkus:1.0.1`（内部依赖 core 6.0.17）。

**8. 修复项（不需改代码）**

- cache-arg tighten 绕过缺口（翻译层 fail-fast 不再绕过外层 tighten）；cache-arg 空匹配由空数组（`#[...]` 写法下放宽到全表）改为单 null 哨兵（恒 0 行）；
- `clearSymMarkContent` 单遍扫描跨边界拼标记漏删修复；JDBC 资源释放统一 `closeQuietly`/`rollbackQuietly`（连接级失败 warn、ResultSet/Statement debug）；
- 并行查询失败保留 cause；`IdleConnectionMonitor` 恢复 interrupt；`getBean` 失败打完整 cause；`@bean` 主键生成器缺失/类型错误启动期响亮失败；DB2 GSE 探测失败偏内置形态；金仓 kingbase URL 前缀兜底识别方言。

## 二十、6.0.18 更新说明

本版无公开 API 变更、无破坏性行为变更：一处性能优化（`processSql` 结构段缓存）+ 两处正确性修复（6.0.8 引入的注释剔除缺陷、`@include` 在方言变体下按查询方言重新展开）。

**1. processSql 结构段缓存（性能，默认开启）**

启动解析只做一次，但每次查询仍要执行 `processSql`：循环展开、命名参数提取、`#[...]` null 条件裁剪、`@blank(?)` 替换。这些结构结果只由"参数是否存在"（null/空数组/空集合 vs 非空）决定，与具体值无关。`ProcessSqlStructureCache` 的键为"`@include` 展开后的 SQL 文本 + presence 签名 + 方言 + 反斜杠转义约定"，值为"裁剪后 SQL + 剩余参数名"；命中后按当前活值经 `matchNamedParam` 重新绑定，随后仍执行值敏感段（`like`/`@value`/`@joinFields`/`@split`/`in`/null 替换）并还原 `?` 占位符——`@loop` 内联值、like 通配符不会被固化。

排除 `@if/@elseif/@else`、`@loop`（含 `@secure-loop`/`@loop-full`）、`#[… is :param]`；既无 `#[` 又无 `@blank(:name)` 的静态 SQL 不缓存。上限 2048 条、有界淘汰；`destroy()` 清空；参数全部剔除时保持 `Object[0]` 形态。需要关闭用 `ProcessSqlStructureCache.setEnabled(false)`（JVM 级 API，无配置项）。`@include` 在 `processSql` 之前展开，展开文本天然进入键。

> 6.0.20 起两处完善：含 `:ids[0]` 等下标命名参数的 SQL 整句不入缓存（防 presence 签名相同而结构不同）；`destroy()` 不再清空 JVM 级共享缓存（条目与 context 无关，多上下文互不波及），见第二十一节。

**2. 修复 6.0.8 引入的注释剔除缺陷（正确性）**

6.0.8 的逐字符 `clearMark` 按首个 `]` 结束 `#[...]` 段：`@loop(:ids, " find_in_set(':ids[i]', ...) ")` 内的 `[:ids[i]]` 使段提前收尾，随后 `':ids[i]'` 的闭合引号被误判为字符串起点，段后与 ORDER BY 尾部的 `--`、`/* */` 注释不再剔除；尾部行注释还会吞掉分页追加的 `limit`/`top`。修复：`#[...]` 段按 `[`/`]` 成对定位（非 `#[` 的 `[...]` 保持 SQL Server 方括号语义）；段内递归剔除注释（深度上限 64）；未闭合标记降级为普通字符以保证其后注释仍被剔除；`sqlTailSeparator`/`markOriginalSql` 对尾部行注释补换行；自定义 `count-sql` 在挂载前按方言 clearMark 一次。

**可见变化**：生成的 SQL 文本会变（原先泄漏的注释消失），无 API 变更。断言 SQL 文本的测试需同步。

**3. @include 按查询方言重新展开（正确性）**

此前 `@include(sqlId)` 首次展开后按父 `sqlId` 回写缓存，首个查询方言的片段被固化，其它方言查询静默复用错误 SQL（如 `nvl` 与 `coalesce`）。现 `Include` 跟踪方言敏感性：命中变体或该 id 存在任一已知变体即不回写，按查询方言惰性重展开（基座 SQL 仍按原始方言解析，`count-sql` 同步惰性转换）；`@include(:param)` 始终动态展开；`codeSqlCache` 跳过方言敏感条目。

**4. Quarkus 扩展 1.0.2**

独立版本线，依赖 core 6.0.18，基线 Quarkus 4.0.1 / Java 21+；Quarkus 3.x LTS 未适配。

## 二十一、6.0.19 / 6.0.20 合并更新说明

> 6.0.19（Quarkus 扩展 1.0.3）于 2026-12-14 发布，6.0.20（扩展 1.0.4）为随后发布，两版合并说明。**建议直接升级到 6.0.20**。逐条明细见[合并发布公告](https://github.com/sagframe/sagacity-sqltoy/blob/6.0/announce-6.0.19-6.0.20.md)。

**1. 新增能力与性能**

- **日期函数参数定型**：适配器边界 `cast(? as timestamp)` + PG 系值敏感阶段按实参运行期类型补型，覆盖 `year/month/day/hour/minute/second/week/weekday/dayofweek`、`last_day/add_months/date_add/date_sub/dateadd`、`trunc/date_trunc`、`extract/date_part` 等；方言覆盖 PG/PG14、Kingbase（类 PG 模式）、openGauss、GaussDB/MogDB/Vastbase/StarDB/Oscar/HighGo、DB2、DM、MySQL、SQL Server、H2；支持 LocalDate/LocalDateTime/Timestamp/ISO 字符串/OffsetDateTime 绑定与字面量定型；时间分量（`hour(:d)`、`extract(hour from :d)`、`date_trunc('hour',:d)` 等）参数化修复；PG interval 实参不误 cast；二次解析幂等。PG 18/openGauss/HighGo/Vastbase 四库 × 134 项真库矩阵全过；
- **自定义 count 统一走方言函数适配**：XML `<count-sql>` / `QueryExecutor.countSql()` 与主查询同口径做注释清理 + 函数转换；count 保留展开源码，跨方言（realDialectFirst/CrossDbAdapter）从源码重解析；`@include` count 同修；位置参数 count 先按源码编号再适配，与主查询参数次序一致（修复 2 参 `datediff` 等换序函数致 count 静默错值）；分页 count 缓存键改类型+长度前缀编码，调用级 count 纳入优化键并 clone 隔离；
- **方言缓存隔离与源码保留**：代码 SQL 缓存键含方言/sqlType/空白策略/全文，`sourceSql`/`sourceCountSql` 保留，跨方言复用不再错配；
- **函数扫描器守卫**：`schema.func(` 限定名与 `insert into concat(`/CTE 定义名不再误改写；
- **DM `unix_timestamp` / SQL Server `from_unixtime` epoch 改造**：DM8 无原生函数，适配器实现（列内联支持 GROUP BY、NULL 安全 nvl+case、2040/负值/时区自适应）；SQL Server 2040 溢出修复（非 `?` 内联拆天，含 `?` 用 sqltoy_args 单次求值）；
- **FindInSet 列表参数改造**：投影返回序号、条件返回布尔；Oracle/DB2/Kingbase 列表 `?` 适配；
- **union-all-count 分支精确判定**：含 GROUP BY/HAVING/聚合/DISTINCT/LIMIT 的分支不再截 from 求和（静默错总数），回退整体包裹计数；
- **Oracle 原生 identity（12c+）**：`strategy="identity"` 且主键 `defaultValue` 留空 → insert 省略主键列、库自增 + 列提示回取（修复 ORA-01400）；`defaultValue` 填序列表达式继续旧 sequence 模拟；Oracle11/DM/OceanBase 不变；
- **SpringRedisIdGenerator 热路径**：initialize 一次性构建计数模板（兼容存量 `SQLTOY_GL_ID:` key），generateId 直接 INCR，省去每次 new RedisAtomicLong 与 setIfAbsent 额外往返；
- **processSql 结构缓存完善**（6.0.18 引入）：`:ids[0]` 下标参数 SQL 不入缓存；`destroy()` 不再清空共享缓存；
- **租户拦截器顶层化**：maskTopLevel 顶层掩码修复 select 列表子查询致主表失去租户过滤（安全级）；顶层 OR 整体括号；Oracle11 分页租户条件注入原查询层；
- **其它**：`@fast` 分页尾部位置参数并入 paramsName；sqlTailSeparator 补换行扩展（mysql `\'`/PG dollar/Oracle q-quote）；级联删除子表 EXISTS 授权；缓存检测失败不推进游标；FIFOMap putAll/containsKey 同步；DB2 GSE 版本感知回落；倒排索引构建锁内快照；多级翻译 NULL 短路；`clear(cacheName,null)` 清 grouped 全部类型、`removeCache` 清动态缓存。

**2. 行为变更（升级需注意）**

1. **SQL Server 支持下限 2016+**：`datediff`/`timestampdiff` 秒/毫秒差与 `unix_timestamp` 用 `DATEDIFF_BIG`，结果 Integer → **Long**（检查强转）；2012/2014 须先升级数据库；
2. **XML `<count-sql>` 与 `QueryExecutor.countSql()` 并存抛 `DataAccessException`**（原为覆盖）；二选一，或 `page.setSkipQueryCount`；
3. **命名主查询 + 位置 count 混用不支持**（报 Parameter #1 not set 属预期）；count 与主查询参数同风格同序；
4. **租户 SQL 含 UNION/INTERSECT/EXCEPT/MINUS 改 fail-closed 抛异常**（原只过滤第一支，跨租户泄漏风险）；须显式写租户条件或拆分查询；
5. **cache-arg 无效 alias 响亮抛错**：别名按 **SQL 自身声明的参数**校验（解析期并入全参名的别名不再让校验恒真）；无效 alias + tighten + 含 null 参数不再静默放宽查询；
6. **日期函数前置处理契约**：Oracle/DM String 日期参数、DB2 三参负起点 substr、ClickHouse 裸字符串日期实参、PG 含参复合表达式不做框架侧自动兼容——传 Date/Timestamp 或 SQL 显式 to_date/cast；
7. **Kingbase/OceanBase 方言路由**：Kingbase 当 PostgreSQL 处理（`dialect=kingbase`），MySQL/Oracle 兼容模式须配 `dialect=mysql/oracle`；OceanBase 同理；目标库兼容差异不为此改框架；
8. **函数保守透传**：DateDiff 位置参数无法保序时输出原函数（命名参数正常转换）；SQL Server decode 聚合位置参数 IGNORE 透传、多字段 IN 关闭改 OR 回退；Instr 四参 occurrence MySQL 系透传、Oracle 系派生列带入；
9. **缓存 API 契约**：`getCacheData` 返回 live map **只读**（严禁原地修改，框架不为遍历做额外保护）；`putCacheData` 静态整份替换、**动态 putAll 合并**（语义保留不变）；
10. **Oracle identity explicit id 不再人工赋值**（与 PostgreSQL identity 口径一致）；
11. **JDK 23+ 构建**需注解处理开关（core pom 已内置 `<proc>full</proc>`，源码构建用 `-Dmaven.compiler.proc=full`）。

**3. 依赖升级**

mongo 驱动 **5.17.0**（全模块；starter/quarkus 增加 driver-core/bson/bson-record-codec 同版本对齐，防 BOM 混版 NoClassDefFoundError）、elasticsearch-rest5-client **9.6.0**、httpclient5 **5.6.6**、jackson2 **2.23.1** / jackson3 **3.3.1**、sqlite-jdbc 3.55.0.0（test）；Quarkus 扩展基线 **4.0.2**（Java 21+ 不变）；spring-boot 4.2.0 / solon 4.2.0 不变；vastbase-jdbc 保持 2.16.1v（上游 shaded postgresql 类集冲突）。

**4. Quarkus 扩展 1.0.3 / 1.0.4**

1.0.3：`SqlToyLifecycleObserver` StartupEvent 兜底 open + producer/观察者一轮生命周期只 open 一次（修复自定义 SqlToyContext bean 与 dev-mode 重启后资源被误关）。1.0.4：基线 4.0.2、mongo 四件套对齐、依赖 core 6.0.20。勘误：ServiceRegistrar 迁移实际随 **1.0.2** 发布（6.0.16/6.0.17 公告中"1.0.1"表述有误）；`@DefaultBean` → `@Reserve` 迁移仍待基线制品提供后跟进。

**5. 主要修复（不需改代码）**

Instr 位置参数保序（`charindex/position/locate(?,?)` 静默错绑修复，17 库真库验证）；DateAdd DM 时分秒小数除法（`2/24=0` 修复）；OpenGauss A 兼容模式 datediff 自然日差；ClickHouse DateDiff 完整单位口径 + 裸 current_date→today()；concat_ws 命名 NULL 分隔符守卫（Oracle/DB2/DM/HANA）与 DB2 三参判空 -418 修复；函数幂等收口（CurrentDate TRUNC 不嵌套、SubStr DB2 守卫不重包、Extract CAST 判重）；翻译空值防护（多级翻译 NULL 短路、动态批量取数 null、warn 含 null value）；倒排 orderOf==null 回退 live 扫描；分页 count 缓存键编码；REST 检测解析失败传播；Locale.ROOT / FileUtil URI 回退解码 / Blob 流释放。

## 二十二、6.0.21 更新说明（2026-12-19）

1. **updateByQuery 直接 set 字段的 JDBC 类型错位修复【数据正确性】**：恢复按目标字段类型传递 paramsTypes（此前为兼容 IN 数组展开整体注释，CLOB 等特殊类型只能按运行时值猜 OTHER，Oracle 11g CLOB 报 ORA-01461）；类型数组仅覆盖 SET 子句中最终存活的参数前缀，null/空串（blankToNull=true）被移除参数时其类型同步剔除；DialectFactory 长度守卫改为"类型数组比最终参数值长才回退自动推断"。
2. **ConcatWs 位置占位符守卫**：Oracle/DB2/SQLite/HANA/ClickHouse/IoTDB 的 NULL 跳过拼接模板会复制位置占位符 `?` 导致 JDBC 绑定错位；现按转换前后占位符数量守卫，数量变化即保留原 SQL（命名参数不受影响）。
3. **日期转换器重复 CAST 收敛**：新增 `isTopLevelCastTo` 判定，对已显式定型的实参不再二次套同型 CAST（H2 DateDiff、Oracle/DB2/DM unix_timestamp 等）。
4. **新增 Apache IoTDB 2.0 表模型方言**（JDK 8 线方言类已随同步但未引入 iotdb-jdbc 驱动，无驱动时该方言不可达）。
5. **行为变更**：ClickHouse 主键为空保存改为拒绝（`rejectEmptyPKOnSave()`，此前静默写入 NULL/0 主键记录）；TDengine 单条 save 主键（主时间戳）为空自动填充当前时间；core 日志/异常消息中译英（约 60 条，日志采集如有中文关键词匹配需调整）。
6. **依赖升级**：httpclient5 5.7、HANA ngdbc 2.31.8、mongo 5.17.0、sqlite 3.55.0.0、jackson 2.23.1/3.3.1；starter 基于 spring-boot 4.2.1；Quarkus 扩展 **1.0.5**（基线 4.0.2.1）。

## 二十三、6.0.22 更新说明（2026-12-24）

1. **`extract/date_part` 支持 `EPOCH` 分量**：按“时间差折秒”跨方言改写，覆盖 PostgreSQL/openGauss/Kingbase、Oracle/DM、MySQL、SQL Server、H2、SQLite、DB2、ClickHouse、HANA 等；兼容 `from(` 紧凑写法与多行参数，DB2 使用 BIGINT 规避 2038 溢出。
2. **Kingbase MySQL 模式函数适配增强**：完善 `date_add/date_sub/add_months`、`datediff`、`trunc/date_trunc`、`to_date`、`year`、`substr` 等；字面量区间正确加引号、周单位折 7 天，动态区间改用 `TIMESTAMPADD`；修正负起点 `substr` 的多字节、NULL 与位置占位符语义。
3. **Oracle/DM 文本及二进制 LOB 写入修复**：`VARCHAR/OTHER + nativeType=LONGTEXT/TEXT/CLOB/NCLOB/LONGBLOB` 等 quickvo 映射在 `save/saveAll/update/updateAll/saveOrUpdate` 中按字段元数据绑定 `CLOB/NCLOB/BLOB`，规避 Oracle 11g 超长文本 ORA-01461、二进制 ORA-22835、NCLOB `nvl` ORA-12704 与截断；同步修复 Oracle IDENTITY/SEQUENCE 的绑定字段对齐，以及 DB2/H2/openGauss/PostgreSQL 的 merge using-select 类型对齐。
4. **DDL LOB 类型翻译修复**：文本/二进制 `nativeType` 映射按目标库输出合法的 `CLOB/TEXT/NCLOB/BLOB/BYTEA` 等类型；MySQL 保留 LOB 长度精度、去除非法的括号长度修饰。
5. **openGauss 系 boolean 更新**：`OPENGAUSS/GAUSSDB/MOGDB/STARDB` 的弹性更新使用 `cast(? as boolean)` 定型，避免 `COALESCE` 类型不匹配；普通 INSERT 经真库验证无需 cast。
6. **SQL Server `substr` 修复**：两参负起点改为常量长度 `substring(s,n,2147483647)`，避免位置占位符重复绑定；同步修正 H2/HANA 的派生表列引用问题。
7. **翻译缓存检测回调兼容**：service 检测方法第一参支持 `LocalDate`/`LocalDateTime`，存量 `Date`/`Timestamp` 行为不变。
8. **验证**：补充 Oracle 11g/23ai、DM、Kingbase Oracle/MySQL 双模式、MySQL、PostgreSQL 18.6、openGauss 真库回归，以及 60 模板 × 26 方言函数适配矩阵。

**升级提示**：本版未发现需要修改业务代码的破坏性 API 变更；Oracle/DM 的 LOB 绑定与 DDL 输出改为按实际字段类型处理，使用 quickvo LOB 映射或自动 DDL 的项目建议回归实体写入与建表脚本。Quarkus 扩展 **1.0.6** 依赖 core 6.0.22，基线 Quarkus 4.0.2.1 / Java 21+。

## 二十四、6.0.23 更新说明（2026-12-25）

1. **新增 `date-diff` 参数过滤器**：在 Java 侧计算两个日期参数的差值并绑定为单个参数，SQL 内只引用目标参数，不再依赖方言 `datediff` 函数转换，规避 `datediff(?,?)` 双位置占位符在 Kingbase 等库的绑定/重载判定问题。XML：`<date-diff param="days" params="beginDate,endDate" increment-unit="days"/>`；fluent：`QueryExecutor.dateDiff(target, first, second[, unit])` / `ParamsFilter.dateDiff(target[, unit])`。支持 `days/hours/minutes/seconds/milliseconds/months/years`（默认 `days`；月/年为日历分量差，与 SQL `datediff` 一致）；差值为 `params[1] - params[0]`（带符号），任一源参数为 null/空白或无法解析时目标参数置 null。源参数必须恰为 2 个，目标参数须为 SQL 声明参数且不得与源参数同名，非法单位等配置错误在解析期抛异常；XSD 已登记。
2. **`to-date` 支持季度关键词**：`format` 新增 `first_of_quarter`/`last_of_quarter`（兼容 `first_quarter_day`、`first_day_of_quarter`、`last_quarter_day`、`last_day_of_quarter` 等别名），按框架时区计算季度首末日；XSD 枚举同步登记 `FIRST_OF_QUARTER`/`LAST_OF_QUARTER`。
3. **日期链路时区统一到 `sqltoy.default_zone`【跨时区部署行为修正，升级需注意】**：DateUtil 转换/`now()`/`getSdf`、参数过滤器周分支、IdUtil 业务日期、方言默认值以及 BeanUtil/SqlUtil/SqlUtilsExt/XMLUtil 全链路按框架配置时区处理（未配置时回退 JVM 默认时区，**未配置时零行为变化**）；修复跨时区部署（`default_zone` ≠ JVM 时区）下周起始/结束错一天、当前时间默认值偏移等问题。
4. **JDBC 墙钟语义对齐**：`java.sql.Date/Time/Timestamp` 按 JDBC 驱动以 JVM 默认时区渲染的墙钟容器处理，与 `java.util.Date`/`java.time` 互转统一先取墙钟字段再编码，消除跨时区双重换算偏移；`TIMESTAMP_WITH_TIMEZONE` 列保留瞬时语义；翻译缓存 SQL 检测时间实参同口径对齐，检测 service 首参类型解析与 `BeanUtil.invokeMethod` 首个选取口径一致。
5. **1901 年前历史时间戳偏移修复**：瞬时↔墙钟互转统一走遗留日历（GregorianCalendar）模型，消除 Asia/Shanghai 等时区首个转换点之前 JDBC raw offset（+08:00）与 java.time LMT（+08:05:43）两套规则混用造成的 5 分 43 秒墙钟偏移（MySQL 真库实证）；1901 年之后与 java.time 结果逐毫秒一致。
6. **`getZoneId` 热路径缓存**：volatile 不可变快照（配置字符串→ZoneId），单次调用开销由约 103ns 降至 16-19ns；运行期配置变更即时跟随，非法时区仍响亮报错。
7. **达梦 BLOB 弹性更新修复**：BLOB 列（含 `VARBINARY + nativeType=blob` 族 quickvo 映射）弹性更新的 null 参数 coalesce 使用 `cast(? as BLOB)` 定型，与文本 LOB 及 merge 侧同口径，规避"无效的数据类型"报错（达梦真库实证）；普通 VARBINARY 不受影响。
8. **MySQL LOB DDL 长度修饰剔除**：`LONGTEXT(100)`/`LONGBLOB(100)` 等形态去除括号长度修饰（MySQL LONG/MEDIUM/TINY TEXT/BLOB 不支持 `(M)` 语法），避免生成非法建表语句。
9. **Kingbase MySQL 模式函数适配继续收敛**：`date_trunc/trunc` MySQL 系 `DATE(x)` 改标准 `CAST(x AS DATE)`（Kingbase 不接受 `DATE(x)` 写法）；H2 week 截断位置占位符改单绑定标量子查询；`trunc/date_trunc` 增加位置占位符数量守卫；`add_months`/`date_add` 族双位置占位符绑定顺序保护；`dateadd` 引号单位在非 H2 方言按目标方言正常转换。
10. **验证**：core 全量回归 3828 例 0 失败 1 错误（既有 H2 `substr` 混合形态探针，非本版引入）、159 跳过；跨时区与 1901 年前修复经 MySQL 真库实证，达梦 BLOB 弹性更新经达梦真库实证，Kingbase MySQL 模式函数形态经 Kingbase 真库实证；新增 `date-diff` 全链路、跨时区双向、遗留日历模型、ZoneId 缓存、XMLUtil 类型转换等回归测试。

**升级提示**：核心依赖升级为 `6.0.23`，Quarkus 项目升级扩展至 `1.0.7`。配置了 `sqltoy.default_zone` 且与 JVM 默认时区不同的项目：周分支、当前时间默认值、`java.sql` 类型转换等将修正为按配置时区处理——这是本版的预期修复，建议升级后回归日期相关查询与写入；涉及 1901 年前历史日期的实体，建议回归读写往返。`date-diff` 为新增能力，既有 SQL 内 `datediff` 写法不受影响；本版未发现需要修改业务代码的破坏性 API 变更。

## 二十五、6.0.24 更新说明（2026-12-28）

1. **lambda 链式 API 正确性修复版**：聚合终端（max/min/sum/avg）执行后还原注入的临时聚合列，构建器可继续复用（此前残留导致后续 find() 返回空壳实体、count()=1、exists() 恒 true）；单表聚合不再切 join 通道，`exists(Outer.of(...))` 表名限定形态保持一致；`Query.getValue()` 复用 build() 修复 `.entity(params)` 条件参数丢失并传递 lockMode。
2. **条件引擎与复用健壮性**：`strict()` 拒绝空 IN 族（in/notIn/inb 空集合、inSql 空白子查询）防扩大 DML 范围；渲染中途不再吞掉挂起的显式 OR；where 装配失败回滚已固化片段、保留待装配器供干净重试（与 set 通道回滚对称）；`inSql/having/last/JoinCol.raw` 四入口统一拒绝裸写 `:pN`（防静默错绑内部参数），字面量 `':p1'` 不误拒；`having` 守卫统一受 condition 门控；嵌套 `and(n -> n.exists(...Outer...))` 的通道切换守卫可见。
3. **类型校验对齐绑定层**：byte[] 二进制列 eq/ne/in 按标量整体绑定放行（此前误拒）；String 字段绑枚举值放行；BOOLEAN 列绑 Integer 0/1 装配期归一为 Boolean（==1→true）修复 PostgreSQL `operator does not exist: boolean = integer`；BIT（MySQL tinyint(1)）保持 Integer 原样 setInt，任意状态码不受影响。
4. **join 渲染守卫**：`on()` 必须关联新 join 实体（防笛卡尔积致全表 DML），先校验后提交；`from(异表)` 强制 join 通道；`selectAll(Class)` 投影翻译 anti-no-op；`fromFast` 别名禁用 `sqN/sqd` 命名域、失败不再静默替换内层；join set 非 @Column 属性装配期拒绝；select 别名大小写不敏感查重；SQLServer 递归 CTE 外连接守卫；`ExcludeCols`/`getDeleteClasses` 不可变视图。
5. **更新/删除复用失败原子性**：setExpr 的 `:name` 归一为唯一内部参数防撞号错绑（拒绝 `?` 与 `:name` 混用及多个 `:name`）；单表同列 set+setExpr 去重保留最后一次；单表/join set 装配失败内容快照回滚（杜绝重试静默应用前半部分 set / 静默落库错误值）；`deleteTables` 登记期校验+失败自清理；单表 update/delete 根级 orderBy 守卫首次即拒；嵌套 exists NPE 修复。
6. **API 对称**：`notInIfPresent` 补齐 varargs 重载。
7. **验证**：lambda 模块 633 测试全绿（失败原子性/复用双通道 parity/类型绑定契约/raw 入口统一）；MySQL 9.7 / PostgreSQL 18 / SQLServer 2022 真库方言矩阵 8 特性三库全绿。

**升级提示**：核心依赖升级为 `6.0.24`；Quarkus 扩展仍 `1.0.7`（内部依赖 core 6.0.24）。本版把既往静默的错误用法收紧为响亮拒绝（`on()` 笛卡尔积、raw 裸写 `:pN`、聚合与 orderBy 组合、select 别名仅大小写不同等），升级后若出现新的 `DataAccessException` 多为暴露此前被掩盖的缺陷；使用 lambda join 更新/删除、聚合终端、构建器复用（执行后追加条件/set 再执行）的项目建议回归。PostgreSQL 项目 BOOLEAN 列绑 Integer 0/1 修正为按布尔比较，BIT/tinyint(1) 状态码查询行为不变。本版未发现破坏性 API 变更。

## 二十六、升级步骤建议

1. 依赖版本号统一升级为 6.0.24（starter / spring / solon-plugin 与 core 同版本）；使用 Quarkus 时引入 `sagacity-sqltoy-quarkus:1.0.7`（扩展独立版本线，要求 Java 21）；
2. 全局搜索 `parallQuery` / `ParallQuery`，改为 `parallelQuery` / `ParallelQuery`（IDE 重命名即可）；
3. 如有自定义 `DataSourceCallbackHandler` 实现，把 `doConnection` 签名调整为 `DBProfile` 参数；
4. 如引用了上表所列框架内部工具类，按新包位置调整 import；
5. **使用 sqltoy-plus 的项目**：按第十节第 2 条清单迁移到 `org.sagacity.sqltoy.lambda`，移除 sqltoy-plus 依赖与 `@EnableSqlToyPlus`，并回归 `getOne()` 多处匹配、无条件 update/delete 两类行为变化；
6. **构建 native 镜像的项目**：确认 GraalVM 25+、配置 `packagesToScan`、按需登记 `native-reflection-classes/packages`，用到 `updateSaveFetch` 的实体加入 `native-entity-proxies`；GitHub Actions 中 `actions/setup-java` 的 `distribution` 写 `graalvm`（`graalvm-community` 已被 setup-java v4 移除，详见[GraalVM Native Image 指引](/tools/graalvm_native.md)）；
7. 启动验证：观察 debug 模式下 SQL 输出与业务回归（缓存翻译、分页、并行查询、lambda 条件优先）；断言 SQL 文本的单元测试需同步 `:p1…` 参数名。
