// Browser-safe Supabase configuration. The publishable key is intentionally public;
// never place a Supabase service-role key in this module or any browser asset.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const SUPABASE_URL = 'https://leblwhnkcwlhmcjjhtse.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_YUf854seJwPQcoEE1j9FAw_PUpvQKbo';
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
