/**
 * ============================================================
 * Minha Jornada Sem Fumar
 * Supabase Client
 * ============================================================
 *
 * Responsabilidade:
 * Apenas criar e disponibilizar uma única conexão com o Supabase.
 *
 * Este arquivo NÃO faz:
 * - Login
 * - Cadastro
 * - Logout
 * - Queries
 * - Manipulação de usuários
 *
 * Tudo isso será implementado posteriormente.
 */

(function () {

    if (window.AppSupabase) {
        console.warn("AppSupabase já inicializado.");
        return;
    }

    const SUPABASE_URL =
        "https://ablomgcvvjbcuitdkdko.supabase.co";

    const SUPABASE_PUBLISHABLE_KEY =
        "sb_publishable_QYbjFS6PJuxGKBw6UBii8g__0YTQH_q";

    if (
        !window.supabase ||
        typeof window.supabase.createClient !== "function"
    ) {
        console.error(
            "Biblioteca Supabase não carregada."
        );
        return;
    }

    const client = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY,
        {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        }
    );

    window.AppSupabase = {
        client
    };

    console.info("Supabase inicializado.");

})();
