# ਵਾਰਿਸ ਪੰਜਾਬ ਦੇ (Waris Punjab De) - Official Web Platform
### Dedicated Platform for Amritpal Singh Khalsa (MP Khadoor Sahib) & Waris Punjab De

A modern, high-performance, real-time web application built with a Kesari & Royal Navy aesthetic, Gurmukhi typography, MySQL database backing, live voting poll, privacy-protected real-time supporters registry (fit to page with 10 default pagination and selector for more), and real-time news cards aggregated from the 5 leading news outlets of Punjab.

---

## ☬ Key Features

1. **Prestigious & Culturally Resonant Homepage**:
   - Deep Royal Blue (`#0a1428`) and Saffron/Kesari (`#f59e0b`) visual design.
   - Bilingual support: Gurmukhi (ਪੰਜਾਬੀ) and English.
   - Hero banner highlighting Sardar Amritpal Singh Khalsa's 2024 Lok Sabha democratic mandate from Khadoor Sahib (404,430 votes).
   - Core ideological pillars: Nasha Mukti (Drug eradication), Punjab Water Rights (Riparian principle), Preservation of Mother Tongue & Heritage, and Constitutional struggle.

2. **Official Democratic Poll & Vote for Independent Punjab**:
   - Interactive voting form addressing: *"Do you support Amritpal Singh Khalsa & Independent / Autonomous Punjab?"*
   - Captures:
     - **Name** (ਪੂਰਾ ਨਾਮ)
     - **Phone Number** (ਫ਼ੋਨ ਨੰਬਰ)
     - **City / Town / Village** (ਸ਼ਹਿਰ ਜਾਂ ਪਿੰਡ) with quick selection chips
     - **Decision / Stance** (ਸਮਰਥਨ / ਖੁਦਮੁਖਤਿਆਰੀ / ਬੰਦੀ ਸਿੰਘ ਰਿਹਾਈ)
     - **Optional Message of Solidarity** (ਸੰਦੇਸ਼)

3. **Strict Privacy-First Supporter Registry**:
   - **Zero Phone Exposure**: Phone numbers are stored securely in MySQL for administrative verification only, and are **NEVER** exposed on any public endpoint or client view.
   - **Real-time Live Sync**: Backed by WebSockets (`ws://`) and resilient polling so new votes appear live without page refreshes.
   - **Fit to Page & Flexible Pagination**:
     - **Default View**: Exactly **10** voters per page.
     - **Selector for More**: Dropdown allowing users to switch dynamically to **25**, **50**, **100**, or **All (ਸਾਰੇ ਦੇਖੋ)**.
     - Search filter by Name or City.
     - Clean responsive table fitting without horizontal page overflow.

4. **Real-time News from 5 Leading Websites of Punjab**:
   - Live aggregated cards from Punjab's 5 premier news outlets:
     1. **The Tribune (Punjab)** — Flagship English daily.
     2. **PTC News** — Premier Punjabi news network.
     3. **Babushahi News** — Top Punjab political & governance portal.
     4. **Rozana Spokesman** — Leading independent Punjabi daily.
     5. **Daily Ajit (ਪੰਜਾਬ ਦੀ ਆਵਾਜ਼)** — Punjab's largest circulated vernacular daily.
   - Interactive source filter tabs (`All`, `The Tribune`, `PTC News`, `Babushahi`, `Spokesman`, `Ajit`).
   - Cards display brand badges, headlines, excerpts, dates, and direct article links.
   - On-demand refresh button to poll live news feeds.

5. **MySQL Database Engine with Dual-Mode Architecture**:
   - Native MySQL support using `mysql2` connection pooling.
   - Production-ready schema in `schema.sql` with indices on `city`, `created_at`, and `vote_choice`.
   - Automatic database and table bootstrap on server launch.
   - Resilient local fallback (`data/db_fallback.json`) if MySQL server is temporarily offline, ensuring zero downtime and continuous operation.

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- **Node.js** (v18 or higher; tested on v24.14.1)
- **MySQL** (v8.0+ or MariaDB, optional if using resilient local mode)

### 2. Environment Configuration
Create or review `.env`:
```env
PORT=3000

# MySQL Configuration
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your_mysql_password
MYSQL_DATABASE=waris_punjab_de

# News Refresh Interval (in minutes)
NEWS_FETCH_INTERVAL=15
```

### 3. Setting Up MySQL (Optional / Recommended)
If running a local MySQL server:
```bash
# Create database and import schema
mysql -u root -p < schema.sql
```
*Note: If MySQL is not running yet, the application will automatically run with persistent local storage and automatically connect whenever MySQL is started.*

### 4. Run Database Tests & Seed
```bash
# Run database diagnostics test
npm run test-db

# Run full system verification suite
node scripts/verify-all.js

# Seed sample data
npm run seed
```

### 5. Start the Application
```bash
# Start production server
npm start

# Or start in live development mode with auto-reload
npm run dev
```

Open your browser at: **[http://localhost:3000](http://localhost:3000)**

---

## 📁 Project Architecture

```
waris-punjab-de/
├── .env                  # Environment configuration
├── .env.example          # Sample environment variables
├── package.json          # Node dependencies and npm scripts
├── schema.sql            # MySQL Database DDL & sample data
├── server.js             # Express server + WebSocket broadcast + REST API
├── db/
│   └── connection.js     # MySQL connection pool, tables creation & fallback engine
├── services/
│   └── newsService.js    # 5 Leading Punjab news outlets aggregator & RSS parser
├── scripts/
│   ├── seed.js           # Seed script for initial supporters & news
│   ├── test-db.js        # MySQL connection and privacy verification test
│   └── verify-all.js     # End-to-end verification test suite
├── data/
│   └── db_fallback.json  # Resilient persistent storage
└── public/
    ├── index.html        # Single Page App layout with Gurmukhi & Tailwind
    ├── styles.css        # Custom theme, typography & pulse animations
    └── app.js            # Real-time WebSockets, voting modal & news cards
```

---

## 🔒 Privacy & Security Standards

- **Strict Anonymization**: Voter phone numbers are collected solely to prevent fraudulent bot spam and for administrative verification. The API endpoints (`GET /api/votes`) **never return phone numbers** or sensitive client IP hashes.
- **XSS Sanitization**: All user-submitted text (Name, City, Message) is escaped before DOM insertion.
- **Rate-Limiting**: IP hashes ensure one person cannot spam fraudulent votes.

---

## ☬ ਵਾਰਿਸ ਪੰਜਾਬ ਦੇ
*ਸਾਡੇ ਹੱਕ, ਸਾਡੀ ਆਵਾਜ਼, ਸਾਡੀ ਖੁਦਮੁਖਤਿਆਰੀ।*
*(Our Rights, Our Voice, Our Autonomy.)*
