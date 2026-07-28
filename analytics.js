// ===================================================================
// ANALYTICS — camada reutilizável sobre o PostHog
// ---------------------------------------------------------------
// Objetivo: nenhum outro arquivo do app deve chamar `window.posthog`
// diretamente. Tudo passa por este objeto global `Analytics`, que:
//   1) verifica se o PostHog realmente carregou antes de usar;
//   2) nunca deixa um erro de analytics quebrar o app (try/catch em
//      todo método, sempre falhando em silêncio);
//   3) concentra num único lugar a lógica de "PostHog disponível?",
//      então o resto do app nem precisa saber que o PostHog existe.
//
// IMPORTANTE (por instrução explícita): esta etapa é só a infra.
// Nenhum evento é disparado por este arquivo nem por nenhum outro —
// não há nenhuma chamada a Analytics.track() em lugar nenhum do app
// ainda. Ver o final deste arquivo para como adicionar eventos no
// futuro.
// ===================================================================

const Analytics = (function () {

  // Estado interno: indica se Analytics.init() já rodou. Não indica,
  // por si só, que o PostHog carregou de fato — para isso existe
  // isReady(), que checa o estado real do window.posthog a cada chamada.
  let hasInitialized = false;

  // ---------------------------------------------------------------
  // Helper interno: executa uma função e nunca deixa exceção
  // "vazar" para fora da camada Analytics. Todo método público usa
  // isso, conforme o requisito de tratar erros silenciosamente.
  // ---------------------------------------------------------------
  function safely(fn) {
    try {
      fn();
    } catch (err) {
      // Log apenas no console (útil para depuração), sem propagar o
      // erro e sem qualquer alerta visível ao usuário — analytics
      // nunca deve interromper ou alterar o funcionamento do app.
      console.error('[Analytics] erro tratado silenciosamente:', err);
    }
  }

  // ---------------------------------------------------------------
  // Helper interno: o PostHog só está de fato pronto para uso quando
  // window.posthog existe E a biblioteca real terminou de carregar.
  // O próprio snippet oficial do PostHog marca `__loaded = true` na
  // instância real assim que ela substitui o "stub" inicial — é o
  // mesmo sinalizador que o snippet oficial usa internamente para
  // evitar reinicializações duplicadas, então é seguro reaproveitá-lo
  // aqui como indicador de prontidão.
  // ---------------------------------------------------------------
  function isPostHogLoaded() {
    return !!(window.posthog && window.posthog.__loaded === true);
  }

  return {
    // ---------------------------------------------------------------
    // Analytics.init()
    // Prepara a camada de analytics. Não dispara nenhum evento — só
    // confirma que a infraestrutura (o objeto window.posthog, ainda
    // que como "stub" aguardando o script real) está no lugar.
    // Chamado automaticamente no final deste arquivo (ver abaixo),
    // então nenhum outro arquivo do app precisa chamá-lo manualmente.
    // Seguro para chamar mais de uma vez.
    //
    // ATENÇÃO — inicialização única do PostHog: este método NUNCA
    // chama `posthog.init(...)`. A inicialização real do PostHog
    // acontece uma única vez, no snippet inline do <head> do
    // index.html. Este método só verifica se `window.posthog` existe
    // (checagem de leitura, sem efeito colateral); chamar
    // `posthog.init()` novamente aqui criaria uma segunda
    // inicialização indesejada, então isso é proposital e não deve
    // ser "corrigido" adicionando uma chamada a posthog.init() aqui.
    // ---------------------------------------------------------------
    init: function () {
      safely(() => {
        if (hasInitialized) return;
        hasInitialized = true;
        if (!window.posthog) {
          console.warn('[Analytics] PostHog não está disponível neste carregamento. O app continua funcionando normalmente, sem analytics.');
        }
      });
    },

    // ---------------------------------------------------------------
    // Analytics.track(eventName, properties)
    // Registra um evento no PostHog. `properties` é opcional e não
    // faz parte do requisito mínimo, mas fica disponível para uso
    // futuro sem precisar mudar a assinatura do método depois.
    // Não faz nada (silenciosamente) se o PostHog não estiver pronto.
    // ---------------------------------------------------------------
    track: function (eventName, properties) {
      safely(() => {
        if (!eventName || typeof eventName !== 'string') return;
        if (!this.isReady()) return;
        window.posthog.capture(eventName, properties);
      });
    },

    // ---------------------------------------------------------------
    // Analytics.identify(userId, properties)
    // Associa os eventos seguintes a um usuário identificado.
    // `properties` é opcional (mesmo motivo do track()).
    // ---------------------------------------------------------------
    identify: function (userId, properties) {
      safely(() => {
        if (!userId) return;
        if (!this.isReady()) return;
        window.posthog.identify(userId, properties);
      });
    },

    // ---------------------------------------------------------------
    // Analytics.reset()
    // Desfaz a identificação atual (ex: usar no logout). Não altera
    // nada do fluxo de login do app — é só um espelho analítico,
    // caso um dia o app decida chamá-lo a partir do handleLogout().
    // ---------------------------------------------------------------
    reset: function () {
      safely(() => {
        if (!this.isReady()) return;
        window.posthog.reset();
      });
    },

    // ---------------------------------------------------------------
    // Analytics.isReady()
    // Retorna true/false de forma síncrona, sem nunca lançar erro.
    // Use antes de qualquer lógica condicional baseada em analytics
    // (o que hoje não existe em nenhum lugar do app — é só a checagem
    // que os outros métodos desta camada já usam internamente).
    // ---------------------------------------------------------------
    isReady: function () {
      try {
        return isPostHogLoaded();
      } catch (err) {
        console.error('[Analytics] erro tratado silenciosamente:', err);
        return false;
      }
    }
  };
})();

// Prepara a infraestrutura assim que este arquivo carrega. Não dispara
// nenhum evento — apenas confirma o estado inicial (ver init() acima).
Analytics.init();

// ===================================================================
// COMO REGISTRAR NOVOS EVENTOS NO FUTURO
// ---------------------------------------------------------------
// Em qualquer lugar do app (ex: dentro de uma função em app.js),
// basta chamar:
//
//   Analytics.track('nome_do_evento');
//
// ou, com propriedades extras:
//
//   Analytics.track('nome_do_evento', { chave: 'valor' });
//
// Exemplos de pontos onde eventos poderiam ser adicionados futuramente
// (NENHUM foi adicionado nesta etapa — infraestrutura apenas):
//   - Analytics.track('conta_criada')            em handleCreateAccount()
//   - Analytics.track('login_realizado')         em handleLoginSubmit()
//   - Analytics.track('checkin_registrado')      em confirmCheckin()
//   - Analytics.track('recaida_registrada')      em confirmRelapse()
//   - Analytics.track('marco_atingido', {dias})  ao detectar um novo marco
//
// Para identificar o usuário logado (opcional, também não feito ainda):
//   Analytics.identify(currentProfile.id);
//
// Para "esquecer" a identificação (ex: dentro de handleLogout(), como
// última linha, sem alterar o comportamento de logout já existente):
//   Analytics.reset();
//
// Nenhuma dessas chamadas existe hoje no código — são apenas exemplos
// de uso da camada já pronta para quando eventos forem definidos.
// ===================================================================
