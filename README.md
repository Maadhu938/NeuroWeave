<p align="center">
  <img src="public/neuroweave-logo.png" alt="Neuroweave logo" width="86">
</p>

<h1 align="center">Neuroweave</h1>

<p align="center">
  Turn study notes into a map of connected concepts, practise with quizzes and see what to review next.
</p>
<p align="center">
  <a href="https://neuroweave.in">Open Neuroweave</a> ·
  <a href="ARCHITECTURE.md">System architecture</a> ·
  <a href="docs/NAMA.pdf">NAMA diagrams</a> ·
  <a href="#local-setup">Local setup</a>
</p>

![Brain Map with Flutter at the centre and six related concepts. Selecting Dart highlights Widgets as a shared topic.](docs/brain-map.png)

*Brain Map with sample data. Solid lines connect Flutter to its neighbours. Select Dart to see the dotted link to Widgets, a topic they share.*

## How a study session works

| | Action | What you get |
| --- | --- | --- |
| 📄 | **Upload Knowledge** | Paste notes or upload PDF, DOCX, Markdown or plain text files up to 20 MB each. |
| 🕸️ | **Explore the Brain Map** | Search for a concept, inspect shared links and centre the map on a new topic. |
| 💬 | **Ask Your Brain** | Ask a question about your material and follow related concepts back to your notes. |
| 🧠 | **Take a review quiz** | Choose 3, 5, 7 or 10 questions. Practise a concept in different situations using evidence from your notes. |
| 📅 | **Open Study Planner** | See which reviews are due, how long they may take and when other topics return. |
| 📊 | **Check Insights** | Compare quiz scores, topic strength and projected memory decay over 30 days. |

### Why a review comes back

The **Neuroweave Adaptive Memory Algorithm (NAMA)** tracks each concept separately. Your first quiz sets its initial strength. Later reviews combine your latest score with how much strength remains.

For example, a first score of **0/5** gives **0% strength** and schedules another review in **10 minutes**. A first score of **4/5** gives **80% strength** and schedules it for **tomorrow**. Repeated scores above 80% extend the interval to as much as 30 days.

[See the scoring formula and all review intervals](ARCHITECTURE.md#nama-scoring-and-scheduling)

## Local setup

Use Node.js 22, Python 3.12 and a PostgreSQL database with pgvector available. Use a development database because the API creates tables and updates the schema on startup. The commands below use PowerShell from the repository root.

### 1. Configure the API

Create `backend/.env` with your development settings. Replace the placeholders with your own values.

```dotenv
DATABASE_URL=postgresql+asyncpg://USER:PASSWORD@HOST:5432/postgres
FIREBASE_PROJECT_ID=your-project-id
GROQ_API_KEY=your-groq-key
HF_API_KEY=your-hugging-face-token
CORS_ORIGINS='["http://localhost:5173"]'
```

Groq powers quiz generation and tutoring. Hugging Face supplies embeddings for semantic search. The defaults are `openai/gpt-oss-120b` and `BAAI/bge-small-en-v1.5`. See [configuration and deployment](ARCHITECTURE.md#configuration-and-deployment) for overrides.

### 2. Configure the web app

Enable Google sign-in in Firebase Authentication and add `localhost` to the authorised domains. Create `.env.local` in the project root using the web app configuration from the same Firebase project.

```dotenv
VITE_API_URL=http://localhost:8000
VITE_FIREBASE_API_KEY=your-web-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-project-id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-storage-bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-app-id
```

Keep database credentials, service account credentials and model provider keys on the backend. Vite exposes `VITE_` variables to the browser. Set `VITE_API_URL` explicitly for local development because the client defaults to the hosted API.

### 3. Start both services

In the first terminal, install the API dependencies and start FastAPI.

```powershell
python -m venv backend/venv
.\backend\venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm.cmd run backend
```

In a second terminal, install the frontend dependencies and start Vite.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [localhost:5173](http://localhost:5173). Check [API readiness](http://localhost:8000/health) for `"database": "connected"` before uploading your first notes.

## Verification

| Command from the repository root | What it checks |
| --- | --- |
| `npm.cmd run build` | Creates the production frontend bundle. |
| `npm.cmd run test:ui` | Exercises the built UI with Playwright and sample API responses. Run after building. Windows defaults to Edge. |
| `npm.cmd run check:models` | Sends live test requests to both model providers using your backend settings. |

Run the backend tests from the backend directory.

```powershell
Push-Location backend
.\venv\Scripts\python.exe -m unittest discover -s tests
Pop-Location
```

## Explore the code

- [React pages](src/pages/) and [typed API client](src/lib/api.ts)
- [FastAPI routes](backend/app/api/) and [learning services](backend/app/services/)
- [Database models](backend/app/models/models.py) and [backend tests](backend/tests/)
- [Architecture, request flows and API reference](ARCHITECTURE.md)
