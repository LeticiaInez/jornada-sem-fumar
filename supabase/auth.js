/**
 * ============================================================
 * Minha Jornada Sem Fumar
 * Supabase Auth
 * ============================================================
 *
 * Responsabilidade:
 * - Criar conta com e-mail e senha
 * - Fazer login
 * - Fazer logout
 * - Consultar a sessão atual
 * - Consultar o usuário atual
 * - Observar mudanças de autenticação
 *
 * Este arquivo NÃO:
 * - Altera a interface do aplicativo
 * - Salva jornadas ou check-ins
 * - Migra dados do localStorage
 */

(function () {
    if (!window.AppSupabase?.client) {
        console.error(
            "Cliente Supabase não inicializado. Carregue client.js antes de auth.js."
        );
        return;
    }

    const client = window.AppSupabase.client;

    /**
     * Cria uma conta usando e-mail e senha.
     *
     * Dependendo da configuração do Supabase, o usuário pode precisar
     * confirmar o e-mail antes de conseguir entrar.
     */
    async function signUp(email, password) {
        const normalizedEmail = normalizeEmail(email);

        validateCredentials(normalizedEmail, password);

        const { data, error } = await client.auth.signUp({
            email: normalizedEmail,
            password
        });

        if (error) {
            throw error;
        }

        return data;
    }

    /**
 * Cria uma conta com e-mail e senha e envia os dados básicos
 * do perfil como metadados do usuário.
 *
 * O trigger do banco poderá usar esses metadados para preencher
 * automaticamente a tabela profiles.
 */
async function register({
    name,
    username,
    email,
    password
}) {
    const normalizedName = String(name ?? "").trim();

    const normalizedUsername = String(username ?? "")
        .trim()
        .toLowerCase();

    const normalizedEmail = normalizeEmail(email);

    if (!normalizedName) {
        throw new Error("Informe o nome.");
    }

    if (!normalizedUsername) {
        throw new Error("Informe o nome de usuário.");
    }

    validateCredentials(normalizedEmail, password);

    const { data, error } = await client.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
            data: {
                name: normalizedName,
                username: normalizedUsername
            }
        }
    });

    if (error) {
        throw error;
    }

    return data;
}

    /**
     * Faz login usando e-mail e senha.
     */
    async function signIn(email, password) {
        const normalizedEmail = normalizeEmail(email);

        validateCredentials(normalizedEmail, password);

        const { data, error } =
            await client.auth.signInWithPassword({
                email: normalizedEmail,
                password
            });

        if (error) {
            throw error;
        }

        return data;
    }

    /**
     * Encerra a sessão atual.
     *
     * Isso remove somente a sessão do Supabase.
     * Não usamos localStorage.clear(), porque o aplicativo possui
     * outros dados locais que precisam ser preservados.
     */
    async function signOut() {
        const { error } = await client.auth.signOut();

        if (error) {
            throw error;
        }
    }

    /**
     * Retorna a sessão atual ou null quando não há login ativo.
     */
    async function getSession() {
        const { data, error } =
            await client.auth.getSession();

        if (error) {
            throw error;
        }

        return data.session;
    }

    /**
     * Retorna o usuário da sessão atual ou null.
     */
    async function getCurrentUser() {
        const session = await getSession();

        return session?.user ?? null;
    }

    /**
     * Permite que o app.js acompanhe login, logout e restauração
     * automática de sessão.
     *
     * Retorna a inscrição criada pelo Supabase para que ela possa
     * ser cancelada futuramente, caso necessário.
     */
    function onAuthStateChange(callback) {
        if (typeof callback !== "function") {
            throw new TypeError(
                "onAuthStateChange precisa receber uma função."
            );
        }

        const {
            data: { subscription }
        } = client.auth.onAuthStateChange(
            (event, session) => {
                callback({
                    event,
                    session,
                    user: session?.user ?? null
                });
            }
        );

        return subscription;
    }

    /**
     * Remove espaços e padroniza o e-mail.
     */
    function normalizeEmail(email) {
        return String(email ?? "")
            .trim()
            .toLowerCase();
    }

    /**
     * Faz apenas validações básicas antes de chamar o Supabase.
     * As regras definitivas de autenticação continuam sendo
     * validadas pelo próprio Supabase.
     */
    function validateCredentials(email, password) {
        if (!email) {
            throw new Error("Informe o e-mail.");
        }

        if (!email.includes("@")) {
            throw new Error("Informe um e-mail válido.");
        }

        if (typeof password !== "string" || !password) {
            throw new Error("Informe a senha.");
        }

        if (password.length < 6) {
            throw new Error(
                "A senha precisa ter pelo menos 6 caracteres."
            );
        }
    }

    window.AppSupabase.auth = {
        signUp,
        register,
        signIn,
        signOut,
        getSession,
        getCurrentUser,
        onAuthStateChange
};

    console.info("Autenticação Supabase inicializada.");
})();
