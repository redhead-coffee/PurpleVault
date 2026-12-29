
import { useEffect, useRef, useState } from "react";
import "./App.css";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001";
const MAX_FILE_SIZE = 5 * 1024 * 1024;

interface VaultFile {
  id: string;
  filename: string;
  size_bytes: number;
  created_at: string;
  extension: string;
  category: string;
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

function getFileType(filename: string): { label: string; className: string } {
  const extension = filename.split(".").pop()?.toLowerCase();

  if (extension === "pdf") {
    return { label: "PDF", className: "file-pdf" };
  }

  if (["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(extension ?? "")) {
    return { label: "IMG", className: "file-image" };
  }

  if (["doc", "docx", "odt"].includes(extension ?? "")) {
    return { label: "DOC", className: "file-document" };
  }

  if (["xls", "xlsx", "csv"].includes(extension ?? "")) {
    return { label: "XLS", className: "file-spreadsheet" };
  }

  if (["zip", "rar", "7z", "tar", "gz"].includes(extension ?? "")) {
    return { label: "ZIP", className: "file-archive" };
  }

  if (["txt", "md", "log"].includes(extension ?? "")) {
    return { label: "TXT", className: "file-text" };
  }

  return { label: "FILE", className: "file-generic" };
}

function App() {
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("date_newest");

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);

  async function fetchFiles() {
  try {
    const params = new URLSearchParams({
      search,
      category,
      sort,
    });

    const response = await fetch(
      `${API_BASE_URL}/api/files?${params.toString()}`
    );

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
    setLoading(true);

    try {
      const params = new URLSearchParams({
        search,
        category,
        sort,
      });

      const response = await fetch(
        `${API_BASE_URL}/api/files?${params.toString()}`
      );

      if (!response.ok) {
        throw new Error("Unable to retrieve files.");
      }

      const data: FilesResponse = await response.json();

      if (!cancelled) {
        setFiles(data.files);
        setError("");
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
}, [search, category, sort]);

  async function uploadFile(file: File) {
    if (uploading) return;

    if (file.size > MAX_FILE_SIZE) {
      setError("File exceeds the 5 MB upload limit.");
      setMessage("");
      return;
    }

    setUploading(true);
    setError("");
    setMessage("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(`${API_BASE_URL}/api/files`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const detail = await response.text();
        throw new Error(detail || "Upload failed.");
      }

      setMessage(`${file.name} uploaded successfully.`);
      await fetchFiles();
    } catch {
      setError(`Could not upload ${file.name}. Please try again.`);
    } finally {
      setUploading(false);
    }
  }

  function handleFileSelection(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const selectedFile = event.target.files?.[0];

    if (selectedFile) {
      void uploadFile(selectedFile);
    }

    event.target.value = "";
  }

  function handleDragEnter(event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();

    dragCounterRef.current += 1;
    setIsDragging(true);
  }

  function handleDragLeave(event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();

    dragCounterRef.current -= 1;

    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragging(false);
    }
  }

  function handleDragOver(event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
  }

  function handleDrop(event: React.DragEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();

    dragCounterRef.current = 0;
    setIsDragging(false);

    const droppedFile = event.dataTransfer.files?.[0];

    if (!droppedFile) return;

    if (event.dataTransfer.files.length > 1) {
      setError("Please upload one file at a time.");
      return;
    }

    void uploadFile(droppedFile);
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

      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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

      <section
        className={`upload-section ${isDragging ? "drag-active" : ""}`}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <div className="upload-icon">
          {isDragging ? "↓" : "↑"}
        </div>

        <h2>{isDragging ? "Drop your file here" : "Upload your files"}</h2>

        <p>
          {isDragging
            ? "Release to start uploading."
            : "Drag and drop a file here, or browse your device."}
        </p>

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
          onChange={handleFileSelection}
        />

        <span className="upload-hint">
          Maximum file size: 5 MB · One file at a time
        </span>

        {uploading && (
          <div className="upload-progress">
            <div className="upload-progress-bar" />
          </div>
        )}
      </section>

      {error && <div className="alert error-alert">{error}</div>}
      {message && <div className="alert success-alert">{message}</div>}

      <section className="files-section">
        <div className="section-heading">
          <div>
            <h2>Your files</h2>
            <p>{files.length} files stored</p>
          </div>
      <div className="file-controls">
  <input
    type="search"
    className="search-input"
    placeholder="Search files by name..."
    value={search}
    onChange={(event) => setSearch(event.target.value)}
  />

  <select
    className="filter-select"
    value={category}
    onChange={(event) => setCategory(event.target.value)}
  >
    <option value="All">All categories</option>
    <option value="Documents">Documents</option>
    <option value="Images">Images</option>
    <option value="Spreadsheets">Spreadsheets</option>
    <option value="Archives">Archives</option>
    <option value="Text">Text</option>
    <option value="Other">Other</option>
  </select>

  <select
    className="filter-select"
    value={sort}
    onChange={(event) => setSort(event.target.value)}
  >
    <option value="date_newest">Newest first</option>
    <option value="date_oldest">Oldest first</option>
    <option value="name_asc">Name: A–Z</option>
    <option value="name_desc">Name: Z–A</option>
    <option value="size_largest">Largest first</option>
    <option value="size_smallest">Smallest first</option>
  </select>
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
            <h3>
            {search || category !== "All"
              ? "No matching files"
              : "No files yet"}
            </h3>

            <p>
            {search || category !== "All"
              ? "Try changing your search or category filter."
              : "Your uploaded files will appear here."}
            </p>
          </div>
        ) : (
          <div className="file-list">
            {files.map((file) => {
              const type = getFileType(file.filename);

              return (
                <article className="file-item" key={file.id}>
                  <div className={`file-icon ${type.className}`}>
                    {type.label}
                  </div>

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
              );
            })}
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
