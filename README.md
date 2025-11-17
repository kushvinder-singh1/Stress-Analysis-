## Stress Assessment Web App

### What this project does

- **Backend (FastAPI + SQLite + ML + Sentiment)** in `backend`
  - `POST /auth/login` authenticates demo users (`student/student123`, `admin/admin123`) and returns a bearer token with role.
  - `POST /submit_responses` stores responses in SQLite, computes scores via logistic regression, logs symptom/sentiment scores, and ties them to the logged-in user/location.
  - `POST /feedback` reuses the latest answers to return personalised recommendations.
  - `GET /dashboard` shows either personal history (student) or aggregated counts (admin).
  - `GET /gis` (admin only) returns average stress by location for the Leaflet map.

- **Frontend (React + Vite + Tailwind)** in `frontend`
  - Login screen + role-aware navigation (Survey, Dashboard, Feedback, GIS for admin).
  - Questionnaire UI with PSS-10 and additional symptom trackers.
  - Recharts bar chart for dashboards and Leaflet-based GIS map for hotspot spotting.

- **Database schema**
  - `db_schema.sql` documents the MySQL-style equivalent tables (`users`, `stress_responses`, `stress_predictions`) used by the app.

### How to run the backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate  # on Windows
pip install -r requirements.txt
uvicorn main:app --reload
```

Open `http://127.0.0.1:8000/docs` to test the API. Default logins:

- `student` / `student123`
- `admin` / `admin123`

### How to run the frontend

```bash
cd frontend
npm install
npm run dev
```

Open the URL shown in the terminal (usually `http://127.0.0.1:5173/`), fill the survey, and submit to see stress predictions and the dashboard.


