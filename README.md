# Squad To-Do Race

Friends log in, share one to-do list, earn points for finished tasks, and the friend with the most
points at the end of the day wins. The list clears every day.

| Part | Tool |
|---|---|
| Code editor | Visual Studio Code |
| Version control | Git |
| Source code hosting | GitHub |
| Frontend hosting | Vercel (`frontend` folder) |
| Backend hosting | Render (`backend` folder) |
| Database | PostgreSQL on Neon |
| Runtime / packages | Node.js + npm |

```
squad-todo/
  backend/    Express API  (server.js, schema.sql, package.json, .env.example)
  frontend/   Web page     (index.html, config.js)
```

## Step 1 - Install the tools
Install Node.js (LTS), Git and VS Code. Check in a terminal: `node -v`, `npm -v`, `git --version`.
In VS Code install the extension "Live Server".

## Step 2 - Create the database (Neon)
1. Sign up at https://neon.tech and create a project.
2. Copy the connection string (it starts with `postgresql://`).
3. You do not need to create tables. The backend creates them when it starts.
   (You can look at the data later in Neon -> SQL Editor, e.g. `SELECT * FROM tasks;`.)

## Step 3 - Run it on your computer
Open the `squad-todo` folder in VS Code, then open the terminal (Terminal -> New Terminal):
```
cd backend
npm install
copy .env.example .env        (Mac/Linux: cp .env.example .env)
```
Edit `backend/.env`: paste your Neon string into `DATABASE_URL` and type any long random text for `JWT_SECRET`.
```
npm start
```
You should see "Squad To-Do API running on port 3000".
Now right-click `frontend/index.html` -> "Open with Live Server". The app opens and works.

## Step 4 - Put the code on GitHub
In the terminal, from the `squad-todo` folder:
```
git init
git add .
git commit -m "Squad To-Do Race"
git branch -M main
```
Create an empty repository on https://github.com (no README), then:
```
git remote add origin https://github.com/YOUR-NAME/squad-todo.git
git push -u origin main
```
(`.env` is ignored by `.gitignore`, so your secrets are not uploaded.)

## Step 5 - Deploy the backend on Render
1. https://render.com -> New -> Web Service -> connect your GitHub repo.
2. Name: choose something like `squad-todo-api`.
3. Root Directory: `backend`
4. Build Command: `npm install`   Start Command: `npm start`
5. Environment variables:
   - `DATABASE_URL` = your Neon string
   - `JWT_SECRET`   = long random text
   - `TZ_NAME`      = `Asia/Kolkata`
   - `FRONTEND_URL` = (add this after Step 6)
6. Deploy. Your API link is like `https://squad-todo-api.onrender.com`. Opening it should show `{"ok":true,...}`.

## Step 6 - Deploy the frontend on Vercel
1. Open `frontend/config.js` and set your Render link:
   `window.API_URL = 'https://squad-todo-api.onrender.com';`
2. Save, then in the terminal: `git add .` , `git commit -m "Set API url"` , `git push`
3. https://vercel.com -> Add New -> Project -> import the same GitHub repo.
4. Root Directory: `frontend`. Framework Preset: Other. Deploy.
5. Vercel gives you a link like `https://squad-todo.vercel.app` (you can rename the project in Vercel settings).

## Step 7 - Allow the frontend to talk to the backend
In Render -> your service -> Environment, set `FRONTEND_URL` to your Vercel link
(for example `https://squad-todo.vercel.app`, no slash at the end). Render restarts. Done - share the Vercel link with friends.

## Notes
- Render's free plan sleeps when unused. The first request after a pause can take about 30 seconds.
- Every `git push` to GitHub automatically redeploys on Render and Vercel.
- PINs are hashed (bcrypt). Logins use JWT tokens. Points and winners are calculated on the server.

## API (useful for your report)
| Method | Path | What it does |
|---|---|---|
| POST | /api/login | Log in, or create the account if the name is new |
| GET | /api/state | Tasks, leaderboard, friends, yesterday's winner |
| POST | /api/tasks | Add a task |
| POST | /api/tasks/:id/done | Complete a task (earns points) |
| POST | /api/tasks/:id/undo | Undo your own completion |
| DELETE | /api/tasks/:id | Delete today's task |
| POST | /api/friends | Add a friend |
| DELETE | /api/friends/:name | Remove a friend |
