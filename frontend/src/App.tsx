import { useEffect, useState } from "react";

function App() {
  const [status, setStatus] = useState("Checking...");

  useEffect(() => {
    fetch("http://127.0.0.1:8000/api/health")
      .then((response) => {
        if (!response.ok) throw new Error("API error");
        return response.json();
      })
      .then((data) => setStatus(data.status))
      .catch(() => setStatus("API unavailable"));
  }, []);

  return (
    <main>
      <h1>PurpleVault</h1>
      <p>Backend status: {status}</p>
    </main>
  );
}

export default App;