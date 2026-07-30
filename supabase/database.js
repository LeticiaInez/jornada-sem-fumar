/**
 * ============================================================
 * Minha Jornada Sem Fumar
 * Supabase Database
 * ============================================================
 *
 * Responsabilidade inicial:
 * - Buscar perfil por ID
 * - Criar perfil
 * - Atualizar perfil
 *
 * Futuramente este arquivo também cuidará de:
 * - journeys
 * - checkins
 * - smoked_days
 *
 * O app.js não deve usar client.from(...) diretamente.
 */

(function () {
  if (!window.AppSupabase?.client) {
    console.error(
      "Cliente Supabase não inicializado. Carregue client.js antes de database.js."
    );
    return;
  }

  const client = window.AppSupabase.client;

  /**
   * Busca um perfil pelo UUID do usuário autenticado.
   *
   * Retorna:
   * - objeto do perfil, quando encontrado;
   * - null, quando ainda não existe.
   */
  async function getProfile(userId) {
    validateUserId(userId);

    const { data, error } = await client
      .from("profiles")
      .select("id, name, username, created_at, updated_at")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      throw error;
    }

    return data;
  }

  /**
   * Cria um perfil.
   *
   * Normalmente o trigger do banco já cria o perfil após o cadastro.
   * Esta função serve como proteção caso o perfil não exista.
   */
  async function createProfile({ id, name, username }) {
    validateUserId(id);

    const profile = {
      id,
      name: normalizeName(name),
      username: normalizeUsername(username)
    };

    const { data, error } = await client
      .from("profiles")
      .insert(profile)
      .select("id, name, username, created_at, updated_at")
      .single();

    if (error) {
      throw error;
    }

    return data;
  }

  /**
   * Atualiza nome e/ou username do perfil.
   */
  async function updateProfile(userId, changes) {
    validateUserId(userId);

    const updateData = {};

    if (Object.prototype.hasOwnProperty.call(changes, "name")) {
      updateData.name = normalizeName(changes.name);
    }

    if (Object.prototype.hasOwnProperty.call(changes, "username")) {
      updateData.username = normalizeUsername(changes.username);
    }

    if (Object.keys(updateData).length === 0) {
      throw new Error("Informe pelo menos um campo para atualizar.");
    }

    const { data, error } = await client
      .from("profiles")
      .update(updateData)
      .eq("id", userId)
      .select("id, name, username, created_at, updated_at")
      .single();

    if (error) {
      throw error;
    }

    return data;
  }

  function validateUserId(userId) {
    if (typeof userId !== "string" || !userId.trim()) {
      throw new Error("ID do usuário inválido.");
    }
  }

  function normalizeName(name) {
    const normalized = String(name ?? "").trim();

    if (!normalized) {
      throw new Error("Informe o nome.");
    }

    return normalized;
  }

  function normalizeUsername(username) {
    const normalized = String(username ?? "")
      .trim()
      .toLowerCase();

    if (!normalized) {
      throw new Error("Informe o username.");
    }

    return normalized;
  }
  async function getJourney(userId) {
  validateUserId(userId);

  const { data, error } = await client
    .from("journeys")
    .select(`
      id,
      user_id,
      quit_date,
      weekly_spend,
      cigs_per_day,
      created_at,
      updated_at
    `)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}
  /**
 * Cria ou atualiza a jornada do usuário.
 *
 * Como user_id é único na tabela journeys, o upsert:
 * - cria a jornada quando ela ainda não existe;
 * - atualiza a jornada quando ela já existe.
 */
async function saveJourney({
  userId,
  quitDate,
  weeklySpend,
  cigsPerDay = 0
}) {
  validateUserId(userId);

  if (!quitDate) {
    throw new Error("Informe a data em que parou de fumar.");
  }

  const normalizedWeeklySpend = Number(weeklySpend);
  const normalizedCigsPerDay = Number(cigsPerDay);

  if (
    !Number.isFinite(normalizedWeeklySpend) ||
    normalizedWeeklySpend < 0
  ) {
    throw new Error("Informe um gasto semanal válido.");
  }

  if (
    !Number.isInteger(normalizedCigsPerDay) ||
    normalizedCigsPerDay < 0
  ) {
    throw new Error("Informe uma quantidade válida de cigarros por dia.");
  }

  const journey = {
    user_id: userId,
    quit_date: quitDate,
    weekly_spend: normalizedWeeklySpend,
    cigs_per_day: normalizedCigsPerDay
  };

  const { data, error } = await client
    .from("journeys")
    .upsert(journey, {
      onConflict: "user_id"
    })
    .select(`
      id,
      user_id,
      quit_date,
      weekly_spend,
      cigs_per_day,
      created_at,
      updated_at
    `)
    .single();

  if (error) {
    throw error;
  }

  return data;
}
  /**
 * Busca todos os check-ins do usuário.
 */
async function getCheckins(userId) {
  validateUserId(userId);

  const { data, error } = await client
    .from("checkins")
    .select(`
      id,
      user_id,
      date,
      time,
      mood,
      note,
      created_at,
      updated_at
    `)
    .eq("user_id", userId)
    .order("date", { ascending: true })
    .order("time", { ascending: true });

  if (error) {
    throw error;
  }

  return data || [];
}
  /**
 * Substitui todos os check-ins do usuário pela lista recebida.
 *
 * Nesta primeira versão, apagamos os registros atuais e inserimos
 * novamente o estado completo vindo do aplicativo.
 */
async function replaceCheckins(userId, checkins) {
  validateUserId(userId);

  if (!Array.isArray(checkins)) {
    throw new Error("A lista de check-ins é inválida.");
  }

  const normalizedCheckins = checkins.map((item, index) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Check-in ${index + 1} inválido.`);
    }

    const mood = String(item.mood || "").trim();

    const allowedMoods = [
      "otimo",
      "bem",
      "neutro",
      "dificil",
      "vontade"
    ];

    if (!allowedMoods.includes(mood)) {
      throw new Error(`Humor inválido no check-in ${index + 1}.`);
    }

    if (!item.date) {
      throw new Error(`Data inválida no check-in ${index + 1}.`);
    }

    return {
      user_id: userId,
      date: item.date,
      time: item.time || new Date().toISOString(),
      mood,
      note: item.note ? String(item.note).trim() : null
    };
  });

  const { error: deleteError } = await client
    .from("checkins")
    .delete()
    .eq("user_id", userId);

  if (deleteError) {
    throw deleteError;
  }

  if (normalizedCheckins.length === 0) {
    return [];
  }

  const { data, error: insertError } = await client
    .from("checkins")
    .insert(normalizedCheckins)
    .select(`
      id,
      user_id,
      date,
      time,
      mood,
      note,
      created_at,
      updated_at
    `);

  if (insertError) {
    throw insertError;
  }

  return data || [];
}
  /**
 * Busca todos os dias em que o usuário registrou que fumou.
 */
async function getSmokedDays(userId) {
  validateUserId(userId);

  const { data, error } = await client
    .from("smoked_days")
    .select(`
      id,
      user_id,
      date,
      note,
      created_at,
      updated_at
    `)
    .eq("user_id", userId)
    .order("date", { ascending: true });

  if (error) {
    throw error;
  }

  return data || [];
}
  /**
 * Substitui todos os registros de dias fumados do usuário
 * pela lista recebida.
 */
async function replaceSmokedDays(userId, smokedDays) {
  validateUserId(userId);

  if (!Array.isArray(smokedDays)) {
    throw new Error("A lista de dias fumados é inválida.");
  }

  const normalizedSmokedDays = smokedDays.map((item, index) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Registro ${index + 1} inválido.`);
    }

    if (!item.date) {
      throw new Error(`Data inválida no registro ${index + 1}.`);
    }

    return {
      user_id: userId,
      date: item.date,
      note: item.note ? String(item.note).trim() : null
    };
  });

  const { error: deleteError } = await client
    .from("smoked_days")
    .delete()
    .eq("user_id", userId);

  if (deleteError) {
    throw deleteError;
  }

  if (normalizedSmokedDays.length === 0) {
    return [];
  }

  const { data, error: insertError } = await client
    .from("smoked_days")
    .insert(normalizedSmokedDays)
    .select(`
      id,
      user_id,
      date,
      note,
      created_at,
      updated_at
    `);

  if (insertError) {
    throw insertError;
  }

  return data || [];
}
  window.AppSupabase.database = {
    getProfile,
    createProfile,
    updateProfile,
    getJourney,
    saveJourney,
    getCheckins,
    replaceCheckins,
    getSmokedDays,
    replaceSmokedDays
  };

  console.info("Banco de dados Supabase inicializado.");
})();
