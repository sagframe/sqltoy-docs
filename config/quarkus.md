# Quarkus 集成参考

6.0.16 起提供 `sagacity-sqltoy-quarkus` 正式扩展（runtime + deployment 双模块，6.0.15 及之前没有该模块）：基于 CDI(ArC) + Agroal + Narayana JTA，提供与 Spring Boot starter 同等的开箱即用体验，并支持 GraalVM native image。扩展走**独立版本线**（首发 1.0.0），不与 core 的版本号同步。

## 一、依赖与前提

```xml
<!-- 只需引入 runtime 构件,deployment 构件由 Quarkus 增强期自动加载 -->
<dependency>
    <groupId>com.sagframe</groupId>
    <artifactId>sagacity-sqltoy-quarkus</artifactId>
    <!-- 扩展独立版本线(首发 1.0.0,当前 1.0.6),不随 core 的版本号;扩展内部依赖对应的 sqltoy core -->
    <version>1.0.6</version>
</dependency>
```

- 编译基线 **Quarkus 4.0.2.1 / Java 21+**；
- 应用需自带数据源扩展（如 `quarkus-jdbc-h2` / `quarkus-jdbc-postgresql`）；
- 可选：`io.lettuce:lettuce-core`（分布式 ID 默认实现）、`com.github.ben-manes.caffeine:caffeine`（cache-type=caffeine）、`org.mongodb:mongodb-driver-sync` 或 `io.quarkus:quarkus-mongodb-client`（Mongo 查询）、`co.elastic.clients:elasticsearch-rest5-client`（Elasticsearch 查询，core 的 elastic 查询统一走 Rest5Client）。

## 二、零配置实体发现

实体类标注 `@Entity` 或 `@SqlToyEntity` 后，**无需任何扫描配置**——deployment 模块在构建期通过 Jandex 索引自动发现并注册，JVM 与 native 行为一致。

```java
@Entity(tableName = "staff_info")
public class StaffInfo implements Serializable {
    @Id
    @Column(name = "staff_id")
    private String staffId;
    // ...
}
```

> 依赖 jar 中的实体需 jar 自带 Jandex 索引，或配置 `quarkus.index-dependency`，或使用 `packages-to-scan` 补充。

## 三、用法

```properties
# 数据源(Quarkus 标准 Agroal 配置)
quarkus.datasource.db-kind=h2
quarkus.datasource.username=sa
quarkus.datasource.jdbc.url=jdbc:h2:mem:demo

# sqltoy(与 spring.sqltoy.* 同语义集,前缀 quarkus.sqltoy)
quarkus.sqltoy.sql-resources-dir=classpath:sqltoy
quarkus.sqltoy.auto-ddl=true
quarkus.sqltoy.translate-config=classpath:sqltoy-translate.xml
```

注入即可使用：

```java
@ApplicationScoped
public class StaffService {
    @Inject
    LightDao lightDao;

    @Transactional
    public void create(StaffInfo staff) {
        lightDao.save(staff);
    }
}
```

事务使用 Quarkus 标准 `@Transactional`（Narayana）——事务内所有 sqltoy 操作自动复用同一连接，随事务提交/回滚统一回收（连接在 beforeCompletion 归还，无 Agroal 关闭时序告警）。

> 事务被标记为 rollback-only（典型场景：内层 `REQUIRED` 方法抛异常、外层 catch 后继续执行）或已进入提交/回滚完成阶段后，sqltoy 不再向数据源取新连接，而是抛出说明原因的 `DataAccessException`；本事务内**已取到**的连接仍可继续使用（最终整体回滚）。确实需要在回滚后写库（如记录审计日志）时，把该操作放到独立事务（`@Transactional(Transactional.TxType.REQUIRES_NEW)`）。

可注入的 bean：`LightDao`、`SqlToyDao`、`SqlToyLazyDao`、`SqlToyCRUDService`、`SqlToyContext`。所有产出均为 `@DefaultBean`——应用定义同类型 bean 时扩展默认产出自动退让（等同 Spring 的 `@ConditionalOnMissingBean`）。

## 四、主要配置项

### 运行期配置（quarkus.sqltoy.*）

| 配置键 | 说明 |
| --- | --- |
| `sql-resources-dir` / `sql-resources[0]` | sql.xml 资源路径 |
| `auto-ddl` / `ddl-lower-or-upper` | 自动建表 |
| `packages-to-scan` / `annotated-classes[0]` | 补充实体（通常无需配置） |
| `debug` / `print-sql-timeout-millis` | 调试与慢 SQL |
| `sql-formater` / `sql-highlight` | SQL 日志格式化器（bean 名或类名，`default` 需应用自带 druid）与 debug SQL 的 ANSI 语法高亮（默认 false） |
| `default-page-size` / `page-fetch-size-limit` | 分页 |
| `batch-size` / `fetch-size` | 批量与提取 |
| `unify-fields-handler` / `type-handler` / `sql-interceptors[0]` | 扩展点（CDI bean 名称或类名） |
| `over-time-sql-handler` / `data-source-selector` / `connection-factory` | 扩展点 |
| `fields-secure-provider` / `desensitize-provider` / `custom-filter-handler` | 扩展点 |
| `translate-config` / `cache-type` / `translate-cache-manager` | 缓存翻译 |
| `function-converts` / `reserved-words` / `dialect-map.xxx` / `dialect-config.xxx` | 跨库适配 |
| `ignore-entity-schema` | 切库部署忽略实体 schema |
| `distribute-id-key-namespace` / `distribute-id-cache-expire-days` | 分布式 ID |
| `distribute-id-generator-class` | 自定义 ID 生成器类 |
| `redis.uri` / `redis.timeout-seconds` | 内置 Lettuce 生成器连接 |
| `json-provider` / `mongo-query-class` / `mongo-database` / `mongo-connection-string` | JSON / Mongo 实现类、数据库名与自建客户端连接串 |
| `secure-public-key` / `secure-private-key` | 字段加解密 |
| `task-executor.thread-name-prefix` / `core-pool-size` / `max-pool-size` | 并行查询线程池 |
| `task-executor.target-pool-name` | 指定应用内已有 Executor bean |
| `task-executor.await-termination-seconds` | 关闭时等待任务结束的秒数，默认 **30**（`<=0` 不等待）；超时或被中断后强制 `shutdownNow`。与 Spring 侧有意不同：Spring 的 `ThreadPoolTaskExecutor` 超时仅告警、不中断任务 |
| `elastic.default-id` / `elastic.endpoints[0].url` | Elasticsearch 默认端点与端点地址（多地址用逗号分隔） |
| `elastic.endpoints[0].id` / `username` / `password` / `auth-caching` | 端点标识与认证 |
| `elastic.endpoints[0].socket-timeout` / `connect-timeout` / `request-timeout` / `charset` | 端点超时与字符集（语句级配置优先） |
| `elastic.endpoints[0].sql-path` / `key-store` / `key-store-pass` / `key-store-type` / `key-store-self-sign` | 原生 SQL 路径与 TLS 证书 |
| `sql-injection-regexes[0]` | 注入校验（含逗号的正则用索引形态） |

### 构建期配置（增强期读取，运行期不可变更）

| 配置键 | 说明 |
| --- | --- |
| `entity-discovery-enabled` | 是否自动发现实体（默认 true） |
| `native-reflection-classes` | 非实体反射登记（VO/DTO 类名） |
| `native-reflection-packages` | 按包批量反射登记 |
| `native-entity-proxies` | updateSaveFetch 实体代理预生成 |

## 五、分布式 ID（Redis）

引入 `lettuce-core` 后自动启用内置 Lettuce 生成器（无需显式配置 `distribute-id-generator-class`）：

```properties
quarkus.sqltoy.redis.uri=redis://127.0.0.1:6379
quarkus.sqltoy.distribute-id-key-namespace=app1
quarkus.sqltoy.distribute-id-cache-expire-days=30
```

计数 key 最终形态：`SQLTOY_GL_ID:[namespace:]tableName[:signature]`。命名空间说明见[分布式 ID 命名空间](/primarykey/distribute_id_namespace.md)。

## 六、GraalVM Native Image

扩展在构建期自动完成：
- 实体 + 父类链 + 级联属性类型 + 主键生成器的反射登记
- sql.xml / 翻译配置 / 加解密密钥的资源登记
- 6 个内置 ID 生成器、8 个 XML 解析模型类、条件集成类（Lettuce/Caffeine/JSON）
- 按类名配置的扩展点反射登记
- lambda 序列化镜像（`SerializedLambda`）
- `native-entity-proxies` 配置的实体代理预生成

**应用侧需关注：**
- 非实体 VO/DTO 作为 `resultType` 时，配置 `native-reflection-classes` 或 `native-reflection-packages`
- 使用 `updateSaveFetch(entity, EntityUpdateCallback)` 的实体，配置 `native-entity-proxies`
- lambda 条件（`lambdaQuery`/`lambdaUpdate`）需应用侧标注 `@LambdaDescriptor`（Quarkus 4.x 要求）

## 六-2、MongoDB

引入 `mongodb-driver-sync`（或 `quarkus-mongodb-client` 扩展）后自动启用内置 `QuarkusMongoQuery`（参照 Solon 模式，基于原生同步驱动），用 `<mql>` 定义查询、`lightDao.mongo()` 链式执行：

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

```java
List<StaffVO> rows = lightDao.mongo().sql("mongo_find_staff")
        .names("status").values(1).resultType(StaffVO.class).find();
```

`fields` 支持 `字段:别名`（同一字段另起别名存放，供缓存翻译映射）；条件块 `<#>...</#>` 内参数为空时整块剔除；支持 `findTop`、`findPage`、`getOne` 与 `aggregate="true"` 的聚合管道。

**连接来源按优先级：**

1. 容器中的 `MongoDatabase` bean（应用自行 `@Produces`）——直接使用，无需任何 sqltoy 侧 Mongo 配置；
2. 容器中的 `MongoClient` bean + 数据库名；
3. 以上皆无时按配置**自建** `MongoClient`，并登记到扩展的资源登记表，应用关闭时统一释放（容器提供的连接不由 sqltoy 关闭）。

```properties
# 路径 2/3 的数据库名:未配置时回退读取 quarkus.mongodb.database
quarkus.sqltoy.mongo-database=mydb
# 路径 3 的连接串:未配置时依次回退 quarkus.mongodb.connection-string、mongodb://127.0.0.1:27017
quarkus.sqltoy.mongo-connection-string=mongodb://127.0.0.1:27017
```

> **与 `quarkus-mongodb-client` 共用连接池**：该扩展的 `MongoClient` 是合成 bean，应用中没有任何 `MongoClient` 注入点且未配置 `quarkus.mongodb.force-default-clients=true` 时**不会注册**。此时 sqltoy 走路径 3 自建客户端，功能不受影响，只是不与扩展共用连接池；希望共用时配置 `quarkus.mongodb.force-default-clients=true`，或在应用中注入一次 `MongoClient`。
>
> 自建客户端按连接串缓存：core 的 `lightDao.mongo()` 每次调用都会新建 `MongoQuery` 实现，而 `MongoClient` 线程安全且设计为共享，扩展内按连接串复用同一客户端，应用关闭时经资源登记表释放；容器提供的连接不由 sqltoy 关闭。

## 六-3、Elasticsearch

引入 `co.elastic.clients:elasticsearch-rest5-client`（core 的 elastic 查询统一走 Rest5Client，单地址与多地址一致）后，用 `<eql>` 定义查询、`lightDao.elastic()` 链式执行。另需一个 JSON provider（`fastjson2` / `jackson3` / `jackson2` 之一）——缺失时启动会告警且 JSON 列与 Elasticsearch 集成不可用：

```properties
quarkus.sqltoy.elastic.default-id=es1
quarkus.sqltoy.elastic.endpoints[0].id=es1
quarkus.sqltoy.elastic.endpoints[0].url=http://127.0.0.1:9200
# 多地址(同一集群)用逗号分隔;端点超时/认证/证书见配置表
quarkus.sqltoy.elastic.endpoints[1].id=es2
quarkus.sqltoy.elastic.endpoints[1].url=http://127.0.0.1:9201
quarkus.sqltoy.elastic.endpoints[1].socket-timeout=5000
```

两种查询模式由 `<value>` 内容决定：

- **DSL 模式**：`<value>` 为查询 DSL，参数用 `@value(:name)` 原样内联（字符串需自带引号），条件块 `#[...]` 判空剔除；`findTop`/`findPage` 由框架改写 `from`/`size`，总数取 `hits.total`；`aggregate="true"` 支持 terms 等聚合（`fields="key:status,doc_count:count"`）。
- **原生 SQL 模式**：`<value>` 以 `select` 开头即走 ES 原生 `_sql` 接口，条件写法与关系库 sql 一致（`#[and status = :status]`）。ES 原生 SQL 不支持 `limit/offset`，`findPage` 采用 `fetch_size + cursor` **游标顺序翻页**：把上一次返回的 `Page` 传回即续取下一页，取尽后返回空页（服务端不提供总数，`recordCount` 保持 0）。

```java
// DSL
List<StaffVO> rows = lightDao.elastic().sql("es_find_staff").resultType(StaffVO.class).find();
// 端点切换:值为端点 id,或未注册为 id 时按自定义 url 处理(客户端首次查询时惰性构建)
List<StaffVO> viaEs2 = lightDao.elastic().sql("es_find_staff").endPoint("es2").resultType(StaffVO.class).find();
// 原生 SQL 游标分页
Page page = lightDao.elastic().sql("es_staff_sql").resultType(StaffVO.class).findPage(new Page(2, 1));
Page next = lightDao.elastic().sql("es_staff_sql").resultType(StaffVO.class).findPage(page);
```

`<translate>` 在两种模式下同样生效（字典数据来自关系库）。服务端错误响应转为携带错误信息的 `DataAccessException`。

> 扩展的 native 登记由构建步骤探针逐项断言；另已在 mandrel jdk-25 容器完成真实 native 构建并运行冒烟（启动 0.735s、0 ERROR/0 WARN、九项全过，详见 core changelog 第 8 条）。Elasticsearch 的 Rest5Client（Apache HttpClient5 异步客户端）在 native 下的可用性以其官方 reachability metadata 为准。

## 七、扩展点配置形态

类名型扩展点（`unify-fields-handler`、`sql-interceptors` 等）支持两种写法：
1. **CDI bean 名称**：`quarkus.sqltoy.unify-fields-handler=myHandler`（复用容器实例，保留注入能力）
2. **实现类全限定名**：`quarkus.sqltoy.unify-fields-handler=com.x.MyHandler`（优先复用同类型容器 bean，无则反射实例化）

配置错误（类不存在/类型不匹配）在启动期即抛出明确异常，不会延迟到运行期。

## 八、边界

- 基线 Quarkus 4.0.2 / Java 21；Quarkus 3.x LTS 未适配；
- 命名数据源经 `quarkus.datasource."name".*` 配置，sql.xml 中 `dataSource="name"` 路由；
- `mongo-query-class` 可覆盖为自定义实现；默认内置 `QuarkusMongoQuery`（需 mongodb-driver-sync）；
- dev 模式热重启：6.0.17 起持有者 `destroy()` 释放 JVM 级静态首占并还原默认，新上下文可重新认领（`default-page-size`、`distribute-id-key-namespace`、`function-converts` 等随新配置生效）；同 ClassLoader 不支持多应用重叠运行；
- 分库分表策略的 bean 式配置不适用（Spring bean 机制），可通过 `data-source-selector` 扩展点实现；
- **待迁移的过时 API**：`@DefaultBean` 自 Quarkus 4.0 起标记 `@Deprecated(forRemoval)`，官方替代为 `@Reserve + @Priority`（等价 `@Reserve @Priority(0)`）；`@Reserve` 迁移待基线 arc/CDI 制品提供后进行，扩展暂沿用 `@DefaultBean`（退让语义不变）。数据源解析已改用 `AgroalDataSourceUtil`（替代同样标记 forRemoval 的 `DataSources`）。

## 九、演示项目

[sqltoy-quarkus-demo](https://gitee.com/sagacity/sqltoy-quarkus-demo)：H2 + 嵌入式 Redis，REST CRUD + 缓存翻译 + 分布式 ID，`mvn clean test` 零外部依赖即可运行。

## 十、已验证范围

**runtime 43 个单测**：配置根绑定语义、Lettuce 生成器（嵌入式 Redis 复核真实 key/命名空间/批量/过期）、Caffeine 翻译缓存、并行线程池（含 `await-termination-seconds` 默认值与装配、超时强制中断）、`QuarkusMongoQuery` 三级连接来源与资源释放。

**deployment 161 个集成测试**（H2 模式：`@QuarkusTest` 真实运行时 155 + `QuarkusExtensionTest` 扩展单元测试 6）：启动装配与 autoDDL、零配置实体发现（Jandex）、CRUD 往返（含继承字段/统一赋值）、`@OneToOne` 级联加载、自定义主键生成器（含**声明在父类上**与 `@bean(name)` 容器复用）、`@Transactional` 提交/整体回滚（实体+xml sql 混用）、多数据源按名解析与 sql 级路由、默认分页、并行查询线程池（含 `target-pool-name` 复用应用内 Executor bean）、扩展点（bean 名称/类名/类型校验）、`mongo-query-class` 与 `distribute-id-generator-class` 显式覆盖、缓存翻译（ehcache + caffeine 双 profile）、嵌入式 Redis 分布式 ID、`updateSaveFetch` 实体代理预生成、`@DefaultBean` 覆盖语义、配置类型校验、启动日志健康检查、`function-converts` 应用内函数类、`native-reflection-packages` 构建期包扫描登记、**native 登记探针 14 项逐条断言**（登记结果作为生成资源随应用归档隔离，避免多 profile 增强交错覆盖）。

**资源名端到端**（`ResourceNameE2ETest`）：classes 目录下 11 个刁钻名 sql.xml（空格、中文、`[]`、`{}`、`^`、`#`、字面 `%20`/`%23`、重音、西里尔、嵌套目录）与两个具体文件配置形态（含中文空格、含 `#`）在 Quarkus 构建期资源展开 + 运行期加载整链上均按真实名命中。

**Docker 真实服务验证**（`sqltoy-orm-quarkus-deployment/docker`，PostgreSQL / MongoDB / Elasticsearch 三件套，服务不可达时对应用例自动跳过）：

- **MongoDB 8.0**：`<mql>` 条件块判空剔除、`fields` 别名与缓存翻译、`$gt` 运算符、参数对象按属性名匹配、`getOne`/`findTop`/`findPage`、聚合管道、**重复调用不重复建连接池**（以服务端 `serverStatus.connections.current` 黑盒观测）；三条连接来源路径（容器 `MongoDatabase` bean / 容器 `MongoClient` bean / 自建客户端）各跑一遍全部用例，共 30 例。
- **Elasticsearch 9.5.7**：端点装配（多地址/单地址、超时、认证抢占开关）、DSL 查询与条件块、`findTop`/`findPage`、terms 聚合、原生 SQL 与游标顺序分页、端点切换与自定义 url、错误响应转 `DataAccessException`，共 10 例。
- **`mvn test -Prealdb`**：整套用例切到 PostgreSQL 18（每次应用启动前重置两个库的 schema，autoDDL 重建），并启用 PG 专项用例——jsonb 列类型/路径取值/条件查询/更新回读、sequence 主键生成并回写、批量保存与 `saveOrUpdate` 的 insert/update 分支、`updateSaveFetch` 回读数据库当前行、pgvector 与 postgis 扩展类型（镜像未提供时跳过）。该模式下 **168 例全绿**（`@QuarkusTest` 162 + 扩展单元测试 6）。

**native 构建**：构建期登记齐备性由构建步骤探针在 JVM 层逐项断言（14 项）；真实 native 镜像已在 mandrel jdk-25 容器完成构建并运行冒烟（见 core changelog 第 8 条）。本机验证基线为 GraalVM CE 25.0.5.1。