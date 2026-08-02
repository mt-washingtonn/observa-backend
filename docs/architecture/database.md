# База данных

СУБД: PostgreSQL 17. ORM: Prisma 6. Схема: [prisma/schema.prisma](../../prisma/schema.prisma).

Все первичные ключи — UUID. Все временные значения хранятся в UTC (ADR-003).

## Схема

```text
users
  └─< categories        (userId, CASCADE)
  └─< activities        (userId, CASCADE)
  └─< activity_events   (userId, CASCADE)

categories
  └─< activities        (categoryId, SET NULL)

activities
  └─< activity_sessions (activityId, CASCADE)
  └─< activity_events   (activityId, CASCADE)
```

## Таблицы

### `users`

| Поле           | Тип            | Примечание                  |
| -------------- | -------------- | --------------------------- |
| `id`           | `uuid`         | PK                          |
| `email`        | `text`         | UNIQUE                      |
| `passwordHash` | `text`         | никогда не возвращается API |
| `createdAt`    | `timestamp(3)` |                             |
| `updatedAt`    | `timestamp(3)` |                             |

### `categories`

Категория сопоставимых активностей: «исправление бага», «интеграция API»,
«вёрстка», «рефакторинг».

| Поле          | Тип             | Примечание               |
| ------------- | --------------- | ------------------------ |
| `id`          | `uuid`          | PK                       |
| `userId`      | `uuid`          | FK → `users`, CASCADE    |
| `name`        | `varchar(100)`  | UNIQUE вместе с `userId` |
| `description` | `varchar(1000)` | nullable                 |

Индексы: `userId`; уникальный `(userId, name)`.

### `activities`

Единица измеряемой деятельности. На первом этапе — рабочая задача, но модель
намеренно не привязана к разработке.

| Поле          | Тип              | Примечание                                 |
| ------------- | ---------------- | ------------------------------------------ |
| `id`          | `uuid`           | PK                                         |
| `userId`      | `uuid`           | FK → `users`, CASCADE                      |
| `categoryId`  | `uuid`           | FK → `categories`, SET NULL, nullable      |
| `title`       | `varchar(200)`   |                                            |
| `description` | `text`           | nullable                                   |
| `status`      | `ActivityStatus` | default `PLANNED`                          |
| `source`      | `ActivitySource` | default `MANUAL`                           |
| `externalId`  | `varchar(255)`   | nullable; идентификатор во внешней системе |
| `startedAt`   | `timestamp(3)`   | nullable; момент **первого** запуска       |
| `completedAt` | `timestamp(3)`   | nullable                                   |

Индексы: `userId`, `categoryId`, `status`, `createdAt`; уникальный
`(userId, source, externalId)`.

> **Поведение уникального индекса при `externalId = NULL`.** В PostgreSQL NULL не
> равен NULL, поэтому ограничение `(userId, source, externalId)` не действует на
> ручные активности — пользователь может создать сколько угодно активностей с
> `source = MANUAL` и `externalId = NULL`. Это желаемое поведение: ограничение
> предназначено для защиты от дублирования при импорте из Jira и Git (этапы вне
> текущего плана), а не для ручного ввода.

`startedAt` — это момент первого запуска, а не начало последней сессии, и он не
используется для расчёта активного времени.

### `activity_sessions`

Один непрерывный период активной работы над активностью.

| Поле         | Тип            | Примечание                 |
| ------------ | -------------- | -------------------------- |
| `id`         | `uuid`         | PK                         |
| `activityId` | `uuid`         | FK → `activities`, CASCADE |
| `startedAt`  | `timestamp(3)` |                            |
| `endedAt`    | `timestamp(3)` | nullable — открытая сессия |

Индексы: `activityId`, `startedAt`.

**Активное время = сумма длительностей сессий.** Разница между `startedAt` и
`completedAt` активности активным временем не является (ADR-004).

Правило «одна открытая сессия на пользователя» (`claude.md` §13.1) на уровне
схемы не выражено: `activity_sessions` не содержит `userId`, а частичный
уникальный индекс через `JOIN` в PostgreSQL невозможен. Правило будет применяться
сервисным слоем внутри транзакции на этапе 5.

### `activity_events`

Факт изменения состояния активности. Нужен для аудита, восстановления истории и
будущих интеграций.

| Поле         | Тип                 | Примечание                 |
| ------------ | ------------------- | -------------------------- |
| `id`         | `uuid`              | PK                         |
| `userId`     | `uuid`              | FK → `users`, CASCADE      |
| `activityId` | `uuid`              | FK → `activities`, CASCADE |
| `type`       | `ActivityEventType` |                            |
| `occurredAt` | `timestamp(3)`      | default `now()`            |
| `metadata`   | `jsonb`             | nullable                   |

Индексы: `userId`, `activityId`, `type`, `occurredAt`.

## Перечисления

```text
ActivityStatus     PLANNED · IN_PROGRESS · PAUSED · COMPLETED · CANCELLED
ActivitySource     MANUAL · JIRA · GIT
ActivityEventType  CREATED · STARTED · PAUSED · RESUMED · COMPLETED ·
                   CANCELLED · SESSION_EDITED
```

`JIRA` и `GIT` присутствуют в перечислении, но соответствующие интеграции не
реализуются на текущем этапе. Значения добавлены заранее, потому что расширение
enum в PostgreSQL требует миграции, а поле `source` участвует в уникальном
индексе.

## Каскады при удалении

| Удаляется  | Что происходит                                                 |
| ---------- | -------------------------------------------------------------- |
| `user`     | удаляются его категории, активности, сессии и события          |
| `category` | `activities.categoryId` становится `NULL`, активности остаются |
| `activity` | удаляются её сессии и события                                  |

Категория удаляется без потери активностей намеренно: классификация со временем
уточняется, но факт деятельности при этом не должен исчезать.

## Миграции

Первая миграция: `prisma/migrations/20260802000000_init`.

```bash
npm run prisma:deploy     # применить существующие миграции
npm run prisma:migrate    # создать новую миграцию из изменений схемы
```

Проверка расхождения между схемой и базой:

```bash
npx prisma migrate diff \
  --from-url "$DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma \
  --exit-code
```

Каждое значимое изменение модели данных фиксируется в этом файле и в
[DECISIONS.md](../../DECISIONS.md) (`claude.md` §14).

## Хранение данных

Данные лежат в именованном Docker-томе `observa-postgres-data`. Том переживает
`docker compose down` и удаляется только явным `docker compose down -v`.
