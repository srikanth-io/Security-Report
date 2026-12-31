/** Import first: keeps a test away from the developer's own Storage and mail. A value set here wins over .env. */
process.env.SUPABASE_URL = '';
process.env.SMTP_URL = '';
