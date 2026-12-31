/** Import first: keeps a test away from the developer's own Supabase and mail. A value set here wins over .env. */
process.env.SUPABASE_URL = '';
process.env.SUPABASE_AUTH = '';
process.env.SMTP_URL = '';
