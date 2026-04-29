# Database Structure Documentation

## Entity Relationship Diagram

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                                    users                                     │
├──────────────────────────────────────────────────────────────────────────────┤
│ id                  INTEGER PRIMARY KEY AUTOINCREMENT                        │
│ name                TEXT NOT NULL                                            │
│ email               TEXT UNIQUE NOT NULL                                     │
│ password_hash       TEXT NOT NULL                                             │
│ timezone            TEXT DEFAULT 'UTC'                                        │
│ profile_picture     TEXT (Base64 encoded image data)                        │
│ profile_emoji       TEXT (Emoji character for avatar)                        │
│ telegram_chat_id    TEXT (User's Telegram chat ID for notifications)        │
│ telegram_bot_token  TEXT (User's Telegram bot token)                       │
│ telegram_webhook_url TEXT (Telegram webhook URL)                             │
│ time_format         TEXT DEFAULT '24h' ('24h' or '12h')                     │
│ created_at          TEXT DEFAULT CURRENT_TIMESTAMP                           │
└──────────────────────────────────────────────────────────────────────────────┘
                                     │
                                     │ 1:N
                                     ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                                    tasks                                     │
├──────────────────────────────────────────────────────────────────────────────┤
│ id                INTEGER PRIMARY KEY AUTOINCREMENT                          │
│ user_id           INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE   │
│ name              TEXT NOT NULL                                              │
│ type              TEXT NOT NULL CHECK (type IN ('static', 'dynamic'))       │
│ points_per_hour   REAL (nullable - required for dynamic tasks)             │
│ static_points     REAL (nullable - required for static tasks)               │
│ estimated_hours   REAL DEFAULT 0                                            │
│ day_of_week       TEXT (nullable - comma-separated: 'monday,wednesday')      │
│ scheduled_date    TEXT (nullable - 'YYYY-MM-DD' for one-day tasks)          │
│ created_at        TEXT DEFAULT CURRENT_TIMESTAMP                            │
└──────────────────────────────────────────────────────────────────────────────┘
           │                              │
           │ 1:N                          │ 1:N
           ▼                              ▼
┌─────────────────────────┐  ┌─────────────────────────┐
│    task_completions     │  │      time_entries       │
├─────────────────────────┤  ├─────────────────────────┤
│ id      INTEGER PK      │  │ id      INTEGER PK      │
│ task_id INTEGER FK      │  │ task_id INTEGER FK      │
│ date    TEXT NOT NULL   │  │ date    TEXT NOT NULL   │
│ completed INTEGER 0/1   │  │ hours   REAL NOT NULL   │
│ created_at TEXT         │  │ created_at TEXT         │
│ UNIQUE(task_id,date)    │  │                          │
└─────────────────────────┘  └─────────────────────────┘
                                    │
                                    │ 1:N
                                    ▼
┌────────────────────────────────────────────────────────────────┐
│                        reminders                                │
├────────────────────────────────────────────────────────────────┤
│ id              INTEGER PRIMARY KEY AUTOINCREMENT              │
│ user_id         INTEGER NOT NULL REFERENCES users(id)          │
│ task_id         INTEGER REFERENCES tasks(id) ON DELETE SET NULL │
│ title           TEXT NOT NULL                                  │
│ description     TEXT                                           │
│ time            TEXT NOT NULL (24h format: 'HH:MM')            │
│ day_pattern     TEXT DEFAULT 'all' (comma-separated days)      │
│ scheduled_date  TEXT (nullable - 'YYYY-MM-DD')                 │
│ is_sent         INTEGER DEFAULT 0                               │
│ last_sent_date  TEXT                                           │
│ created_at      TEXT DEFAULT CURRENT_TIMESTAMP                 │
└────────────────────────────────────────────────────────────────┘
```

**Note:** Logs are stored in a separate file (`logs/server.log`), not in the database. See [Logging](#logging) section for details.

## Table Relationships

```
users ──────┐
  │         │
  │         └──┬──────── tasks ─────────┬──────── task_completions
  │            │                      └──────── time_entries
  │            │
  └────────────┴─────────────────────── reminders
```

- **users → tasks**: One user can have many tasks (1:N)
- **tasks → task_completions**: One task can have many completions (1:N)
- **tasks → time_entries**: One task can have many time entries (1:N)
- **users → reminders**: One user can have many reminders (1:N)
- **tasks → reminders**: One task can have many reminders (1:N, optional link)

## Indexes

| Index Name                        | Table          | Columns        | Purpose                              |
|-----------------------------------|----------------|----------------|--------------------------------------|
| idx_tasks_user_id                 | tasks          | (user_id)      | Fast lookup of tasks by user         |
| idx_tasks_type                    | tasks          | (type)         | Filter by task type                  |
| idx_tasks_day_of_week             | tasks          | (day_of_week)  | Filter by weekday                    |
| idx_task_completions_task_date     | task_completions| (task_id, date)| Unique constraint + fast lookup      |
| idx_time_entries_task_date        | time_entries   | (task_id, date)| Fast lookup of time entries          |
| idx_reminders_user_id             | reminders      | (user_id)      | Fast lookup of reminders by user     |
| idx_reminders_task_id             | reminders      | (task_id)      | Fast lookup of reminders by task     |

## Table Explanations

### users
Stores user account information. Passwords are hashed using bcrypt.

| Column            | Type   | Description                                           |
|-------------------|--------|-------------------------------------------------------|
| id                | INTEGER| Primary key, auto-incrementing                        |
| name              | TEXT   | User's display name                                   |
| email             | TEXT   | Unique email address                                  |
| password_hash     | TEXT   | bcrypt hashed password                                |
| timezone          | TEXT   | User's timezone (IANA format)                         |
| profile_picture   | TEXT   | Base64 encoded image data                             |
| profile_emoji     | TEXT   | Emoji character for avatar                            |
| telegram_chat_id  | TEXT   | User's Telegram chat ID for receiving notifications  |
| telegram_bot_token| TEXT   | User's personal Telegram bot token                    |
| telegram_webhook_url| TEXT | Telegram webhook URL (optional)                       |
| time_format       | TEXT   | User's preferred time format ('24h' or '12h')         |
| created_at        | TEXT   | Timestamp of account creation                         |

**Telegram Integration:**
- Users can configure their own Telegram bot via Settings
- Bot token is stored securely per user
- Notifications sent via grammY framework using long polling

**Profile Picture/Emoji:**
- User must provide either `profile_picture` OR `profile_emoji` during registration

### tasks
Defines productivity tasks that users create.

| Column          | Type   | Description                                           |
|-----------------|--------|-------------------------------------------------------|
| id              | INTEGER| Primary key                                          |
| user_id         | INTEGER| Foreign key to users(id)                             |
| name            | TEXT   | Task name                                            |
| type            | TEXT   | 'static' (fixed points) or 'dynamic' (time-based)   |
| points_per_hour | REAL   | Points per hour (for dynamic tasks)                 |
| static_points   | REAL   | Fixed points on completion (for static tasks)        |
| estimated_hours | REAL   | Estimated time to complete (for static tasks)        |
| day_of_week     | TEXT   | Comma-separated days: 'monday,wednesday,friday'    |
| scheduled_date  | TEXT   | One-day date: 'YYYY-MM-DD'                           |
| created_at      | TEXT   | Timestamp                                            |

**Scheduling:**
- `day_of_week = NULL` AND `scheduled_date = NULL` → appears every day
- `day_of_week = 'monday,wednesday,friday'` → appears on Mon, Wed, Fri
- `scheduled_date = '2024-01-15'` → appears only on that specific date

### task_completions
Tracks daily completion status. One row per (task, date) combination.

| Column     | Type    | Description                           |
|------------|---------|---------------------------------------|
| id         | INTEGER | Primary key                          |
| task_id    | INTEGER | Foreign key to tasks(id)             |
| date       | TEXT    | 'YYYY-MM-DD'                         |
| completed  | INTEGER | 0 = not done, 1 = completed          |
| created_at | TEXT    | Timestamp                            |

### time_entries
Individual time log entries for dynamic tasks.

| Column     | Type    | Description                           |
|------------|---------|---------------------------------------|
| id         | INTEGER | Primary key                          |
| task_id    | INTEGER | Foreign key to tasks(id)             |
| date       | TEXT    | 'YYYY-MM-DD'                         |
| hours      | REAL    | Hours logged (must be > 0)           |
| created_at | TEXT    | Timestamp                            |

### reminders
Telegram notification reminders.

| Column         | Type    | Description                                      |
|----------------|---------|--------------------------------------------------|
| id             | INTEGER | Primary key                                      |
| user_id        | INTEGER | Foreign key to users(id)                        |
| task_id        | INTEGER | Foreign key to tasks(id), nullable              |
| title          | TEXT    | Reminder title                                   |
| description    | TEXT    | Optional description                            |
| time           | TEXT    | Time in 24h format: 'HH:MM'                      |
| day_pattern    | TEXT    | Comma-separated days or 'all'                    |
| scheduled_date | TEXT    | One-day date: 'YYYY-MM-DD', nullable            |
| is_sent        | INTEGER | 0 = not sent, 1 = sent for current day           |
| last_sent_date | TEXT    | Last date reminder was sent                     |
| created_at     | TEXT    | Timestamp                                        |

**Task Linking:**
- Reminders can be optionally linked to a task
- When task is deleted, linked reminders are also deleted
- When linked, day/schedule is auto-filled from task and becomes read-only

### Logging
Logs are stored in a file, not in the database.

**File Location:** `./logs/server.log`

**Format:**
```
[YYYY-MM-DDTHH:mm:ss.sssZ] [level] [source] message - {details}
```

**Example:**
```
[2026-04-03T14:30:15.000Z] [success] [telegram] Chat ID detected - {"chatId":"123456"}
[2026-04-03T14:30:16.000Z] [success] [telegram] Test message sent
[2026-04-03T14:30:17.000Z] [error] [reminder] Failed to send reminder: Morning meeting
```

**Log Levels:** `error`, `warning`, `info`, `success`

**Sources (current):**
- `telegram` - Telegram bot events
- `reminder` - Reminder scheduling/sending events

**Sources (future):**
- `api` - API requests and responses
- `auth` - Authentication events
- `tasks` - Task CRUD operations
- `system` - General system events

## Points Calculation

```sql
-- Static task (when completed)
points = static_points

-- Dynamic task (time-based)
points = SUM(time_entries.hours) * points_per_hour
```

### Total Daily Points
```sql
total_points = SUM(
  CASE WHEN completed THEN static_points ELSE 0 END +
  COALESCE(time_entries.hours, 0) * points_per_hour
)
```

## Time Format

Users can choose between 24-hour and 12-hour (AM/PM) time format:
- Stored in `users.time_format` column
- Affects display in Reminders page and Telegram messages
- Database always stores times in 24h format (e.g., '14:30')
- Frontend converts based on user preference for display

## Timezone Handling

The app supports user-configurable timezones for accurate date tracking.

### Supported Timezones
- **UTC**: UTC (UTC+0)
- **Americas**: New York, Los Angeles, Chicago, Denver, Toronto, Vancouver, Mexico City, São Paulo, Buenos Aires
- **Europe**: London, Paris, Berlin, Rome, Madrid, Amsterdam, Stockholm, Warsaw, Moscow, Istanbul
- **Asia**: Tokyo, Seoul, Beijing, Shanghai, Hong Kong, Singapore, Mumbai, Dubai, Bangkok, Jakarta
- **Pacific**: Sydney, Melbourne, Auckland, Fiji
- **Africa**: Cairo, Johannesburg, Lagos, Nairobi

## Design Decisions

1. **No redundant user_id in child tables**: `user_id` only exists in `tasks`, `reminders`, and `logs`. Child tables derive user through JOINs.

2. **No redundant time_logged**: Computed via `SUM(time_entries.hours)` JOIN rather than stored.

3. **Cascade deletes**: Deleting a task removes all related completions, time entries, and reminders automatically.

4. **UNIQUE constraint**: `(task_id, date)` ensures only one completion record per task per day.

5. **Date-only storage**: Dates stored as 'YYYY-MM-DD' strings without time components.

6. **Per-user Telegram bots**: Each user provides their own bot token, allowing personalized notifications.

7. **Multi-day support**: `day_of_week` stores comma-separated values to support any combination of days.