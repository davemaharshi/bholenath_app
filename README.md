# Bholenath MERN Admin Login

A fixed-user MERN application with HTTP-only JWT authentication.

## Fixed account

- Username: `admin`
- Password: `admin123` by default

Set `ADMIN_PASSWORD` in `server/.env` to change it.

## Setup

1. Install MongoDB locally or provide a MongoDB Atlas URI.
2. Copy `server/.env.example` to `server/.env` and update `JWT_SECRET` and `MONGODB_URI`.
3. Run:

```bash
npm install
npm run install:all
npm run dev
```

Open `http://localhost:5173`.

## MongoDB Atlas setup

1. Open the shared Atlas project URL.
2. Create a database user and allow your computer's IP address under Network Access.
3. Copy the Node.js connection string.
4. In `server/.env`, replace `MONGODB_URI` with:

```env
MONGODB_URI=mongodb+srv://USERNAME:PASSWORD@CLUSTER.mongodb.net/bholenath_app
```

Keep the database password private. Restart `npm run dev` after changing `.env`.

## API

- `POST /api/auth/login` — validates the fixed admin credentials
- `POST /api/auth/logout` — clears the HTTP-only session cookie
- `GET /api/auth/me` — validates the active session
- `GET /api/health` — reports server and MongoDB status
