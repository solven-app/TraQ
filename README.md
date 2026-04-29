# Traq — Personal Productivity Tracker

A modern web application for tracking personal productivity with tasks, time logging, analytics, and Telegram reminders.

## Tech Stack

- **Frontend**: React 19 + TypeScript + Vite
- **Backend**: Express 5 + TypeScript
- **Database**: SQLite via better-sqlite3 (file-based, zero setup)
- **Charts**: Recharts
- **Notifications**: Telegram Bot (grammY) — optional

## Features

- **Dashboard** — View daily tasks and productivity summary
- **Tasks Manager** — Create static (checkbox) or dynamic (time-based) tasks
- **Calendar** — Navigate and view productivity by date
- **Analytics** — Visualize productivity trends with comparison charts
- **Reminders** — Set up Telegram-based reminders for tasks
- **AI Integration** — API key auth for external AI tool access (`/api/v1/*`)
- **Multi-User** — Session-based auth with full data isolation

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) v18+ 
- npm

### Installation

```bash
# Clone the repo
git clone <your-repo-url>
cd taskapp

# Install server dependencies
npm install

# Install client dependencies
cd client && npm install && cd ..

# Copy environment config
cp .env.example .env
```

### Running in Development

```bash
# Start both server + client (concurrent)
npm run dev

# Or start them separately:
npm run server   # Backend on http://localhost:3001
npm run client   # Frontend on http://localhost:5173
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

## Project Structure

```
taskapp/
├── client/              # React frontend (Vite)
│   ├── src/
│   │   ├── pages/       # Page components
│   │   ├── components/  # Shared UI components
│   │   └── App.tsx      # Router & layout
│   └── package.json
├── server/
│   └── index.ts         # Express API server
├── traq-ai-skill/       # AI skill package & docs
├── docs/                # Database schema docs
├── .env.example         # Environment template
├── package.json         # Root dependencies & scripts
└── tsconfig.json        # TypeScript config
```

## Database

This app uses **SQLite** — a lightweight, file-based database:
- Data stored in `data.db` (auto-created on first run)
- No database server installation needed
- Data persists between sessions

## Telegram Reminders (Optional)

1. Create a bot via [@BotFather](https://t.me/BotFather) on Telegram
2. Go to **Settings → Telegram** in the app
3. Paste your bot token and follow the setup wizard

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | Server port |

## License

ISC
