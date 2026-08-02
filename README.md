# Observa

Платформа объективного анализа человеческой деятельности.

Observa собирает наблюдаемые события деятельности, приводит их к общей модели и
детерминированно рассчитывает метрики, чтобы человек мог отличать факты от
субъективных ощущений.

Полный свод принципов и правил проекта — в [claude.md](claude.md).

## Текущее состояние

Этап 1 — фундамент: монорепозиторий, PostgreSQL, Prisma, первая миграция.
Этап 2 — аутентификация: регистрация, вход, текущий пользователь.
Этап 3 — категории: CRUD с проверкой владельца.

Активности, сессии, аналитика и frontend ещё не реализованы. Порядок этапов —
в [ROADMAP.md](ROADMAP.md).

## Требования

- Node.js >= 22
- PostgreSQL 17 — через Docker Compose (основной способ) либо нативной установкой

## Быстрый старт

```bash
# 1. Зависимости
npm install

# 2. Переменные окружения
cp .env.example .env

# 3. PostgreSQL
npm run db:up

# 4. Схема базы
npm run prisma:deploy
npm run prisma:generate

# 5. Проверка подключения
npm run db:check

# 6. Запуск API
npm run dev
```

В шаге 2 обязательно замените `JWT_SECRET` на собственное случайное значение —
приложение не стартует, если секрет короче 32 символов:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Ожидаемый вывод `npm run db:check`:

```text
connection: ok
server:     PostgreSQL 17.x ...
now (UTC):  2026-08-02T09:01:55.889Z
tables:     _prisma_migrations, activities, activity_events, activity_sessions, categories, users
rows:       {"users":0,"categories":0,"activities":0,"sessions":0,"events":0}
schema:     ok
```

## Запуск без Docker

Docker Compose — основной способ, потому что он даёт одинаковую версию PostgreSQL
у всех и на CI. Если Docker недоступен, подойдёт нативная установка PostgreSQL:
шаг 3 (`npm run db:up`) заменяется на создание базы вручную, остальные шаги не
меняются.

```sql
CREATE DATABASE observa;
```

`DATABASE_URL` в `.env` при этом должен указывать на вашу установку. Compose
читает `POSTGRES_USER`, `POSTGRES_PASSWORD` и `POSTGRES_DB` из того же `.env`,
поэтому при переходе на Docker менять конфигурацию не придётся.

Два замечания:

- работать под суперпользователем `postgres` удобно, но на этапе аутентификации
  стоит завести отдельную роль с правами только на базу `observa`;
- `compose.yaml` закрепляет PostgreSQL 17. Если нативная установка другой мажорной
  версии, данные между ней и контейнером не переносятся — после перехода на Docker
  миграцию и seed нужно выполнить заново.

## Команды

| Команда                   | Назначение                                        |
| ------------------------- | ------------------------------------------------- |
| `npm run dev`             | Запустить API с перезагрузкой при изменениях      |
| `npm run db:up`           | Запустить PostgreSQL в фоне                       |
| `npm run db:down`         | Остановить PostgreSQL (данные сохраняются)        |
| `npm run db:logs`         | Логи контейнера PostgreSQL                        |
| `npm run db:check`        | Проверить подключение, таблицы и количество строк |
| `npm run prisma:deploy`   | Применить существующие миграции                   |
| `npm run prisma:migrate`  | Создать новую миграцию из изменений схемы         |
| `npm run prisma:generate` | Сгенерировать Prisma Client                       |
| `npm run prisma:studio`   | Открыть Prisma Studio                             |
| `npm run prisma:seed`     | Заполнить базу демонстрационными данными          |
| `npm run prisma:validate` | Проверить корректность схемы                      |
| `npm run typecheck`       | Проверка типов TypeScript                         |
| `npm run lint`            | ESLint                                            |
| `npm run format`          | Prettier — записать изменения                     |
| `npm run test`            | Подготовить тестовую базу и прогнать Vitest       |
| `npm run test:db`         | Создать `observa_test` и применить к ней миграции |

## API

Префикс — `/api/v1`. Все даты в ISO 8601 UTC.

| Метод  | Путь              | Аутентификация | Назначение           |
| ------ | ----------------- | -------------- | -------------------- |
| GET    | `/health`         | нет            | Проверка живости     |
| POST   | `/auth/register`  | нет            | Регистрация          |
| POST   | `/auth/login`     | нет            | Вход                 |
| GET    | `/auth/me`        | Bearer         | Текущий пользователь |
| GET    | `/categories`     | Bearer         | Список категорий     |
| POST   | `/categories`     | Bearer         | Создать категорию    |
| PATCH  | `/categories/:id` | Bearer         | Изменить категорию   |
| DELETE | `/categories/:id` | Bearer         | Удалить категорию    |

Пример:

```bash
curl -X POST http://localhost:3000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"at-least-8-chars"}'

curl http://localhost:3000/api/v1/auth/me -H "Authorization: Bearer <token>"
```

Ошибки возвращаются в едином формате:

```json
{ "error": { "code": "UNAUTHORIZED", "message": "...", "details": null } }
```

Подробнее — [docs/architecture/backend.md](docs/architecture/backend.md).

## Тесты

Интеграционные тесты работают с отдельной базой `observa_test`, чтобы не стирать
рабочие данные. Перед первым запуском создайте `.env.test`:

```bash
cp .env .env.test
# затем в .env.test замените имя базы на observa_test и NODE_ENV на test
```

`npm test` сам создаст базу и применит миграции. Если `NODE_ENV=test`, а
`DATABASE_URL` не указывает на базу с суффиксом `_test`, приложение откажется
стартовать — это защита от прогона тестов по рабочим данным.

## Проверка сохранности данных

```bash
npm run prisma:seed
npm run db:check          # users: 1, categories: 4

docker compose restart postgres
npm run db:check          # значения не изменились

docker compose down && npm run db:up
npm run db:check          # значения по-прежнему не изменились
```

Второй блок важнее первого: `restart` сохранит данные почти при любой
конфигурации, а `down` пересоздаёт контейнер — именно он проверяет, что данные
лежат в volume, а не в слое контейнера.

Данные лежат в именованном Docker-томе `observa-postgres-data`. Он переживает
`docker compose down`. Удалить их полностью можно только явно:

```bash
docker compose down -v    # удаляет том и все данные
```

## Структура

```text
observa/
├── apps/
│   ├── api/            # backend: Express, аутентификация, доступ к базе
│   └── web/            # зарезервировано под Vue 3 (этап 8)
├── packages/
│   ├── domain/         # статусы активности и допустимые переходы
│   ├── shared/         # коды ошибок и форма ошибочного ответа API
│   └── analytics/      # зарезервировано под Metricum (этап 7)
├── prisma/
│   ├── schema.prisma
│   ├── seed.ts
│   └── migrations/
└── docs/
```

## База данных

PostgreSQL используется в разработке, тестах и production. SQLite запрещён, в том
числе для интеграционных тестов (`claude.md` §9).

Все временные значения хранятся в UTC. Описание модели —
[docs/architecture/database.md](docs/architecture/database.md).

## Документация

- [PROJECT.md](PROJECT.md) — проблема, видение, границы
- [ROADMAP.md](ROADMAP.md) — этапы и критерии перехода
- [DECISIONS.md](DECISIONS.md) — журнал архитектурных решений
- [docs/architecture/system-overview.md](docs/architecture/system-overview.md)
- [docs/architecture/database.md](docs/architecture/database.md)
- [docs/domain/glossary.md](docs/domain/glossary.md)
- [docs/domain/entities.md](docs/domain/entities.md)
