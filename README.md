# LifeSync 📚⌚📊
### Your College Life, All in One Place! 😁✨

## About the Project

**LifeSync** is a web application designed to help college students organize their academic and personal responsibilities in one place.

The idea came from my experience as a college student trying to manage classes, assignments, work schedules, and personal finances using different tools and spreadsheets. LifeSync aims to simplify student life by bringing these responsibilities together in one organized dashboard.

The final submission focuses on academic planning, personal tasks, calendar management, and weekly work and study summaries. Although financial management was part of the original vision, income and expense tracking, budgeting, and financial analytics were not implemented within the project timeline.

## Project Links

- [GitHub repository](https://github.com/Falnyi01/LifeSync)
- [Confluence documentation](https://bitrusfalnyi001.atlassian.net/wiki/x/sQAJ)
- [Google Cloud Run](https://lifesync-795763920468.us-central1.run.app)
- [Jira](https://bitrusfalnyi001.atlassian.net/jira/software/projects/LIF/summary?atlOrigin=eyJpIjoiMGQ5NmFhMTZlNmU1NDYyODliNWQ4YjY4M2YzNThlYzgiLCJwIjoiaiJ9)

## Table of Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Installation and Setup](#installation-and-setup)
- [Application Usage](#application-usage)
- [Database and API](#database-and-api)
- [Automated Testing](#automated-testing)
- [Docker Containerization](#docker-containerization)
- [CI/CD and Cloud Deployment](#cicd-and-cloud-deployment)
- [Git and Agile Workflow](#git-and-agile-workflow)
- [AI Tool Usage](#ai-tool-usage)
- [Troubleshooting](#troubleshooting)
- [Limitations and Future Development](#limitations-and-future-development)

## Features

- [x] Account registration, login and logout
- [x] Semester creation, editing and deletion
- [x] Class management and recurring class schedules
- [x] Personal tasks and assignments, including completion status, deadlines and assignment reminders
- [x] Month, week and day calendar views
- [x] Calendar event creation, editing and deletion
- [x] Custom event categories and colors
- [x] Weekly schedule with category filters and work/study duration summaries
- [ ] Income and expense tracking
- [ ] Monthly budget planning
- [ ] Financial summaries

## Technology Stack

| Category | Technology |
|---|---|
| Frontend | HTML, CSS, vanilla JavaScript |
| Backend | Node.js 22, Express 5 |
| Database | SQLite (`sqlite3`) |
| Authentication | Node.js crypto (scrypt), express-session, connect-sqlite3 |
| Testing | Node.js built-in test runner (`node:test`) |
| Containerization | Docker, Docker Compose |
| CI/CD | GitHub Actions, Google Cloud Build |
| Cloud | Cloud Run, Artifact Registry, Secret Manager, Cloud Logging |
| Version control | Git, GitHub |
| Agile documentation | Jira, Confluence |
| AI tools | ChatGPT, GitHub Copilot (selected development tools) |

## Architecture

LifeSync follows a three-layer architecture. The presentation layer renders the planner and sends HTTP requests to the application layer. Express validates requests, manages authentication and record ownership, and communicates with the SQLite data layer. Responses are returned to the browser, which updates the interface.

```mermaid
flowchart TD
    U[Student] --> F[HTML CSS JavaScript]
    F <-->|HTTP and JSON| A[Express server]
    A --> S[Authentication and sessions]
    A --> B[Semester class task event category logic]
    S --> D[(SQLite)]
    B --> D
```

Passwords are salted and hashed using scrypt. Sessions are stored in SQLite. Cookies are HTTP-only, SameSite=Lax, and secure in production. Login regenerates the session; logout destroys it. Protected routes enforce authentication and user-specific access. Production is configured to trust the reverse proxy. These controls do not constitute a comprehensive security audit.

## Project Structure

```text
LifeSync/
├── .github/workflows/ci-cd.yml  # GitHub Actions workflow
├── database/
│   └── database.js             # Connection, schema and migrations
├── scripts/init-db.js          # Optional database initialization
├── tests/                     # Seven automated test files
├── index.html                 # Main planner interface
├── login.html / login.js       # Login page and logic
├── register.html / register.js # Registration page and logic
├── script.js                  # Planner interactions and API calls
├── style.css                  # Application styling
├── server.js                  # Express server and API routes
├── package.json               # Dependencies and npm commands
├── package-lock.json          # Locked dependencies
├── Dockerfile                 # Multi-stage container build
├── compose.yaml               # Local container configuration
├── cloudbuild.yaml            # Google Cloud Build deployment
├── .env.example               # Compose configuration template
└── README.md
```

## Installation and Setup

### Prerequisites

Install Git, Node.js 22 (matching the Docker and CI configuration), npm, and a modern browser. For Docker setup, install Docker Desktop or Docker Engine with Compose v2. Internet access is required to download dependencies and base images.

### Option A: Run locally with Node.js

```bash
git clone https://github.com/Falnyi01/LifeSync.git
cd LifeSync
npm ci
npm start
```

Open http://localhost:3000. Register a new account and log in. The server initializes the database automatically. To initialize it separately, run `npm run init-db` before starting the server.

The default database is `database/lifesync.db`. If no session secret is supplied, the server generates and saves one in `database/session-secret`. Keep the database directory writable. Stop the server with Ctrl+C.

### Option B: Run with Docker Compose

Clone the repository as above. From its root, copy `.env.example` to `.env`:

```bash
# macOS/Linux
cp .env.example .env
```

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

Generate a random secret using Node.js:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Replace the placeholder in `.env` with the generated value:

```dotenv
SESSION_SECRET=YOUR_GENERATED_SECRET
HOST_PORT=3000
```

Start the application:

```bash
docker compose up --build -d
docker compose ps
docker compose logs -f lifesync
```

Open http://localhost:3000. Press Ctrl+C to exit the log viewer without stopping the container. Stop the application using `docker compose down`. Restart it with `docker compose up -d`; rebuild after source changes using `docker compose up --build -d`.

**Health check:** Docker Compose probes `/healthz`, which is implemented in `server.js`. Open http://localhost:3000/healthz to confirm the application returns `{"status":"ok"}`. Use `docker compose ps` to inspect container health.

### Environment variables

| Variable | Default / purpose |
|---|---|
| `PORT` | Server port; defaults to 3000 |
| `HOST_PORT` | Compose host port; defaults to 3000 |
| `NODE_ENV` | Compose defaults to development; production enables secure cookies |
| `SESSION_SECRET` | Required by Compose; local Node startup can generate a secret |
| `LIFESYNC_DATABASE_PATH` | Local: `database/lifesync.db`; Compose: `/app/data/lifesync.db`; cloud: `/tmp/lifesync.db` |

Compose reads `.env`; direct `npm start` does not automatically load it. To use a custom local environment, set variables in the shell or run `node --env-file=.env server.js` with Node 22. Do not commit secrets or database files.

## Application Usage

### Account management

Open the application, navigate to registration, enter the requested details and choose a password of 8–128 characters. Log in using the registered credentials. Use **Log out** in the top bar when finished.

### Semesters and classes

Open **Semesters**, complete the semester form, and save. Use the saved semester controls to edit or delete records. Open **Classes**, enter class information and its schedule, and associate it with a semester where applicable. Save the class and review its schedule in the planner. Deleting a semester preserves its classes but clears their semester association.

### Tasks and assignments

Open **To-Do**. Choose a personal task or assignment and complete the appropriate form. Personal tasks have a task date; assignments have a due date and time and may be linked to a class. Assignment reminders can be set up to 30 days before the due date. Use the day/week display, date picker and item filters to find records. Mark items completed, restore them to active status or delete them using the available controls. Reminders are planner data, not a promise of email or push notifications.

### Calendar

Open **Calendar** and select Month, Week or Day. Use Previous/Next or the month/year selectors to navigate. To add an event, enter its title, category, color, date, start and end times. A custom category can also be entered. Select an existing event to edit or delete it.

### Weekly schedule and activity summaries

Open **Weekly Schedule**, select a week, adjust the displayed time range and filter by category. Create events categorized as Work or Study to see their scheduled durations summarized for the selected week. This is schedule-based time tracking, not an automatic stopwatch or payroll system.

## Database and API

The schema is initialized by `database/database.js`, which also contains migration logic for older databases. Foreign-key relationships connect user-owned records and academic data.

| Table | Purpose |
|---|---|
| users | Account details and password hashes |
| sessions | Authentication sessions |
| semesters | User-owned academic periods |
| classes | User-owned class schedules and optional semester links |
| tasks | Personal tasks, assignments, reminders, optional class links and completion timestamps |
| events | Calendar events with date, times, category and color |
| categories | User-defined event categories |

```mermaid
erDiagram
    USERS ||--o{ SEMESTERS : owns
    USERS ||--o{ CLASSES : owns
    USERS ||--o{ TASKS : owns
    USERS ||--o{ EVENTS : owns
    USERS ||--o{ CATEGORIES : owns
    SEMESTERS o|--o{ CLASSES : groups
    CLASSES o|--o{ TASKS : links
```

Sessions are managed separately by the session store. Deleting a class clears its link from assignments rather than deleting the assignments.

| Endpoint | Methods |
|---|---|
| `/api/register`, `/api/login`, `/api/logout` | POST |
| `/api/semesters` | GET, POST |
| `/api/semesters/:id` | PUT, DELETE |
| `/api/classes` | GET, POST |
| `/api/classes/:id` | PUT, DELETE |
| `/api/tasks` | GET, POST |
| `/api/tasks/:id` | PUT, DELETE |
| `/api/tasks/:id/status` | PATCH |
| `/api/events` | GET, POST |
| `/api/events/:id` | PUT, DELETE |
| `/api/categories` | GET, POST |

Planner APIs require an authenticated session. Requests use JSON. Invalid input, unauthenticated requests, missing records and server errors are handled through HTTP responses; inspect the response body for details.

## Automated Testing

Run from the repository root:

```bash
npm ci
npm test
```

The project uses `node --test`, not Jest or Supertest. To run one suite, use `node --test tests/task.test.js`.

| Test file | Coverage |
|---|---|
| registration.test.js | Registration, hashing, duplicates and validation |
| login.test.js | Authentication, sessions, logout and protected pages |
| semester.test.js | CRUD, validation and ownership |
| class.test.js | CRUD, ownership, semester associations |
| task.test.js | CRUD, deadlines, reminders, completion and ownership |
| delete-controls.test.js | Calendar and completed-task deletion behavior |
| weekly-summary.test.js | Work and Study totals |

Review the test output and exit status. A nonzero exit status indicates failure. Fix failing tests before merging or deploying. The seven files contain 28 explicit test declarations; this is not a verified passing-test count. Run `npm ci` followed by `npm test` on the target platform and record the results in the CI logs.

## Docker Containerization

The Dockerfile uses `node:22-bookworm-slim` in two stages. The first installs production dependencies using `npm ci --omit=dev`; the second copies dependencies and required application files, including `style.css`, creates a writable data directory, and runs as the non-root `node` user. Port 3000 is exposed. `.dockerignore` excludes local databases, secrets, tests, Git metadata and node_modules from the build context.

The Compose named volume `lifesync-data` preserves database files across normal container replacement. `docker compose down` retains the volume; `docker compose down -v` deletes it and can permanently erase application data. Back up important data before removing volumes. For a consistent SQLite backup, stop the application before copying its database files.

## CI/CD and Cloud Deployment

### GitHub Actions

`.github/workflows/ci-cd.yml` runs on pushes to `main` and pull requests targeting `main`. It checks out the repository, configures Node 22, installs dependencies and runs tests. The deploy job depends on the test job and runs only for pushes to `main`. It authenticates to GCP, builds and pushes a Docker image tagged with the commit SHA, then deploys it to Cloud Run.

```mermaid
flowchart TD
    A[PR or push to main] --> B[npm ci and npm test]
    B --> C{Tests pass?}
    C -->|No| D[Stop deployment]
    C -->|Yes| E{Push to main?}
    E -->|No| F[PR checks complete]
    E -->|Yes| G[Build Docker image]
    G --> H[Artifact Registry]
    H --> I[Cloud Run]
```

Required GitHub repository secrets: `GCP_SA_KEY` (service account JSON), `GCP_PROJECT_ID`, and `GCP_REGION`. The workflow currently targets `us-docker.pkg.dev/PROJECT_ID/gcr.io/lifesync`. Confirm that the repository exists and that the configured service account has permission to push images, deploy Cloud Run and act as the runtime service account. Never publish the JSON key. Prefer short-lived workload identity federation in future improvements.

### Google Cloud Build

`cloudbuild.yaml` defines a separate build, push and deploy path. Defaults are `_REGION=us-central1`, `_AR_REGION=us`, `_AR_REPOSITORY=gcr.io`. Override these values to match the actual Artifact Registry repository and Cloud Run region. The first Cloud Build step uses `node:22-bookworm-slim` to execute `npm ci && npm test`. Subsequent steps build the Docker image, push it to Artifact Registry and deploy it to Cloud Run only if the preceding steps succeed. Build logs are sent to Cloud Logging. Verify the successful test step in Cloud Build History.

### Cloud setup and verification

1. Create/select a GCP project with billing enabled. Enable Cloud Run, Artifact Registry, Cloud Build and Secret Manager APIs.
2. Create a Docker Artifact Registry repository matching the workflow configuration, or update both deployment configurations to match the existing repository.
3. Create a secret named `lifesync-session-secret` containing a random session secret. Grant the Cloud Run runtime service account access to it.
4. Configure deployment service-account permissions and GitHub secrets or the Cloud Build trigger. Use a single authoritative deployment path where possible to avoid overlapping deployments.
5. Run the workflow or trigger and inspect build logs for successful completion.
6. Retrieve the deployed URL:

```bash
gcloud run services describe lifesync --region=us-central1 --format='value(status.url)'
```

Use the actual deployment region and active GCP project. The service is configured for public access, port 3000, production mode, a maximum of one instance and SQLite at `/tmp/lifesync.db`.

```mermaid
flowchart LR
    G[GitHub Actions or Cloud Build] --> R[Artifact Registry]
    R --> C[Cloud Run container]
    S[Secret Manager] --> C
    U[Browser HTTPS] --> C
    C --> D[(Temporary SQLite)]
    C --> L[Cloud Logging]
```

### Monitoring and smoke testing

In Google Cloud Console, open Cloud Run → lifesync → Logs and Metrics. Inspect startup errors, request failures, latency and instance counts. In Cloud Build, review build history; in GitHub, review Actions runs. Open the deployed HTTPS URL in a private browser window, register a test account, log in, create a semester/class/task/event, verify the weekly summary and log out. Record the successful run URL and date in Confluence. A working deployment URL and successful pipeline run must be verified before claiming deployment success.

## Git and Agile Workflow

Development was organized around user stories, acceptance criteria, feature branches, descriptive commits and pull requests. The initial MVP feedback recorded 59 commits, eight closed pull requests and seven completed MVP Jira work items. These figures describe the initial submission, not the final repository totals. The final local `bug-fixes` branch contains 81 reachable commits, including `98c5a1b` (health-check endpoint) and `1ce2079` (Cloud Build automated testing gate). Merge the final fixes through a pull request and verify the remote main branch before submission.

The project progressed from MVP implementation to CI/CD and final enhancements. Confluence documents planning and decisions, while Jira tracks work. The financial features were deferred because of time constraints. See the project links for the detailed history and sprint documentation.

## AI Tool Usage

AI tools were selected to support development, not replace the developer's responsibility for understanding and validating the application. ChatGPT assisted with planning, troubleshooting and documentation.

### Concrete ChatGPT-assisted work

| Development activity | AI assistance and outcome | Validation / evidence to retain |
|---|---|---|
| Project planning | Organized the LifeSync scope into epics, user stories, MVP priorities and acceptance criteria. | Compare with Jira and Confluence. |
| Authentication and academic features | Helped describe implementation changes and prepare PR documentation for login/logout, semesters, classes and tasks. | Review the associated commits, PRs and tests. |
| Git workflow | Explained non-fast-forward pushes, diverging branches, branching and merge/rebase recovery. | Inspect `git status`, history and PRs before merging. |
| Containerization | Discussed Docker Compose, SQLite persistence and deployment configuration. | Inspect Dockerfile, Compose volume and container logs. |
| Cloud deployment | Helped diagnose an Artifact Registry path error and correct image naming/configuration. | Compare Cloud Build logs, repository location and image tags. |
| Documentation | Assisted with commit messages, pull request descriptions, Confluence updates and the final README. | Compare documentation against actual source code. |

Examples of actual requests from the development conversations include “if i create a new branch without pushing to main my other branch. where does my new branch start off at?” and “write me a pr for these fixes we made”. These illustrate Git learning and documentation support. The Artifact Registry troubleshooting discussion also included the build error and YAML configuration. AI suggestions can be wrong: for example, an earlier README draft incorrectly named Jest and Supertest, while the actual package configuration uses Node's built-in test runner. Reviewing the source corrected that discrepancy.

### Validation and responsible use

Use source review, automated tests, manual browser testing and build/deployment logs to validate AI suggestions. Do not claim a test passed or a deployment succeeded without checking the result. Avoid sharing credentials, private databases or service account keys with AI tools. AI-generated text and code should be reviewed before committing.

## Troubleshooting

| Symptom | Cause / solution |
|---|---|
| `node` or `npm` not recognized | Install Node 22, reopen the terminal and run `node -v` and `npm -v`. |
| Dependency installation fails | Check internet access and Node version; run `npm ci` from the repository root. SQLite native dependencies may require platform build tools if prebuilt binaries are unavailable. |
| `EADDRINUSE` | Stop the conflicting process or change the server `PORT` locally / `HOST_PORT` in Compose. |
| Compose reports missing `SESSION_SECRET` | Copy `.env.example`, generate a secret and set it in `.env`. |
| Docker daemon unavailable | Start Docker Desktop/Engine and run `docker info`. |
| Container reports unhealthy | Check `/healthz`, inspect container logs and rebuild to ensure the latest server code is included. |
| Page has no styling | Check `/style.css` in browser developer tools and rebuild the image. The current Dockerfile explicitly copies this file. |
| Login works locally but fails in a container | Use development mode for plain HTTP local Compose. Production cookies require HTTPS; check secret configuration and logs. |
| `SQLITE_CANTOPEN` or permission error | Ensure the database parent directory exists and is writable. Check `LIFESYNC_DATABASE_PATH` and volume permissions. |
| Local Docker data disappears | Confirm the named volume is mounted; avoid `down -v`. |
| Cloud data disappears | Cloud Run filesystem is temporary; persistent database storage is not implemented. |
| API returns 401 | Log in again; check the session cookie and session configuration. |
| Test failure | Run the failing suite directly, inspect the assertion and fix before merging. |
| GitHub Actions fails at checkout/setup | Check whether the configured `actions/checkout@v7` and `actions/setup-node@v7` tags exist; use supported releases if not. |
| Artifact Registry push fails | Check region, repository name, project, Docker authentication and IAM permissions. |
| Cloud Run fails to start | Inspect revision logs, port 3000, secret access and database path. |

### Verifying the health check

The public `/healthz` route is implemented in `server.js` before session middleware. Rebuild with `docker compose up --build -d`. Verify `http://localhost:3000/healthz` returns HTTP 200 and `{"status":"ok"}`, and inspect `docker compose ps` after the health-check interval. This is a basic HTTP liveness check, not a database readiness check.

### SQLite native dependency errors

If `npm test` or startup reports `ERR_DLOPEN_FAILED` or `invalid ELF header`, dependencies may have been copied from a different operating system. Run `npm ci` on the target system to reinstall dependencies before retrying. Do not copy `node_modules` between Windows and Linux.

## Limitations and Future Development

The project successfully expands its source-level scope beyond the original MVP through calendar events, categories and weekly activity summaries. Financial features were deferred due to time constraints. Future work includes income and expense tracking, monthly budgets, financial summaries, durable cloud storage, broader event/category API tests, a database-aware health check and further accessibility, security and performance testing.

The current cloud database is temporary and is unsuitable for durable production student records. Limiting Cloud Run to one instance does not prevent data loss during instance replacement. A persistent managed database is a priority for future development.

---
**LifeSync — Your College Life, All in One Place! 📚⌚📊**
