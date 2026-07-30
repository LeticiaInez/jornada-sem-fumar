const MILESTONE_DEFS = [
  { days: 1, label: '1 dia', msg: 'Primeiro dia! O corpo já começa a se recuperar.' },
  { days: 7, label: '1 semana', msg: 'Uma semana inteira! Isso é força de verdade.' },
  { days: 30, label: '1 mês', msg: 'Um mês sem cigarro. Seus pulmões agradecem.' },
  { days: 90, label: '3 meses', msg: 'Três meses! A circulação já está bem melhor.' },
  { days: 180, label: '6 meses', msg: 'Meio ano de conquista. Continue assim!' },
  { days: 365, label: '1 ano', msg: 'Um ano inteiro! O risco de doença cardíaca já caiu pela metade.' },
  { days: 1825, label: '5 anos', msg: 'Cinco anos! Marco enorme para a sua saúde.' },
];

const BENEFIT_DEFS = [
  { minDays: 0, hours: '20 min', label: 'Frequência cardíaca e pressão arterial começam a normalizar.' },
  { minDays: 0.5, hours: '12 horas', label: 'Nível de monóxido de carbono no sangue volta ao normal.' },
  { minDays: 14, hours: '2 semanas', label: 'Circulação melhora e a função pulmonar começa a aumentar.' },
  { minDays: 30, hours: '1 a 9 meses', label: 'Tosse e falta de ar diminuem, os cílios pulmonares se regeneram.' },
  { minDays: 365, hours: '1 ano', label: 'Risco de doença cardíaca cai para metade do que era.' },
  { minDays: 1825, hours: '5 anos', label: 'Risco de AVC se aproxima do de quem nunca fumou.' },
  { minDays: 3650, hours: '10 anos', label: 'Risco de câncer de pulmão cai pela metade.' },
];

const MOOD_DEFS = [
  { id: 'otimo', label: '😄 Ótimo(a)' },
  { id: 'bem', label: '🙂 Bem' },
  { id: 'neutro', label: '😐 Neutro(a)' },
  { id: 'dificil', label: '😣 Difícil' },
  { id: 'vontade', label: '🚬 Com vontade de fumar' },
];

let state = null;
let currentProfile = null;
let authMode = 'entrar';
let pendingRelapseImpact = null;
let pendingCheckinFeedback = null;
let selectedMood = null;
// Mensagem de erro de persistência (localStorage indisponível ou falhou ao salvar).
// null = tudo certo. Quando preenchida, um banner de aviso é exibido em toda tela do app.
let storageError = null;

function slugify(s) {
  return s.toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function moodLabel(id) {
  return (MOOD_DEFS.find(m => m.id === id) || {}).label || id;
}

function generateFeedback(mood, streak) {
  const streakTxt = streak === 1 ? '1 dia' : `${streak} dias`;
  const encouragements = {
    otimo: [
      `Que ótimo ouvir isso! Você já está há ${streakTxt} sem fumar — esse ânimo é combustível para continuar.`,
      `Maravilha! Esse bem-estar é um dos benefícios reais de estar há ${streakTxt} longe do cigarro.`
    ],
    bem: [
      `Bom saber! Firme e forte, ${streakTxt} sem fumar — siga nesse ritmo.`,
      `Isso é ótimo. Cada dia bem assim reforça a sua nova rotina, já são ${streakTxt}.`
    ],
    neutro: [
      `Dias neutros também contam como vitória — você segue há ${streakTxt} sem fumar, e isso é o que importa.`,
      `Tudo bem ter um dia mais morno. O importante é que a sequência de ${streakTxt} continua de pé.`
    ],
    dificil: [
      `Dias difíceis acontecem, e reconhecer isso já é um passo importante. Você está há ${streakTxt} sem fumar — não jogue isso fora por causa de um dia ruim.`,
      `Sinto muito que hoje esteja pesado. Respire, beba água, e lembre-se: ${streakTxt} de esforço já estão guardados, ninguém tira isso de você.`
    ],
    vontade: [
      `A vontade costuma passar em poucos minutos — tente se distrair, beber água ou respirar fundo. Você já resistiu por ${streakTxt}, essa vontade também vai passar.`,
      `Sentir vontade não significa fraqueza, é parte do processo. Aguente essa onda: seus ${streakTxt} sem fumar mostram que você consegue.`
    ],
  };
  const options = encouragements[mood] || [`Registro salvo. Você segue há ${streakTxt} sem fumar — continue assim!`];
  return options[Math.floor(Math.random() * options.length)];
}

function fmtDate(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString('pt-BR');
}

// ===================================================================
// CORREÇÃO DE TIMEZONE
// ---------------------------------------------------------------
// Antes, todayStr() usava `new Date().toISOString().slice(0,10)`.
// toISOString() SEMPRE converte o horário para UTC antes de formatar,
// então em qualquer fuso diferente de UTC isso pode retornar a data
// errada:
//  - Fusos "atrás" de UTC (ex: Brasil, UTC-3): perto da meia-noite
//    local (~21h–23h59), o horário já virou o dia seguinte em UTC,
//    então "hoje" era calculado como amanhã.
//  - Fusos "à frente" de UTC (ex: Tóquio, UTC+9): logo após a meia-
//    noite local, o horário em UTC ainda é o dia anterior, então
//    "hoje" era calculado como ontem.
// A correção usa getFullYear()/getMonth()/getDate(), que sempre
// refletem o horário LOCAL do dispositivo (não UTC), eliminando o
// problema em qualquer fuso horário.
// ===================================================================
function toLocalDateStr(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayStr() {
  // Alteração: new Date().toISOString().slice(0,10) -> toLocalDateStr(new Date())
  // Agora "hoje" é sempre o dia local do dispositivo, nunca o dia em UTC.
  return toLocalDateStr(new Date());
}

function daysBetween(a, b) {
  const ms = new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00');
  return Math.floor(ms / 86400000);
}
function fmtMoney(v) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// ===================================================================
// CAMADA DE ARMAZENAMENTO LOCAL (localStorage)
// ---------------------------------------------------------------
// Alteração: toda a persistência de dados do app deixou de usar a API
// "window.storage" (get/set/delete) e passou a usar "localStorage",
// nativo do navegador. localStorage é síncrono e suportado de forma
// estável em Chrome, Safari, Android (Chrome/WebView) e iPhone (Safari
// iOS). As funções abaixo continuam declaradas como funções auxiliares
// simples (não-assíncronas de verdade), mas os pontos do código que as
// chamam continuam usando "await" — isso não causa problema, pois
// "await" em um valor que não é uma Promise apenas o retorna
// imediatamente. Assim, mantivemos a mesma estrutura do código em
// todos os lugares que já usavam "await window.storage...".
// ===================================================================

function storageGet(key) {
  // Alteração: window.storage.get(key, false) -> localStorage.getItem(key)
  // localStorage.getItem retorna diretamente a string salva (ou null),
  // então não precisamos mais acessar ".value" como na API antiga.
  try {
    const value = localStorage.getItem(key);
    return value;
  } catch (e) {
    // Em alguns cenários (ex: modo privado do Safari com cota zerada,
    // ou armazenamento bloqueado por política do navegador) o acesso
    // pode falhar. Tratamos como "sem dado salvo" para não quebrar o app,
    // mas agora também avisamos visualmente a pessoa (ver storageError).
    console.error('Erro ao ler localStorage:', e);
    setStorageError('Não foi possível acessar os dados salvos neste navegador. Algumas informações podem não aparecer corretamente.');
    return null;
  }
}

function storageSet(key, value) {
  // Alteração: window.storage.set(key, value, false) -> localStorage.setItem(key, value)
  try {
    localStorage.setItem(key, value);
    // Um salvamento bem-sucedido confirma que o armazenamento voltou a
    // funcionar (ex: usuário liberou espaço), então limpamos qualquer
    // aviso de erro que estivesse sendo exibido.
    clearStorageError();
    return true;
  } catch (e) {
    // Pode falhar se o armazenamento estiver cheio ou bloqueado
    // (ex: modo privado em alguns navegadores). Isso é crítico: a tela
    // continua parecendo normal (o estado em memória foi atualizado),
    // mas o dado NÃO foi persistido. Por isso disparamos o banner de
    // aviso — sem ele, a pessoa teria a falsa impressão de que salvou.
    console.error('Erro ao salvar no localStorage:', e);
    setStorageError('Não foi possível salvar suas informações neste dispositivo. O que você acabou de fazer pode ser perdido ao fechar ou atualizar a página. Tente liberar espaço de armazenamento ou sair da navegação privada.');
    return false;
  }
}

function storageRemove(key) {
  // Alteração: window.storage.delete(key, false) -> localStorage.removeItem(key)
  try {
    localStorage.removeItem(key);
    clearStorageError();
    return true;
  } catch (e) {
    console.error('Erro ao remover do localStorage:', e);
    setStorageError('Não foi possível atualizar o armazenamento deste navegador.');
    return false;
  }
}

function setStorageError(message) {
  storageError = message;
}

function clearStorageError() {
  storageError = null;
}

function checkStorageAvailability() {
  // Testa o armazenamento antes de qualquer ação do usuário, para avisar
  // logo de cara se o navegador não vai conseguir salvar nada (ex: Safari
  // em modo privado com cota zerada, ou localStorage desativado por
  // política do dispositivo/navegador).
  try {
    const testKey = '__storage_test__';
    localStorage.setItem(testKey, '1');
    localStorage.removeItem(testKey);
    clearStorageError();
    return true;
  } catch (e) {
    console.error('localStorage indisponível:', e);
    setStorageError('O armazenamento local deste navegador está indisponível (comum em modo de navegação privada). Suas informações não poderão ser salvas nesta sessão.');
    return false;
  }
}

function dismissStorageError() {
  storageError = null;
  render();
}

function renderStorageBanner() {
  if (!storageError) return '';
  return `
    <div class="storage-banner" role="alert" aria-live="assertive">
      <div class="storage-banner-icon">⚠️</div>
      <div class="storage-banner-text">
        <strong>Atenção: seus dados podem não estar sendo salvos</strong>
        ${escapeHtml(storageError)}
      </div>
      <button class="storage-banner-close" onclick="dismissStorageError()" aria-label="Fechar aviso">✕</button>
    </div>
  `;
}

// ===================================================================
// VERIFICAÇÃO DE crypto.subtle (necessário para criar conta e entrar)
// ---------------------------------------------------------------
// A API Web Crypto (crypto.subtle), usada para gerar o hash da senha,
// só fica disponível em "contextos seguros": HTTPS ou localhost. Se o
// arquivo for aberto direto do disco (file://) ou servido por HTTP
// simples, crypto.subtle é undefined e criar conta/entrar quebrariam
// com um erro técnico. Em vez disso, detectamos isso e mostramos uma
// mensagem clara explicando o motivo.
// ===================================================================
function isCryptoAvailable() {
  return !!(window.crypto && window.crypto.subtle && typeof window.crypto.subtle.digest === 'function');
}

let cryptoAvailable = true;

function checkCryptoAvailability() {
  cryptoAvailable = isCryptoAvailable();
  return cryptoAvailable;
}

function renderHttpsBanner() {
  if (cryptoAvailable) return '';
  return `
    <div class="https-banner" role="alert">
      <div class="https-banner-icon">🔒</div>
      <div class="https-banner-text">
        <strong>Este aplicativo precisa ser acessado por HTTPS</strong>
        Não foi possível ativar o login com senha porque o navegador só permite esse recurso em conexões seguras (HTTPS) ou em "localhost". Se você abriu este arquivo direto do computador/celular (ex: duplo clique no arquivo .html), hospede-o em um servidor com HTTPS para poder criar conta e entrar.
      </div>
    </div>
  `;
}

async function init() {
  // Verifica a disponibilidade do armazenamento assim que o app carrega,
  // antes mesmo de tentar ler qualquer dado — assim o aviso aparece
  // imediatamente se o navegador não vai conseguir persistir nada.
  checkStorageAvailability();
  // Verifica se crypto.subtle está disponível (exige HTTPS/localhost),
  // já que o login com senha depende dele.
  checkCryptoAvailability();
  try {
    // Alteração: window.storage.get('current-profile', false) -> storageGet('current-profile')
    const raw = storageGet('current-profile');
    currentProfile = raw ? JSON.parse(raw) : null;
  } catch (e) {
    currentProfile = null;
  }
  if (currentProfile) {
    await loadState();
  } else {
    render();
  }
}

/**
 * Carrega do Supabase todos os dados da jornada do usuário atual.
 */
async function loadState() {
  if (!currentProfile || !currentProfile.id) {
    state = null;
    render();
    return;
  }

  try {
    const userId = currentProfile.id;

    const [journey, checkins, smokedDays] = await Promise.all([
      AppSupabase.database.getJourney(userId),
      AppSupabase.database.getCheckins(userId),
      AppSupabase.database.getSmokedDays(userId)
    ]);

    if (!journey) {
      state = null;
    } else {
      state = {
        quitDate: journey.quit_date,
        weeklySpend: Number(journey.weekly_spend) || 0,
        cigsPerDay: Number(journey.cigs_per_day) || 0,

        checkins: (checkins || []).map(item => ({
          date: item.date,
          time: item.time,
          mood: item.mood,
          note: item.note || ""
        })),

        smokedDays: (smokedDays || []).map(item => ({
          date: item.date,
          note: item.note || ""
        }))
      };
    }
  } catch (error) {
    console.error("Erro ao carregar dados do Supabase:", error);
    state = null;
  }

  render();
}

/**
 * Salva no Supabase todos os dados da jornada do usuário atual.
 */
async function saveState() {
  if (!currentProfile || !currentProfile.id || !state) {
    return;
  }

  try {
    const userId = currentProfile.id;

    await AppSupabase.database.saveJourney({
      userId,
      quitDate: state.quitDate,
      weeklySpend: state.weeklySpend,
      cigsPerDay: state.cigsPerDay
    });

    await AppSupabase.database.replaceCheckins(
      userId,
      state.checkins || []
    );

    await AppSupabase.database.replaceSmokedDays(
      userId,
      state.smokedDays || []
    );
  } catch (error) {
    console.error("Erro ao salvar dados no Supabase:", error);
  }
}

async function hashPassword(pw) {
  const enc = new TextEncoder().encode(pw);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function getAccounts() {
  try {
    // Alteração: window.storage.get('accounts-directory', false) -> storageGet('accounts-directory')
    const raw = storageGet('accounts-directory');
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}

async function saveAccounts(list) {
  // Alteração: window.storage.set('accounts-directory', ..., false) -> storageSet('accounts-directory', ...)
  try { storageSet('accounts-directory', JSON.stringify(list)); } catch (e) {}
}

function switchAuthMode(mode) {
  authMode = mode;
  render();
}

async function handleCreateAccount() {
  const name = document
    .getElementById('create-name')
    .value
    .trim();

  const usernameRaw = document
    .getElementById('create-username')
    .value
    .trim();

  const email = document
    .getElementById('create-email')
    .value
    .trim();

  const password = document
    .getElementById('create-password')
    .value;

  const passwordConfirmation = document
    .getElementById('create-password2')
    .value;

  if (!name) {
    alert('Digite seu nome.');
    return;
  }

  if (!usernameRaw) {
    alert('Escolha um nome de usuário.');
    return;
  }

  if (!email) {
    alert('Digite seu e-mail.');
    return;
  }

  if (password.length < 6) {
    alert('A senha deve ter pelo menos 6 caracteres.');
    return;
  }

  if (password !== passwordConfirmation) {
    alert('As senhas não coincidem.');
    return;
  }

  const username = slugify(usernameRaw);

  try {
    const result = await AppSupabase.auth.register({
      name,
      username,
      email,
      password
    });

    const user = result?.user;
    const session = result?.session;

    if (!user) {
      throw new Error('O Supabase não retornou o usuário criado.');
    }

    // Quando a confirmação de e-mail está ativada,
    // o usuário é criado, mas ainda não recebe uma sessão.
    if (!session) {
      alert(
        'Conta criada com sucesso! Verifique seu e-mail para confirmar o cadastro e depois faça login.'
      );

      authMode = 'entrar';
      render();
      return;
    }

    // Caso a confirmação de e-mail esteja desativada,
    // o usuário já entra automaticamente.
    currentProfile = {
      id: user.id,
      name,
      username,
      email
    };

    storageSet(
      'current-profile',
      JSON.stringify(currentProfile)
    );

    await loadState();
  } catch (error) {
    console.error('Erro ao criar conta no Supabase:', error);

    let message =
      error?.message ||
      'Não foi possível criar sua conta. Tente novamente.';

    if (
      message.toLowerCase().includes('already registered') ||
      message.toLowerCase().includes('already been registered')
    ) {
      message = 'Este e-mail já está cadastrado.';
    }

    alert(message);
  }
}

async function handleLoginSubmit() {
  const email = document
    .getElementById('login-email')
    .value
    .trim();

  const password = document
    .getElementById('login-password')
    .value;

  if (!email || !password) {
    alert('Preencha o e-mail e a senha.');
    return;
  }

  try {
    const result = await AppSupabase.auth.signIn(
      email,
      password
    );

    const user = result?.user;
    const session = result?.session;

    if (!user || !session) {
      throw new Error(
        'Não foi possível iniciar a sessão.'
      );
    }

    const metadata = user.user_metadata || {};

    currentProfile = {
      id: user.id,
      name: metadata.name || email.split('@')[0],
      username: metadata.username || email.split('@')[0],
      email: user.email
    };

    storageSet(
      'current-profile',
      JSON.stringify(currentProfile)
    );

    await loadState();
  } catch (error) {
    console.error(
      'Erro ao entrar com Supabase:',
      error
    );

    let message =
      error?.message ||
      'Não foi possível entrar. Confira seus dados.';

    const normalizedMessage = message.toLowerCase();

    if (
      normalizedMessage.includes('invalid login credentials')
    ) {
      message = 'E-mail ou senha incorretos.';
    }

    if (
      normalizedMessage.includes('email not confirmed')
    ) {
      message =
        'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada e a pasta de spam.';
    }

    alert(message);
  }
}

async function handleLogout() {
  currentProfile = null;
  state = null;
  authMode = 'entrar';
  // Alteração: window.storage.delete('current-profile', false) -> storageRemove('current-profile')
  try { storageRemove('current-profile'); } catch (e) {}
  render();
}

function currentStreakStart() {
  // streak starts either at quitDate, or the day after the most recent relapse
  if (!state.smokedDays.length) return state.quitDate;
  const sorted = [...state.smokedDays].sort((a,b)=> a.date < b.date ? 1 : -1);
  const lastRelapse = sorted[0].date;
  const next = new Date(lastRelapse + 'T00:00:00');
  next.setDate(next.getDate() + 1);
  // Alteração: next.toISOString().slice(0,10) -> toLocalDateStr(next)
  // O motivo é o mesmo do todayStr(): toISOString() converte para UTC antes
  // de formatar, o que podia devolver o dia errado dependendo do fuso
  // horário do dispositivo. setDate()/getDate() já operam em horário local,
  // então formatamos o resultado também em horário local para manter a
  // data correta em qualquer fuso.
  const nextStr = toLocalDateStr(next);
  return nextStr > todayStr() ? todayStr() : nextStr;
}

function getStreakDays() {
  const start = currentStreakStart();
  const d = daysBetween(start, todayStr());
  return Math.max(d, 0) + (start <= todayStr() ? (start === todayStr() ? 0 : 0) : 0) + (start <= todayStr() ? 1 : 0) - 1 >= 0 ? d : 0;
}

// simpler streak calc: days since streak start (inclusive of today counts as day 0 progressing)
function streakDaysCount() {
  const start = currentStreakStart();
  return Math.max(daysBetween(start, todayStr()), 0);
}

function totalJourneyDays() {
  return Math.max(daysBetween(state.quitDate, todayStr()), 0);
}

function moneySaved() {
  const dailyRate = state.weeklySpend / 7;
  const smokedCount = state.smokedDays.length;
  const totalDays = totalJourneyDays();
  const daysNotSmoked = Math.max(totalDays - smokedCount, 0);
  return dailyRate * daysNotSmoked;
}

function cigsAvoided() {
  if (!state.cigsPerDay) return 0;
  const smokedCount = state.smokedDays.length;
  const totalDays = totalJourneyDays();
  const daysNotSmoked = Math.max(totalDays - smokedCount, 0);
  return Math.round(state.cigsPerDay * daysNotSmoked);
}

function nextMilestone(streak) {
  return MILESTONE_DEFS.find(m => m.days > streak) || null;
}

function renderLogin() {
  return authMode === 'criar' ? renderCreateAccountForm() : renderEntrarForm();
}

function renderEntrarForm() {
  const blocked = !cryptoAvailable;

  return `
    <div class="header">
      <h1>🌱 Minha Jornada Sem Fumar</h1>
      <p>Entre na sua conta para acessar sua jornada</p>
    </div>

    ${renderHttpsBanner()}

    <div class="card setup-card">
      <div class="row-actions" style="margin-bottom:18px;">
        <button
          class="btn-primary"
          style="flex:1"
          onclick="switchAuthMode('entrar')"
        >
          Entrar
        </button>

        <button
          class="btn-secondary"
          style="flex:1"
          onclick="switchAuthMode('criar')"
        >
          Criar conta
        </button>
      </div>

      <label>E-mail</label>
        <input
          type="email"
          id="login-email"
          placeholder="Ex: leticia@email.com"
          autocomplete="email"
        ${blocked ? 'disabled' : ''}
      >

      <label>Senha</label>
      <input
        type="password"
        id="login-password"
        placeholder="Sua senha"
        autocomplete="current-password"
        ${blocked ? 'disabled' : ''}
      >

      <button
        class="btn-primary"
        onclick="handleLoginSubmit()"
        ${blocked ? 'disabled' : ''}
      >
        Entrar
      </button>
    </div>
  `;
}

function renderCreateAccountForm() {
  const blocked = !cryptoAvailable;

  return `
    <div class="header">
      <h1>🌱 Minha Jornada Sem Fumar</h1>
      <p>Crie sua conta para começar sua jornada</p>
    </div>

    ${renderHttpsBanner()}

    <div class="card setup-card">
      <div class="row-actions" style="margin-bottom:18px;">
        <button
          class="btn-secondary"
          style="flex:1"
          onclick="switchAuthMode('entrar')"
        >
          Entrar
        </button>

        <button
          class="btn-primary"
          style="flex:1"
          onclick="switchAuthMode('criar')"
        >
          Criar conta
        </button>
      </div>

      <label>Seu nome</label>
      <input
        type="text"
        id="create-name"
        placeholder="Ex: Letícia"
        autocomplete="name"
        ${blocked ? 'disabled' : ''}
      >

      <label>Nome de usuário</label>
      <input
        type="text"
        id="create-username"
        placeholder="Ex: leticia123"
        autocomplete="username"
        ${blocked ? 'disabled' : ''}
      >

      <label>E-mail</label>
      <input
        type="email"
        id="create-email"
        placeholder="Ex: leticia@email.com"
        autocomplete="email"
        ${blocked ? 'disabled' : ''}
      >

      <label>Criar uma senha</label>
      <input
        type="password"
        id="create-password"
        placeholder="Mínimo 6 caracteres"
        autocomplete="new-password"
        ${blocked ? 'disabled' : ''}
      >

      <label>Confirmar senha</label>
      <input
        type="password"
        id="create-password2"
        placeholder="Repita a senha"
        autocomplete="new-password"
        ${blocked ? 'disabled' : ''}
      >

      <button
        class="btn-primary"
        onclick="handleCreateAccount()"
        ${blocked ? 'disabled' : ''}
      >
        Criar conta
      </button>
    </div>
  `;
}
function renderSetup() {
  return `
    <div class="header">
      <h1>🌱 Minha Jornada Sem Fumar</h1>
      <p>Vamos começar registrando algumas informações</p>
    </div>
    <div class="card setup-card">
      <label>Data em que parei de fumar</label>
      <input type="date" id="in-quitdate" max="${todayStr()}" value="${todayStr()}">
      <label>Quanto eu gastava por semana com cigarro (R$)</label>
      <input type="number" id="in-spend" min="0" step="0.01" placeholder="Ex: 70.00">
      <label>Quantos cigarros eu fumava por dia</label>
      <input type="number" id="in-cigs" min="0" step="1" placeholder="Ex: 15">
      <button class="btn-primary" onclick="handleSetup()">Começar minha jornada</button>
    </div>
  `;
}

function renderBenefits(streak) {
  const items = BENEFIT_DEFS.map(b => {
    const unlocked = streak >= b.minDays;
    return `
      <div class="benefit ${unlocked ? '' : 'locked'}">
        <div class="b-time">${b.hours}</div>
        <div class="b-text">${b.label}${unlocked ? ' ✅' : ''}</div>
      </div>
    `;
  }).join('');
  return `
    <div class="card">
      <div class="section-title">💚 Benefícios de saúde por fase</div>
      <div class="benefits">${items}</div>
    </div>
  `;
}

function renderMilestones(streak) {
  const items = MILESTONE_DEFS.map(m => {
    const done = streak >= m.days;
    return `
      <div class="milestone ${done ? 'done' : 'pending'}">
        <div class="badge">${done ? '🏆' : '🔒'}</div>
        <div>
          <div class="m-title">${m.label}</div>
          <div class="m-sub">${done ? m.msg : `Faltam ${m.days - streak} dia(s)`}</div>
        </div>
      </div>
    `;
  }).join('');
  return `
    <div class="card">
      <div class="section-title">🏁 Marcos da jornada</div>
      <div class="milestones">${items}</div>
    </div>
  `;
}

function renderRelapses() {
  const list = [...state.smokedDays].sort((a,b) => a.date < b.date ? 1 : -1);
  const rows = list.length ? list.map(r => `
    <div class="relapse-row">
      <div>
        <div class="relapse-date">${fmtDate(r.date)}</div>
        ${r.note ? `<div class="relapse-note">${escapeHtml(r.note)}</div>` : ''}
      </div>
      <button class="btn-link" onclick="removeRelapse('${r.date}')">remover</button>
    </div>
  `).join('') : `<div class="empty-msg">Nenhum dia de recaída registrado. Continue assim! 💪</div>`;

  return `
    <div class="card">
      <div class="section-title">📅 Dias que fumei</div>
      ${rows}
      <div class="row-actions">
        <button class="btn-secondary" onclick="openRelapseModal()">+ Registrar dia que fumei</button>
      </div>
      ${pendingRelapseImpact ? `<div class="impact-box">${pendingRelapseImpact}</div>` : ''}
    </div>
  `;
}

function renderCheckins() {
  const list = [...(state.checkins || [])].sort((a,b) => (a.date + a.time) < (b.date + b.time) ? 1 : -1);
  const rows = list.length ? list.slice(0, 30).map(c => `
    <div class="checkin-row">
      <div>
        <div class="checkin-date">${fmtDate(c.date)}</div>
        <div class="checkin-mood">${moodLabel(c.mood)}</div>
        ${c.note ? `<div class="checkin-note">${escapeHtml(c.note)}</div>` : ''}
      </div>
      <button class="btn-link" onclick="removeCheckin('${c.id}')">remover</button>
    </div>
  `).join('') : `<div class="empty-msg">Nenhum registro ainda. Que tal contar como está se sentindo hoje?</div>`;

  return `
    <div class="card">
      <div class="section-title">📝 Como estou me sentindo</div>
      ${rows}
      <div class="row-actions">
        <button class="btn-secondary" onclick="openCheckinModal()">+ Registrar dia de hoje</button>
      </div>
      ${pendingCheckinFeedback ? `<div class="feedback-box">${pendingCheckinFeedback}</div>` : ''}
    </div>
  `;
}

function escapeHtml(s) {
  const d = document.createElement('div');
  d.innerText = s;
  return d.innerHTML;
}

function render() {
  const app = document.getElementById('app');
  if (!currentProfile) {
    // Alteração: banner de erro de persistência agora é exibido em qualquer
    // tela do app, inclusive antes do login — o problema pode existir
    // mesmo antes da pessoa ter uma conta criada.
    app.innerHTML = renderStorageBanner() + renderLogin();
    return;
  }
  if (!state) {
    app.innerHTML = renderStorageBanner() + renderSetup();
    return;
  }

  const streak = streakDaysCount();
  const saved = moneySaved();
  const next = nextMilestone(streak);
  const prevMilestoneDays = [...MILESTONE_DEFS].reverse().find(m => m.days <= streak)?.days ?? 0;
  const progressPct = next ? Math.min(100, Math.round(((streak - prevMilestoneDays) / (next.days - prevMilestoneDays)) * 100)) : 100;

  app.innerHTML = `
    ${renderStorageBanner()}
    <div class="header">
      <h1>🌱 Minha Jornada Sem Fumar</h1>
      <p>Olá, ${escapeHtml(currentProfile.name)} · Parei em ${fmtDate(state.quitDate)}</p>
    </div>

    <div class="hero">
      <div class="streak-number">${streak}</div>
      <div class="streak-label">dia(s) na sequência atual sem fumar</div>
      <div class="sub-stats">
        <div class="sub-stat">
          <div class="val">${fmtMoney(saved)}</div>
          <div class="lbl">economizado</div>
        </div>
        <div class="sub-stat">
          <div class="val">${totalJourneyDays()}</div>
          <div class="lbl">dias de jornada total</div>
        </div>
        <div class="sub-stat">
          <div class="val">${state.smokedDays.length}</div>
          <div class="lbl">dias com recaída</div>
        </div>
        ${state.cigsPerDay ? `
        <div class="sub-stat">
          <div class="val">${cigsAvoided()}</div>
          <div class="lbl">cigarros evitados</div>
        </div>` : ''}
      </div>
    </div>

    <div class="card">
      <div class="section-title">🎯 Próximo marco</div>
      ${next ? `
        <div class="progress-wrap">
          <div class="progress-track"><div class="progress-fill" style="width:${progressPct}%"></div></div>
          <div class="progress-caption">Faltam ${next.days - streak} dia(s) para "${next.label}"</div>
        </div>
      ` : `<div class="progress-caption">Você conquistou todos os marcos cadastrados! 🎉</div>`}
    </div>

    ${renderMilestones(streak)}
    ${renderBenefits(streak)}
    ${renderCheckins()}
    ${renderRelapses()}

    <div class="card">
      <div class="section-title">⚙️ Configurações</div>
      <div class="profile-tag" style="margin-bottom:12px;">
        Perfil: <strong>${escapeHtml(currentProfile.name)}</strong> · login: <strong>${escapeHtml(currentProfile.username || currentProfile.id)}</strong>
      </div>
      <div class="row-actions">
        <button class="btn-secondary" onclick="openEditModal()">Editar data/valor gasto</button>
        <button class="btn-danger" onclick="openResetModal()">Reiniciar jornada</button>
        <button class="btn-secondary" onclick="handleLogout()">Sair</button>
      </div>
      <div class="backup-section">
        <div class="backup-title">Backup dos dados</div>
        <p class="backup-desc">Exporte um arquivo .json com sua conta, configurações, recaídas e check-ins — útil para guardar uma cópia ou restaurar em outro navegador/dispositivo.</p>
        <div class="row-actions">
          <button class="btn-secondary" onclick="exportData()">⬇️ Exportar dados (.json)</button>
          <button class="btn-secondary" onclick="triggerImportFile()">⬆️ Importar dados (.json)</button>
        </div>
        <input type="file" id="import-file-input" accept=".json,application/json" style="display:none" onchange="handleImportFileSelected(event)">
      </div>
    </div>
    <div class="footer-note">Seus dados ficam salvos automaticamente por conta.</div>

    <div id="modal-root"></div>
  `;
}

// ---- Actions ----

async function handleSetup() {
  const quitDate = document.getElementById('in-quitdate').value;
  const spend = parseFloat(document.getElementById('in-spend').value);
  const cigsRaw = document.getElementById('in-cigs').value;
  const cigsPerDay = cigsRaw === '' ? 0 : parseInt(cigsRaw, 10);
  if (!quitDate || isNaN(spend) || spend < 0) {
    alert('Por favor, preencha a data e um valor válido de gasto semanal.');
    return;
  }
  state = { quitDate, weeklySpend: spend, cigsPerDay: isNaN(cigsPerDay) ? 0 : cigsPerDay, smokedDays: [], checkins: [] };
  await saveState();
  render();
}

function openCheckinModal() {
  selectedMood = null;
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-overlay" onclick="closeModalIfOverlay(event)">
      <div class="modal">
        <h3 style="color:var(--green-dark)">Como você está se sentindo hoje?</h3>
        <div class="mood-grid" id="mood-grid">
          ${MOOD_DEFS.map(m => `<div class="mood-chip" data-mood="${m.id}" onclick="selectMood('${m.id}')">${m.label}</div>`).join('')}
        </div>
        <label style="display:block;font-weight:600;margin-bottom:6px;font-size:0.9rem;">Observação (opcional)</label>
        <input type="text" id="checkin-note" placeholder="Ex: dia corrido no trabalho" style="width:100%;padding:10px;border-radius:8px;border:1.5px solid #cfe6d7;margin-bottom:16px;">
        <div class="row-actions">
          <button class="btn-primary" style="flex:1" onclick="confirmCheckin()">Salvar</button>
          <button class="btn-secondary" style="flex:1" onclick="closeModal()">Cancelar</button>
        </div>
      </div>
    </div>
  `;
}

function selectMood(id) {
  selectedMood = id;
  document.querySelectorAll('#mood-grid .mood-chip').forEach(el => {
    el.classList.toggle('selected', el.getAttribute('data-mood') === id);
  });
}

async function confirmCheckin() {
  if (!selectedMood) { alert('Escolha como você está se sentindo.'); return; }
  const note = document.getElementById('checkin-note').value.trim();
  const date = todayStr();
  const entry = { id: Date.now().toString(), date, time: new Date().toISOString(), mood: selectedMood, note };
  if (!state.checkins) state.checkins = [];
  state.checkins.push(entry);
  await saveState();

  pendingCheckinFeedback = generateFeedback(selectedMood, streakDaysCount());
  pendingRelapseImpact = null;
  closeModal();
  render();
}

async function removeCheckin(id) {
  state.checkins = (state.checkins || []).filter(c => c.id !== id);
  pendingCheckinFeedback = null;
  await saveState();
  render();
}

function openRelapseModal() {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-overlay" onclick="closeModalIfOverlay(event)">
      <div class="modal">
        <h3>Registrar dia que fumei</h3>
        <label style="display:block;font-weight:600;margin-bottom:6px;font-size:0.9rem;">Data</label>
        <input type="date" id="relapse-date" max="${todayStr()}" value="${todayStr()}" style="width:100%;padding:10px;border-radius:8px;border:1.5px solid #cfe6d7;margin-bottom:14px;">
        <label style="display:block;font-weight:600;margin-bottom:6px;font-size:0.9rem;">Observação (opcional)</label>
        <input type="text" id="relapse-note" placeholder="Ex: situação de estresse no trabalho" style="width:100%;padding:10px;border-radius:8px;border:1.5px solid #cfe6d7;margin-bottom:16px;">
        <div class="row-actions">
          <button class="btn-primary" style="flex:1" onclick="confirmRelapse()">Salvar</button>
          <button class="btn-secondary" style="flex:1" onclick="closeModal()">Cancelar</button>
        </div>
      </div>
    </div>
  `;
}

async function confirmRelapse() {
  const date = document.getElementById('relapse-date').value;
  const note = document.getElementById('relapse-note').value.trim();
  if (!date) { alert('Selecione uma data.'); return; }
  if (date < state.quitDate) { alert('A data não pode ser anterior ao início da jornada.'); return; }
  if (state.smokedDays.some(r => r.date === date)) { alert('Essa data já está registrada.'); return; }

  const prevStreak = streakDaysCount();
  state.smokedDays.push({ date, note });
  await saveState();
  const newStreak = streakDaysCount();

  pendingRelapseImpact = `📉 Registro salvo. Sua sequência atual foi reiniciada (você tinha ${prevStreak} dia(s) acumulado(s)). A jornada total e o valor economizado continuam contando — cada recaída é só um passo, não o fim do caminho.`;
  pendingCheckinFeedback = null;
  closeModal();
  render();
}

async function removeRelapse(date) {
  state.smokedDays = state.smokedDays.filter(r => r.date !== date);
  pendingRelapseImpact = null;
  await saveState();
  render();
}

function openEditModal() {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-overlay" onclick="closeModalIfOverlay(event)">
      <div class="modal">
        <h3 style="color:var(--green-dark)">Editar informações</h3>
        <label style="display:block;font-weight:600;margin-bottom:6px;font-size:0.9rem;">Data em que parei de fumar</label>
        <input type="date" id="edit-quitdate" max="${todayStr()}" value="${state.quitDate}" style="width:100%;padding:10px;border-radius:8px;border:1.5px solid #cfe6d7;margin-bottom:14px;">
        <label style="display:block;font-weight:600;margin-bottom:6px;font-size:0.9rem;">Gasto semanal com cigarro (R$)</label>
        <input type="number" id="edit-spend" min="0" step="0.01" value="${state.weeklySpend}" style="width:100%;padding:10px;border-radius:8px;border:1.5px solid #cfe6d7;margin-bottom:14px;">
        <label style="display:block;font-weight:600;margin-bottom:6px;font-size:0.9rem;">Cigarros por dia no início</label>
        <input type="number" id="edit-cigs" min="0" step="1" value="${state.cigsPerDay || 0}" style="width:100%;padding:10px;border-radius:8px;border:1.5px solid #cfe6d7;margin-bottom:16px;">
        <div class="row-actions">
          <button class="btn-primary" style="flex:1" onclick="confirmEdit()">Salvar</button>
          <button class="btn-secondary" style="flex:1" onclick="closeModal()">Cancelar</button>
        </div>
      </div>
    </div>
  `;
}

async function confirmEdit() {
  const quitDate = document.getElementById('edit-quitdate').value;
  const spend = parseFloat(document.getElementById('edit-spend').value);
  const cigsRaw = document.getElementById('edit-cigs').value;
  const cigsPerDay = cigsRaw === '' ? 0 : parseInt(cigsRaw, 10);
  if (!quitDate || isNaN(spend) || spend < 0) { alert('Preencha valores válidos.'); return; }
  state.quitDate = quitDate;
  state.weeklySpend = spend;
  state.cigsPerDay = isNaN(cigsPerDay) ? 0 : cigsPerDay;
  await saveState();
  closeModal();
  render();
}

// ===================================================================
// EXPORTAÇÃO E IMPORTAÇÃO DE DADOS (backup)
// ---------------------------------------------------------------
// Gera/lê um arquivo .json contendo os dados da conta atual: conta
// (nome e login — nunca a senha), configurações (data em que parou,
// gasto semanal, cigarros por dia), recaídas e check-ins. Isso serve
// como cópia de segurança independente do localStorage do navegador,
// mitigando o risco de perda de dados (ex: navegador limpar o cache).
// ===================================================================

// Guarda temporariamente o conteúdo de um arquivo importado, enquanto
// aguarda a confirmação do usuário no modal.
let pendingImportData = null;

function exportData() {
  if (!currentProfile || !state) {
    alert('Ainda não há dados para exportar.');
    return;
  }
  const payload = {
    appName: 'Minha Jornada Sem Fumar',
    exportVersion: 1,
    exportedAt: new Date().toISOString(),
    account: {
      name: currentProfile.name,
      username: currentProfile.username || currentProfile.id
    },
    journey: {
      quitDate: state.quitDate,
      weeklySpend: state.weeklySpend,
      cigsPerDay: state.cigsPerDay || 0,
      smokedDays: state.smokedDays || [],
      checkins: state.checkins || []
    }
  };

  try {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = slugify(currentProfile.username || currentProfile.name || 'jornada');
    a.href = url;
    a.download = `jornada-sem-fumar-${safeName}-${todayStr()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (e) {
    console.error('Erro ao exportar dados:', e);
    alert('Não foi possível gerar o arquivo de exportação neste navegador.');
  }
}

function triggerImportFile() {
  const input = document.getElementById('import-file-input');
  if (input) input.click();
}

function handleImportFileSelected(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = ''; // permite selecionar o mesmo arquivo de novo depois, se preciso
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    let parsed;
    try {
      parsed = JSON.parse(reader.result);
    } catch (e) {
      alert('Não foi possível ler este arquivo. Verifique se é um .json exportado por este app.');
      return;
    }
    if (!parsed || typeof parsed !== 'object' || !parsed.journey || !parsed.journey.quitDate) {
      alert('Este arquivo não parece ser um backup válido da Jornada Sem Fumar.');
      return;
    }
    openImportConfirmModal(parsed);
  };
  reader.onerror = () => {
    alert('Não foi possível ler este arquivo.');
  };
  reader.readAsText(file);
}

function openImportConfirmModal(parsed) {
  pendingImportData = parsed;
  const j = parsed.journey || {};
  const accName = parsed.account && parsed.account.name ? parsed.account.name : '—';
  const accUser = parsed.account && parsed.account.username ? parsed.account.username : '—';
  const smokedCount = Array.isArray(j.smokedDays) ? j.smokedDays.length : 0;
  const checkinsCount = Array.isArray(j.checkins) ? j.checkins.length : 0;

  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-overlay" onclick="closeModalIfOverlay(event)">
      <div class="modal">
        <h3 style="color:var(--green-dark)">Importar dados?</h3>
        <p style="font-size:0.9rem;color:var(--text-muted)">
          Arquivo exportado da conta <strong>${escapeHtml(accName)}</strong> (login: ${escapeHtml(accUser)}).<br>
          Início: ${j.quitDate ? fmtDate(j.quitDate) : '—'} · Recaídas: ${smokedCount} · Check-ins: ${checkinsCount}
        </p>
        <p style="font-size:0.9rem;color:var(--text-muted)">
          Importar vai <strong>substituir</strong> os dados da jornada da conta em que você está logado agora (<strong>${escapeHtml(currentProfile.name)}</strong>). Essa ação não pode ser desfeita.
        </p>
        <div class="row-actions">
          <button class="btn-primary" style="flex:1" onclick="confirmImport()">Confirmar importação</button>
          <button class="btn-secondary" style="flex:1" onclick="cancelImport()">Cancelar</button>
        </div>
      </div>
    </div>
  `;
}

function cancelImport() {
  pendingImportData = null;
  closeModal();
}

async function confirmImport() {
  if (!pendingImportData || !pendingImportData.journey) {
    cancelImport();
    return;
  }
  const j = pendingImportData.journey;
  state = {
    quitDate: j.quitDate,
    weeklySpend: typeof j.weeklySpend === 'number' ? j.weeklySpend : (parseFloat(j.weeklySpend) || 0),
    cigsPerDay: typeof j.cigsPerDay === 'number' ? j.cigsPerDay : (parseInt(j.cigsPerDay, 10) || 0),
    smokedDays: Array.isArray(j.smokedDays) ? j.smokedDays : [],
    checkins: Array.isArray(j.checkins) ? j.checkins : []
  };
  pendingRelapseImpact = null;
  pendingCheckinFeedback = null;
  pendingImportData = null;
  await saveState();
  closeModal();
  render();
}

function openResetModal() {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal-overlay" onclick="closeModalIfOverlay(event)">
      <div class="modal">
        <h3>Reiniciar jornada?</h3>
        <p style="font-size:0.9rem;color:var(--text-muted)">Isso vai apagar todos os dados salvos (data, gasto, cigarros por dia, registros de humor e histórico de recaídas). Essa ação não pode ser desfeita.</p>
        <div class="row-actions">
          <button class="btn-danger" style="flex:1" onclick="confirmReset()">Sim, reiniciar</button>
          <button class="btn-secondary" style="flex:1" onclick="closeModal()">Cancelar</button>
        </div>
      </div>
    </div>
  `;
}

async function confirmReset() {
  state = null;
  pendingRelapseImpact = null;
  pendingCheckinFeedback = null;
  // Alteração: window.storage.delete(`journey:${id}`, false) -> storageRemove(`journey:${id}`)
  try { storageRemove(`journey:${currentProfile.id}`); } catch(e) {}
  closeModal();
  render();
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}
function closeModalIfOverlay(e) {
  if (e.target.classList.contains('modal-overlay')) closeModal();
}

init();

// ===================================================================
// REGISTRO DO SERVICE WORKER (PWA)
// ---------------------------------------------------------------
// Registra /sw.js, que precisa estar na RAIZ do site (mesmo nível do
// index.html — ver README.md para a estrutura completa de pastas). O
// registro roda depois do "load" da página para não competir com o
// carregamento inicial, e falha silenciosamente (apenas loga no
// console) em navegadores/contextos que não suportam service workers
// — por exemplo, quando o arquivo é aberto via file:// em vez de
// HTTPS, caso já sinalizado pelo banner de HTTPS existente no app.
// ===================================================================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.error('Não foi possível registrar o service worker:', err);
    });
  });
}
