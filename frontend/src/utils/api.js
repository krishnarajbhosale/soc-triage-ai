import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
});

/** Absolute URL for the PDF report (used by anchor/window downloads). */
export const PDF_URL = `${baseURL}/reports/pdf`;

/** List alerts with optional query params (severity, status, classification, search, limit, page). */
export const getAlerts = (params = {}) =>
  api.get('/alerts', { params }).then((res) => res.data);

/** Fetch a single alert by id. */
export const getAlert = (id) => api.get(`/alerts/${id}`).then((res) => res.data);

/** Update analyst-controlled fields on an alert. */
export const updateAlert = (id, data) =>
  api.patch(`/alerts/${id}`, data).then((res) => res.data);

/** Aggregated dashboard stats. */
export const getStats = () => api.get('/alerts/stats').then((res) => res.data);

/** Submit a raw alert for normalization + AI triage. */
export const triageAlert = (data) =>
  api.post('/triage', data).then((res) => res.data);

/** JSON report summary (total, byClassification, bySeverity, topSources). */
export const getReportSummary = () =>
  api.get('/reports/summary').then((res) => res.data);

/**
 * Download the PDF report as a Blob and trigger a browser download.
 * Returns the Blob in case the caller wants to handle it directly.
 */
export const downloadPDF = async () => {
  const res = await api.get('/reports/pdf', { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `soc-triage-report-${new Date().toISOString().slice(0, 10)}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
  return res.data;
};

/** Test the Wazuh API connection / obtain a JWT. */
export const getWazuhStatus = () =>
  api.get('/wazuh/status').then((res) => res.data);

/** Pull alerts from Wazuh, normalizing + triaging each. */
export const pullWazuhAlerts = (params = {}) =>
  api.get('/wazuh/alerts', { params }).then((res) => res.data);

/** List correlated incidents (most recently active first), with member alerts. */
export const getIncidents = () =>
  api.get('/incidents').then((res) => res.data);

/** Fetch a single incident with its full, ordered alert list. */
export const getIncident = (id) =>
  api.get(`/incidents/${id}`).then((res) => res.data);

export default api;
