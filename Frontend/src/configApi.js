// The ONE place where the address of the Laravel API is defined.
// It comes from Frontend/.env, so it can change (e.g. on a real server) without touching the code.
export const urlApi = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000/api'
