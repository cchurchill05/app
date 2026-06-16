# Pulpit Log — Sermon Tracker — PRD

## Original Problem Statement
> create a sermon tracker of what I preached at what church, city, state

## User Choices (gathered Feb 2026)
- Authentication: JWT email/password
- Sermon fields: title, church, city, state, date, scripture, series, attendance, notes
- Extra features: stats dashboard, search & filter, CSV/PDF export
- Design: defer to design agent (Organic & Earthy, Cormorant Garamond + Work Sans, moss/terracotta palette)

## Architecture
- Backend: FastAPI + Motor (MongoDB), bcrypt + PyJWT (Bearer token in Authorization header)
- Frontend: React 19 + React Router 7 + axios + Shadcn UI + Recharts + date-fns
- Data model: `users` collection (id, email, name, password_hash, created_at) and `sermons` collection (id, user_id, title, church, city, state, date, scripture, series, attendance, notes, created_at, updated_at)

## Personas
- **Preacher / itinerant pastor** — wants a quiet, persistent journal of every pulpit
- **Senior pastor** — wants light analytics on cadence and reach

## Core Requirements (static)
- Auth: register, login, logout, me
- CRUD sermons (per-user isolation)
- List with search (`q`) + date-range filter (`from`, `to`)
- Stats: total, unique churches, unique states, total attendance, top churches, by state, by month
- CSV export
- Print-friendly PDF view via `window.print()` (no-print classes on action bars)

## Implemented (Feb 16, 2026)
- ✅ JWT auth (register/login/logout/me) with seeded demo user `pastor@example.com` / `sermon123`
- ✅ Sermons CRUD endpoints with auth dependency
- ✅ Stats + CSV export endpoints
- ✅ Login & Register split-screen pages with stone-chapel hero image
- ✅ Sticky nav layout with brand "Pulpit Log"
- ✅ Dashboard: greeting, 4 stat tiles, Sermons-by-month bar chart, Top churches, Latest entries, By-state breakdown
- ✅ Sermons page: year-grouped list, debounced search, from/to date filters, edit/delete with confirm dialog, CSV + Print-to-PDF
- ✅ Sermon dialog form (Calendar popover, all 9 fields, US-state datalist)
- ✅ Custom design tokens (Cormorant Garamond + Work Sans, moss-green primary, terracotta accent, no shadows, sharp corners)
- ✅ data-testid attributes on every interactive element
- ✅ End-to-end testing passed (backend 100%, frontend 100%)

## Backlog (next iterations)
- P1: USA states map visualization (choropleth) instead of bar list
- P1: Sermon detail page with full notes + attachments (file upload for sermon manuscripts)
- P2: Filter by church/series via dropdowns (currently text search only)
- P2: Multi-user shared accounts (co-pastors)
- P2: iCal feed of sermons by date
- P2: Profile page with name/password edit
