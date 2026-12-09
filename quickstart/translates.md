# 缓存翻译介绍

缓存翻译的目的在于简化sql逻辑，避免sql过多的关联，比如：查询员工信息表，员工的岗位、籍贯、技能等级等属于数据字典，要显示相应的中文。支持对多值进行翻译。
如:某个字段结构是A,B,C这种格式，翻译结果为:A名称,B名称,C名称

## 缓存翻译主要使用场景
1. 减少join联表查询,简化sql并显著提升查询效率
2. 通过API直接获取缓存，为业务逻辑直接提供数据,避免每次查询数据库，从而提升效率  
    比如:前端select、checkbox、suggest组件、机构树等就可以直接从缓存获取数据
3. 通过API对缓存数据进行过滤,反向匹配key,用来替代sql like查询

## 缓存翻译三种方式
1. 基于xml的translate标记
2. 通过findByQuery中QueryExecutor::translates(Translate...translates)
3. 通过DTO属性上加@Translate注解

## 创建数据字典、机构表

SQL示例脚本[translate_template.sql](https://github.com/sagframe/sqltoy-docs/blob/main/scripts/translate_template.sql)

## 配置缓存翻译
### sqltoy增加缓存翻译的配置
```yml
spring:
    sqltoy:
        #默认classpath:sqltoy-translate.xml;classpath:translates,按默认命名则无需配置
        translateConfig: classpath:sqltoy-translate.xml
```
### sqltoy-translate.xml配置

> `sqltoy-translate.xml` 的 schema 指向与 IDE 补全配置见 [XML Schema 配置指引](/config/xml_schemas.md)。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<sagacity
	xmlns="https://www.sagframe.com/schema/sqltoy-translate"
	xmlns:xsi="https://www.w3.org/2001/XMLSchema-instance"
	xsi:schemaLocation="https://www.sagframe.com/schema/sqltoy-translate https://sagframe.github.io/schema/sqltoy-translate.xsd">
	<!-- 缓存有默认失效时间，默认为1小时,因此只有较为频繁的缓存才需要及时检测 -->
	<cache-translates>
		<!-- 基于sql直接查询的方式获取缓存 -->
		<sql-translate cache="dictKeyNameCache">
			<sql>
			<![CDATA[
				select t.DICT_KEY,t.DICT_NAME,t.STATUS
				from SQLTOY_DICT_DETAIL t
		        where t.DICT_TYPE=:dictType
		        order by t.SHOW_INDEX
			]]>
			</sql>
		</sql-translate>
		<!-- 机构号和机构名称的缓存 -->
		<sql-translate cache="organIdNameCache">
			<sql>
			<![CDATA[
				select ORGAN_ID,ORGAN_NAME from SQLTOY_ORGAN_INFO order by SHOW_INDEX
			]]>
			</sql>
		</sql-translate>
	</cache-translates>

	<!-- 缓存刷新检测,可以提供多个基于sql、service、rest服务检测 -->
	<cache-update-checkers cluster-time-deviation="1">
		<!-- 基于sql的缓存更新检测 -->
		<sql-increment-checker cache="organIdNameCache"	check-frequency="60">
			<sql><![CDATA[
			--#not_debug#--
			select ORGAN_ID,ORGAN_NAME 
			from SQLTOY_ORGAN_INFO
			where UPDATE_TIME >=:lastUpdateTime
			]]></sql>
		</sql-increment-checker>

		<!-- 增量更新，带有内部分类的查询结果第一列是分类 -->
		<sql-increment-checker cache="dictKeyNameCache"	check-frequency="15" has-inside-group="true">
			<sql><![CDATA[
			--#not_debug#--
			select t.DICT_TYPE,t.DICT_KEY,t.DICT_NAME,t.STATUS
			from SQLTOY_DICT_DETAIL t
	        where t.UPDATE_TIME >=:lastUpdateTime
			]]></sql>
		</sql-increment-checker>
	</cache-update-checkers>
</sagacity>
```

### 缓存定义与更新检测类型总览

`sqltoy-translate.xml` 支持 **4 种缓存定义**（`<cache-translates>` 下）与 **6 种更新检测**（`<cache-update-checkers>` 下），可按数据来源自由组合：

| 类型 | 适用场景 | 关键属性 |
| --- | --- | --- |
| `<sql-translate>` | 最常用：一条 sql 查出 key/name 全量缓存 | `cache`、`datasource`、`sql`（属性或子元素） |
| `<service-translate>` | 缓存数据需经 service 加工（如多来源聚合、脱敏、解密后再入缓存） | `service`（spring bean 名）、`method` |
| `<rest-translate>` | 缓存数据来自 rest 服务（配合 basic/jwt 认证，见下节） | `url`、`username`、`password`、`auth-type` 等 |
| `<local-translate>` | 本地静态/动态数据源：properties 文件，或配合 FIFO 动态缓存 | `properties`、`sid`、`dynamic-cache` 系列（详见 [FIFO 缓存](/translate/sqltoy_FIFO_translate.md)） |

4 种缓存定义共用一组容量与生命周期属性：`cache`（必填）、`keep-alive`（存活秒数，默认 3600）、`heap`（堆内条数上限，默认 10000）、`off-heap`（堆外 MB，默认 0）、`disk-size`（磁盘 MB，默认 0）、`i18n`（如 `zh_cn:1,en_us:2`）、`desc`。

`service-translate` 的方法签名约定：`service` 先按 spring bean 名查找，找不到且名称含 `.` 时按全限定类名取 bean；方法接收**单个 String 参数**（即缓存分类 cacheType，未配置 cache-type 时传空），返回值须为 `List<List>` / `List<Object[]>`（或 `Map<String,Object[]>`）：

```xml
<!-- 示例:dictService.getDictByType(String cacheType) -->
<service-translate cache="dictKeyNameCache" service="dictService" method="getDictByType" keep-alive="30" />
```

更新检测分为**全量检测**（返回完整数据，框架比对后刷新）与**增量检测**（只查 `lastUpdateTime` 之后的变化，首选）两类，`check-frequency` 为检测周期（秒）：

| 检测器 | 说明 |
| --- | --- |
| `<sql-increment-checker>` | 最常用：增量 sql，`has-inside-group="true"` 表示结果第一列为内部分类 |
| `<sql-checker>` | 全量检测：每次拉取完整数据比对 |
| `<service-increment-checker>` / `<service-checker>` | 经 service 方法检测更新（签名约定同 service-translate） |
| `<rest-checker>` / `<rest-increment-checker>` | 经 rest 服务检测更新（认证同 rest-translate） |

> 全部 6 种检测器均可叠加 `cluster-time-deviation`（容器属性，默认 1 秒）容忍集群间时钟偏差。

### rest 模式认证（basic / jwt）

rest 模式的缓存获取（`rest-translate`）与 rest 形式的更新检测（`rest-checker`/`rest-increment-checker`）支持 **basic（默认）与 jwt 两种认证模式**（**6.0.4 版本起支持 jwt**），jwt 模式下 token 的获取方式有三种、三选一：

```xml
<!-- basic 模式(默认,兼容既有配置):用户名密码基础认证 -->
<rest-translate cache="restCache" url="https://xxx/cache/list"
    auth-type="basic" username="admin" password="xxx" />

<!-- jwt 模式一:登录获取 token(表单提交 username/password,响应json按 token-path 提取并缓存) -->
<rest-translate cache="restCache" url="https://xxx/cache/list"
    auth-type="jwt" username="admin" password="xxx"
    token-url="https://xxx/login" token-path="data.token" />

<!-- jwt 模式二:本地自签名(无需登录接口,服务端以同密钥或公钥验签) -->
<rest-translate cache="restCache" url="https://xxx/cache/list"
    auth-type="jwt" username="admin" token-secure-key="xxxx"
    sign-algorithm="HS256" />

<!-- jwt 模式三:直接配置静态长效 token -->
<rest-translate cache="restCache" url="https://xxx/cache/list"
    auth-type="jwt" authorization="xxxxx" />
```

jwt 取 token 的三种方式 **token-url / token-secure-key / authorization 三选一**（同时配置时按此顺序优先）：

| 属性 | 说明 | 默认值 |
| --- | --- | --- |
| `auth-type` | 认证模式：`basic`（默认）/ `jwt` | basic |
| `token-url` | 获取 token 的登录地址（表单提交 username/password） | - |
| `token-path` | 登录响应 json 中 token 字段路径，支持点路径（如 `data.token`） | access_token |
| `token-prefix` | 请求头值前缀；设为 `none` 时仅发送裸 token | Bearer |
| `token-header` | 携带 token 的请求头名称 | Authorization |
| `token-expire` | token 有效期（秒），登录响应含 `expires_in` 时以响应为准 | 1800 |
| `token-secure-key` | 自签名密钥（HS 系列为共享密钥；RS 系列为 PKCS#8 私钥） | - |
| `sign-algorithm` | 自签名算法：HS256 / HS384 / HS512 / RS256 / RS384 / RS512 | HS256 |
| `authorization` | 直接配置的静态 token（长效 token 场景） | - |

运行机制：token 获取后缓存并在临近过期时自动刷新；请求遇 401 时自动失效并重登（或重新签名）重试一次。自签名模式在本地生成 jwt（claims 含 sub=username、iat、exp），HS 系列为共享密钥、RS 系列为 PKCS#8 私钥（可由 `openssl pkcs8 -topk8 -nocrypt` 转换）。

> [!TIP]
> 上面的缓存都是**全量加载**模式。如果数据量达到百万级以上（如平台型电商 SKU、号码归属地），请使用[超大规模主数据缓存（FIFO）](/translate/sqltoy_FIFO_translate.md)：缓存不做全量加载，翻译时未命中的 key 动态批量获取，本地仅保留最常用的数据。

## 测试验证
### 类OrderInfoVO增加2个属性

```java
@Data
@Accessors(chain = true)
public class OrderInfoVO implements Serializable {
	/**
	 * 
	 */
	private static final long serialVersionUID = 3853685083880883292L;
/*---begin-auto-generate-don't-update-this-area--*/	
// 中间属性这里省略
/*---end-auto-generate-don't-update-this-area--*/

	//新扩展的2个属性
	/**
	 * 机构名称
	 */
	private String organName;
	
	/**
	 * 订单类别名称
	 */
	private String orderTypeName;
}
```

### 编写测试类

1. Java代码模式

```java
package com.sqltoy.helloworld.service;

import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.sagacity.sqltoy.config.model.Translate;
import org.sagacity.sqltoy.dao.LightDao;
import org.sagacity.sqltoy.model.MapKit;
import org.sagacity.sqltoy.model.QueryExecutor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import com.sqltoy.helloworld.dto.OrderInfoVO;

@SpringBootTest
public class TranslateTest {
	@Autowired
	LightDao lightDao;
	
	//基于findByQuery/findPageByQuery/findEntity/findPageEntity 中
	//的QueryExecutor或EntityQuery使用translates(Translate...Translates)
	@Test
	public void testTranslate() {
		String sql = """
				select t.*,
				       -- 额外扩展两个查询属性，用于映射到VO的名称属性上
				       t.order_type orderTypeName,
				       t.organ_id organName
				from SQLTOY_ORDER_INFO t
				where 1=1
				#[and t.status in (:statusAry)]
				#[and t.create_time>=:beginTime]
				#[and t.create_time<=:endTime]
				""";
		List<OrderInfoVO> result = lightDao.findByQuery(new QueryExecutor(sql)
				.translates(new Translate("dictKeyNameCache").setCacheType("ORDER_TYPE").setColumn("orderTypeName"),
						new Translate("organIdNameCache").setColumn("organName"))
				.values(MapKit.keys("statusAry", "beginTime", "endTime").values(new Integer[] { 1 },
						LocalDateTime.parse("2024-10-17T00:00:01"), null))
				.resultType(OrderInfoVO.class)).getRows();
		// 打印缓存翻译结果:orderTypeName、organName 两列已由缓存翻译填充
		result.forEach(row -> System.err.println(row.getOrderTypeName() + " | " + row.getOrganName()));
	}
	//xml中的
	//<translate cache="dictKeyNameCache" cache-type="ORDER_TYPE" columns="orderTypeName"/>
	//<translate cache="organIdNameCache" columns="organName"/>
	// sql参见com/sqltoy/helloworld/sqltoy/sqltoy-helloworld.sql.xml 文件,sqlId要全局唯一
	@Test
	public void testTranslateWithSqlId() {
		List<OrderInfoVO> result = lightDao.find("helloworld_search_orderInfo",
				MapKit.keys("statusAry", "beginTime", "endTime").values(new Integer[] { 1 },
						LocalDateTime.parse("2024-10-17T00:00:01"), null),
				OrderInfoVO.class);
		// 打印缓存翻译结果:orderTypeName、organName 两列已由缓存翻译填充
		result.forEach(row -> System.err.println(row.getOrderTypeName() + " | " + row.getOrganName()));
	}
	
	/**
	 * 在OrderInfoVO属性:organName、orderTypeName上加注解模式实现缓存翻译 如:
	 * @Translate(cacheName = "organIdNameCache", keyField = "organId")
	 * private String organName;
	 */
	@Test
	public void testTranslateByAnnotationTrans() {
		List<OrderInfoVO> result = lightDao.findEntity(OrderInfo.class,
				// select * 场景无需写.select()这里仅仅示范一下
				// EntityQuery.create().unselect(排除的字段)
				EntityQuery.create().select()
						// 沿用sqltoy动态条件的规则
						.where("#[and status in (:statusAry)]#[and createTime>=:beginTime]#[and createTime<=:endTime]")
						.values(MapKit.keys("statusAry", "beginTime", "endTime").values(new Integer[] { 1 },
								LocalDateTime.parse("2024-10-17T00:00:01"), null)),
				OrderInfoVO.class);
		// 打印缓存翻译结果:orderTypeName、organName 两列已由缓存翻译填充
		result.forEach(row -> System.err.println(row.getOrderTypeName() + " | " + row.getOrganName()));
	}
}

```

2. xml模式

```xml
<?xml version="1.0" encoding="UTF-8"?>
<sagacity
	xmlns="https://www.sagframe.com/schema/sqltoy-translate"
	xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
	xsi:schemaLocation="https://www.sagframe.com/schema/sqltoy-translate https://sagframe.github.io/schema/sqltoy-translate.xsd">
	<!-- 缓存有默认失效时间，默认为1小时,因此只有较为频繁的缓存才需要及时检测 -->
	<cache-translates>
		<!-- 基于sql直接查询的方式获取缓存 -->
		<sql-translate cache="dictKeyNameCache">
			<sql>
			<![CDATA[
				select t.DICT_KEY,t.DICT_NAME,t.STATUS
				from SQLTOY_DICT_DETAIL t
		        where t.DICT_TYPE=:dictType
		        order by t.SHOW_INDEX
			]]>
			</sql>
		</sql-translate>
		<!-- 机构号和机构名称的缓存 -->
		<sql-translate cache="organIdNameCache">
			<sql>
			<![CDATA[
				select ORGAN_ID,ORGAN_NAME from SQLTOY_ORGAN_INFO order by SHOW_INDEX
			]]>
			</sql>
		</sql-translate>
	</cache-translates>

	<!-- 缓存刷新检测,可以提供多个基于sql、service、rest服务检测 -->
	<cache-update-checkers cluster-time-deviation="1">
		<!-- 基于sql的缓存更新检测 -->
		<sql-increment-checker cache="organIdNameCache"	check-frequency="60">
			<sql><![CDATA[
			--#not_debug#--
			select ORGAN_ID,ORGAN_NAME 
			from SQLTOY_ORGAN_INFO
			where UPDATE_TIME >=:lastUpdateTime
			]]></sql>
		</sql-increment-checker>

		<!-- 增量更新，带有内部分类的查询结果第一列是分类 -->
		<sql-increment-checker cache="dictKeyNameCache"	check-frequency="15" has-inside-group="true">
			<sql><![CDATA[
			--#not_debug#--
			select t.DICT_TYPE,t.DICT_KEY,t.DICT_NAME,t.STATUS
			from SQLTOY_DICT_DETAIL t
	        where t.UPDATE_TIME >=:lastUpdateTime
			]]></sql>
		</sql-increment-checker>
	</cache-update-checkers>
</sagacity>
```

## 缓存的其他用法

### 1、直接获取缓存（下拉框、筛选条件等）

除被 sql 自动翻译使用外，缓存也可以直接取出来给页面用：下拉框、checkbox、suggest 联想、报表筛选条件，都不必再写一遍字典表、机构表的 select。

**接口**

```java
/**
 * 获取sqltoy中用于翻译的缓存,方便用于页面下拉框选项、checkbox选项、suggest组件等
 * @param cacheName 缓存名称,即 sql-translate 中 cache 属性声明的名字
 * @param cacheType 如是数据字典,则传入字典类型否则为null即可
 */
public HashMap<String, Object[]> getTranslateCache(String cacheName, String cacheType);

/**
 * 将缓存数据以对象形式获取
 * @param reusltType 缓存定义时的sql属性名称或自定义的properties属性要跟resultType的属性对应
 */
public <T> List<T> getTranslateCache(String cacheName, String cacheType, Class<T> reusltType);
```

**返回结构**

- 前者返回 `HashMap<String, Object[]>`：key 是缓存定义里的 key 列（默认第 0 列），value 是整行数组，列顺序与 `<sql-translate>` 中 select 的顺序一致；
- 后者按 properties（未配置时取 select 列名）映射成对象，也可以传 `Map.class`、`LinkedHashMap.class`，此时 map 的 key 就是列名；
- `cacheType` 只有字典这类带分类的缓存才需要传，机构、员工等不分类型的传 `null`；
- 缓存名未定义会抛 `DataAccessException`，不会静默返回空集合；`existCache(cacheName)`、`getCacheNames()` 可用于启动自检或做配置页。

**列约定：key、name、扩展属性…、sort_no、status**

自定义缓存的 sql 建议统一按这个顺序输出，`sort_no`（排序号）和 `status`（是否有效）固定放最后两列：

```sql
select t.ORGAN_ID,      -- key,第 0 列
       t.ORGAN_NAME,    -- name,翻译取值列(与 cacheNameIndex 默认值 1 对应)
       t.ORGAN_TYPE,    -- 扩展属性,放中间,可以有多列
       t.SHOW_INDEX,    -- sort_no,倒数第二列
       t.STATUS         -- status,最后一列
from SQLTOY_ORGAN_INFO t
```

这个约定解决三件事：

- **取值位置固定**：`row[0]` 取 key、`row[1]` 取名称、中间列取扩展属性；新增列只往中间加，不要追加到末尾，否则最后两列的位置就不再是排序号和状态；
- **顺序要自己排**：缓存底层是 `HashMap`，本身无序，按倒数第二列的 `sort_no` 排一次再给前端；
- **有效、全量分场景**：新增和编辑的下拉只取 `status` 有效的；查询条件、历史单据展示要取全量，否则已停用的值选不到、也翻译不出来。

**示例**

```java
/**
 * 按上面的列约定输出选项
 * @param onlyValid true=只取有效(新增、编辑场景) false=全量(查询条件、历史数据场景)
 */
public List<SelectOption> options(Map<String, Object[]> cache, boolean onlyValid) {
    if (cache == null || cache.isEmpty()) {
        return Collections.emptyList();
    }
    int size = cache.values().iterator().next().length;
    int sortIdx = size - 2, statusIdx = size - 1;
    return cache.values().stream()
            .filter(row -> !onlyValid || "1".equals(String.valueOf(row[statusIdx])))
            .sorted(Comparator.comparingLong(row -> toLong(row[sortIdx])))
            .map(row -> new SelectOption(String.valueOf(row[0]), String.valueOf(row[1])))
            .collect(Collectors.toList());
}

Map<String, Object[]> cache = lightDao.getTranslateCache("organIdNameCache", null);
List<SelectOption> addOptions = options(cache, true);     // 新增页:只给有效的
List<SelectOption> queryOptions = options(cache, false); // 查询条件:全量,才能命中历史值

// 扩展属性按中间列取,例如机构类型
String organType = (String) cache.get("S0001")[2];
```

**两点注意**

- `status` 的类型随数据库而异（Oracle 是 `NUMBER`/`BigDecimal`、MySQL 可能是 `CHAR`），比较时统一转字符串或取 `Number.intValue()`；
- 对象形式（`getTranslateCache(cacheName, cacheType, OrganInfoVO.class)`）的返回顺序同样不保证，VO 属性按同一套列约定命名之后，仍然要按 `sortNo` 排一次。

> 字典缓存（`dictKeyNameCache`）的列由字典表结构决定（`DICT_KEY`、`DICT_NAME`、`STATUS`…），不适用"最后两列"的约定，按下标取值或转 VO 即可。

> 缓存本身带刷新机制（见上文 `cache-update-checkers`、`cache-seconds`），页面取到的就是当前缓存内容，不需要再套一层本地缓存。

### 2、调用缓存对集合进行翻译

```java
/**
 * 对数据集合通过反调函数对具体属性进行翻译
 * @param dataSet        数据集合
 * @param cacheName      缓存名称
 * @param cacheType      例如数据字典存在分类的缓存填写字典分类，其它的如员工、机构等填null
 * @param cacheNameIndex 默认为1，缓存名称在缓存数组的第几列(因为有:名称、别名、简称、全称之说)
 * @param handler
 */
public void translate(Collection dataSet, String cacheName, String cacheType, Integer cacheNameIndex,
		TranslateHandler handler);
		
//用法示例
lightDao.translate(staffVOs, "staffIdName", null, 1, new TranslateHandler() {
	//告知key值
	public Object getKey(Object row) {
		return ((StaffInfoVO)row).getStaffId();
	}
	// 将翻译后的名称值设置到对应的属性上
	public void setName(Object row, String name) {
		((StaffInfoVO)row).setStaffName(name);
	}
});
```

### 3、调用缓存进行过滤

```java
/**
 * 通过缓存将名称进行模糊匹配取得key的集合
 * @param cacheMatchFilter
 * @param matchRegexes     数组
 * @return
 */
public String[] cacheMatchKeys(CacheMatchFilter cacheMatchFilter, String... matchRegexes);

//示例
String[] keys = lightDao.cacheMatchKeys(CacheMatchFilter.create()
		.cacheName("organIdNameCache")
		//对第一列机构名称进行匹配，可以matchIndexs(1,2) 机构名称、别称
		.matchIndexs(1)
		//设置返回列为第0列
		.cacheKeyIndex(0)
		//优先以equal方式进行匹配(如有：上海新能源\ 中国上海新能源发展公司，传入:上海新能源 就返回第一个的机构代码，否则就以like形式匹配)
		.priorMatchEqual(true)
		//匹配结果数量
		.matchSize(2), "新能源研究院");
```

## 缓存翻译的附加场景

### 一个字段多次翻译 / 逻辑条件翻译

同一个字段可以配置多个 `<translate>` 按不同缓存翻译；配合 `where` 属性可做**逻辑条件翻译**（条件成立才翻译），支持四种逻辑：`==`、`!=`、`in`、`out`：

```xml
<!-- 仅当订单类型为 PO 时才翻译 -->
<translate cache="orderTypeCache" columns="orderTypeName" where="order_type==PO" />
<!-- 不等于 / in / out 同理 -->
<!-- <translate ... where="status!=0" /> -->
<!-- <translate ... where="order_type in (PO,SPO)" /> -->
<!-- <translate ... where="order_type out (SALES)" /> -->
```

### 多值拆分翻译（split-sign / link-sign）

字段值为 `F,M` 这类**多代码拼接**时，通过 `split-sign` 指定分隔符逐个翻译，再用 `link-sign` 重新拼接：

```xml
<!-- "F,M" → 翻译后 "女,男" -->
<translate cache="sexCache" columns="sexName" split-sign="," link-sign="、" />
```

### 租户隔离翻译

多租户场景下，`cache-type` 可结合公共字段扩展动态传入当前用户所属租户 ID（形如 `${user_tenant_id}`），实现**按租户隔离的缓存**（复用数据字典缓存的分类机制）：

```xml
<translate cache="tenantConfigCache" cache-type="${user_tenant_id}" columns="configName" />
```

### i18n 国际化翻译

在 `sqltoy-translate.xml` 的缓存定义上增加 **`i18n`** 属性（格式 `语言:列序号`，逗号或分号分隔，如 `zh_cn:1,en_us:2`），即可让翻译按当前语言取对应列的值：

```xml
<!-- 缓存 sql 需同时查出各语言的名称列，i18n 声明语言与列的对应 -->
<sql-translate cache="dictCache" datasource="dataSource" i18n="zh_cn:1,en_us:2">
    <sql><![CDATA[
        select t.DICT_KEY, t.DICT_NAME, t.DICT_NAME_EN
        from SQLTOY_DICT_DETAIL t
        where t.DICT_TYPE=:dictType
    ]]></sql>
</sql-translate>
```

代码中通过 `I18nThreadHolder` 设置当前线程语言（实际项目一般通过 filter 统一注入用户的 locale，请求结束时 `remove()`）：

```java
I18nThreadHolder.put("en_us");
try {
    // 此次查询的缓存翻译将取 en_us 对应列(DICT_NAME_EN)的值
    List result = lightDao.find("sqltoy_dict_find", paramsMap, DictInfoVO.class);
} finally {
    I18nThreadHolder.remove();
}
```
