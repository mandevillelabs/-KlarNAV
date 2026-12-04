# Deployment

The stack is two containers (`backend`, `frontend`) and a managed PostgreSQL database.

## Recommended (EU data residency)

Health and welfare data is special-category personal data under GDPR. Host in the EU/EEA:

| Component | Option |
|---|---|
| Frontend | Vercel (EU region), or a container on the same platform as the backend |
| Backend | Fly.io (`arn` Stockholm), Google Cloud Run (`europe-north1`), Azure Container Apps (Norway East) |
| Database | Managed Postgres in the same region (Cloud SQL, Azure Database for PostgreSQL, Neon EU) with encryption at rest and automated backups |
| Secrets | The platform's secret manager. Never bake `ANTHROPIC_API_KEY` into an image. |

## Steps

1. **Database**
   ```bash
   psql "$DATABASE_URL_PSQL" -f database/schema.sql
   ```
2. **Backend image** (build context = repo root)
   ```bash
   docker build -f backend/Dockerfile -t registry.example.com/klarnav-backend:0.1.0 .
   docker push registry.example.com/klarnav-backend:0.1.0
   ```
   Environment:
   ```
   DATABASE_URL=postgresql+psycopg://USER:PASS@HOST:5432/klarnav?sslmode=require
   ANTHROPIC_API_KEY=<secret>
   CORS_ORIGINS=https://klarnav.no
   CASE_RETENTION_DAYS=30
   STORE_ORIGINAL_FILES=false
   ```
   Health check: `GET /api/health`. Run **one instance** in the MVP. Background analysis runs in-process, and the purge loop runs in every instance; that is safe but redundant. Give it at least 1 vCPU and 1 GB RAM (OCR is CPU-heavy). Set the request timeout to at least 120 s for uploads that need OCR.
3. **Frontend image**
   ```bash
   docker build --build-arg NEXT_PUBLIC_API_URL=https://api.klarnav.no -t registry.example.com/klarnav-frontend:0.1.0 frontend
   ```
   Or on Vercel: set the project root to `frontend/` and the env var `NEXT_PUBLIC_API_URL`.
4. **TLS and domain:** terminate HTTPS at the platform. The backend is started with `--proxy-headers`.
5. **Limits:** set the reverse proxy's upload limit to at least 200 MB (10 files × 20 MB).

### Example: Fly.io backend

```bash
fly launch --no-deploy --dockerfile backend/Dockerfile --region arn --name klarnav-api
fly secrets set ANTHROPIC_API_KEY=... DATABASE_URL=...
fly deploy --dockerfile backend/Dockerfile
```

## Before going live

- [ ] Data Processing Agreement with Anthropic. Evaluate Zero Data Retention.
- [ ] DPIA (vurdering av personvernkonsekvenser) and records of processing
- [ ] Privacy notice reviewed by counsel (`/personvern`)
- [ ] Rate limiting per IP/token (e.g. a proxy or `slowapi`)
- [ ] Error monitoring that never captures request bodies or document text
- [ ] Backups with the same retention as the data (don't keep deleted cases in backups indefinitely)
- [ ] Load test with OCR-heavy documents. Move analysis to a queue worker if p95 > 3 min.
