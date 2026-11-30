// Public document identifier shared by the server and sheet-specific caches.
export const SPREADSHEET_ID = "1d65ag5oXB7YdZrduE-X1slskWhMC7jRuqe5WwA0xc8g";
export const LANC_KEY = ["lancamentos", SPREADSHEET_ID] as const;
export const LANC_STORE = `gf:lancamentos:v1:${SPREADSHEET_ID}`;