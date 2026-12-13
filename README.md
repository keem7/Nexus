NEXUS

A Smarter Way to Discover, Connect, and Book Services.

NEXUS is a full-stack service marketplace designed to connect customers with service providers through a unified digital platform. It enables customers to discover services, interact with businesses, and manage bookings, while service providers can manage their offerings and administrators oversee platform operations.

The platform combines service discovery, booking management, role-based access control, Google authentication, and AI-powered assistance into one application.

⸻

Table of Contents

1. Overview
2. Core Features
3. Technology Stack
4. Project Structure
5. Getting Started
6. Environment Configuration
7. Authentication
8. NEXUS Intelligence
9. Database
10. Deployment
11. Security Considerations
12. Demo Accounts

⸻

Overview

NEXUS provides a centralized marketplace where customers can find and book services offered by registered businesses and independent service providers.

The platform supports three primary user roles:

* Customers: Discover available services, connect with providers, and manage bookings.
* Service Providers: Manage business information, service listings, and customer bookings.
* Administrators: Oversee platform activities and manage the marketplace.

NEXUS also includes NEXUS Intelligence, an AI-powered assistant designed to provide contextual assistance using authorized platform information.

Core Features

* Service Marketplace: Browse and discover services from registered providers.
* User Authentication: Secure account access and Google Sign-In integration.
* Role-Based Access Control: Separate experiences and permissions for customers, providers, and administrators.
* Booking Management: Manage customer bookings and service requests.
* Provider Management: Support service providers in managing their marketplace presence.
* NEXUS Intelligence: AI-powered assistance through Google’s Gemini API.
* Administrative Dashboard: Centralized platform administration.
* Responsive Interface: Designed for accessibility across different screen sizes.

Technology Stack

Layer	Technology
Frontend	React, Vite
Backend	Python, FastAPI
Database (Local)	SQLite
Database (Production)	PostgreSQL
AI Integration	Google Gemini API
Authentication	JWT, Google OAuth
Deployment	Vercel
Production Database Hosting	Neon

Project Structure

NEXUS/
├── api/
│   └── index.py
├── backend/
│   ├── main.py
│   └── requirements.txt
├── src/
│   └── ... frontend source files
├── public/
│   └── ... static assets
├── package.json
├── package-lock.json
├── vercel.json
├── index.html
├── .gitignore
├── .env.example
└── README.md

Note: The structure above highlights the main project components. Additional files and directories may exist.

⸻

Getting Started

Follow these instructions to run NEXUS locally.

Prerequisites

Ensure the following tools are installed:

* Node.js and npm
* Python 3.10 or later
* Git

1. Clone the Repository

git clone YOUR_GITHUB_REPOSITORY_URL
cd NEXUS

Replace YOUR_GITHUB_REPOSITORY_URL with the actual repository URL.

2. Install Frontend Dependencies

npm install

3. Install Backend Dependencies

python -m pip install -r backend/requirements.txt

4. Start the Backend

python -m uvicorn backend.main:app --reload

The backend API will be available at:

http://127.0.0.1:8000

Interactive API documentation:

http://127.0.0.1:8000/docs

5. Start the Frontend

Open another terminal in the project root and run:

npm run dev

Vite will provide the local development URL in the terminal, typically:

http://localhost:5173

⸻

Environment Configuration

NEXUS uses environment variables to manage configuration and sensitive credentials.

Create the appropriate environment files and configure the following variables.

Backend Environment Variables

Variable	Description
ENVIRONMENT	Application environment (development or production)
DATABASE_URL	Database connection URL
JWT_SECRET	Secret used for JWT signing
ADMIN_PASSWORD	Secret used to bootstrap the production admin account
GEMINI_API_KEY	Google Gemini API key
GOOGLE_CLIENT_ID	Google OAuth web client ID
ALLOWED_ORIGINS	Permitted frontend origins

Frontend Environment Variables

Variable	Description
VITE_GOOGLE_CLIENT_ID	Public Google OAuth web client ID
VITE_API_URL	Backend API base URL; leave unset for same-origin Vercel deployment

Both Google client ID variables must contain the same OAuth web client ID.

Important: Never commit .env files, private API keys, JWT secrets, database credentials, or Google client secrets to GitHub.

Use .env.example to document required variable names without including actual credentials.

⸻

Authentication

NEXUS supports account authentication through its backend and Google Sign-In.

Google authentication requires a Google OAuth Web Application client ID configured through Google Cloud Console.

Configure the following:

* Authorized JavaScript origins.
* Authorized redirect URIs, where applicable.
* Matching client IDs in the frontend and backend environments.

The Google client ID is public configuration. Google client secrets must never be exposed in frontend code.

The initial production administrator is created from the server-side `ADMIN_PASSWORD` secret. Sign in with username `admin`; the account is never provisioned from a client-supplied role. Set this secret in Vercel's encrypted environment-variable settings and never commit its value.

⸻

NEXUS Intelligence

NEXUS Intelligence is the platform’s integrated AI assistant, powered by Google’s Gemini API.

It is designed to provide contextual assistance using information available within NEXUS, subject to the permissions of the authenticated user.

Configuration

Set the following backend environment variable:

GEMINI_API_KEY=your_gemini_api_key

The API key must remain exclusively on the backend.

If the key is not configured, NEXUS Intelligence remains disabled and displays an appropriate setup message.

AI requests are handled by the backend rather than exposing the API key to the browser.

⸻

Database

NEXUS supports SQLite for local development and PostgreSQL for production.

Local Development

SQLite is created automatically when the backend starts.

The database file is located in the project root:

nexus.db

You can inspect the database using DB Browser for SQLite.

No separate database server is required for local SQLite development.

Production

Production deployments should use a hosted PostgreSQL database.

Neon is supported as a PostgreSQL hosting option.

Set the production database connection string through:

DATABASE_URL=your_postgresql_connection_url

Local SQLite records are not automatically transferred to the production database.

⸻

Deployment

NEXUS is configured for deployment using Vercel, with Neon PostgreSQL providing the production database.

Deployment Steps

1. Push the project to GitHub

Ensure all required application files are committed and pushed to your repository.

2. Import the repository into Vercel

* Open Vercel.
* Select Add New Project.
* Import your NEXUS GitHub repository.
* Keep the project root at the directory containing package.json, vercel.json, and api/.

3. Configure Environment Variables

Add the following variables under Vercel Project Settings → Environment Variables.

Variable	Configuration
ENVIRONMENT	production
DATABASE_URL	Neon PostgreSQL connection URL
JWT_SECRET	Strong, randomly generated secret
GEMINI_API_KEY	Gemini API key (optional)
GOOGLE_CLIENT_ID	Google OAuth client ID
VITE_GOOGLE_CLIENT_ID	Same Google OAuth client ID
ALLOWED_ORIGINS	Exact deployed HTTPS origin
VITE_API_URL	Leave unset or blank for same-origin deployment

Configure the variables for Production and Preview environments as required.

4. Build Configuration

Use the following Vercel build settings:

* Framework: Vite
* Build Command: npm run build
* Output Directory: dist

The Python API function is configured through:

api/index.py

5. Deploy

Deploy the project and wait for the build to complete.

6. Verify the Deployment

After deployment, verify:

* Application homepage loads successfully.
* /api/categories responds correctly.
* Login and registration work.
* Google Sign-In works if configured.
* Booking functionality works with non-demo accounts.
* Database operations persist correctly.

API documentation is intentionally disabled in production.

Production Database Notes

* Production demo accounts are not automatically seeded.
* Local SQLite data is separate from the production PostgreSQL database.
* Database tables are created on the first backend startup.
* Use Neon’s SQL Editor or a PostgreSQL client to inspect production data.
* Keep automated database backups enabled.
* Never expose database connection strings publicly.

⸻

Security Considerations

Security is an important part of the NEXUS deployment configuration.

Follow these practices when developing and deploying the application:

* Keep all private credentials in environment variables.
* Never commit .env files or secrets to version control.
* Use a strong, randomly generated JWT secret in production.
* Restrict CORS through explicitly configured trusted origins.
* Use HTTPS for production deployments.
* Keep backend authentication and authorization checks in place.
* Validate and sanitize incoming user input.
* Apply role-based access restrictions to protected resources.
* Keep dependencies updated.
* Never expose privileged database credentials or AI API keys in frontend code.

⸻

Demo Accounts

The following accounts are provided for local demonstration and testing.

User Role	Email	Password
Customer	maya@nexus.test	demo123
Service Provider	provider@nexus.test	demo123
Administrator	admin@nexus.test	demo123

Important: These are development demonstration credentials. Do not use them as production accounts or deploy them with default passwords.

⸻

Project Status

NEXUS is a full-stack marketplace project integrating frontend development, backend services, database management, authentication, and AI-assisted functionality.

The project is designed to provide a foundation for a scalable digital service marketplace.

⸻

NEXUS — Discover. Connect. Book.
