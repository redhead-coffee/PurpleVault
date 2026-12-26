\# PurpleVault: Application Architecture



\## 1. Overview



PurpleVault is a browser-based file management application.

The frontend communicates with a FastAPI backend over HTTP.

The backend stores file metadata in SQLite and file contents

on the local filesystem.



\## 2. Component Responsibilities



\### Frontend: React, TypeScript, Vite



\- Render account, vault, and file management screens.

\- Display file lists, upload progress, and operation errors.

\- Handle file processing in the browser.

\- Call the backend API through a shared API client.



\### Backend: FastAPI



\- Expose account, vault, and file management endpoints.

\- Validate incoming requests.

\- Coordinate metadata and filesystem operations.

\- Return consistent response and error formats.



\### Database: SQLite



\- Store account and vault records.

\- Store file metadata, including file ID, owner, size,

&#x20; creation date, and storage reference.



\### File Storage



\- Store uploaded file contents on the local filesystem.

\- Keep stored file contents separate from database records.



\## 3. Main User Flow



1\. The user opens the file management screen.

2\. The frontend processes a selected file in the browser.

3\. The backend receives the upload and records its metadata.

4\. The frontend refreshes the file list.

5\. The user can download or delete a listed file.



\## 4. Suggested Backend Layout



\- `app/main.py`: FastAPI application entry point

\- `app/routes/`: HTTP endpoints

\- `app/schemas/`: Request and response models

\- `app/services/`: Application operations

\- `app/db/`: Database setup and models

\- `tests/`: Automated backend tests



\## 5. Suggested Frontend Layout



\- `src/pages/`: Application screens

\- `src/components/`: Reusable UI elements

\- `src/api/`: Backend API client

\- `src/types/`: Shared TypeScript types

\- `src/`: Application entry point and routing



\## 6. MVP Deployment



Run the frontend and backend locally. Use SQLite and a local

storage directory. Deployment to hosted infrastructure is

outside the initial milestone.

