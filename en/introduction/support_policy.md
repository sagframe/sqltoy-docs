# Version & Support Policy

> Last updated: December 2026 · applies to the 6.0 line

This page exists because "is it maintained?" is the first question a team asks before adopting an ORM, and a feature table never answers it. Here is what we actually commit to, and what we don't.

## 1. Which line should you use

| Line | Status | Baseline | Notes |
| --- | --- | --- | --- |
| **6.0.x core** | Active — features and fixes | JDK 17+, Spring Boot 3.x–4.x | Current release: `6.0.23` |
| **5.6.104.jre8** | JDK 8 mirror | JDK 8 | Maintained on its own branch; core synced through `6.0.23`, includes the 6.0 API/package changes; works with `quickvo-maven-plugin` |
| **sagacity-sqltoy-quarkus 1.0.x** | Active, independent version line | Quarkus 4.0.2.1 / Java 21+ | First released as `1.0.0` with core 6.0.16, current `1.0.7`; Quarkus 3.x LTS is **not** adapted |

Adapters share the core version number: `sagacity-sqltoy-spring-starter` (Spring Boot), `sagacity-sqltoy-spring` (traditional Spring), `sagacity-sqltoy-solon-plugin` (Solon), `sagacity-sqltoy` (plain Java).

## 2. What a release contains

- New capabilities and fixes, listed per release in the [changelog](/introduction/changelog.md).
- Behaviour changes, when they are unavoidable — each one is called out in the release note and in a chapter of the [6.0 upgrade guide](/introduction/upgrade_6.0.md), with the reason and the action required.
- No silent fallbacks on correctness-critical paths. Silent fallback is how data bugs hide: a swallowed exception looks like a successful query until someone reconciles the numbers. `6.0.17` is the clearest statement of this policy — `@if` evaluation failures, `cache-arg` match failures, translate-cache fetch failures and hot-path calculation failures now throw by default. Where a softer mode is defensible, there is an explicit switch (`cache-arg` `tighten`, translate cache `warn`).

## 3. Upgrade discipline

- Patch releases within `6.0.x` are intended to be upgradeable without code changes. When that isn't true, it is documented as a **behaviour change**, not as a footnote.
- A clean startup is not verification. Behaviour changes surface at SQL execution time — the upgrade checklist tells you which statements to actually run.
- Mixing `&&` and `||` inside `@if` has no compatibility switch: it is a hard error by design, because the previous behaviour silently produced the wrong branch.

## 4. Deprecation

Deprecated APIs are announced in the release notes and the upgrade guide. Removal is flagged as breaking in the same document — no API disappears without a note in the release it disappears in.

## 5. Support channels and what to expect

| Channel | Use it for |
| --- | --- |
| [GitHub Issues](https://github.com/sagframe/sagacity-sqltoy/issues) | Reproducible bugs and feature requests |
| [GitHub Discussions](https://github.com/sagframe/sagacity-sqltoy/discussions) | Questions, design discussions, "how do I…" |
| QQ group **531812227** | Chinese-language real-time chat |

Support is **best-effort, no SLA**. A useful bug report contains: framework version, adapter (Spring Boot / Solon / Quarkus / plain Java), database and dialect, the minimal SQL or test that reproduces it, and the stack trace. Reports without a reproduction usually stall — not out of indifference, but because guessing at a cause wastes more time than it saves.

Security-sensitive reports: open an issue that says only "security issue, please contact me" without details, and we will arrange a private channel.

## 6. Compatibility we do commit to

- **JDK**: 17+ for 6.0.x; JDK 8 through `5.6.104.jre8`.
- **Frameworks**: Spring Boot 3.x/4.x via the starter, traditional Spring, Solon, Quarkus 4.0.2.1 (Java 21), or plain Java.
- **Databases**: the 26 dialects listed in [Supported Databases](/introduction/db_list.md). Coverage is not uniform — features that depend on database capabilities (window functions, dialect-specific DDL) follow the database, and the dialect page says which is which. **SQL Server is supported from 2016+** (second/millisecond differences use `DATEDIFF_BIG` since 6.0.19); Kingbase is treated as PostgreSQL — MySQL/Oracle compatibility modes must configure `dialect=mysql/oracle` explicitly (OceanBase likewise).
- **Native image**: GraalVM native builds are supported, with build-time registration. A native-only failure is treated as a bug, not as an unsupported configuration.

## 7. What we do not promise

- No "LTS" label, and no maintenance branches for arbitrary older patches; fixes land on the current `6.0.x` release.
- No SLA, no guaranteed response time, no roadmap dates.
- No promise that every combination of Spring / Quarkus / JDK versions is tested. The tested combinations are the ones in the table above.
- No commitment that a feature works identically on all 26 databases.

## 8. License and the real long-term guarantee

Apache-2.0, commercial use permitted, no paid tier, no open-core split. If this project ever stops meeting your needs, the license lets you fork it and keep your SQL — which is the only guarantee that survives any maintainer, including me.
