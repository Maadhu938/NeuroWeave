# Neuroweave architecture

[README](README.md) · [Local setup](README.md#local-setup) · [API reference](#api-reference) · [NAMA diagrams](docs/NAMA.pdf)

Neuroweave stores each learner’s concepts, connections and review history in PostgreSQL. FastAPI coordinates document processing, retrieval and quiz generation. The React client displays the graph and collects quiz answers. The backend calculates memory strength and the next review time.

## System overview

```mermaid
flowchart TD
    UI["React and TypeScript on Vercel"] -->|Google sign-in| Auth["Firebase Authentication"]
    Auth -->|ID token| UI
    UI -->|HTTPS and bearer token| API["FastAPI on Render"]
    API -->|Verify token| Admin["Firebase Admin SDK"]
    API --> Ingest["Document ingestion"]
    API --> Search["Graph and retrieval"]
    API --> Quiz["Quiz generation and review"]
    API --> Learn["NAMA, planner and analytics"]
    Ingest --> DB[("Supabase PostgreSQL and pgvector")]
    Search --> DB
    Quiz --> DB
    Learn --> DB
    Ingest --> HF["Hugging Face embeddings"]
    Search --> HF
    Ingest --> Groq["Groq language model"]
    Search --> Groq
    Quiz --> Groq
```

### Request lifecycle

1. The [web client](src/lib/api.ts) obtains a Firebase ID token and sends it as a bearer token. [Firebase Admin](backend/app/auth.py) verifies it. Routes use the verified UID to scope database queries.
2. [FastAPI](backend/app/main.py) routes the request to a handler in [app/api](backend/app/api/). [SQLAlchemy](backend/app/database.py) provides an asynchronous PostgreSQL session through asyncpg.
3. The client shares matching GET requests by account and endpoint. Reads have a 15-second timeout. Other requests have a 120-second timeout.
4. A successful change such as submitting a review clears cached requests and signals the workspace to refresh. Asking a question and generating a quiz leave learning data unchanged.

## From notes to the Brain Map

[Upload handlers](backend/app/api/upload.py) accept PDF, DOCX, TXT and Markdown files up to 20 MB, or pasted text. [Ingestion](backend/app/services/ingestion.py) accepts up to 500,000 characters of readable text.

| Stage | What the service does |
| --- | --- |
| Extract | Ask Groq for concept labels and relationships. Validate the labels and supporting quotations against the passage. If model extraction fails, try extracting labels locally. |
| Collect evidence | Keep up to six matching excerpts per concept, each up to 600 characters. If no sentence matches, use nearby text. |
| Embed | Request vectors from Hugging Face. [Embedding validation](backend/app/services/embedding.py) checks for finite values and 384 dimensions. Keyword retrieval remains available if embeddings fail. |
| Save | Match normalised labels within the account. Reusing a node updates its evidence while retaining its review history. A per-user database lock serialises concurrent uploads during matching. |
| Connect | Prefer supported relations such as *uses*, *depends on*, *is part of*, *is an example of* and *is a*. A shared sentence can support *mentioned with*. Distinct excerpts with cosine similarity of at least 0.82 can support *similar to*. |

The [graph service](backend/app/services/graph.py) builds adjacency lists and supplies relationship labels in both directions. An inferred similarity does not establish a prerequisite. Concepts can remain isolated when evidence is insufficient.

The [Brain Map](src/pages/BrainMap.tsx) places the selected concept at the centre. Solid lines lead to direct neighbours. Dotted lines show links between those neighbours. Selecting a neighbour highlights shared topics. **Centre this topic** moves the focus to that neighbour.

[View the Brain Map example](docs/brain-map.png)

## Ask Your Brain

For a specific question, [retrieval](backend/app/services/retrieval.py) combines keyword matches with vector similarity, removes duplicate nodes and returns up to five results. A concept named directly in the question receives priority. For broad questions about uploaded topics, the [Ask handler](backend/app/api/ask.py) can select up to 12 recent or weak concepts instead.

The tutor receives the question, matching excerpts and concept labels. If there are no usable excerpts, the API asks the learner to try another topic or add notes. This search operates on saved concept excerpts, so a sentence from the original file may be missing.

## Quiz generation and validation

The [review dialog](src/components/ReviewQuiz.tsx) offers **3, 5, 7 or 10** questions. The [review API](backend/app/api/review.py) clamps the requested count to 1–15 and looks up the learner’s concept. The [quiz service](backend/app/services/llm.py) uses its stored excerpts in their original order.

```mermaid
flowchart TD
    Start["Load topic and excerpts"] --> Generate["Generate the missing questions"]
    Generate --> Filter["Check structure, choices and document trivia"]
    Filter --> Review["Solve surviving questions without the proposed answer key"]
    Review --> Keep["Keep distinct, supported questions with matching answers"]
    Keep --> Full{"Selected count reached?"}
    Full -->|Yes| Ready["Return complete quiz"]
    Full -->|No| Limit{"Three rounds attempted?"}
    Limit -->|No| Generate
    Limit -->|Yes| Fail["Return a preparation error"]
```

- Each candidate needs a question, four distinct options, a valid answer index and an explanation. Local checks catch common location questions and positional answer choices.
- The model reviews the remaining questions in a separate call without seeing the proposed answers or explanations. It can reject ambiguous questions, unrelated facts and cosmetic rewrites. This adds latency and cannot guarantee factual accuracy.
- The same fact can support multiple decisions. If the notes explain object storage, one question might ask which service fits a photo archive. Another might ask why that service cannot run a virtual machine, provided the notes explain that distinction.
- A provider failure can end generation early. An incomplete set is never graded. Generating questions alone does not update strength.

## NAMA scoring and scheduling

![NAMA architecture from quiz submission through the review scheduler to the dashboard and planner](docs/NAMA-Architecture.png)

[Review flowchart](docs/NAMA-Flowchart.png) · [Learner use cases](docs/NAMA-UseCase.png) · [Algorithm implementation](backend/app/services/nama.py)

The browser calculates `score = correct answers / total questions` and submits the concept and score. The API validates the range from 0 to 1. It does not independently regrade the learner’s answers. The handler locks the concept row, updates its state and commits a review log in the same transaction.

### Strength

For an unreviewed concept, strength is zero. Let `days` be the nonnegative elapsed time since the last review, including fractional days. Strength and score use the range 0–1.

```text
decay            = 0.20 × min(1, ln(1 + days) / 5)
current strength = max(0, stored strength − decay)
first review     = score
later reviews    = 0.40 × current strength + 0.60 × score
```

Decay can subtract at most 20 percentage points from the stored value. The 30-day forecast evaluates days 0 through 30 without writing to the database. Graph connections have no weight in the formula.

**Example.** A first score of 0/5 sets strength to 0%. If strength is already 75% immediately before a later 0/5, the new value is 30%. Both attempts schedule another review in 10 minutes. The separate `quiz_score` field starts at the first score and later uses 70% of its previous value plus 30% of the latest score.

### Next review

| Latest quiz score | Delay from submission |
| --- | --- |
| 0% through 20% | 10 minutes |
| Above 20% through 40% | 1 hour |
| Above 40% through 60% | 6 hours |
| Above 60% through 80% | 1 day |
| Above 80% | 3, 7, 14, then 30 days for consecutive excellent scores |

A score of 80% or below resets the excellent streak for that topic. The delay uses the latest score, so a low result can bring a topic back quickly even when some strength remains.

The [planner](backend/app/services/planner.py) separates future reviews from due topics. When planning is enabled or requested manually, it prioritises due reviews before unscheduled topics and sorts each group by current strength. It allocates 15 minutes below 30%, 10 minutes below 60% and 5 minutes otherwise, within the learner’s time budget. Weekly completions come from review logs adjusted by the client’s time offset.

## Data model

[SQLAlchemy models](backend/app/models/models.py) define five tables. Firebase supplies the account identifier.

| Table | Purpose |
| --- | --- |
| `knowledge_nodes` | Concept label, category, excerpts, optional vector, strength, review count, streak and schedule |
| `knowledge_edges` | Source and target node IDs, relationship type and weight |
| `review_logs` | One recorded score and timestamp per submitted review |
| `upload_records` | Upload history for the learner |
| `user_settings` | Preferences keyed by Firebase UID |

Both edge endpoints and each review log reference a concept through foreign keys with cascading deletes. Removing a concept also removes its associated links and review history.

## API reference

Paths in this table are relative to `/api`. See the [route handlers](backend/app/api/) for request and response fields.

| Area | HTTP methods and paths |
| --- | --- |
| Uploads | `POST /upload` · `POST /upload/text` · `GET /uploads/recent` |
| Brain Map | `GET /knowledge-graph` · `DELETE /knowledge-graph/node/{label}` |
| Tutor | `POST /ask` |
| Reviews | `POST /review/quiz` · `POST /review/submit` |
| Planning | `GET /study-plan` · `GET /notifications` |
| Analytics | `GET /dashboard` · `GET /insights` · `GET /metrics/topbar` · `GET /ai/insights` |
| Memory | `GET /memory/heatmap` · `GET /memory/decay?concept=Flutter` |
| Account | `GET /user/settings` · `PUT /user/settings` · `DELETE /user/data` |

## Configuration and deployment

| Component | Configuration |
| --- | --- |
| Vercel | Build with `npm run build` and publish `dist/`. Set `VITE_API_URL=https://api.neuroweave.in` and the Firebase web values before building. |
| Render | Use `backend` as the service root, `.` as the Docker build context and [Dockerfile](backend/Dockerfile) as the build file. Set `ENVIRONMENT=production` and `CORS_ORIGINS` to a JSON array of allowed frontend origins. |
| Supabase | Set `DATABASE_URL` to the asyncpg PostgreSQL URL. The startup routine enables pgvector, creates missing tables, updates the schema and backfills older review schedules. |
| Firebase | Use the same project ID on both sides. The backend accepts `FIREBASE_SERVICE_ACCOUNT` as a file path, JSON or base64-encoded JSON. Keep this value server-side. |
| Groq | `GROQ_API_KEY` and `GROQ_MODEL`, defaulting to `openai/gpt-oss-120b`. |
| Hugging Face | `HF_API_KEY` and `EMBEDDING_MODEL`, defaulting to `BAAI/bge-small-en-v1.5`. Changing models requires compatible dimensions and re-embedding stored content for meaningful comparisons. |

### Operational checks

- `GET /live` reports whether the API process is running.
- `GET /health` and `HEAD /health` check database readiness. A successful read returns `{"status":"ok","database":"connected"}`. A 503 indicates that the database is unavailable or still initialising.
- While the database starts, the API retries the connection and returns 503 for application requests. A healthy database does not verify either AI provider. Run `npm.cmd run check:models` separately from a configured Windows checkout.

[Setup and test commands](README.md#verification) · [Backend configuration](backend/app/config.py) · [Application startup](backend/app/main.py)
