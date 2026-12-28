
import { useEffect, useRef, useState } from "react";
import "./App.css";

const API_BASE_URL = "http://127.0.0.1:8001";

interface VaultFile {
  id: string;
  filename: string;
  size_bytes: number;
  created_at: string;
}

interface FilesResponse {
  files: VaultFile[];
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(date: string): string {
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleString();
}

function App() {
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  async function fetchFiles() {
    try {

      const response = await fetch(`${API_BASE_URL}/api/files`);

      if (!response.ok) {
        throw new Error("Unable to retrieve files.");
      }

      const data: FilesResponse = await response.json();
      setFiles(data.files);
    } catch {
      setError("Could not connect to PurpleVault backend.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
  let cancelled = false;

  async function loadFiles() {
    try {
      const response = await fetch(`${API_BASE_URL}/api/files`);

      if (!response.ok) {
        throw new Error("Unable to retrieve files.");
      }

      const data: FilesResponse = await response.json();

      if (!cancelled) {
        setFiles(data.files);
      }
    } catch {
      if (!cancelled) {
        setError("Could not connect to PurpleVault backend.");
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  }

  void loadFiles();

  return () => {
    cancelled = true;
  };
}, []);

  async function handleUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const selectedFile = event.target.files?.[0];

    if (!selectedFile) return;

    if (selectedFile.size > 5 * 1024 * 1024) {
      setError("File exceeds the 5 MB upload limit.");
      event.target.value = "";
      return;
    }

    const formData = new FormData();
    formData.append("file", selectedFile);

    setUploading(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/files`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Upload failed.");
      }

      setMessage("File uploaded successfully.");
      await fetchFiles();
    } catch {
      setError("File upload failed. Please try again.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function handleDownload(file: VaultFile) {
    setError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/files/${file.id}/download`
      );

      if (!response.ok) {
        throw new Error("Download failed.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = file.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);
    } catch {
      setError(`Could not download ${file.filename}.`);
    }
  }

  async function handleDelete(file: VaultFile) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${file.filename}"?`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/files/${file.id}`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        throw new Error("Delete failed.");
      }

      setMessage("File deleted successfully.");
      await fetchFiles();
    } catch {
      setError(`Could not delete ${file.filename}.`);
    }
  }

  return (
    <main className="vault-container">
      <header className="vault-header">
        <div className="brand">
          <div className="brand-icon">P</div>
          <span>PurpleVault</span>
        </div>

        <div className="backend-status">
          <span className="status-dot" />
          Local storage
        </div>
      </header>

      <section className="hero">
        <p className="eyebrow">YOUR PERSONAL FILE SPACE</p>
        <h1>Your files, organized.</h1>
        <p className="hero-description">
          Upload and manage your files in one simple place.
        </p>
      </section>

      <section className="upload-section">
        <div className="upload-icon">↑</div>

        <h2>Upload your files</h2>
        <p>Choose a file from your device to get started.</p>

        <button
          className="primary-button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? "Uploading..." : "Browse files"}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          hidden
          onChange={handleUpload}
        />

        <span className="upload-hint">Maximum file size: 5 MB</span>
      </section>

      {error && <div className="alert error-alert">{error}</div>}
      {message && <div className="alert success-alert">{message}</div>}

      <section className="files-section">
        <div className="section-heading">
          <div>
            <h2>Your files</h2>
            <p>{files.length} files stored</p>
          </div>

          <button
            className="refresh-button"
            onClick={() => {
              setLoading(true);
              void fetchFiles();
            }}
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="empty-state">Loading files...</div>
        ) : files.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">▤</div>
            <h3>No files yet</h3>
            <p>Your uploaded files will appear here.</p>
          </div>
        ) : (
          <div className="file-list">
            {files.map((file) => (
              <article className="file-item" key={file.id}>
                <div className="file-icon">▤</div>

                <div className="file-info">
                  <h3 title={file.filename}>{file.filename}</h3>
                  <p>
                    {formatSize(file.size_bytes)} ·{" "}
                    {formatDate(file.created_at)}
                  </p>
                </div>

                <div className="file-actions">
                  <button
                    className="icon-button"
                    title="Download"
                    aria-label={`Download ${file.filename}`}
                    onClick={() => void handleDownload(file)}
                  >
                    ↓
                  </button>

                  <button
                    className="icon-button delete-button"
                    title="Delete"
                    aria-label={`Delete ${file.filename}`}
                    onClick={() => void handleDelete(file)}
                  >
                    ×
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="vault-footer">
        PurpleVault · Local file management
      </footer>
    </main>
  );
}

export default App;
