# 分布式 ID 命名空间（共用 Redis 隔离）

6.0.15 新增配置 `distribute-id-key-namespace`，用于**多个应用/多个数据库共用同一个 Redis** 时，隔离同名表的分布式 ID 计数器。主键策略背景见[主键策略介绍](/primarykey/sqltoy_primarykey.md)。

## 一、解决什么问题

基于 Redis 的分布式主键（`RedisIdGenerator`）默认只用「表名 + 业务签名」作为计数 key：

```text
SQLTOY_GL_ID:<tableName>[:<signature>]
```

多个应用或数据库共用同一个 Redis 时，同名表会落到同一个 key 上，共用一个 `INCR` 计数器。各库/各应用拿到的流水号会交错、跳号：

```text
db1.t_order -> 1, 3, 5 ...
db2.t_order -> 2, 4, 6 ...
```

`distribute-id-key-namespace` 给计数 key 增加一个逻辑命名空间，使不同命名空间下的同名表各自计数：

```text
SQLTOY_GL_ID:<namespace>:<tableName>[:<signature>]
```

例如 `namespace=db1`：

```text
SQLTOY_GL_ID:db1:t_order:261203
```

## 二、配置方式

Spring Boot：

```yaml
spring:
  sqltoy:
    # 最终 key 为 SQLTOY_GL_ID:db1:...
    distribute-id-key-namespace: db1
```

Solon：

```yaml
solon:
  sqltoy:
    distributeIdKeyNamespace: db1
```

不配置时保持历史 key 形态，完全兼容存量数据。

命名空间归一化规则：

- 剔除所有空白字符；
- 去掉用户误带的尾部 `:`，再统一补一个 `:`；
- 空白、纯冒号（如 `:`、`::`）归一化后为空，视为未配置，不会认领 JVM 级首占权。

## 三、与固定框架标签的关系

最前面的 `SQLTOY_GL_ID:` 是框架/Redis 实现自带的**固定标签**（含义："这个 key 是 sqltoy 分布式 ID 计数器"），命名空间是它内部的**第二段**——不会被替代、也不会调整顺序：

- `SCAN SQLTOY_GL_ID:*` 始终能枚举框架创建的全部计数器（含各命名空间），运维审计/清理入口不变；
- 空命名空间 = 完全兼容存量 key；非空 = 在框架标签内附加一段部署身份；
- 类比 Java 包名的两层结构：`com.sagframe`（框架域）+ 应用域。

## 四、语义与边界（重要）

1. **这是逻辑命名空间，不是自动按数据源隔离**

   `distributeIdKeyNamespace` 是 JVM 级静态配置，首个成功初始化的 `SqlToyContext` 生效，后续上下文配置不同命名空间会被忽略并告警。

   - 一个 `SqlToyContext` 连接多个 DataSource：只有一个命名空间，同名表仍然共用一个计数器；
   - 同 JVM 多个 `SqlToyContext` 配置不同命名空间：只有首个生效；
   - 只有每个库对应独立应用/JVM，分别配置不同命名空间，才能实现按库隔离。

2. **同一逻辑库/表的所有实例必须使用相同命名空间**

   多个应用实例写同一张表时，如果配置了不同命名空间，各自从 1 开始计数，会直接产生重复主键。命名空间隔离的是「不同逻辑库/不同系统」，不是「同一系统的多个实例」。

3. **不同命名空间之间，生成的 ID 值可能相同**

   命名空间只进入 Redis 计数 key，不进入返回的 ID 值。返回的 ID 仍然是「业务签名 + 流水」：

   ```text
   db1: 26120300000001
   db2: 26120300000001
   ```

   如果这些库永远隔离，没有问题；如果后续要汇总、跨库引用或合并数据，就会主键冲突。需要「每库连续 + 跨库全局唯一」时，不要只用不同命名空间，应把命名空间拼进 ID 值（如业务签名加库标识），或改用雪花/UUID。

4. **只对框架内的主键生成路径生效**

   以下路径会自动加命名空间：

   - `IdUtil.getId(...)`：实体主键、`@BusinessId` 业务主键（`RedisIdGenerator` 内部也走这里）；
   - `generateBizId(signature, increment)` / `generateBizId(tableName, signature, ...)`。

   直接调用 `SpringRedisIdGenerator.generateId(...)` / `SolonRedisIdGenerator.generateId(...)` 不会自动加命名空间，需要调用方自行拼接。

5. **一个 JVM 只有一个命名空间**

   静态配置在 `SqlToyContext.initialize()` 阶段写入，运行期直接读取；初始化后再调用 `setDistributeIdKeyNamespace(...)` 不会生效。`destroy()` 不会释放首占权，热部署/多上下文场景需注意。

## 五、迁移注意事项

启用或修改命名空间会切换到新的 Redis key，新 key 从 1 开始计数；旧 key 的计数值不会自动迁移。

如果 ID 带 `yyMMdd`（无宏且长度允许时自动拼接），当天切换可能和当天已生成的 ID 重复；如果 ID 不带日期，则可能和历史数据重复。

切换前建议二选一：

1. 先把旧计数写入新 key：

   ```text
   SET SQLTOY_GL_ID:db1:t_order:261203 <旧key当前值>
   ```

2. 选择日期边界（新的一天）或新表启用新命名空间，避免与历史 ID 区间重叠。

## 六、配置建议

| 场景 | 建议 |
| --- | --- |
| 多个独立库/应用共用 Redis | 每个库/应用配置唯一命名空间；同一逻辑库的所有实例配置相同命名空间 |
| 一个应用内多个 DataSource | 当前静态命名空间无法按库区分；需拆成独立应用/JVM，或自定义 `IdGenerator`/`DistributeIdGenerator` 把库标识传入 key |
| 需要跨库全局唯一 ID | 不要使用不同命名空间；保持共享计数器，或把命名空间拼进 ID 值，或改用雪花/UUID |
| 存量系统中途启用命名空间 | 先迁移/初始化新 key 计数，避免与历史 ID 重复 |
