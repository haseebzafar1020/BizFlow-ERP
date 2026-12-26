// This file creates the shared Axios client for browser-to-server requests.
// Pages and components use it for the backend's /api endpoints.
import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
});

// Export one client so all frontend requests use the same API prefix.
export default api;