<p align="center">
  <img src="public/neuroweave-logo.png" alt="Neuroweave logo" width="86">
</p>

<h1 align="center">Neuroweave</h1>

<p align="center">
  Map your notes, test your understanding and see what to review next.
</p>
<p align="center">
  <a href="https://neuroweave.in">Open Neuroweave</a> ·
  <a href="ARCHITECTURE.md">System architecture</a> ·
  <a href="docs/NAMA.pdf">NAMA diagrams</a> ·
  <a href="#technology-stack">Technology stack</a> &middot;
  <a href="#local-setup">Local setup</a>
</p>

![Brain Map with Flutter at the centre and six related concepts. Selecting Dart highlights Widgets as a shared topic.](docs/brain-map.png)

*In this sample Brain Map, Flutter connects to six topics. Select Dart to see the dotted line to Widgets, a topic both share.*

## How it works

| | Feature | What you can do |
| :---: | --- | --- |
| <img src="docs/icons/upload.svg" width="32" alt=""> | **Upload Knowledge** | Paste text or upload PDF, DOCX, Markdown and TXT files up to 20 MB each. |
| <img src="docs/icons/map.svg" width="32" alt=""> | **Brain Map** | Search for a concept, explore shared connections and bring a neighbour to the centre. |
| <img src="docs/icons/ask.svg" width="32" alt=""> | **Ask Your Brain** | Ask a question and get an explanation based on matching excerpts from your notes. |
| <img src="docs/icons/quiz.svg" width="32" alt=""> | **Review Quiz** | Choose 3, 5, 7 or 10 questions and apply the same concept in different scenarios. |
| <img src="docs/icons/planner.svg" width="32" alt=""> | **Study Planner** | See what is due today, how long each review may take and when a topic returns. |
| <img src="docs/icons/insights.svg" width="32" alt=""> | **Insights** | Compare quiz results with topic strength and explore a 30-day memory forecast. |

## How reviews adapt

The **Neuroweave Adaptive Memory Algorithm (NAMA)** tracks each concept separately. Your first quiz sets its initial strength. Later reviews combine 60% of the latest score with 40% of the remaining strength. The latest score determines when you practise again.

| First quiz | Initial strength | Next review |
| :---: | :---: | --- |
| 0/5 | 0% | In 10 minutes |
| 3/5 | 60% | In 6 hours |
| 4/5 | 80% | In 1 day |
| 5/5 | 100% | In 3 days |

Consecutive scores above 80% extend the interval to 7, 14 and eventually 30 days.

[Scoring formula and full schedule](ARCHITECTURE.md#nama-scoring-and-scheduling) · [Review flowchart](docs/NAMA-Flowchart.png)

## Technology stack

| Layer | Technologies | Role |
| --- | --- | --- |
| Web app | <img src="docs/icons/web.svg" width="162" alt=""><br>React, TypeScript, Vite, Tailwind CSS | Interactive maps, quizzes and progress charts |
| API | <img src="docs/icons/api.svg" width="120" alt=""><br>Python, FastAPI, SQLAlchemy | Document processing, review scoring and scheduling |
| Data and identity | <img src="docs/icons/data.svg" width="120" alt=""><br>PostgreSQL, Supabase, Firebase | Store concepts and reviews, search with pgvector and verify sign-ins |
| AI models | <img src="docs/icons/models.svg" width="36" alt=""><br>Hugging Face and Groq | BGE Small for semantic search and GPT-OSS 120B for concept extraction, tutoring and quizzes |
| Deployment | <img src="docs/icons/hosting.svg" width="120" alt=""><br>Docker, Vercel, Render | Vercel serves the web app. Render runs the Dockerised API. |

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

<sub>Feature icons come from the [Neuroweave symbol set](public/symbols.svg). Technology logos come from [Simple Icons](https://simpleicons.org/) via [React Simple Icons](docs/icons/LICENSE.txt).</sub>
