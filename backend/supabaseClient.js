// ---------------------------------------------------------------------------
// Supabase client (backend)
//
// For this POC the table has Row Level Security DISABLED, so the public "anon"
// key is enough for the backend to insert and update rows. In a real app you'd
// use the service-role key on the server and lock the table down with RLS.
// ---------------------------------------------------------------------------

require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const { SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn(
    '[supabase] SUPABASE_URL or SUPABASE_ANON_KEY is missing. Fill them in in backend/.env'
  );
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

module.exports = { supabase };
