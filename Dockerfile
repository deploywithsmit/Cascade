FROM python:3.14-slim AS python-base
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
RUN useradd --uid 10001 --create-home cascade && install -d -o cascade -g cascade /data
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=3 \
    CMD ["python", "-c", "from urllib.request import urlopen; urlopen('http://127.0.0.1:8000/health', timeout=3).close()"]

FROM python-base AS api
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY cascade/ cascade/
ENV CASCADE_DB=/data/cascade.sqlite3
USER cascade
CMD ["uvicorn", "cascade.main:app", "--host", "0.0.0.0", "--port", "8000", "--root-path", "/api"]

FROM python-base AS civic
COPY civic-complaints-backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY civic-complaints-backend/app/ app/
COPY civic-complaints-backend/scripts/ scripts/
COPY civic-complaints-backend/data/ data/
ENV DATABASE_URL=sqlite:////data/civic_complaints.db
USER cascade
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--root-path", "/civic"]

FROM node:24-bookworm-slim AS web-build
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM nginx:alpine AS frontend
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=web-build /web/dist/ /usr/share/nginx/html/
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=3 \
    CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
ENTRYPOINT ["nginx", "-g", "daemon off;"]
