// Live-mode configuration helpers.
//
// Sign-in was REMOVED on 2026-12-09 on Oram's request ("remove the login
// thing and make it direct"): the dashboard opens straight to the counters
// with no sign-in screen, and every API request runs as the shared
// "EyeKart Team" administrator (resolved server-side in the Edge Function).
// Consequence, stated to Oram: the audit trail records "EyeKart Team"
// instead of a named person, and anyone with the live link has full access,
// so the link must stay inside the team.

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';

export function isLiveCrudConfigured(): boolean {
  return import.meta.env.VITE_EYEKART_LIVE_MODE === 'true' &&
    Boolean(supabaseUrl) &&
    Boolean(publishableKey);
}

export function getLiveApiBase() {
  return isLiveCrudConfigured() ? `${supabaseUrl}/functions/v1/eyekart-api` : '/api';
}

export function getSupabasePublicConfig() {
  return {
    url: supabaseUrl,
    publishableKey,
  };
}
