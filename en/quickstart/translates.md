# Cache Translate Introduction

Cache translate exists to simplify SQL logic and avoid excessive joins. Example: when querying the staff table, an employee's post, home town and skill level are data-dictionary codes that must be shown as names. Multi-value translation is supported:
a field containing `A,B,C` is translated into `Name A,Name B,Name C`.

## Main use cases

1. Reduce join queries — simpler SQL and a significant efficiency gain
2. Fetch caches directly through the API to feed business logic or the UI, avoiding a database hit every time
    e.g. front-end selects, checkboxes, suggest components and organization trees can read straight from the cache
3. Filter cache data through the API and reverse-match keys, replacing SQL LIKE queries

## Three ways to use cache translate

1. The `<translate>` tag in the sql xml
2. `QueryExecutor::translates(Translate... translates)` in findByQuery (and EntityQuery equivalents)
3. The `@Translate` annotation on DTO properties

## Create the dictionary and organization tables

SQL sample script: [translate_template.sql](https://github.com/sagframe/sqltoy-docs/blob/main/scripts/translate_template.sql)

## Configure cache translate
### Enable cache translate in sqltoy
```yml
spring:
    sqltoy:
        # defaults to classpath:sqltoy-translate.xml;classpath:translates — no config needed with default naming
        translateConfig: classpath:sqltoy-translate.xml
```
### The sqltoy-translate.xml file

> For the schema location of `sqltoy-translate.xml` and IDE completion setup, see the [XML Schema Guide](/en/config/xml_schemas.md).

```xml
<?xml version="1.0" encoding="UTF-8"?>
<sagacity
	xmlns="https://www.sagframe.com/schema/sqltoy-translate"
	xmlns:xsi="https://www.w3.org/2001/XMLSchema-instance"
	xsi:schemaLocation="https://www.sagframe.com/schema/sqltoy-translate https://sagframe.github.io/schema/sqltoy-translate.xsd">
	<!-- caches expire by default after 1 hour, so only frequently-changing caches need timely checkers -->
	<cache-translates>
		<!-- cache loaded directly by a sql query -->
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
		<!-- organ id to organ name cache -->
		<sql-translate cache="organIdNameCache">
			<sql>
			<![CDATA[
				select ORGAN_ID,ORGAN_NAME from SQLTOY_ORGAN_INFO order by SHOW_INDEX
			]]>
			</sql>
		</sql-translate>
	</cache-translates>

	<!-- cache refresh checkers; multiple sql/service/rest based checkers are allowed -->
	<cache-update-checkers cluster-time-deviation="1">
		<!-- sql-based cache update checker -->
		<sql-increment-checker cache="organIdNameCache"	check-frequency="60">
			<sql><![CDATA[
			--#not_debug#--
			select ORGAN_ID,ORGAN_NAME 
			from SQLTOY_ORGAN_INFO
			where UPDATE_TIME >=:lastUpdateTime
			]]></sql>
		</sql-increment-checker>

		<!-- incremental update where the first column of the result is the inside category -->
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

### Overview of cache definition and update-checker types

`sqltoy-translate.xml` supports **4 cache definition types** (under `<cache-translates>`) and **6 update checkers** (under `<cache-update-checkers>`), freely combinable by data source:

| Type | Use case | Key attributes |
| --- | --- | --- |
| `<sql-translate>` | The most common: one sql query loads the full key/name cache | `cache`, `datasource`, `sql` (attribute or child element) |
| `<service-translate>` | Cache data must be post-processed by a service (multi-source aggregation, decryption before caching, etc.) | `service` (spring bean name), `method` |
| `<rest-translate>` | Cache data comes from a REST service (with basic/jwt auth, see next section) | `url`, `username`, `password`, `auth-type`, etc. |
| `<local-translate>` | Local static/dynamic data: a properties file, or combined with the FIFO dynamic cache | `properties`, `sid`, `dynamic-cache` series (see [FIFO cache](/en/translate/sqltoy_FIFO_translate.md)) |

All 4 cache definitions share a set of capacity/lifecycle attributes: `cache` (required), `keep-alive` (seconds alive, default 3600), `heap` (max in-heap entries, default 10000), `off-heap` (off-heap MB, default 0), `disk-size` (disk MB, default 0), `i18n` (e.g. `zh_cn:1,en_us:2`), `desc`.

Method-signature contract of `service-translate`: `service` is first resolved as a spring bean name; if not found and the name contains `.`, it is resolved as a fully-qualified class name. The method takes a **single String argument** (the cache category cacheType; empty when no cache-type is configured) and returns `List<List>` / `List<Object[]>` (or `Map<String,Object[]>`):

```xml
<!-- Example: dictService.getDictByType(String cacheType) -->
<service-translate cache="dictKeyNameCache" service="dictService" method="getDictByType" keep-alive="30" />
```

Update checkers come in two flavors — **full check** (fetches the complete data and compares) and **incremental check** (queries only changes after `lastUpdateTime`; preferred) — with `check-frequency` being the check interval in seconds:

| Checker | Description |
| --- | --- |
| `<sql-increment-checker>` | The most common: incremental sql; `has-inside-group="true"` means the first result column is the inside category |
| `<sql-checker>` | Full check: fetches the complete data for comparison each time |
| `<service-increment-checker>` / `<service-checker>` | Update detection via a service method (same signature contract as service-translate) |
| `<rest-checker>` / `<rest-increment-checker>` | Update detection via a REST service (same auth as rest-translate) |

> All 6 checkers accept the container attribute `cluster-time-deviation` (default 1 second) to tolerate clock drift across a cluster.

### REST authentication (basic / jwt)

REST-mode cache fetching (`rest-translate`) and REST-form update checking (`rest-checker`/`rest-increment-checker`) support **two authentication modes — basic (default) and jwt** (**jwt since 6.0.4**); under jwt the token can be obtained in one of three ways, mutually exclusive:

```xml
<!-- basic mode (default, backward compatible): username/password basic auth -->
<rest-translate cache="restCache" url="https://xxx/cache/list"
    auth-type="basic" username="admin" password="xxx" />

<!-- jwt mode 1: fetch the token by login (username/password submitted as a form,
     the token is extracted from the json response via token-path and cached) -->
<rest-translate cache="restCache" url="https://xxx/cache/list"
    auth-type="jwt" username="admin" password="xxx"
    token-url="https://xxx/login" token-path="data.token" />

<!-- jwt mode 2: self-signed locally (no login endpoint; the server verifies with the same secret or the public key) -->
<rest-translate cache="restCache" url="https://xxx/cache/list"
    auth-type="jwt" username="admin" token-secure-key="xxxx"
    sign-algorithm="HS256" />

<!-- jwt mode 3: static long-lived token configured directly -->
<rest-translate cache="restCache" url="https://xxx/cache/list"
    auth-type="jwt" authorization="xxxxx" />
```

The three ways of obtaining the jwt token — **token-url / token-secure-key / authorization — are mutually exclusive** (when several are configured, priority follows this order):

| Attribute | Description | Default |
| --- | --- | --- |
| `auth-type` | Authentication mode: `basic` (default) / `jwt` | basic |
| `token-url` | Login url to fetch the token (username/password submitted as a form) | - |
| `token-path` | Token field path in the login response json, dot path supported (e.g. `data.token`) | access_token |
| `token-prefix` | Header value prefix; set to `none` to send the bare token | Bearer |
| `token-header` | Header name carrying the token | Authorization |
| `token-expire` | Token validity in seconds; `expires_in` in the login response takes precedence | 1800 |
| `token-secure-key` | Self-signing key (HS family: shared secret; RS family: PKCS#8 private key) | - |
| `sign-algorithm` | Self-signing algorithm: HS256 / HS384 / HS512 / RS256 / RS384 / RS512 | HS256 |
| `authorization` | Static token configured directly (long-lived token scenario) | - |

Runtime behavior: the token is cached and refreshed automatically when nearly expired; on a 401 the token is invalidated and re-fetched (or re-signed) with one retry. The self-signing mode generates the jwt locally (claims include sub=username, iat, exp); HS keys are shared secrets, RS keys are PKCS#8 PEM private keys (convertible via `openssl pkcs8 -topk8 -nocrypt`).

> [!TIP]
> The caches above are all **full-load** mode. If your data reaches millions of rows (e.g. marketplace SKUs, phone-number regions), use the [Large-Scale Master-Data Cache (FIFO)](/en/translate/sqltoy_FIFO_translate.md): the cache is not fully loaded; missing keys are fetched in batches on demand, and the local cache keeps only the hottest data.

## Test it
### Add 2 properties to OrderInfoVO

```java
@Data
@Accessors(chain = true)
public class OrderInfoVO implements Serializable {
	/**
	 * 
	 */
	private static final long serialVersionUID = 3853685083880883292L;
/*---begin-auto-generate-don't-update-this-area--*/	
// existing properties omitted here
/*---end-auto-generate-don't-update-this-area--*/

	// two new extended properties
	/**
	 * Organ name
	 */
	private String organName;
	
	/**
	 * Order type name
	 */
	private String orderTypeName;
}
```

### Write the test class

1. Java-code mode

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
	
	// use translates(Translate...Translates) on the QueryExecutor/EntityQuery of
	// findByQuery / findPageByQuery / findEntity / findPageEntity
	@Test
	public void testTranslate() {
		String sql = """
				select t.*,
				       -- two extra query columns mapped to the name properties of the VO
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
		// print the translate result: orderTypeName / organName are filled by cache translate
		result.forEach(row -> System.err.println(row.getOrderTypeName() + " | " + row.getOrganName()));
	}
	// the xml equivalent:
	//<translate cache="dictKeyNameCache" cache-type="ORDER_TYPE" columns="orderTypeName"/>
	//<translate cache="organIdNameCache" columns="organName"/>
	// sql see com/sqltoy/helloworld/sqltoy/sqltoy-helloworld.sql.xml; sqlId must be globally unique
	@Test
	public void testTranslateWithSqlId() {
		List<OrderInfoVO> result = lightDao.find("helloworld_search_orderInfo",
				MapKit.keys("statusAry", "beginTime", "endTime").values(new Integer[] { 1 },
						LocalDateTime.parse("2024-10-17T00:00:01"), null),
				OrderInfoVO.class);
		// print the translate result: orderTypeName / organName are filled by cache translate
		result.forEach(row -> System.err.println(row.getOrderTypeName() + " | " + row.getOrganName()));
	}
	
	/**
	 * Annotation mode: put @Translate on the organName / orderTypeName properties of OrderInfoVO, e.g.:
	 * @Translate(cacheName = "organIdNameCache", keyField = "organId")
	 * private String organName;
	 */
	@Test
	public void testTranslateByAnnotationTrans() {
		List<OrderInfoVO> result = lightDao.findEntity(OrderInfo.class,
				// for select * there is no need to call .select(); shown here for demonstration only
				// EntityQuery.create().unselect(excludedFields)
				EntityQuery.create().select()
						// follows the sqltoy dynamic-condition rules
						.where("#[and status in (:statusAry)]#[and createTime>=:beginTime]#[and createTime<=:endTime]")
						.values(MapKit.keys("statusAry", "beginTime", "endTime").values(new Integer[] { 1 },
								LocalDateTime.parse("2024-10-17T00:00:01"), null)),
				OrderInfoVO.class);
		// print the translate result: orderTypeName / organName are filled by cache translate
		result.forEach(row -> System.err.println(row.getOrderTypeName() + " | " + row.getOrganName()));
	}
}

```

2. xml mode

```xml
<?xml version="1.0" encoding="UTF-8"?>
<sagacity
	xmlns="https://www.sagframe.com/schema/sqltoy-translate"
	xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
	xsi:schemaLocation="https://www.sagframe.com/schema/sqltoy-translate https://sagframe.github.io/schema/sqltoy-translate.xsd">
	<!-- caches expire by default after 1 hour, so only frequently-changing caches need timely checkers -->
	<cache-translates>
		<!-- cache loaded directly by a sql query -->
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
		<!-- organ id to organ name cache -->
		<sql-translate cache="organIdNameCache">
			<sql>
			<![CDATA[
				select ORGAN_ID,ORGAN_NAME from SQLTOY_ORGAN_INFO order by SHOW_INDEX
			]]>
			</sql>
		</sql-translate>
	</cache-translates>

	<!-- cache refresh checkers; multiple sql/service/rest based checkers are allowed -->
	<cache-update-checkers cluster-time-deviation="1">
		<!-- sql-based cache update checker -->
		<sql-increment-checker cache="organIdNameCache"	check-frequency="60">
			<sql><![CDATA[
			--#not_debug#--
			select ORGAN_ID,ORGAN_NAME 
			from SQLTOY_ORGAN_INFO
			where UPDATE_TIME >=:lastUpdateTime
			]]></sql>
		</sql-increment-checker>

		<!-- incremental update where the first column of the result is the inside category -->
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

## Other uses of the cache

### 1. Fetch a cache directly (select options, filter conditions)

Besides being used by the automatic sql translation, a cache can also be read directly for the front end: select boxes, checkbox groups, suggest inputs and reporting filter conditions no longer need their own dictionary-table or organization-table select.

**API**

```java
/**
 * Get a translate cache, handy for front-end select options, checkboxes, suggest components, etc.
 * @param cacheName the cache name, i.e. the cache attribute of sql-translate
 * @param cacheType for data dictionaries pass the dictionary type, otherwise null
 */
public HashMap<String, Object[]> getTranslateCache(String cacheName, String cacheType);

/**
 * Get cache data in object form
 * @param reusltType must correspond to the sql attribute names of the cache definition or the custom properties
 */
public <T> List<T> getTranslateCache(String cacheName, String cacheType, Class<T> reusltType);
```

**Return structure**

- The first returns `HashMap<String, Object[]>`: the key is the key column of the cache definition (column 0 by default) and the value is the whole row, in the same column order as the `select` of `<sql-translate>`;
- The second maps rows to objects using `properties` (or the select column names when not configured); `Map.class` and `LinkedHashMap.class` are accepted too, in which case the map keys are the column names;
- `cacheType` is only needed for caches split by category such as dictionaries; pass `null` for organizations, employees and the like;
- An undefined cache name throws `DataAccessException` instead of silently returning an empty list; `existCache(cacheName)` and `getCacheNames()` help with startup self-checks or a configuration page.

**Column convention: key, name, extra attributes ..., sort_no, status**

For custom caches, emit the columns in this order, with `sort_no` (sort number) and `status` (valid flag) always in the last two columns:

```sql
select t.ORGAN_ID,      -- key, column 0
       t.ORGAN_NAME,    -- name, the value used for translation (matches cacheNameIndex, default 1)
       t.ORGAN_TYPE,    -- extra attributes in the middle, as many as needed
       t.SHOW_INDEX,    -- sort_no, second to last
       t.STATUS         -- status, last
from SQLTOY_ORGAN_INFO t
```

The convention solves three things:

- **Stable positions**: `row[0]` is the key, `row[1]` is the name and the middle holds extra attributes; add new columns in the middle and never at the end, otherwise the last two columns stop being the sort number and the valid flag;
- **Ordering is yours**: the cache is a `HashMap` and therefore unordered, so sort once by the second-to-last column (`sort_no`) before returning it to the front end;
- **Valid vs. full set**: create and edit select boxes take only rows whose `status` is valid, while query conditions and historical documents need the full set, otherwise disabled values can neither be selected nor translated.

**Example**

```java
/**
 * Build options from the column convention above
 * @param onlyValid true = valid rows only (create/edit), false = full set (query conditions, history)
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
List<SelectOption> addOptions = options(cache, true);     // create page: valid rows only
List<SelectOption> queryOptions = options(cache, false); // query conditions: full set, so old values still hit

// extra attributes come from the middle columns, e.g. the organization type
String organType = (String) cache.get("S0001")[2];
```

**Two things to watch**

- The type of `status` depends on the database (Oracle `NUMBER`/`BigDecimal`, MySQL possibly `CHAR`), so compare it as a string or through `Number.intValue()`;
- The object form (`getTranslateCache(cacheName, cacheType, OrganInfoVO.class)`) does not guarantee order either, so even with VO properties named after the same convention, sort by `sortNo` once more.

> The dictionary cache (`dictKeyNameCache`) takes its columns from the dictionary table (`DICT_KEY`, `DICT_NAME`, `STATUS`, ...), so the "last two columns" convention does not apply; read it by index or through a VO.

> The cache has its own refresh mechanism (`cache-update-checkers`, `cache-seconds` above), so a page always sees the current cache content and needs no extra local cache.

### 2. Translate a collection through the cache

```java
/**
 * Translate a specific property of each row via a callback
 * @param dataSet        the data collection
 * @param cacheName      cache name
 * @param cacheType      for categorized caches (data dictionary) pass the category; for staff/organ caches pass null
 * @param cacheNameIndex defaults to 1 — the column holding the name in the cache array (name, alias, short name, full name...)
 * @param handler
 */
public void translate(Collection dataSet, String cacheName, String cacheType, Integer cacheNameIndex,
		TranslateHandler handler);
		
// usage example
lightDao.translate(staffVOs, "staffIdName", null, 1, new TranslateHandler() {
	// provide the key
	public Object getKey(Object row) {
		return ((StaffInfoVO)row).getStaffId();
	}
	// set the translated name onto the target property
	public void setName(Object row, String name) {
		((StaffInfoVO)row).setStaffName(name);
	}
});
```

### 3. Filter through the cache

```java
/**
 * Fuzzy-match names against a cache to obtain the matching keys
 * @param cacheMatchFilter
 * @param matchRegexes     array
 */
public String[] cacheMatchKeys(CacheMatchFilter cacheMatchFilter, String... matchRegexes);

// example
String[] keys = lightDao.cacheMatchKeys(CacheMatchFilter.create()
		.cacheName("organIdNameCache")
		// match on the first column (organ name); matchIndexs(1,2) would also match aliases
		.matchIndexs(1)
		// return column 0
		.cacheKeyIndex(0)
		// prefer exact matching (e.g. given "Shanghai New Energy" against "Shanghai New Energy..." and "China Shanghai New Energy Development Co.",
		// the first organ's code is returned; otherwise a LIKE-style match applies)
		.priorMatchEqual(true)
		// max number of matches
		.matchSize(2), "New Energy Research Institute");
```

## Advanced cache-translate scenarios

### Multiple translates per field / conditional translate

The same field can have several `<translate>` tags against different caches; the `where` attribute enables **conditional translation** (translate only when the condition holds), supporting four logics: `==`, `!=`, `in`, `out`:

```xml
<!-- translate only when the order type is PO -->
<translate cache="orderTypeCache" columns="orderTypeName" where="order_type==PO" />
<!-- neq / in / out work the same way -->
<!-- <translate ... where="status!=0" /> -->
<!-- <translate ... where="order_type in (PO,SPO)" /> -->
<!-- <translate ... where="order_type out (SALES)" /> -->
```

### Split-value translation（split-sign / link-sign）

When a field holds **concatenated codes** such as `F,M`, `split-sign` splits them for individual translation and `link-sign` joins the results back:

```xml
<!-- "F,M" → translated to "Female,Male" -->
<translate cache="sexCache" columns="sexName" split-sign="," link-sign="、" />
```

### Tenant-isolated translation

In multi-tenant scenarios, `cache-type` can dynamically carry the current user's tenant id (e.g. `${user_tenant_id}`) through the common-field extension, giving a **tenant-isolated cache** (reusing the data-dictionary categorization mechanism):

```xml
<translate cache="tenantConfigCache" cache-type="${user_tenant_id}" columns="configName" />
```

### i18n translation

Add an **`i18n`** attribute to the cache definition in `sqltoy-translate.xml` (format `locale:columnIndex`, comma- or semicolon-separated, e.g. `zh_cn:1,en_us:2`) so translation picks the value from the column matching the current locale:

```xml
<!-- the cache sql must also select the per-language name columns; i18n declares the locale-to-column mapping -->
<sql-translate cache="dictCache" datasource="dataSource" i18n="zh_cn:1,en_us:2">
    <sql><![CDATA[
        select t.DICT_KEY, t.DICT_NAME, t.DICT_NAME_EN
        from SQLTOY_DICT_DETAIL t
        where t.DICT_TYPE=:dictType
    ]]></sql>
</sql-translate>
```

In code, set the current thread locale via `I18nThreadHolder` (in real projects a filter usually injects the user's locale, calling `remove()` at the end of the request):

```java
I18nThreadHolder.put("en_us");
try {
    // cache translation for this query takes the en_us column (DICT_NAME_EN)
    List result = lightDao.find("sqltoy_dict_find", paramsMap, DictInfoVO.class);
} finally {
    I18nThreadHolder.remove();
}
```
