\# PurpleVault: API Contract



\## 1. Overview



The frontend communicates with the FastAPI backend over HTTP.

The base path for application endpoints is `/api`.



\## 2. File Endpoints



| Method | Endpoint | Purpose | Success |

|--------|----------|---------|---------|

| GET | /api/health | Check API availability | 200 |

| GET | /api/files | List the user's files | 200 |

| POST | /api/files | Upload a file | 201 |

| GET | /api/files/{id} | Download a file | 200 |

| DELETE | /api/files/{id} | Delete a file | 204 |



\## 3. Example Responses



\### GET /api/health



```json

{

&#x20; "status": "ok"

}

```



\### GET /api/files



```json

{

&#x20; "files": \[

&#x20;   {

&#x20;     "id": "example-file-id",

&#x20;     "size\_bytes": 2048,

&#x20;     "created\_at": "2026-12-26T10:00:00Z"

&#x20;   }

&#x20; ]

}

```



\### POST /api/files



Accept a multipart file upload and return the created file

record. The exact upload fields and metadata are pending

vault design review.



\### GET /api/files/{id}



Return the stored file payload as a binary response.



\### DELETE /api/files/{id}



Return 204 No Content on success.



\## 4. Error Responses



Use a consistent JSON format for application errors.



```json

{

&#x20; "detail": "File not found"

}

```



| Status | Meaning |

|--------|---------|

| 400 | Invalid request |

| 401 | Authentication required |

| 404 | Resource not found |

| 413 | File exceeds the configured size limit |

| 422 | Request validation failed |

| 500 | Internal server error |



\## 5. Validation



\- Enforce a configurable small-file upload limit.

\- Validate request fields and file identifiers.

\- Return clear errors without exposing internal details.



\## 6. Pending Contracts



Account registration, login, vault setup, unlock and recovery

endpoints are not finalized. Finalize these and the file

payload format before implementing the full vault workflow.

