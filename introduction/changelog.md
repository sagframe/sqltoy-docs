# 版本更新日志（6.0 线）

6.0 线从 JDK 17 起（JDK 8 项目请留在 `5.6.104.jre8`）。本页是**索引**：每个版本的完整变更说明、注意事项与升级动作都在[6.0 升级指南](/introduction/upgrade_6.0.md)对应章节。

| 版本 | 要点 | 详见 |
| --- | --- | --- |
| **6.0.23** | **新增 `date-diff` 参数过滤器**（XML 与 fluent API，Java 侧计算两日期差值并绑定单参数，支持天/时/分/秒/毫秒/月/年）；**`to-date` 支持季度关键词** `first_of_quarter`/`last_of_quarter`；**日期链路时区统一到 `sqltoy.default_zone`** 并对齐 JDBC 墙钟语义（修复跨时区偏移与 1901 年前历史时间戳偏差）；`getZoneId` 热路径缓存；**达梦 BLOB 弹性更新 `cast(? as BLOB)` 定型**；MySQL LOB DDL 去除非法长度修饰；Kingbase MySQL 模式函数适配继续收敛；Quarkus 扩展 **1.0.7**（基线 4.0.2.1） | [二十四、6.0.23](/introduction/upgrade_6.0.md) · [发版说明](https://github.com/sagframe/sagacity-sqltoy/blob/6.0/release-6.0.23.md) |
| **6.0.22** | **`extract/date_part` 新增 `EPOCH` 分量**（多方言时间差折秒）；**Kingbase MySQL 模式函数适配增强**（日期/字符串函数、动态 `TIMESTAMPADD`、负起点 `substr`）；**Oracle/DM 文本与二进制 LOB 修复**（CLOB/NCLOB/BLOB 元数据绑定、Oracle 11g ORA-01461、NCLOB `nvl` ORA-12704、DDL 目标类型映射）；**openGauss 系 boolean 更新 `cast(? as boolean)` 定型**；SQL Server 两参 `substr` 常量长度绑定；翻译缓存检测回调支持 `LocalDate`/`LocalDateTime`；Quarkus 扩展 **1.0.6**（基线 4.0.2.1） | [二十三、6.0.22](/introduction/upgrade_6.0.md) · [发版说明](https://github.com/sagframe/sagacity-sqltoy/blob/6.0/release-6.0.22.md) |
| **6.0.21** | **updateByQuery 直接 set 字段 JDBC 类型错位修复**（恢复按目标字段类型传 paramsTypes，Oracle 11g CLOB ORA-01461 消除）；**ConcatWs 位置占位符守卫**（`?` 被复制导致绑定错位消除）；日期转换器重复 CAST 收敛（isTopLevelCastTo）；**新增 Apache IoTDB 2.0 表模型方言**；**行为变更**：ClickHouse 主键为空保存拒绝、TDengine 空主键（主时间戳）自动填充当前时间、core 日志/异常消息中译英（约 60 条）；依赖升级（httpclient5 5.7、HANA ngdbc 2.31.8、sqlite 3.55.0.0，starter 基于 spring-boot 4.2.1）；Quarkus 扩展 **1.0.5**（基线 4.0.2.1） | [二十二、6.0.21](/introduction/upgrade_6.0.md) · [changelog（源码）](https://github.com/sagframe/sagacity-sqltoy/blob/6.0/trunk/sqltoy-orm-core/changelog.md) |
| **6.0.20** | **日期函数参数定型扩至 PG 衍生族**（GaussDB/MogDB/Vastbase/StarDB/Oscar/HighGo）与时间分量参数化；**Oracle 原生 identity（12c+）主键回取**；**Instr 位置参数保序**（静默错绑修复）、DM dateadd 小数除法、union-all-count 分支精确判定；**SpringRedisIdGenerator 热路径优化**；processSql 结构缓存完善（`:ids[0]` 排除、destroy 不清共享缓存）；**行为变更**：SQL Server 下限 **2016+**（秒/毫秒差返回 Long）、租户 UNION/INTERSECT/EXCEPT/MINUS **fail-closed 抛异常**、cache-arg 无效 alias 响亮报错、Oracle/DM String 日期参数前置处理契约；Quarkus 扩展 **1.0.4**（基线 4.0.2、mongo 5.17.0 四件套对齐）；依赖升级（mongo 5.17.0、ES rest5 9.6.0、httpclient5 5.6.6、jackson 2.23.1/3.3.1） | [二十一、6.0.19/6.0.20](/introduction/upgrade_6.0.md) · [发布公告](https://github.com/sagframe/sagacity-sqltoy/blob/6.0/announce-6.0.19-6.0.20.md) |
| **6.0.19** | **自定义 count 统一走方言函数适配**（含 `@include` count、位置参数次序统一、count 缓存键编码）；**方言缓存隔离与源码保留**；函数扫描器守卫；**日期函数参数定型**（PG 家族/DB2/DM 首波，真库矩阵）；**DM unix_timestamp NULL 安全 / SQLServer from_unixtime 2040 溢出修复**；FindInSet 列表参数改造；**租户拦截器顶层掩码**（子查询绕过修复，安全级）；级联删除 EXISTS 授权；FIFOMap putAll/containsKey 同步；DB2 GSE 版本回落；**行为变更**：XML count-sql 与 QueryExecutor.countSql 并存抛异常、命名主查询+位置 count 不支持、DateDiff 位置参数保守透传、SQLServer 多字段 IN 关闭、Kingbase 当 PG 处理（兼容模式配对应 dialect）、getCacheData 只读契约；Quarkus 扩展 **1.0.3**（生命周期 open-once 收口） | [二十一、6.0.19/6.0.20](/introduction/upgrade_6.0.md) · [发布公告](https://github.com/sagframe/sagacity-sqltoy/blob/6.0/announce-6.0.19-6.0.20.md) |
| **6.0.18** | **processSql 结构段缓存**（默认开启，键含展开后 SQL、参数存在性签名、方言与反斜杠约定；命中后按活值重绑，`@if/@loop/is` 不入缓存）；**修复 6.0.8 引入的注释剔除缺陷**（`#[...]` 段内 `@loop` 的 `[:ids[i]]` 使段提前收尾，段后与尾部注释残留、尾部 `--` 吞掉 limit）；**@include 按查询方言重新展开**（include 目标存在方言变体时不再回写父 key 固化首个方言）；Quarkus 扩展 1.0.2（依赖 core 6.0.18）；无 API/破坏性变更 | [二十、6.0.18](/introduction/upgrade_6.0.md) · [发布公告](https://github.com/sagframe/sagacity-sqltoy/blob/6.0/announce-6.0.18.md) |
| **6.0.17** | **正确性收口（多处行为变更，升级须执行 SQL 验证）**：`@if` 求值失败、`cache-arg` 缓存缺失/匹配异常、翻译缓存拉取失败、热路径计算/切列失败由静默兜底改为默认 **fail-fast 抛异常**（cache-arg 可选 `tighten`、翻译缓存可选 `warn`）；`@if` 混用 `&&`/`||` 无回退开关；JVM 静态首占收口；**cache-arg 等值倒排索引**（大字典性能数量级提升，须配 `prior-match-equal="true"`）；**Quarkus 扩展 1.0.1**（ServiceRegistrar 迁移、Redis 分段锁、资源登记生命周期收口）；一批修复（tighten 绕过缺口、空匹配哨兵、closeQuietly/rollbackQuietly、并行查询保留 cause 等） | [十九、6.0.17](/introduction/upgrade_6.0.md) · [Quarkus 集成](/config/quarkus.md) |
| **6.0.16** | **Quarkus 正式扩展**（`sagacity-sqltoy-quarkus` runtime + deployment，独立版本线 1.0.0，基线 Quarkus 4.0.1 / **Java 21**）；**破坏性变更**：`SqlUtil.SQL_INJECTION_KEY_WORDS` 公有字段改为私有（改用 `sqlInjectionRegexes` 或 setter）；新增 `sqlHighlight`（debug SQL 的 ANSI 语法高亮，默认关闭）；线程池 `await-termination-seconds` 默认 **-1 → 30**；一批修复（子加载器下 9 处 `Class.forName`、AOT 父类链/级联类型登记、jar 内单文件翻译配置、缺 druid 时格式化不再报错、悬挂 and/or 清理跨 JDK 一致） | [十八、6.0.16](/introduction/upgrade_6.0.md) · [Quarkus 集成](/config/quarkus.md) · [GraalVM](/tools/graalvm_native.md) |
| **6.0.15** | **两个新配置**：`ignore-entity-schema`（切库部署忽略实体 schema，解析期生效，autoDDL 存在性检查/外键排序自动回退连接 schema）；`distribute-id-key-namespace`（分布式 ID 计数 key 命名空间，多应用/多库共用 Redis 隔离同名表，`SQLTOY_GL_ID` 固定标签保留）；依赖例行升级（solon 4.2.0、clickhouse-jdbc 0.11.3）；默认关闭/空，零行为变化 | [十七、6.0.15](/introduction/upgrade_6.0.md) · [换库迁移](/introduction/db_migration.md) · [分布式 ID 命名空间](/primarykey/distribute_id_namespace.md) |
| **6.0.14** | solon 插件 `@Db` 支持注入 `SqlToyDao`（`DbManager` 按数据源缓存、上下文切换随其余缓存清空）；无 core 改动、无依赖变更；JDK 8 线 5.6.100.jre8 同步并补齐 starter 的 `SqlToyDao` bean | [十六、6.0.14](/introduction/upgrade_6.0.md) · [Solon 集成](/config/solon.md) |
| **6.0.13** | **树形与集合计算 O(n²)→O(n)**（分组挂接、父节点探测+索引、旋转类别索引）；**树形 id/pid 类型容错**（修 bigint id 对 int pid 全被当根节点）；**复合键改逐列列表**消除拼接撞键；**排序按比较对判型**不再因混合类型抛异常；MapperUtils 三处丢值/空指针修复与副本语义承诺；缓存与正则收口；**3 处行为变更**（负数 end 语义、reverse 交换次数、环比首末行） | [十五、6.0.13](/introduction/upgrade_6.0.md) |
| **6.0.12** | **单实体对象化 updateFetch**（锁查询→回调修改→只更新不插入）；**lambda 编程式缓存翻译**（按查询声明，注解式共存、不受通道切换影响）；**数组/集合字段与参数**（元素组件类型解析、参数按元素列表渲染）；geometry 族 DDL 按目标库匹配转化 | [十四、6.0.12](/introduction/upgrade_6.0.md) · [对象 CRUD](/crud/sqltoy_crud.md) · [Lambda 条件](/query/lambda_query.md) |
| **6.0.11** | **多上下文/热部署资源治理**（翻译/动态缓存、主键生成器去 JVM 共享，静态缓存统一 ClassValue，静态配置首占回滚）；**LIKE 转义体系修复**（新增 `<like>` 过滤元素、反斜杠奇偶判定、lambda 与过滤器链口径统一）；**Elasticsearch rest5 客户端统一**（超时/字符集"endpoint 默认+语句覆盖"）；Solon 插件参数补齐；**5 处行为变化**（Short/Byte 口径、functionConverts 延迟生效、缓存管理器实例化、Solon 线程池、loop 空白过滤）；配套 quickvo-maven-plugin 2.0.7 | [十三、6.0.11](/introduction/upgrade_6.0.md) · [动态 SQL](/query/dynamic_sql.md) · [Elasticsearch](/nosql/sqltoy_elasticsearch.md) |
| **6.0.10** | **函数跨库适配体系大扩充**（新增 `substring_index` / `unix_timestamp` / `from_unixtime` / `truncate` / `week` 族五类转换器，内置 33 个函数类，300+ 真库实证测试）；**新增 TDengine 方言**（查询 + 对象插入）；sqlite 锁语义降级与日期双形态；分页 count 与多租户修复；**3 处行为口径变化**（`to_timestamp` 单参、整型文本转换、RSA 解密失败抛异常）；配套 quickvo-maven-plugin 2.0.6 | [十二、6.0.10](/introduction/upgrade_6.0.md) · [TDengine](/dialect/sqltoy_tdengine.md) · [方言与函数](/dialect/sqltoy_function.md) |
| **6.0.9** | CTE 物化 hint 跨库自适应（pg 系保留、其余库剔除）；函数适配真库实证修正（裸 `HH` 统一 24 小时制等）；分页 count 缓存按方言隔离；lambda `likeExact` 族 | [十一、6.0.9](/introduction/upgrade_6.0.md) |
| **6.0.8** | **lambda 条件体系并入核心**（`org.sagacity.sqltoy.lambda`，单表/join 一套构建器，原 sqltoy-plus 能力内建）；**GraalVM AOT 重写**（动态注册资源/扩展类/JSON/驱动类反射，新增 `native-reflection-classes`/`native-reflection-packages`/`native-entity-proxies`，修复 5.6 以来实体 hints 恒为空）；`#[...]` 剔除后清理悬挂 and/or | [十、6.0.8](/introduction/upgrade_6.0.md) · [Lambda 条件](/query/lambda_query.md) · [GraalVM](/tools/graalvm_native.md) |
| **6.0.7** | JSON 库可插拔（`JsonProvider`：fastjson2/jackson3/jackson2）；新增 `@joinFields()` 字段名列表拼接宏；`#[]` 剔除后清理括号内悬挂 and/or | [九、6.0.7](/introduction/upgrade_6.0.md) · [标签与表达式](/appendix/tags.md) |
| **6.0.6** | 新增虚表宏 `@virtualTable()`（兼容 `@dual()`/`@dummyTable()`），解决"常量行 union 查询"的跨库写法；quickvo-maven-plugin 2.0.3 | [八、6.0.6](/introduction/upgrade_6.0.md) · [方言与函数](/dialect/sqltoy_function.md) |
| **6.0.5** | 新增瀚高 HighGo 方言（方言总数 24→25）；新增 11 个跨库函数类；PG 折叠家族（OpenGauss/GaussDB/MogDB/Vastbase/StarDB/Oscar/Kingbase/HighGo）插入返回主键列名统一转小写 | [七、6.0.5](/introduction/upgrade_6.0.md) |
| **6.0.4** | 缓存翻译 rest 模式认证增强（basic/jwt，支持 token-url 登录、本地自签、静态 token）；函数适配完善（`nvl2`、负起点 `substr`、`curdate` 等）；修复 SubStr 负起点与 HH 时间 token 的静默错值 | [六、6.0.4](/introduction/upgrade_6.0.md) |
| **6.0.3** | `<sql dialect="xxx">` 元素属性；`spring.sqltoy.realDialectFirst`；POJO 生成 DDL 增强（`@Partition`/`@PartitionDef`/`@MppTable`、Doris/StarRocks/ClickHouse/DB2/HANA/SQLite 专用生成器、`@Foreign` 参照动作）；分库分表并行执行修复 | [五、6.0.3](/introduction/upgrade_6.0.md) · [POJO 生成 DDL](/primarykey/sqltoy_ddl.md) |
| **6.0.0** | JDK 17+；API 更名 `parallQuery`→`parallelQuery`（`ParallelQuery`）、`doConnection(conn, DBProfile)`；包结构调整（`PageOptimizeUtils`/`ParallelUtils`/`TranslateUtils` 等迁移）；新增 SAP HANA 方言 | [二、API 变更](/introduction/upgrade_6.0.md) · [三、包结构调整](/introduction/upgrade_6.0.md) |
| 5.6.104.jre8 | JDK 8 线当前版本：独立分支维护，已同步至 6.0.23 核心（含 6.0 的 API/包变更，仍支持 quickvo-maven-plugin） | [环境要求](/introduction/upgrade_6.0.md) |

## 怎么看某个版本改了什么

1. 本页定位版本 → 点"详见"进升级指南对应章节；
2. 需要**逐行细节**（每个 bug 的根因、验证数据库、测试用例）看源码仓库的 `trunk/sqltoy-orm-core/changelog.md`；
3. 需要**是否要改代码**的结论：升级指南第二节（API 变更）、第三节（包结构调整），其余为增量能力。

## 版本选择建议

| 场景 | 建议 |
| --- | --- |
| 新项目 | 直接用最新 6.0.x |
| 存量 5.6.x（JDK 8） | 保持 `5.6.103.jre8`，不要为了升级而升级 JDK |
| 存量 5.6.x（JDK 17） | 按[升级指南](/introduction/upgrade_6.0.md)各节顺序评估，重点看 6.0.0 的 API/包变更 |
| 使用 sqltoy-plus | 升到 6.0.8，按[升级指南第十节第 2 条](/introduction/upgrade_6.0.md)迁移到内置 lambda |
| 要构建 native 镜像 | 6.0.8+，且 GraalVM 25+ |

> 历史版本（5.x 及更早）的变更请查阅源码仓库 changelog；本页只维护 6.0 线。
