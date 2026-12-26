\# PurpleVault



PurpleVault is a privacy-focused file storage application designed

around client-side encryption and user-controlled access to files.



\## Project Goals



\- Build a full-stack encrypted file storage application.

\- Encrypt files on the client before uploading.

\- Keep the backend responsible for authentication, metadata,

&#x20; and encrypted file storage.

\- Provide a clean, accessible file management interface.

\- Document architectural decisions and project limitations.



\## Proposed Tech Stack



| Layer | Technology |

|-------|------------|

| Frontend | React, TypeScript, Vite |

| Backend | Python, FastAPI |

| Database | SQLite |

| Storage | Local filesystem for MVP |

| Testing | Pytest, Vitest |



\## Repository Structure



\- `frontend/` - Client application

\- `backend/` - API and file management

\- `docs/` - Requirements and architecture documentation



\## MVP Scope



\- User registration and login

\- Vault creation

\- Client-side file encryption and decryption

\- File upload, download, listing, and deletion

\- Basic account recovery flow

\- Small-file support



\## Out of Scope for v1



\- Large-file chunking

\- File sharing

\- Post-quantum cryptography

\- Distributed storage



\## Project Status



Early development. Architecture and requirements are being documented.



\## License



See \[LICENSE](LICENSE).

