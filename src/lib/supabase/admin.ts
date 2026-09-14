import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseServiceRoleConfig } from "./config";

export function createAdminClient() {
  const config = supabaseServiceRoleConfig();
  if (!config) return null;
  return createClient(config.url, config.key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
