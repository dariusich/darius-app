# Planificator Cursuri Reflexovital

Proiect full-stack (FastAPI + React) pentru gestionarea planificărilor de cursuri.

## Structură Proiect
- `backend/`: API realizat cu FastAPI (Python).
- `frontend/`: Interfață realizată cu React.

## Deployment pe Render

### 1. Backend (Web Service)
- **Root Directory**: `backend`
- **Runtime**: `Python 3`
- **Build Command**: `pip install -r requirements.txt`
- **Start Command**: `uvicorn server:app --host 0.0.0.0 --port $PORT`
- **Environment Variables**:
  - `MONGO_URL`: URL-ul bazei de date MongoDB (ex: de pe MongoDB Atlas).
  - `DB_NAME`: Numele bazei de date.
  - `ADMIN_PASSWORD`: Parola pentru panoul de administrare.
  - `CORS_ORIGINS`: URL-ul frontend-ului (ex: `https://frontend-nume.onrender.com`).

> [!WARNING]
> **PDF Preview**: Funcția de previzualizare PDF folosește `libreoffice`. Pe Render standard, aceasta nu este instalată. Pentru a funcționa, ar trebui să folosești un `Dockerfile` personalizat în loc de runtime-ul Python implicit. Alternativ, poți descărca doar fișierele Excel.

### 2. Baza de Date (MongoDB)
Proiectul are nevoie de o bază de date. Cel mai simplu este să folosești **MongoDB Atlas** (gratuit):
1. Creează un cont pe [mongodb.com](https://www.mongodb.com/cloud/atlas).
2. Creează un cluster gratuit.
3. Obține "Connection String" și pune-l în variabila `MONGO_URL` pe Render.

### 3. Frontend (Static Site)
- **Root Directory**: `frontend`
- **Build Command**: `npm install && npm run build`
- **Publish Directory**: `build`
- **Environment Variables**:
  - `REACT_APP_BACKEND_URL`: URL-ul backend-ului (ex: `https://backend-nume.onrender.com`).

## Pasii pentru GitHub
1. Deschide un terminal în folderul proiectului.
2. Rulează:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   ```
3. Creează un repository nou pe GitHub.
4. Rulează comenzile de "push" oferite de GitHub (ex: `git remote add origin ...` și `git push -u origin main`).
