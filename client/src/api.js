const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export async function request(path, options = {}) {
  const token = localStorage.getItem("stocksmart_token");
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem("stocksmart_token");
      window.dispatchEvent(new CustomEvent("stocksmart:unauthorized"));
    }
    const error = new Error(data.message || data.error || `Request failed (${response.status})`);
    error.status = response.status;
    error.errors = data.errors;
    throw error;
  }
  return data;
}
export const unwrap = (data, key) => data?.[key] ?? data?.data?.[key] ?? data?.data ?? data;
