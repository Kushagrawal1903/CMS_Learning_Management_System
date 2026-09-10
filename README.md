# Campus Active - Learning Management System (LMS)

A comprehensive, full-stack Learning Management System built for modern academic and skill-building institutions. It features course creation, rich multimedia lectures, quiz assessments, automated certificate generation with verification QR codes, PayU payment gateway integration, and ERP SSO bridge capabilities.

---

## 🛠️ Architecture & Tech Stack

- **Backend**:
  - [FastAPI](https://fastapi.tiangolo.com/) (Asynchronous Python Web Framework)
  - [SQLAlchemy 2.0](https://www.sqlalchemy.org/) with [AioMySQL](https://github.com/aio-libs/aiomysql) (Async MySQL ORM)
  - [JWT / JOSE](https://python-jose.readthedocs.io/) & Passlib (Secure Authentication & Role-based Access)
  - [ReportLab](https://www.reportlab.com/) & Pillow (PDF Certificate Generation with Dynamic QR Codes)
  - [PayU](https://developer.payu.in/) Integration (Secure Payments)

- **Frontend**:
  - [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
  - [Vite](https://vitejs.dev/) (Fast Modern Bundler)
  - [Tailwind CSS](https://tailwindcss.com/) (Modern Responsive UI)
  - [Lucide Icons](https://lucide.dev/) & Canvas Confetti

---

## 📁 Repository Structure

```text
CMS_Learning_Management_System/
├── backend/                  # FastAPI Python Backend
│   ├── app/                  # Application code (API routes, models, schemas, services)
│   ├── .env.example          # Environment variables template
│   ├── requirements.txt      # Python dependencies
│   ├── run.py                # Server entry point
│   └── test_e2e.py           # E2E test suite
├── frontend/                 # React + Vite + TypeScript Frontend
│   ├── src/                  # Components, Pages, Context, API client
│   ├── public/               # Public assets
│   ├── package.json          # Node dependencies & scripts
│   ├── tailwind.config.js    # Tailwind styling config
│   └── vite.config.ts        # Vite configuration
├── .gitignore                # Git ignore rules for Python, Node & OS
└── README.md                 # Project documentation
```

---

## 🚀 Getting Started

### 1. Backend Setup

1. **Navigate to the backend directory:**
   ```bash
   cd backend
   ```

2. **Create and activate a virtual environment (optional but recommended):**
   ```bash
   python -m venv venv
   # On Windows (PowerShell):
   .\venv\Scripts\Activate.ps1
   # On macOS/Linux:
   source venv/bin/activate
   ```

3. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

4. **Configure Environment Variables:**
   - Copy `.env.example` to `.env`:
     ```bash
     cp .env.example .env
     ```
   - Edit `.env` with your MySQL database credentials, JWT secrets, and PayU keys.

5. **Run the Backend Server:**
   ```bash
   python run.py
   ```
   Backend API will run at `http://localhost:8002` (Swagger documentation at `http://localhost:8002/docs`).

---

### 2. Frontend Setup

1. **Navigate to the frontend directory:**
   ```bash
   cd frontend
   ```

2. **Install Node dependencies:**
   ```bash
   npm install
   ```

3. **Run the Development Server:**
   ```bash
   npm run dev
   ```
   Frontend will run at `http://localhost:3002` (or the port specified in your Vite config).

---

## 🔒 Security Best Practices

- Never commit `.env` or sensitive credentials into Git.
- Always use `.env.example` as a safe template for environment variables.
- Ensure proper CORS and JWT secret configurations before deploying to production.
