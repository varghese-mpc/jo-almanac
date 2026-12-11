// ------------------------------------------------------------
//  Fill these in after creating your Supabase project
//  (Project Settings → API). The anon key is safe to publish:
//  the database only lets the two emails in `members` through.
//  Leave them empty to run in "preview mode" (data stays in
//  this browser only).
// ------------------------------------------------------------
export const SUPABASE_URL = 'https://knpiimncwcolpuexphbu.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtucGlpbW5jd2NvbHB1ZXhwaGJ1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MTIwMTIsImV4cCI6MjExMjQ4ODAxMn0.dAr0bdM4lZ9MIktx3b97ouzf0CM4xcBf4MKqGDvDfmk';

// The day it all began (YYYY-MM-DD). Powers the day counter.
export const TOGETHER_SINCE = '2025-12-10'; // first WhatsApp message — change if your 'day one' is different

export const PEOPLE = { a: 'Jo', b: 'Varghese' };

// Jo's birthday (MM-DD) — the Today page dresses up on this day.
export const BIRTHDAY = '12-11';

// Web Push public key (VAPID). The private key lives only in the database (app_secrets).
export const VAPID_PUBLIC_KEY = 'BBAGCKidAP8-fE56fEN7ZLM0kzd5pAnzZZJWmjqtglz-nLSHt_hCgLY6oiLMm-9O8l02Qs20ZHC6MMBAmRnKtgI';
