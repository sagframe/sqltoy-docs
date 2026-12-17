# sqltoy 配置参数

- Spring 项目以 `spring.sqltoy.` 为前缀；
- Solon 项目以 `solon.sqltoy.` 为前缀；
- 传统 Spring XML 模式则在 `SqlToyContext` bean 上以 `<property>` 设置同名属性。

下面按用途分类列出**全部配置参数**（以 spring-boot-starter 的 `SqlToyContextProperties` 与 `SqlToyContext` 为准，含默认值）。绝大多数项目只需设置其中 3~5 个，见文末[常规项目用法](#常规项目用法)。

---

## 一、资源加载与调试

```properties
# sql.xml 资源路径，多个用逗号分隔；支持 classpath*:com/**/*.sql.xml 的 AntPath 模式(5.6.75+)
spring.sqltoy.sqlResourcesDir=classpath:com/nebula/crm/modules
# 直接指定具体的 sql.xml 文件资源(数组)，与 sqlResourcesDir 二选一或并用
spring.sqltoy.sqlResources[0]=classpath:com/nebula/system.sql.xml
# 实体 Entity 扫描包路径(数组)，以 @Entity/@SqlToyEntity 注解为依据；默认无需配置(首次使用时加载)
spring.sqltoy.packagesToScan[0]=com.yourproject.modules
# 额外注解 class 类(数组)，一般已无必要
#spring.sqltoy.annotatedClasses[0]=com.yourproject.SomeEntity
# sql 文件编码
spring.sqltoy.encoding=UTF-8
# 是否开启 debug 模式，默认 false；为 true 时输出执行 sql 日志与耗时，且 sql 文件更新检测间隔为 2 秒(false 时 15 秒)
spring.sqltoy.debug=true
# sql 文件脚本变更检测间隔(秒)；<0 或 >86400(一天) 表示关闭更新检测
spring.sqltoy.scriptCheckIntervalSeconds=2
# 缓存更新、sql 脚本更新 延迟多少秒后开始检测
spring.sqltoy.delayCheckSeconds=300
# 发现重复 sqlId 时是否抛异常终止程序，默认 true；false 则后面的覆盖前面的
spring.sqltoy.breakWhenSqlRepeat=true
# sql 日志输出格式化器：defaultSqlFormater 或 default(使用 druid 的 sql 格式化，需引入 druid；
# 未引入 druid 时框架反射调用失败会自动回退输出原文，不影响业务与日志)
spring.sqltoy.sqlFormater=defaultSqlFormater
# debug 执行报告是否 ANSI 语法高亮(6.0.16+)，默认 false，详见下文小节"debug SQL 语法高亮"
#spring.sqltoy.sqlHighlight=false
```

### debug SQL 语法高亮（sqlHighlight，6.0.16+）

`debug=true` 时输出的执行报告，可以开启 ANSI 语法高亮，在控制台上一眼分清关键字、字符串和注释。

| 框架 | 配置键 | 默认值 |
| --- | --- | --- |
| Spring | `spring.sqltoy.sqlHighlight` | `false` |
| Solon | `solon.sqltoy.sqlHighlight` | `false` |
| Quarkus | `quarkus.sqltoy.sql-highlight` | `false` |

```properties
spring.sqltoy.debug=true
spring.sqltoy.sqlHighlight=true
```

**着色规则**

- 四类元素着色：关键字（青色）、字符串（绿色）、数字（黄色）、注释（灰色）；
- `"..."`、`` `...` ``、`[...]` 这类标识符保持原样，避免把列名、表名误当关键字着色；
- 方言感知：按 mysql / oracle / pg / sqlserver / clickhouse 各自的关键字表着色，未识别的方言走通用关键字表；字符串转义口径与 sql 解析一致，仅 mysql 系按反斜杠转义。

**与其他参数的关系**

- 可与 `sqlFormater` 叠加：先格式化，再着色；只开高亮不开格式化器时，报告里的 sql 也会另起一行排版，便于阅读；
- `NO_COLOR` 环境变量只要存在就关闭着色（值为空也算），适合 CI、容器环境统一关闭；
- 只影响日志展示：慢 sql（`OverTimeSql`）等结构化模型始终持有不含 ANSI 的原文，转义码不会进入告警、上报或持久化记录。

**两点注意**

- 这是 JVM 级静态开关（`SqlExecuteStat`），多数据源、多 `SqlToyContext` 场景下以**首个初始化**的上下文配置为准，不是每个数据源单独生效；
- 输出到文件或 CI 日志会带转义码，建议只在本地 debug + 控制台环境开启；需要换着色规则时实现 `SqlHighlighter` 接口并调用 `SqlExecuteStat.setSqlHighlighter(...)`，该实现没有对应的配置项。
## 二、数据源与方言

```properties
# 多数据源场景下指定默认数据源，效果同 spring 的 @Primary
spring.sqltoy.defaultDataSource=crmDataSource
# 自定义数据源选择器(实现 DataSourceSelector)，用于动态数据源路由
#spring.sqltoy.dataSourceSelector=com.yourproject.MyDataSourceSelector
# 连接管理实现扩展(实现 ConnectionFactory)；纯 Java 环境常用
#spring.sqltoy.connectionFactory=org.sagacity.sqltoy.integration.impl.SimpleConnectionFactory
# 数据库方言，一般无需设置(框架自动识别)
#spring.sqltoy.dialect=mysql
# sqlId 方言变体查找优先按连接探测的真实方言(6.0.3 新增，默认 false)
# 典型场景：OceanBase 按 mysql 方言配置而真实库为 oceanbase、代理库等；开启后真实方言变体
# 不存在时回退原有配置方言查找链，真实方言与配置方言一致时行为不变
#spring.sqltoy.realDialectFirst=false
# 数据库方言参数配置(Map)，用于覆盖/补充方言行为
#spring.sqltoy.dialectConfig.xxx=yyy
# 不同数据库方言的映射(Map)，如把未内置的库按某方言处理：OSCAR-->oracle
#spring.sqltoy.dialectMap.OSCAR=oracle
# Kingbase 已原生支持（按 PostgreSQL 处理）：dialect=kingbase；MySQL/Oracle 兼容模式须显式配 dialect=mysql/oracle（OceanBase 同理）
# 切库部署(6.0.15+)：忽略实体上配置的 schema(@Entity(schema=..) 与 tableName="schema.table" 隐含前缀)，
# 统一依赖连接默认 schema；解析期生效，autoDDL 存在性检查、外键排序自动回退连接当前 schema。
# 详见「换库迁移适配指引」
#spring.sqltoy.ignore-entity-schema=false
# 跨库适配验证：任意查询会在这些数据源上重放一次(数组)，用于产品化多库测试
#spring.sqltoy.redoDataSources[0]=oracleDB
# 数据库保留字，逗号分隔(对象操作自动兼容；自定义 sql 跨库时按此适配)
spring.sqltoy.reservedWords=maxvalue,minvalue,name
# 默认查询超时时长(秒)
#spring.sqltoy.defaultStatementTimeout=30
```

## 三、批量、分页与执行

```properties
# 批量操作(saveAll/updateAll 等)每批次数量，默认 200
spring.sqltoy.batchSize=200
# 数据库端默认提取记录量(fetchSize)，默认 -1，一般无需设置
#spring.sqltoy.fetchSize=1000
# 分页最大单页数据量，默认 100000(10万)；<0 表示不限制。防止 pageNo=-1 做全量提取
spring.sqltoy.pageFetchSizeLimit=100000
# 默认每页记录数，默认 10
spring.sqltoy.defaultPageSize=10
# 未匹配的数据库类型，分页采用 limit ? offset ? 还是 limit ?,? 模式
#spring.sqltoy.defaultPageOffset=false
# 翻页超出最大页时是否回到第一页
spring.sqltoy.overPageToFirst=true
# 大批量数据修改时输出日志提醒的记录数阈值，默认 2000
spring.sqltoy.updateTipCount=2000
# 拆分 merge into 为 updateAll + saveAllIgnoreExist 两步(seata 分布式事务不支持 merge)
#spring.sqltoy.splitMergeInto=false
# executeSql 变更操作型 sql 执行时，空白参数是否默认转为 null
#spring.sqltoy.executeSqlBlankToNull=true
```

## 四、缓存翻译

```properties
# 缓存翻译配置文件，默认 classpath:sqltoy-translate.xml;classpath:translates
# (classpath:translates 指该路径下以 .trans.xml/.translates.xml/-translate.xml/-translates.xml 结尾的文件)
spring.sqltoy.translateConfig=classpath:sqltoy-translate.xml
# 缓存翻译使用的缓存组件，默认 ehcache，可选 caffeine
spring.sqltoy.cacheType=caffeine
# 自定义缓存管理器(实现 TranslateCacheManager)
#spring.sqltoy.translateCacheManager=com.yourproject.MyTranslateCacheManager
# 动态获取缓存的实现(一般基于 redis)，用于超大规模主数据，详见 FIFO 动态缓存
#spring.sqltoy.dynamicCacheFetch=com.yourproject.MyDynamicCacheFetch
# 动态捞取缓存的缓存管理器，框架提供了默认实现(FIFODynamicFetchCacheManager)
#spring.sqltoy.dynamicFecthCacheManager=...
# 分布式 id key 的缓存天数(一般基于 redis，避免长期占用空间)，多少天失效
#spring.sqltoy.distributeIdCacheExpireDays=30
# 分布式 id 计数 key 的命名空间(6.0.15+)：多应用/多库共用同一 Redis 时隔离同名表计数器
# 最终 key: SQLTOY_GL_ID:<namespace>:<tableName>[:<signature>]，SQLTOY_GL_ID 为固定框架标签不被替代；
# 同一逻辑库的所有实例须配置相同命名空间。详见「分布式 ID 命名空间」
#spring.sqltoy.distribute-id-key-namespace=app1
```

## 五、函数适配（跨库）

```properties
# 开启数据库 sql 函数自动适配；也可挂载自定义函数：default,com.yourpackage.Instr
# (类名一致则自定义实现覆盖框架默认；close 表示关闭)
spring.sqltoy.functionConverts=default
```

## 六、字段处理与类型

```properties
# 统一字段处理器：对 createBy/createTime/updateBy/updateTime 等做补漏性赋值(为空时才赋)
spring.sqltoy.unifyFieldsHandler=com.sqltoy.plugins.SqlToyUnifyFieldsHandler
# 自定义 TypeHandler(仅特殊场景!)。JSON/JSONB、vector、geometry 列和枚举类型
# 框架均已内置处理、无需配置；此处仅用于真正特殊的值对象映射，如 Money(CNY,88000)<->"CNY:88000"
spring.sqltoy.typeHandler=com.sqltoy.plugins.MoneyTypeHandler
# JSON 列的底层 JSON 库可插拔:缺省按 classpath 自动探测 fastjson2 -> jackson3 -> jackson2。
# 探测到的库还要先通过一次冒烟解析才会被采纳——库在 classpath 上不代表可用(例如 jackson3 的
# databind 需要 jackson-annotations 2.20+,若被仲裁成更旧版本会抛 NoSuchFieldError),不可用时
# 记 WARN 并降级到下一个候选;皆不可用时触及 JSON 列会给出明确指引(而非 NoClassDefFoundError)。
# 需要固定用某个库时显式指定(例如 fastjson2 与 jackson 同时在 classpath 上但只想用 jackson):
# 取值可以是内置别名 fastjson2 / jackson3 / jackson2,也可以是自定义实现的全限定类名
# (实现 org.sagacity.sqltoy.plugins.json.JsonProvider 接口)
#spring.sqltoy.jsonProvider=jackson2
#spring.sqltoy.jsonProvider=com.xxx.MyJsonProvider
# 查询返回 List<Map> 时，map 的 label 是否转驼峰，默认 true
spring.sqltoy.humpMapResultTypeLabel=true
# 获取 ResultSetMetaData 列标题的处理策略：default(不处理)/upper(转大写)/lower(转小写)
spring.sqltoy.columnLabelUpperOrLower=default
#
# 上述两个配置的执行顺序与适用范围（容易混淆，务必看清楚）：
# 1. 执行顺序：先做 columnLabelUpperOrLower（大小写归一），再做 humpMapResultTypeLabel（下划线转驼峰）。
#    例如列名是 "USER_NAME"，先 upper 归一为 "USER_NAME"，再驼峰转为 "userName"。
# 2. 适用范围：这两个配置**只影响 List<Map> 返回的 key**。
#    返回 VO / Entity / Map<String,Object> 单个对象时，字段映射靠 @Column(name="...") 注解和属性名自动匹配，不受这两个配置影响。
#    如果你发现 findVO(UserVO.class) 出来的字段是 null，不要去调这两个配置——检查 @Column 注解和 SQL 列别名是否一致。
# 3. 链式覆盖：QueryExecutor.humpMapLabel(false) 只关闭驼峰转换这一步，不影响 columnLabelUpperOrLower 的大小写归一。
#    lightDao.query().humpMapLabel(false).find(...) 得到的 Map key 是原始列名（可能大写），但不会做下划线转驼峰。
#    mongo() 和 elastic() 链式查询同样支持 humpMapLabel()。
# sql 日志输出时 LocalDateTime 的格式，可设 auto 或 yyyy-MM-dd HH:mm:ss.SSSSSS 等
spring.sqltoy.localDateTimeFormat=yyyy-MM-dd HH:mm:ss.SSSSSS
# sql 日志输出时 LocalTime 的格式，可设 auto 或 HH:mm:ss.SSSSSS 等
spring.sqltoy.localTimeFormat=HH:mm:ss.SSSSSS
# 默认区域设置(如 zh_CN、en-US)，影响日期/数字格式化解析的区域符号；为 null 则用 JVM 默认区域
#spring.sqltoy.defaultLocale=zh_CN
# like 查询 ESCAPE 子句是否使用双反斜杠：true=ESCAPE '\\'，false=ESCAPE '\'，null=按方言自动判断
#spring.sqltoy.backslashEscaping=
```

## 七、安全（加解密与脱敏）

```properties
# 字段加解密的 RSA 密钥
spring.sqltoy.securePrivateKey=classpath:mock/rsa_private.key
spring.sqltoy.securePublicKey=classpath:mock/rsa_public.key
# 自定义加解密算法实现(默认 RSA，无需设置)，接口 org.sagacity.sqltoy.plugins.secure.FieldsSecureProvider
#spring.sqltoy.fieldsSecureProvider=com.yourproject.FieldsSecureProvider
# 自定义脱敏实现(默认已提供，无需设置)，接口 org.sagacity.sqltoy.plugins.secure.DesensitizeProvider
#spring.sqltoy.desensitizeProvider=com.yourproject.DesensitizeProvider
```

**SQL 注入校验正则（`sqlInjectionRegexes`）**

```properties
# 自定义 SQL 注入检测的正则表达式(数组)，替换内置默认的关键词/函数/注释/条件形态 Pattern
# 主要作用于 <filters> 中的 <valid-sqlInjection> 参数校验，也可配合自定义拦截器使用
#spring.sqltoy.sqlInjectionRegexes[0]=^(SELECT|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE)\\b
```

> 说明：不配置时使用框架内置默认（函数调用、注释、永真条件、SQL 关键词四类 Pattern）。该配置在 JVM 内**首个初始化的 SqlToyContext 生效**，后续 context 不可削弱（安全攸关）。solon-plugin 同样支持该属性。

## 八、DDL 自动建表

```properties
# 是否自动通过 POJO 创建/更新表结构，默认 false，需配合 packagesToScan
spring.sqltoy.autoDDL=true
# 生成 DDL 时表名/字段名转小写还是大写(6.0.3 起可通过 spring.sqltoy 前缀配置)
#spring.sqltoy.ddlLowerOrUpper=lower
# 自定义数据库 DDL 产生器(实现 DialectDDLGenerator)
#spring.sqltoy.dialectDDLGenerator=com.yourproject.MyDDLGenerator
# 单记录保存采用 identity/sequence 主键策略并返回主键值时，字段名称大小写处理(Map: lower/upper)
#spring.sqltoy.dialectReturnPrimaryColumnCase.mysql=lower
```

## 九、拦截器、慢 SQL 与扩展

```properties


spring.sqltoy.sqlInterceptors[0]=org.sagacity.sqltoy.plugins.interceptors.TenantFilterInterceptor
# 自定义 filter 处理器(预留备用)
#spring.sqltoy.customFilterHandler=...
# 慢 sql 时长阈值(毫秒)，超过则日志输出并存入慢 sql 队列，默认 8000(8秒)
spring.sqltoy.printSqlTimeoutMillis=3000
# 慢 sql 收集处理器，默认 DefaultOverTimeHandler
# 获取：lightDao.getSqlToyContext().getOverTimeSqlHandler().getSlowest(100, true)
spring.sqltoy.overTimeSqlHandler=org.sagacity.sqltoy.plugins.overtime.DefaultOverTimeHandler
# 业务代码调用点获取(FirstBizCodeTrace)，用于追踪 sql 的业务来源
#spring.sqltoy.firstBizCodeTrace=...
```

### 线程池（taskExecutor）

并行查询、并行分页、并行批量等使用的线程池，前缀 `spring.sqltoy.taskExecutor.`：

```properties
# 指定线程池名称，指定后以该线程池为默认；默认 none(使用 sqltoy 内置线程池)
#spring.sqltoy.taskExecutor.targetPoolName=none
# 线程名前缀，默认 sqltoyThreadPool
spring.sqltoy.taskExecutor.threadNamePrefix=sqltoyThreadPool
# 核心线程数，默认 CPU核数/2+1
spring.sqltoy.taskExecutor.corePoolSize=8
# 最大线程数，默认 CPU核数*3
spring.sqltoy.taskExecutor.maxPoolSize=24
# 缓冲队列容量，默认 200
spring.sqltoy.taskExecutor.queueCapacity=200
# 线程空闲存活时间(秒)，默认 60
spring.sqltoy.taskExecutor.keepAliveSeconds=60
# 关闭时是否等待任务完成，默认 true
spring.sqltoy.taskExecutor.waitForTasksToCompleteOnShutdown=true
# 关闭时等待任务终止的秒数，默认 30(6.0.16 起，此前为 -1)；<=0 表示不等待
# Spring 侧由 ThreadPoolTaskExecutor 处理，等待超时仅告警、不中断已在执行的任务
# Solon/Quarkus 侧超时或被中断后强制 shutdownNow
#spring.sqltoy.taskExecutor.awaitTerminationSeconds=30
```

## 十、NoSQL（Elasticsearch）

ES 节点配置前缀 `spring.sqltoy.elastic.`（支持多节点/多集群），完整说明见 [Elasticsearch 支持](/nosql/sqltoy_elasticsearch.md)：

```properties
spring.sqltoy.elastic.defaultId=default
spring.sqltoy.elastic.endpoints[0].id=default
spring.sqltoy.elastic.endpoints[0].url=http://192.168.56.101:9200
spring.sqltoy.elastic.endpoints[0].username=elastic
spring.sqltoy.elastic.endpoints[0].password=skyline
spring.sqltoy.elastic.endpoints[0].sqlPath=_nlpcn/sql
```

> MongoDB 复用 spring-data 的 `spring.data.mongodb.*` 配置，见 [MongoDB 支持](/nosql/sqltoy_mongo.md)。

## 十一、GraalVM native 构建期参数（6.0.8 起）

这三个参数**只在 native 镜像构建期生效**，JVM 运行模式完全忽略它们。它们用于补齐"框架无法从配置推断"的反射与代理需求，完整背景与验证结果见 [GraalVM Native Image 指引](/tools/graalvm_native.md)。

```properties
# 非实体 DTO/VO 的反射登记（packagesToScan 只识别 @Entity，DTO/VO 扫不到）
# 按包批量登记：递归扫描包下所有 class
spring.sqltoy.native-reflection-packages[0]=com.yourcorp.project.dto
spring.sqltoy.native-reflection-packages[1]=com.yourcorp.project.vo
# 按类登记：少量特殊类、按类名引用的类
spring.sqltoy.native-reflection-classes[0]=com.yourcorp.project.report.TreeModel
# 为使用 updateSaveFetch(EntityUpdateCallback) 的实体在构建期预生成代理子类
# 需应用自行引入 net.bytebuddy:byte-buddy（starter 中为 optional，不传递）
spring.sqltoy.native-entity-proxies[0]=com.yourcorp.project.entity.StockVO
```

| 参数 | 取值 | 作用 |
| --- | --- | --- |
| `native-reflection-packages` | 包路径数组 | 递归登记包内所有类的反射（普通 DTO/VO、record、enum 均可） |
| `native-reflection-classes` | 全限定类名数组 | 单独登记个别类（DTO/VO、按类名引用的类） |
| `native-entity-proxies` | 全限定类名数组 | 为列出的实体在构建期预生成 `updateSaveFetch` 代理（实体不能是 `final`，需可访问无参构造器） |

> Solon 侧前缀为 `solon.sqltoy.*`，参数名相同。yaml 形态与双栈完整示例见 [GraalVM Native Image 指引](/tools/graalvm_native.md) 第 3 节。

---

## 常规项目用法

配置项看似较多，实际绝大多数项目只需设置 3~5 个参数：

```properties
# 推荐复杂查询放 xml 中
spring.sqltoy.sqlResourcesDir=classpath:com/nebula/crm/modules
# 输出执行的 sql、参数和耗时，便于定位问题
spring.sqltoy.debug=true
# 公共字段统一赋值处理
spring.sqltoy.unifyFieldsHandler=com.sqltoy.plugins.SqlToyUnifyFieldsHandler
# 慢 sql 的时长标准定义
spring.sqltoy.printSqlTimeoutMillis=3000
# 自定义 TypeHandler(仅特殊场景!)。JSON/vector/geometry/枚举框架均已内置处理；
# 此处仅用于特殊的值对象映射，完整演示见 sqltoy-showcase 的 CustomTypeHandlerTest
spring.sqltoy.typeHandler=com.sqltoy.plugins.MoneyTypeHandler
```
