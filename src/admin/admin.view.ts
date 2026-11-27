export function renderAdminHtml(): string {
  return `<!DOCTYPE html>
<html lang="pt-BR" class="h-full bg-slate-950 text-slate-100">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ViAMessaging - Painel Administrativo Anti-Ban</title>
  <!-- Tailwind CSS CDN -->
  <script src="https://cdn.tailwindcss.com"></script>
  <!-- Chart.js CDN -->
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
  <!-- FontAwesome -->
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          colors: {
            brand: {
              50: '#ecfdf5',
              500: '#10b981',
              600: '#059669',
              700: '#047857',
            },
            whatsapp: '#25D366',
          }
        }
      }
    }
  </script>
  <style>
    /* Custom scrollbar */
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-track { background: #0f172a; }
    ::-webkit-scrollbar-thumb { background: #334155; border-radius: 4px; }
    ::-webkit-scrollbar-thumb:hover { background: #475569; }
    .chat-bubble-out { background-color: #064e3b; border: 1px solid #047857; }
    .chat-bubble-in { background-color: #1e293b; border: 1px solid #334155; }
  </style>
</head>
<body class="h-full flex flex-col font-sans antialiased selection:bg-emerald-500 selection:text-white">

  <!-- Top Navigation Header -->
  <header class="bg-slate-900 border-b border-slate-800 sticky top-0 z-40 backdrop-blur-md bg-opacity-95">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
      
      <!-- Logo & Branding -->
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center shadow-lg shadow-emerald-500/20 text-white font-bold text-xl">
          <i class="fa-brands fa-whatsapp"></i>
        </div>
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-base font-bold text-white tracking-wide">ViAMessaging</h1>
            <span class="text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded-full font-mono">v1.0 Anti-Ban</span>
          </div>
          <p class="text-xs text-slate-400 hidden sm:block">Painel de Gestão e Telemetria de Disparos</p>
        </div>
      </div>

      <!-- Live Connection Status & Controls -->
      <div class="flex items-center gap-3">
        <!-- WhatsApp Status Pill -->
        <div id="waStatusBadge" class="flex items-center gap-2 bg-slate-800/80 border border-slate-700/80 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer hover:border-slate-600 transition" onclick="openQrModal()">
          <span id="waStatusDot" class="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse"></span>
          <span id="waStatusText" class="text-slate-300">Conectando...</span>
        </div>

        <!-- Quick Actions -->
        <button onclick="openSendModal()" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 shadow-md shadow-emerald-900/30 transition">
          <i class="fa-solid fa-paper-plane"></i>
          <span class="hidden md:inline">Nova Mensagem</span>
        </button>

        <button onclick="openCheckPhoneModal()" class="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium px-3 py-2 rounded-lg flex items-center gap-1.5 transition">
          <i class="fa-solid fa-magnifying-glass"></i>
          <span class="hidden md:inline">Checar Número</span>
        </button>

        <!-- User Pill & Logout -->
        <div class="flex items-center gap-2 pl-2 border-l border-slate-800">
          <div class="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/70 border border-slate-700/70 text-xs text-slate-300">
            <i class="fa-solid fa-user-circle text-emerald-400"></i>
            <span id="headerUsername" class="font-semibold">admin</span>
          </div>
          <button onclick="handleLogout()" title="Sair do Painel" class="text-rose-400 hover:text-rose-300 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20 transition text-xs font-semibold flex items-center gap-1.5">
            <i class="fa-solid fa-right-from-bracket"></i>
            <span class="hidden sm:inline">Sair</span>
          </button>
        </div>

        <!-- Refresh Control -->
        <button onclick="refreshAllData(true)" id="btnRefresh" title="Recarregar dados" class="text-slate-400 hover:text-emerald-400 p-2 rounded-lg bg-slate-800/50 border border-slate-700/50 hover:bg-slate-800 transition">
          <i class="fa-solid fa-rotate"></i>
        </button>
      </div>

    </div>

    <!-- Navigation Tabs -->
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex space-x-6 border-t border-slate-800/60 text-xs font-medium overflow-x-auto">
      <button onclick="switchTab('overview')" id="tabBtn-overview" class="tab-btn py-3 border-b-2 border-emerald-500 text-emerald-400 flex items-center gap-2 whitespace-nowrap">
        <i class="fa-solid fa-chart-pie"></i> Visão Geral & Métricas
      </button>
      <button onclick="switchTab('contacts')" id="tabBtn-contacts" class="tab-btn py-3 border-b-2 border-transparent text-slate-400 hover:text-slate-200 flex items-center gap-2 whitespace-nowrap">
        <i class="fa-solid fa-address-book"></i> Números Contatados (<span id="tabCountContacts">0</span>)
      </button>
      <button onclick="switchTab('messages')" id="tabBtn-messages" class="tab-btn py-3 border-b-2 border-transparent text-slate-400 hover:text-slate-200 flex items-center gap-2 whitespace-nowrap">
        <i class="fa-solid fa-message"></i> Histórico de Mensagens (<span id="tabCountMessages">0</span>)
      </button>
      <button onclick="switchTab('queue')" id="tabBtn-queue" class="tab-btn py-3 border-b-2 border-transparent text-slate-400 hover:text-slate-200 flex items-center gap-2 whitespace-nowrap">
        <i class="fa-solid fa-list-check"></i> Fila & Motor Anti-Ban
      </button>
    </div>
  </header>

  <!-- Main Content Container -->
  <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">

    <!-- ========================================== -->
    <!-- TAB 1: VISÃO GERAL (OVERVIEW) -->
    <!-- ========================================== -->
    <div id="tab-overview" class="tab-content space-y-6">
      
      <!-- 4 Main KPI Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        <!-- Card 1: Mensagens Enviadas -->
        <div class="bg-slate-900 border border-slate-800/80 rounded-2xl p-5 relative overflow-hidden shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium uppercase tracking-wider text-slate-400">Total Enviadas</span>
            <div class="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <i class="fa-solid fa-arrow-up-right-from-square"></i>
            </div>
          </div>
          <div class="mt-3 flex items-baseline gap-2">
            <span id="kpiTotalSent" class="text-3xl font-extrabold text-white">0</span>
            <span class="text-xs text-slate-400 font-medium">disparos</span>
          </div>
          <div class="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
            <span class="text-slate-400">Hoje: <strong id="kpiSentToday" class="text-emerald-400 font-semibold">0</strong></span>
            <span class="text-slate-400">Limite: <span id="kpiDailyLimit">20</span>/dia</span>
          </div>
          <div class="w-full bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div id="quotaProgressBar" class="bg-emerald-500 h-1.5 rounded-full transition-all duration-500" style="width: 0%"></div>
          </div>
        </div>

        <!-- Card 2: Mensagens Respondidas -->
        <div class="bg-slate-900 border border-slate-800/80 rounded-2xl p-5 relative overflow-hidden shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium uppercase tracking-wider text-slate-400">Total Respondidas</span>
            <div class="w-9 h-9 rounded-xl bg-teal-500/10 text-teal-400 flex items-center justify-center">
              <i class="fa-solid fa-reply"></i>
            </div>
          </div>
          <div class="mt-3 flex items-baseline gap-2">
            <span id="kpiTotalReceived" class="text-3xl font-extrabold text-teal-300">0</span>
            <span class="text-xs text-slate-400 font-medium">inbound</span>
          </div>
          <div class="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
            <span class="text-slate-400">Hoje: <strong id="kpiReceivedToday" class="text-teal-400 font-semibold">0</strong></span>
            <span class="text-slate-400">Proporção: <strong id="kpiDialogRatio" class="text-teal-300 font-mono">0.00</strong>x</span>
          </div>
          <p class="text-[11px] text-slate-500 mt-2">Mensagens recebidas de volta fortalecem o chip</p>
        </div>

        <!-- Card 3: Taxa de Resposta (%) -->
        <div class="bg-slate-900 border border-slate-800/80 rounded-2xl p-5 relative overflow-hidden shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium uppercase tracking-wider text-slate-400">Taxa de Resposta</span>
            <div class="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
              <i class="fa-solid fa-percent"></i>
            </div>
          </div>
          <div class="mt-3 flex items-baseline gap-2">
            <span id="kpiResponseRate" class="text-3xl font-extrabold text-indigo-400">0%</span>
            <span id="kpiResponseBadge" class="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-indigo-500/20 text-indigo-300">Ativa</span>
          </div>
          <div class="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
            <span class="text-slate-400">Contatos que responderam:</span>
            <strong id="kpiRespondedContacts" class="text-slate-200">0</strong>
          </div>
          <div class="w-full bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div id="responseProgressBar" class="bg-indigo-500 h-1.5 rounded-full transition-all duration-500" style="width: 0%"></div>
          </div>
        </div>

        <!-- Card 4: Saúde Anti-Ban & Chip -->
        <div class="bg-slate-900 border border-slate-800/80 rounded-2xl p-5 relative overflow-hidden shadow-sm">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium uppercase tracking-wider text-slate-400">Saúde Anti-Ban</span>
            <div class="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center">
              <i class="fa-solid fa-shield-halved"></i>
            </div>
          </div>
          <div class="mt-3">
            <div class="flex items-center gap-2">
              <span id="kpiProfileName" class="text-lg font-bold text-amber-300 font-mono">NEW_CHIP</span>
              <span class="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.5 rounded border border-slate-700">Ativo</span>
            </div>
            <p id="kpiHealthStatus" class="text-xs text-emerald-400 font-medium mt-1 truncate">EXCELENTE (Conversa ativa)</p>
          </div>
          <div class="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
            <span class="text-slate-400">Falhas hoje: <strong id="kpiFailedToday" class="text-rose-400">0</strong></span>
            <button onclick="switchTab('queue')" class="text-emerald-400 hover:underline">Configurar &rarr;</button>
          </div>
        </div>

      </div>

      <!-- Charts Row -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        <!-- Main Line/Bar Chart (7 days) -->
        <div class="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h2 class="text-sm font-bold text-white flex items-center gap-2">
                <i class="fa-solid fa-chart-column text-emerald-400"></i>
                Histórico de Mensagens (Últimos 7 Dias)
              </h2>
              <p class="text-xs text-slate-400">Volume diário de mensagens enviadas vs respostas recebidas</p>
            </div>
            <div class="flex items-center gap-4 text-xs">
              <div class="flex items-center gap-1.5 text-emerald-400">
                <span class="w-3 h-3 rounded-sm bg-emerald-500"></span> Enviadas
              </div>
              <div class="flex items-center gap-1.5 text-teal-400">
                <span class="w-3 h-3 rounded-sm bg-teal-400"></span> Respondidas
              </div>
            </div>
          </div>
          <div class="h-64 relative">
            <canvas id="chartHistory"></canvas>
          </div>
        </div>

        <!-- Doughnut / Protection Summary -->
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <h2 class="text-sm font-bold text-white flex items-center gap-2 mb-1">
              <i class="fa-solid fa-fingerprint text-indigo-400"></i>
              Comportamento do Motor Anti-Ban
            </h2>
            <p class="text-xs text-slate-400 mb-4">Parâmetros ativos de simulação humana</p>

            <div class="space-y-3 text-xs">
              <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/60 border border-slate-800">
                <span class="text-slate-300 flex items-center gap-2">
                  <i class="fa-solid fa-clock text-emerald-400"></i> Delay Aleatório (Jitter)
                </span>
                <span class="font-mono text-slate-200 font-semibold" id="cfgDelay">15s a 35s</span>
              </div>
              <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/60 border border-slate-800">
                <span class="text-slate-300 flex items-center gap-2">
                  <i class="fa-solid fa-keyboard text-teal-400"></i> Digitando... Humano
                </span>
                <span class="font-mono text-emerald-400 font-semibold">Ativo (3s - 8s)</span>
              </div>
              <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/60 border border-slate-800">
                <span class="text-slate-300 flex items-center gap-2">
                  <i class="fa-solid fa-mug-hot text-amber-400"></i> Pausa de Resfriamento
                </span>
                <span class="font-mono text-slate-200 font-semibold" id="cfgCooldown">4m a cada 15 msgs</span>
              </div>
              <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-800/60 border border-slate-800">
                <span class="text-slate-300 flex items-center gap-2">
                  <i class="fa-solid fa-moon text-indigo-400"></i> Modo Noturno Humano
                </span>
                <span class="font-mono text-slate-200 font-semibold" id="cfgNight">22:00h às 08:00h</span>
              </div>
            </div>
          </div>

          <div class="mt-4 pt-3 border-t border-slate-800 text-[11px] text-slate-400">
            <span class="text-emerald-400 font-semibold"><i class="fa-solid fa-circle-check"></i> Proteção Ativa:</span> O algoritmo evita padrões repetitivos usando hash jitter invisível e spintax.
          </div>
        </div>

      </div>

      <!-- Quick Recent Feed Preview -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h2 class="text-sm font-bold text-white flex items-center gap-2">
              <i class="fa-solid fa-clock-rotate-left text-slate-400"></i>
              Últimas Interações Registradas
            </h2>
            <p class="text-xs text-slate-400">Mensagens mais recentes processadas pela API</p>
          </div>
          <button onclick="switchTab('messages')" class="text-xs text-emerald-400 hover:text-emerald-300 font-medium">
            Ver Todas &rarr;
          </button>
        </div>

        <div id="recentActivityList" class="divide-y divide-slate-800/80">
          <!-- Populated by JS -->
          <div class="py-6 text-center text-xs text-slate-500">Nenhuma interação registrada ainda.</div>
        </div>
      </div>

    </div>

    <!-- ========================================== -->
    <!-- TAB 2: NÚMEROS CONTATADOS (CONTACTS) -->
    <!-- ========================================== -->
    <div id="tab-contacts" class="tab-content hidden space-y-4">
      
      <!-- Filter Bar -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-3">
        
        <!-- Search Input -->
        <div class="relative w-full md:w-80">
          <i class="fa-solid fa-magnifying-glass absolute left-3 top-3 text-slate-500 text-xs"></i>
          <input type="text" id="contactSearchInput" oninput="debounceFilterContacts()" placeholder="Buscar por número ou nome..." class="w-full bg-slate-800/80 border border-slate-700/80 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition">
        </div>

        <!-- Filter Buttons & Actions -->
        <div class="flex items-center gap-2 w-full md:w-auto justify-end overflow-x-auto">
          <button onclick="filterContactsStatus('all')" id="contactFilter-all" class="contact-filter-btn px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            Todos
          </button>
          <button onclick="filterContactsStatus('responded')" id="contactFilter-responded" class="contact-filter-btn px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700 hover:text-slate-200">
            Responderam ✅
          </button>
          <button onclick="filterContactsStatus('no_response')" id="contactFilter-no_response" class="contact-filter-btn px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700 hover:text-slate-200">
            Sem Resposta ⏳
          </button>

          <a href="/admin/api/export?type=contacts" target="_blank" class="ml-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs px-3 py-1.5 rounded-lg border border-slate-700 flex items-center gap-1.5 transition">
            <i class="fa-solid fa-download"></i> Exportar CSV
          </a>
        </div>
      </div>

      <!-- Contacts Table -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-800/60 text-slate-400 uppercase tracking-wider text-[10px] font-semibold border-b border-slate-800">
              <tr>
                <th class="px-5 py-3">Número / Contato</th>
                <th class="px-4 py-3">Enviadas</th>
                <th class="px-4 py-3">Respondidas</th>
                <th class="px-4 py-3">Taxa de Resposta</th>
                <th class="px-4 py-3">Status</th>
                <th class="px-4 py-3">Última Mensagem</th>
                <th class="px-5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody id="contactsTableBody" class="divide-y divide-slate-800 text-slate-300">
              <tr>
                <td colspan="7" class="px-5 py-8 text-center text-slate-500">
                  <div class="spinner inline-block w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                  <p class="mt-2 text-xs">Carregando lista de números...</p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Contacts Pagination -->
        <div class="px-5 py-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span id="contactsPaginationInfo">Mostrando 0 contatos</span>
          <div class="flex items-center gap-2">
            <button onclick="changeContactPage(-1)" id="btnPrevContact" class="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed">Anterior</button>
            <span id="contactsCurrentPage" class="font-mono text-slate-200">1</span>
            <button onclick="changeContactPage(1)" id="btnNextContact" class="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed">Próxima</button>
          </div>
        </div>
      </div>

    </div>

    <!-- ========================================== -->
    <!-- TAB 3: HISTÓRICO DE MENSAGENS (MESSAGES) -->
    <!-- ========================================== -->
    <div id="tab-messages" class="tab-content hidden space-y-4">
      
      <!-- Filter Bar -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-3">
        
        <div class="relative w-full md:w-80">
          <i class="fa-solid fa-magnifying-glass absolute left-3 top-3 text-slate-500 text-xs"></i>
          <input type="text" id="msgSearchInput" oninput="debounceFilterMessages()" placeholder="Buscar por texto, número..." class="w-full bg-slate-800/80 border border-slate-700/80 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition">
        </div>

        <div class="flex items-center gap-2 w-full md:w-auto justify-end overflow-x-auto">
          <select id="msgDirectionFilter" onchange="filterMessages()" class="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500">
            <option value="all">Todas as Direções</option>
            <option value="outbound">Apenas Enviadas ↗️</option>
            <option value="inbound">Apenas Respondidas ↙️</option>
          </select>

          <select id="msgStatusFilter" onchange="filterMessages()" class="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500">
            <option value="all">Todos os Status</option>
            <option value="SENT">Enviadas com Sucesso</option>
            <option value="RECEIVED">Recebidas</option>
            <option value="FAILED">Falhas</option>
          </select>

          <a href="/admin/api/export?type=messages" target="_blank" class="ml-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs px-3 py-1.5 rounded-lg border border-slate-700 flex items-center gap-1.5 transition">
            <i class="fa-solid fa-download"></i> CSV
          </a>
        </div>
      </div>

      <!-- Messages Table -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-800/60 text-slate-400 uppercase tracking-wider text-[10px] font-semibold border-b border-slate-800">
              <tr>
                <th class="px-5 py-3">Data / Hora</th>
                <th class="px-4 py-3">Tipo</th>
                <th class="px-4 py-3">Número / Contato</th>
                <th class="px-4 py-3">Mensagem</th>
                <th class="px-4 py-3">Status</th>
                <th class="px-5 py-3 text-right">Ação</th>
              </tr>
            </thead>
            <tbody id="messagesTableBody" class="divide-y divide-slate-800 text-slate-300">
              <tr>
                <td colspan="6" class="px-5 py-8 text-center text-slate-500">Carregando mensagens...</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Pagination -->
        <div class="px-5 py-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span id="messagesPaginationInfo">Mostrando 0 mensagens</span>
          <div class="flex items-center gap-2">
            <button onclick="changeMessagePage(-1)" id="btnPrevMsg" class="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed">Anterior</button>
            <span id="messagesCurrentPage" class="font-mono text-slate-200">1</span>
            <button onclick="changeMessagePage(1)" id="btnNextMsg" class="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed">Próxima</button>
          </div>
        </div>
      </div>

    </div>

    <!-- ========================================== -->
    <!-- TAB 4: FILA & MOTOR ANTI-BAN -->
    <!-- ========================================== -->
    <div id="tab-queue" class="tab-content hidden space-y-6">
      
      <!-- Queue Monitor Card -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
          <div>
            <div class="flex items-center gap-2">
              <h2 class="text-base font-bold text-white">Status da Fila de Disparo Anti-Ban</h2>
              <span id="queueActiveBadge" class="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                Aguardando
              </span>
            </div>
            <p class="text-xs text-slate-400 mt-1">Disparos respeitam a cadência humana para proteger sua linha contra detecção da Meta.</p>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="clearSendingQueue()" class="bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-semibold px-3 py-2 rounded-lg transition flex items-center gap-1.5">
              <i class="fa-solid fa-trash"></i> Cancelar / Limpar Fila
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
          <div class="bg-slate-800/50 border border-slate-800 p-4 rounded-xl">
            <span class="text-xs text-slate-400 font-medium">Itens na Fila</span>
            <div class="text-2xl font-bold text-white mt-1" id="queueLengthVal">0</div>
          </div>
          <div class="bg-slate-800/50 border border-slate-800 p-4 rounded-xl">
            <span class="text-xs text-slate-400 font-medium">Lote Consecutivo Atual</span>
            <div class="text-2xl font-bold text-amber-300 mt-1" id="queueBatchVal">0 / 15</div>
          </div>
          <div class="bg-slate-800/50 border border-slate-800 p-4 rounded-xl">
            <span class="text-xs text-slate-400 font-medium">Tempo Médio por Disparo</span>
            <div class="text-2xl font-bold text-teal-300 mt-1">~25 seg</div>
          </div>
        </div>
      </div>

      <!-- Chip Profile Switcher -->
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <h2 class="text-base font-bold text-white mb-2">Esteira de Aquecimento do Chip (Warm-up)</h2>
        <p class="text-xs text-slate-400 mb-6">Alterne o perfil de maturidade do seu número WhatsApp com 1 clique para ajustar os limites diários recomendados:</p>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          
          <!-- NEW_CHIP -->
          <div id="profileCard-NEW_CHIP" onclick="selectChipProfile('NEW_CHIP')" class="cursor-pointer border border-slate-700 bg-slate-800/40 hover:bg-slate-800/80 p-4 rounded-xl transition flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="font-bold text-sm text-amber-300">NOVO CHIP</span>
                <span class="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded font-mono">20/dia</span>
              </div>
              <p class="text-xs text-slate-400">Para chips novos com menos de 7 dias de ativação. Proteção máxima.</p>
            </div>
            <button class="mt-4 w-full py-1.5 text-xs font-semibold rounded bg-slate-700 text-slate-300 pointer-events-none">Selecionar</button>
          </div>

          <!-- WARMING -->
          <div id="profileCard-WARMING" onclick="selectChipProfile('WARMING')" class="cursor-pointer border border-slate-700 bg-slate-800/40 hover:bg-slate-800/80 p-4 rounded-xl transition flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="font-bold text-sm text-teal-300">AQUECIMENTO</span>
                <span class="text-[10px] bg-teal-500/20 text-teal-300 px-2 py-0.5 rounded font-mono">60/dia</span>
              </div>
              <p class="text-xs text-slate-400">Chip em fase de maturação (1 a 3 semanas). Disparos moderados.</p>
            </div>
            <button class="mt-4 w-full py-1.5 text-xs font-semibold rounded bg-slate-700 text-slate-300 pointer-events-none">Selecionar</button>
          </div>

          <!-- MATURE -->
          <div id="profileCard-MATURE" onclick="selectChipProfile('MATURE')" class="cursor-pointer border border-slate-700 bg-slate-800/40 hover:bg-slate-800/80 p-4 rounded-xl transition flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="font-bold text-sm text-emerald-300">CHIP MADURO</span>
                <span class="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded font-mono">200/dia</span>
              </div>
              <p class="text-xs text-slate-400">Linha estável com histórico real de conversas e contatos ativos.</p>
            </div>
            <button class="mt-4 w-full py-1.5 text-xs font-semibold rounded bg-slate-700 text-slate-300 pointer-events-none">Selecionar</button>
          </div>

          <!-- CUSTOM -->
          <div id="profileCard-CUSTOM" onclick="promptCustomLimit()" class="cursor-pointer border border-slate-700 bg-slate-800/40 hover:bg-slate-800/80 p-4 rounded-xl transition flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="font-bold text-sm text-indigo-300">PERSONALIZADO</span>
                <span class="text-[10px] bg-indigo-500/20 text-indigo-300 px-2 py-0.5 rounded font-mono">Manual</span>
              </div>
              <p class="text-xs text-slate-400">Defina um limite diário customizado para a sua operação específica.</p>
            </div>
            <button class="mt-4 w-full py-1.5 text-xs font-semibold rounded bg-slate-700 text-slate-300 pointer-events-none">Definir Limite</button>
          </div>

        </div>
      </div>

    </div>

  </main>

  <!-- ========================================== -->
  <!-- MODAL 1: NOVA MENSAGEM / DISPARO RÁPIDO -->
  <!-- ========================================== -->
  <div id="modalSend" class="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm hidden flex items-center justify-center p-4">
    <div class="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl relative">
      <button onclick="closeSendModal()" class="absolute top-4 right-4 text-slate-400 hover:text-white text-lg">
        <i class="fa-solid fa-xmark"></i>
      </button>

      <div class="flex items-center gap-2 mb-4">
        <div class="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-sm font-bold">
          <i class="fa-solid fa-paper-plane"></i>
        </div>
        <div>
          <h2 class="text-base font-bold text-white">Novo Disparo com Proteção Anti-Ban</h2>
          <p class="text-xs text-slate-400">Enfileiramento com cadência e digitação humana</p>
        </div>
      </div>

      <form id="formSendMessage" onsubmit="handleSendSubmit(event)" class="space-y-4 text-xs">
        <div>
          <label class="block text-slate-300 font-semibold mb-1">Telefone de Destino (com DDD):</label>
          <div class="flex gap-2">
            <input type="text" id="sendPhone" required placeholder="Ex: 5511999998888 ou (11) 98888-7777" class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
            <button type="button" onclick="checkNumberBeforeSend()" class="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-2 rounded-xl text-xs flex items-center gap-1 transition">
              <i class="fa-solid fa-check"></i> Checar
            </button>
          </div>
          <span id="sendPhoneCheckFeedback" class="text-[11px] text-slate-400 mt-1 block"></span>
        </div>

        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="text-slate-300 font-semibold">Mensagem (Suporta Spintax e Variáveis):</label>
            <span class="text-[11px] text-slate-400" id="sendCharCount">0 chars (~3s digitação)</span>
          </div>
          <textarea id="sendMessageText" required rows="4" oninput="updateSendPreview()" placeholder="Ex: {Olá|Oi|E aí} {{nome}}, tudo bem com você?" class="w-full bg-slate-800 border border-slate-700 rounded-xl p-3 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500 font-sans"></textarea>
          
          <!-- Live Spintax Preview -->
          <div class="mt-2 p-2.5 rounded-lg bg-slate-800/50 border border-slate-800 text-slate-300 text-[11px]">
            <span class="text-slate-400 font-semibold">Pré-visualização do Jitter:</span>
            <p id="sendLivePreview" class="mt-1 italic text-emerald-300 font-mono">Digite uma mensagem para pré-visualizar...</p>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-slate-300 font-semibold mb-1">Nome para {{nome}}:</label>
            <input type="text" id="sendVarNome" oninput="updateSendPreview()" placeholder="Ex: Carlos" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500">
          </div>
          <div>
            <label class="block text-slate-300 font-semibold mb-1">Prioridade:</label>
            <select id="sendPriority" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500">
              <option value="normal">Normal (Fila Cadenciada)</option>
              <option value="urgent">Urgente (Frente da Fila)</option>
            </select>
          </div>
        </div>

        <div class="pt-3 border-t border-slate-800 flex items-center justify-end gap-2">
          <button type="button" onclick="closeSendModal()" class="px-4 py-2 rounded-xl text-slate-400 hover:text-slate-200">Cancelar</button>
          <button type="submit" id="btnSubmitSend" class="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-4 py-2 rounded-xl shadow-lg shadow-emerald-900/30 flex items-center gap-2 transition">
            <i class="fa-solid fa-paper-plane"></i> Enfileirar Disparo
          </button>
        </div>
      </form>
    </div>
  </div>

  <!-- ========================================== -->
  <!-- MODAL 2: VER CONVERSA ESTILO WHATSAPP -->
  <!-- ========================================== -->
  <div id="modalChat" class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm hidden flex items-center justify-center p-2 sm:p-4">
    <div class="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full h-[85vh] flex flex-col shadow-2xl overflow-hidden relative">
      
      <!-- Chat Header -->
      <div class="p-4 bg-slate-850 border-b border-slate-800 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center text-slate-200 font-bold text-sm">
            <i class="fa-solid fa-user"></i>
          </div>
          <div>
            <div class="flex items-center gap-2">
              <h3 id="chatContactName" class="text-sm font-bold text-white">Contato</h3>
              <span id="chatResponseBadge" class="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-emerald-500/20 text-emerald-400">Respondeu</span>
            </div>
            <p id="chatContactPhone" class="text-xs text-slate-400 font-mono">+55 (00) 00000-0000</p>
          </div>
        </div>

        <div class="flex items-center gap-3">
          <button onclick="closeChatModal()" class="text-slate-400 hover:text-white p-2">
            <i class="fa-solid fa-xmark text-lg"></i>
          </button>
        </div>
      </div>

      <!-- Messages Thread Feed -->
      <div id="chatMessagesFeed" class="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-950/60">
        <!-- Messages appended here -->
      </div>

      <!-- Chat Bottom Reply Input -->
      <div class="p-3 bg-slate-900 border-t border-slate-800">
        <form onsubmit="handleChatQuickReply(event)" class="flex gap-2">
          <input type="text" id="chatQuickReplyInput" required placeholder="Digite uma resposta para este número..." class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
          <button type="submit" class="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 shadow transition">
            <i class="fa-solid fa-paper-plane"></i> Enviar
          </button>
        </form>
      </div>

    </div>
  </div>

  <!-- ========================================== -->
  <!-- MODAL 3: QR CODE WHATSAPP -->
  <!-- ========================================== -->
  <div id="modalQr" class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm hidden flex items-center justify-center p-4">
    <div class="bg-slate-900 border border-slate-800 rounded-2xl max-w-sm w-full p-6 text-center shadow-2xl relative">
      <button onclick="closeQrModal()" class="absolute top-4 right-4 text-slate-400 hover:text-white">
        <i class="fa-solid fa-xmark"></i>
      </button>

      <div class="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-3 text-2xl">
        <i class="fa-brands fa-whatsapp"></i>
      </div>

      <h3 class="text-base font-bold text-white mb-1">Conectar WhatsApp</h3>
      <p class="text-xs text-slate-400 mb-4">Aponte a câmera do seu WhatsApp para o QR Code abaixo:</p>

      <div id="qrCodeContainer" class="bg-white p-3 rounded-xl inline-block shadow-inner mx-auto mb-4 min-h-[220px] min-w-[220px] flex items-center justify-center">
        <div class="text-slate-800 text-xs font-medium">Carregando QR...</div>
      </div>

      <p class="text-[11px] text-slate-500">Atualiza automaticamente em tempo real.</p>
    </div>
  </div>

  <!-- ========================================== -->
  <!-- MODAL 4: CHECAGEM DE NÚMERO -->
  <!-- ========================================== -->
  <div id="modalCheckPhone" class="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm hidden flex items-center justify-center p-4">
    <div class="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
      <button onclick="closeCheckPhoneModal()" class="absolute top-4 right-4 text-slate-400 hover:text-white">
        <i class="fa-solid fa-xmark"></i>
      </button>

      <h3 class="text-base font-bold text-white mb-1 flex items-center gap-2">
        <i class="fa-solid fa-user-check text-emerald-400"></i> Verificar Registro WhatsApp
      </h3>
      <p class="text-xs text-slate-400 mb-4">Cheque se um número existe no WhatsApp antes de disparar, evitando penalidades da Meta.</p>

      <div class="space-y-3 text-xs">
        <input type="text" id="checkPhoneInput" placeholder="Ex: 5511999998888" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
        <button onclick="executeCheckNumber()" class="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold py-2.5 rounded-xl transition">
          Verificar Agora
        </button>

        <div id="checkPhoneResult" class="hidden p-3 rounded-xl border mt-3 text-xs"></div>
      </div>
    </div>
  </div>

  <!-- Client-Side Dashboard Controller Script -->
  <script>
    let currentTab = 'overview';
    let chartInstance = null;
    let refreshInterval = null;
    let activeChatPhone = null;

    let contactsPage = 1;
    let contactsFilter = 'all';
    let contactsSearch = '';

    let messagesPage = 1;
    let messagesDirection = 'all';
    let messagesStatus = 'all';
    let messagesSearch = '';

    // Auth fetch wrapper with automatic session bearer & cookie support
    async function apiFetch(url, options = {}) {
      const headers = options.headers || {};
      const sessionToken = localStorage.getItem('viamessaging_session');
      if (sessionToken) {
        headers['Authorization'] = 'Bearer ' + sessionToken;
      }
      options.headers = headers;
      const res = await fetch(url, options);
      if (res.status === 401) {
        document.cookie = 'viamessaging_session=; path=/; max-age=0;';
        localStorage.removeItem('viamessaging_session');
        localStorage.removeItem('viamessaging_username');
        window.location.href = '/login';
        throw new Error('Sessão expirada. Redirecionando para login...');
      }
      return res.json();
    }

    async function handleLogout() {
      if (!confirm('Deseja realmente sair do painel administrativo?')) return;
      try {
        await apiFetch('/admin/api/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
      } catch (e) {}
      document.cookie = 'viamessaging_session=; path=/; max-age=0;';
      localStorage.removeItem('viamessaging_session');
      localStorage.removeItem('viamessaging_username');
      window.location.href = '/login';
    }

    // Tab Switcher
    function switchTab(tab) {
      currentTab = tab;
      document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
      document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('border-emerald-500', 'text-emerald-400');
        btn.classList.add('border-transparent', 'text-slate-400');
      });

      const activeContent = document.getElementById('tab-' + tab);
      const activeBtn = document.getElementById('tabBtn-' + tab);
      if (activeContent) activeContent.classList.remove('hidden');
      if (activeBtn) {
        activeBtn.classList.add('border-emerald-500', 'text-emerald-400');
        activeBtn.classList.remove('border-transparent', 'text-slate-400');
      }

      if (tab === 'contacts') loadContacts();
      if (tab === 'messages') loadMessages();
      if (tab === 'queue') loadQueue();
    }

    // Refresh All Data
    async function refreshAllData(showSpinner = false) {
      const btn = document.getElementById('btnRefresh');
      if (showSpinner && btn) btn.classList.add('animate-spin');

      try {
        await Promise.all([
          loadOverview(),
          loadWaStatus(),
        ]);
        if (currentTab === 'contacts') await loadContacts();
        if (currentTab === 'messages') await loadMessages();
        if (currentTab === 'queue') await loadQueue();
      } catch (e) {
        console.warn('Erro ao atualizar dados:', e);
      } finally {
        if (showSpinner && btn) setTimeout(() => btn.classList.remove('animate-spin'), 400);
      }
    }

    // Load WhatsApp Status
    async function loadWaStatus() {
      try {
        const res = await apiFetch('/auth/status');
        const st = res.data;
        const dot = document.getElementById('waStatusDot');
        const txt = document.getElementById('waStatusText');

        if (st.state === 'CONNECTED') {
          dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm shadow-emerald-500/50';
          txt.textContent = st.userName ? 'Conectado (' + st.userName + ')' : 'Conectado';
          txt.className = 'text-emerald-300 font-semibold';
        } else if (st.state === 'SCAN_QR') {
          dot.className = 'w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse';
          txt.textContent = 'Escanear QR Code';
          txt.className = 'text-amber-300 font-semibold';
        } else {
          dot.className = 'w-2.5 h-2.5 rounded-full bg-rose-400 animate-pulse';
          txt.textContent = st.state;
          txt.className = 'text-rose-300';
        }
      } catch (e) {}
    }

    // Load Overview & Charts
    async function loadOverview() {
      try {
        const res = await apiFetch('/admin/api/overview');
        if (!res.success) return;
        const d = res.data;

        // KPI values
        document.getElementById('kpiTotalSent').textContent = d.totalSent;
        document.getElementById('kpiSentToday').textContent = d.sentToday;
        document.getElementById('kpiDailyLimit').textContent = d.dailyLimit;
        
        const quotaPct = Math.min(100, Math.round((d.sentToday / d.dailyLimit) * 100));
        document.getElementById('quotaProgressBar').style.width = quotaPct + '%';

        document.getElementById('kpiTotalReceived').textContent = d.totalReceived;
        document.getElementById('kpiReceivedToday').textContent = d.receivedToday;
        document.getElementById('kpiDialogRatio').textContent = d.dialogRatio;

        document.getElementById('kpiResponseRate').textContent = d.contactResponseRate + '%';
        document.getElementById('responseProgressBar').style.width = d.contactResponseRate + '%';
        document.getElementById('kpiRespondedContacts').textContent = d.contactsResponded + ' de ' + d.totalContacts + ' contatos';

        document.getElementById('kpiProfileName').textContent = d.profile;
        document.getElementById('kpiHealthStatus').textContent = d.healthStatus;
        document.getElementById('kpiFailedToday').textContent = d.failedToday;

        document.getElementById('tabCountContacts').textContent = d.totalContacts;

        // Render Chart
        renderHistoryChart(d.history7Days);

        // Render recent activity preview
        renderRecentActivity(d.recentActivity);

        // Highlight active profile card in tab queue
        highlightActiveProfile(d.profile);

      } catch (err) {
        console.error('Falha ao carregar visão geral:', err);
      }
    }

    function renderHistoryChart(history) {
      if (!history || !history.length) return;
      const ctx = document.getElementById('chartHistory').getContext('2d');
      const labels = history.map(h => h.label);
      const sentData = history.map(h => h.sent);
      const recvData = history.map(h => h.received);

      if (chartInstance) {
        chartInstance.data.labels = labels;
        chartInstance.data.datasets[0].data = sentData;
        chartInstance.data.datasets[1].data = recvData;
        chartInstance.update();
        return;
      }

      chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: labels,
          datasets: [
            {
              label: 'Enviadas',
              data: sentData,
              backgroundColor: '#10b981',
              borderRadius: 6,
              barPercentage: 0.6,
            },
            {
              label: 'Respondidas',
              data: recvData,
              backgroundColor: '#2dd4bf',
              borderRadius: 6,
              barPercentage: 0.6,
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#0f172a',
              titleColor: '#f8fafc',
              bodyColor: '#cbd5e1',
              borderColor: '#334155',
              borderWidth: 1,
              padding: 10,
              boxPadding: 4,
            }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: '#94a3b8', font: { size: 11 } }
            },
            y: {
              beginAtZero: true,
              grid: { color: 'rgba(51, 65, 85, 0.4)' },
              ticks: { color: '#94a3b8', font: { size: 11 }, precision: 0 }
            }
          }
        }
      });
    }

    function renderRecentActivity(items) {
      const container = document.getElementById('recentActivityList');
      if (!items || items.length === 0) {
        container.innerHTML = '<div class="py-6 text-center text-xs text-slate-500">Nenhuma mensagem recente registrada.</div>';
        return;
      }

      container.innerHTML = items.map(m => {
        const isOut = m.direction === 'outbound';
        const icon = isOut ? 'fa-arrow-up-right-from-square text-emerald-400' : 'fa-reply text-teal-400';
        const dirLabel = isOut ? 'Enviada para' : 'Recebida de';
        const timeAgo = formatTimeAgo(m.timestamp);

        return \`
          <div class="py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-800/40 px-2 rounded-xl transition cursor-pointer" onclick="openChatModal('\${m.phone}')">
            <div class="flex items-center gap-3">
              <div class="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center">
                <i class="fa-solid \${icon}"></i>
              </div>
              <div>
                <div class="flex items-center gap-2">
                  <span class="font-bold text-slate-200">\${m.formattedPhone || m.phone}</span>
                  \${m.contactName ? \`<span class="text-slate-400">(\${m.contactName})</span>\` : ''}
                  <span class="text-[10px] text-slate-500">\${dirLabel}</span>
                </div>
                <p class="text-slate-400 text-xs truncate max-w-xs sm:max-w-md">\${escapeHtml(m.content)}</p>
              </div>
            </div>
            <span class="text-[11px] text-slate-500 whitespace-nowrap">\${timeAgo}</span>
          </div>
        \`;
      }).join('');
    }

    // Load Contacts
    async function loadContacts() {
      try {
        const res = await apiFetch(\`/admin/api/contacts?page=\${contactsPage}&search=\${encodeURIComponent(contactsSearch)}&status=\${contactsFilter}\`);
        if (!res.success) return;
        const d = res.data;

        document.getElementById('tabCountContacts').textContent = d.total;
        document.getElementById('contactsPaginationInfo').textContent = \`Mostrando \${d.contacts.length} de \${d.total} contatos\`;
        document.getElementById('contactsCurrentPage').textContent = d.page;

        document.getElementById('btnPrevContact').disabled = d.page <= 1;
        document.getElementById('btnNextContact').disabled = d.page >= d.totalPages;

        const tbody = document.getElementById('contactsTableBody');
        if (d.contacts.length === 0) {
          tbody.innerHTML = '<tr><td colspan="7" class="px-5 py-8 text-center text-slate-500">Nenhum número contatado encontrado com os filtros atuais.</td></tr>';
          return;
        }

        tbody.innerHTML = d.contacts.map(c => {
          const respBadge = c.hasResponded 
            ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">Respondeu ✅</span>'
            : '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-slate-400 border border-slate-700">Sem Resposta ⏳</span>';

          const rateColor = c.responseRate >= 50 ? 'text-emerald-400' : (c.responseRate > 0 ? 'text-amber-400' : 'text-slate-400');

          return \`
            <tr class="hover:bg-slate-800/40 transition">
              <td class="px-5 py-3 font-medium">
                <div class="text-white font-mono font-semibold">\${c.formattedPhone || c.phone}</div>
                <div class="text-slate-400 text-[11px]">\${c.name || 'Sem nome gravado'}</div>
              </td>
              <td class="px-4 py-3 font-semibold text-slate-200">\${c.totalSent}</td>
              <td class="px-4 py-3 font-semibold text-teal-300">\${c.totalReceived}</td>
              <td class="px-4 py-3 font-semibold \${rateColor}">\${c.responseRate}%</td>
              <td class="px-4 py-3">\${respBadge}</td>
              <td class="px-4 py-3 text-slate-400 max-w-xs truncate" title="\${escapeHtml(c.lastMessage)}">
                <span class="text-[10px] text-slate-500">\${c.lastDirection === 'outbound' ? '↗️ Enviada:' : '↙️ Recebida:'}</span> \${escapeHtml(c.lastMessage)}
              </td>
              <td class="px-5 py-3 text-right whitespace-nowrap">
                <button onclick="openChatModal('\${c.phone}')" class="bg-slate-800 hover:bg-slate-700 text-slate-200 px-2.5 py-1.5 rounded-lg border border-slate-700 font-medium mr-1.5 transition" title="Ver Histórico Completo">
                  <i class="fa-solid fa-comments"></i> Conversa
                </button>
                <button onclick="openSendModal('\${c.phone}')" class="bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 px-2.5 py-1.5 rounded-lg border border-emerald-500/30 font-medium transition" title="Enviar Nova Mensagem">
                  <i class="fa-solid fa-paper-plane"></i>
                </button>
              </td>
            </tr>
          \`;
        }).join('');

      } catch (err) {
        console.error('Falha ao carregar contatos:', err);
      }
    }

    function changeContactPage(delta) {
      contactsPage += delta;
      loadContacts();
    }

    let contactSearchTimer = null;
    function debounceFilterContacts() {
      clearTimeout(contactSearchTimer);
      contactSearchTimer = setTimeout(() => {
        contactsSearch = document.getElementById('contactSearchInput').value;
        contactsPage = 1;
        loadContacts();
      }, 350);
    }

    function filterContactsStatus(status) {
      contactsFilter = status;
      contactsPage = 1;
      document.querySelectorAll('.contact-filter-btn').forEach(btn => {
        btn.className = 'contact-filter-btn px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700 hover:text-slate-200';
      });
      const active = document.getElementById('contactFilter-' + status);
      if (active) {
        active.className = 'contact-filter-btn px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30';
      }
      loadContacts();
    }

    // Load Messages
    async function loadMessages() {
      try {
        const res = await apiFetch(\`/admin/api/messages?page=\${messagesPage}&direction=\${messagesDirection}&status=\${messagesStatus}&search=\${encodeURIComponent(messagesSearch)}\`);
        if (!res.success) return;
        const d = res.data;

        document.getElementById('tabCountMessages').textContent = d.total;
        document.getElementById('messagesPaginationInfo').textContent = \`Mostrando \${d.messages.length} de \${d.total} mensagens\`;
        document.getElementById('messagesCurrentPage').textContent = d.page;

        document.getElementById('btnPrevMsg').disabled = d.page <= 1;
        document.getElementById('btnNextMsg').disabled = d.page >= d.totalPages;

        const tbody = document.getElementById('messagesTableBody');
        if (d.messages.length === 0) {
          tbody.innerHTML = '<tr><td colspan="6" class="px-5 py-8 text-center text-slate-500">Nenhuma mensagem encontrada.</td></tr>';
          return;
        }

        tbody.innerHTML = d.messages.map(m => {
          const isOut = m.direction === 'outbound';
          const typeBadge = isOut 
            ? '<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Enviada ↗️</span>'
            : '<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-teal-500/20 text-teal-300 border border-teal-500/30">Recebida ↙️</span>';

          let statusBadge = '<span class="text-emerald-400 font-semibold">Sucesso</span>';
          if (m.status === 'FAILED') statusBadge = '<span class="text-rose-400 font-semibold" title="' + escapeHtml(m.error || '') + '">Falha ⚠️</span>';

          const timeFormatted = new Date(m.timestamp).toLocaleString('pt-BR');

          return \`
            <tr class="hover:bg-slate-800/40 transition">
              <td class="px-5 py-3 whitespace-nowrap text-slate-400 font-mono text-[11px]">\${timeFormatted}</td>
              <td class="px-4 py-3 whitespace-nowrap">\${typeBadge}</td>
              <td class="px-4 py-3 font-mono font-medium text-white">
                \${m.formattedPhone || m.phone}
                \${m.contactName ? \`<div class="text-[10px] text-slate-400 font-sans">\${m.contactName}</div>\` : ''}
              </td>
              <td class="px-4 py-3 max-w-sm truncate text-slate-300" title="\${escapeHtml(m.content)}">
                \${escapeHtml(m.content)}
              </td>
              <td class="px-4 py-3 whitespace-nowrap">\${statusBadge}</td>
              <td class="px-5 py-3 text-right whitespace-nowrap">
                <button onclick="openChatModal('\${m.phone}')" class="text-slate-400 hover:text-emerald-400 p-1.5 transition" title="Ver Conversa">
                  <i class="fa-solid fa-comments"></i>
                </button>
              </td>
            </tr>
          \`;
        }).join('');

      } catch (err) {
        console.error('Falha ao carregar mensagens:', err);
      }
    }

    function changeMessagePage(delta) {
      messagesPage += delta;
      loadMessages();
    }

    let msgSearchTimer = null;
    function debounceFilterMessages() {
      clearTimeout(msgSearchTimer);
      msgSearchTimer = setTimeout(() => {
        messagesSearch = document.getElementById('msgSearchInput').value;
        messagesPage = 1;
        loadMessages();
      }, 350);
    }

    function filterMessages() {
      messagesDirection = document.getElementById('msgDirectionFilter').value;
      messagesStatus = document.getElementById('msgStatusFilter').value;
      messagesPage = 1;
      loadMessages();
    }

    // Load Queue Status
    async function loadQueue() {
      try {
        const res = await apiFetch('/message/queue');
        if (!res.success) return;
        const q = res.data;

        document.getElementById('queueLengthVal').textContent = q.queueLength;
        document.getElementById('queueBatchVal').textContent = q.consecutiveSentInBatch + ' / ' + q.coolDownThreshold;

        const badge = document.getElementById('queueActiveBadge');
        if (q.isProcessing) {
          badge.className = 'text-xs px-2.5 py-0.5 rounded-full font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 animate-pulse';
          badge.textContent = 'Processando com Cadência Humana';
        } else {
          badge.className = 'text-xs px-2.5 py-0.5 rounded-full font-semibold bg-slate-800 text-slate-400 border border-slate-700';
          badge.textContent = 'Aguardando Novas Mensagens';
        }
      } catch (err) {}
    }

    async function clearSendingQueue() {
      if (!confirm('Deseja realmente cancelar e limpar todas as mensagens pendentes na fila?')) return;
      try {
        const res = await apiFetch('/admin/api/queue', { method: 'DELETE' });
        alert(res.message || 'Fila cancelada com sucesso!');
        loadQueue();
      } catch (e) {
        alert('Erro ao limpar fila.');
      }
    }

    // Chip Profile Selection
    function highlightActiveProfile(profile) {
      ['NEW_CHIP', 'WARMING', 'MATURE', 'CUSTOM'].forEach(p => {
        const el = document.getElementById('profileCard-' + p);
        if (!el) return;
        if (p === profile) {
          el.classList.add('border-emerald-500', 'bg-emerald-950/20', 'ring-1', 'ring-emerald-500/50');
          el.querySelector('button').className = 'mt-4 w-full py-1.5 text-xs font-semibold rounded bg-emerald-600 text-white pointer-events-none';
          el.querySelector('button').textContent = 'Perfil Ativo ✓';
        } else {
          el.classList.remove('border-emerald-500', 'bg-emerald-950/20', 'ring-1', 'ring-emerald-500/50');
          el.querySelector('button').className = 'mt-4 w-full py-1.5 text-xs font-semibold rounded bg-slate-700 text-slate-300 pointer-events-none';
          el.querySelector('button').textContent = 'Selecionar';
        }
      });
    }

    async function selectChipProfile(profile) {
      try {
        const res = await apiFetch('/admin/api/warmup/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile }),
        });
        if (res.success) {
          alert('Perfil atualizado com sucesso para: ' + profile);
          refreshAllData();
        }
      } catch (e) {
        alert('Erro ao atualizar perfil.');
      }
    }

    async function promptCustomLimit() {
      const val = prompt('Informe o limite diário de mensagens desejado para o chip (ex: 150):');
      if (!val) return;
      const num = parseInt(val, 10);
      if (isNaN(num) || num <= 0) {
        alert('Número inválido.');
        return;
      }
      try {
        const res = await apiFetch('/admin/api/warmup/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profile: 'CUSTOM', customLimit: num }),
        });
        if (res.success) {
          alert('Limite customizado configurado para ' + num + ' disparos diários.');
          refreshAllData();
        }
      } catch (e) {
        alert('Erro ao configurar limite personalizado.');
      }
    }

    // Modal Send Helpers
    function openSendModal(phone = '') {
      document.getElementById('modalSend').classList.remove('hidden');
      if (phone) {
        document.getElementById('sendPhone').value = phone;
      }
      updateSendPreview();
    }
    function closeSendModal() {
      document.getElementById('modalSend').classList.add('hidden');
    }

    function updateSendPreview() {
      const text = document.getElementById('sendMessageText').value;
      const nome = document.getElementById('sendVarNome').value || 'Cliente';
      const charCount = text.length;
      const estSeconds = Math.max(3, Math.min(8, Math.round(charCount / 35)));
      document.getElementById('sendCharCount').textContent = \`\${charCount} chars (~\${estSeconds}s digitação)\`;

      if (!text) {
        document.getElementById('sendLivePreview').textContent = 'Digite uma mensagem para pré-visualizar...';
        return;
      }

      // Quick client-side Spintax resolver
      let resolved = text.replace(/\\{([^{}]+)\\}/g, (match, choices) => {
        const parts = choices.split('|');
        return parts[Math.floor(Math.random() * parts.length)];
      });
      resolved = resolved.replace(/\\{\\{nome\\}\\}/g, nome);
      document.getElementById('sendLivePreview').textContent = resolved;
    }

    async function checkNumberBeforeSend() {
      const phone = document.getElementById('sendPhone').value.trim();
      const feedback = document.getElementById('sendPhoneCheckFeedback');
      if (!phone) {
        feedback.textContent = 'Informe um telefone primeiro.';
        feedback.className = 'text-[11px] text-amber-400 mt-1 block';
        return;
      }
      feedback.textContent = 'Consultando WhatsApp...';
      feedback.className = 'text-[11px] text-slate-400 mt-1 block';

      try {
        const res = await apiFetch('/admin/api/check-phone', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone }),
        });
        if (res.data && res.data.exists) {
          feedback.textContent = '✅ Número ativo no WhatsApp: ' + res.data.registeredJid;
          feedback.className = 'text-[11px] text-emerald-400 font-semibold mt-1 block';
        } else {
          feedback.textContent = '❌ Número NÃO possui WhatsApp registrado.';
          feedback.className = 'text-[11px] text-rose-400 font-semibold mt-1 block';
        }
      } catch (e) {
        feedback.textContent = 'Erro ao verificar número.';
        feedback.className = 'text-[11px] text-rose-400 mt-1 block';
      }
    }

    async function handleSendSubmit(e) {
      e.preventDefault();
      const phone = document.getElementById('sendPhone').value.trim();
      const message = document.getElementById('sendMessageText').value.trim();
      const nome = document.getElementById('sendVarNome').value.trim();
      const priority = document.getElementById('sendPriority').value;

      const btn = document.getElementById('btnSubmitSend');
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner animate-spin"></i> Enfileirando...';

      try {
        const res = await apiFetch('/admin/api/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone,
            message,
            variables: nome ? { nome } : undefined,
            priority,
          }),
        });

        alert('Mensagem aceita e agendada na fila anti-ban!');
        closeSendModal();
        document.getElementById('formSendMessage').reset();
        refreshAllData();
      } catch (err) {
        alert(err.message || 'Erro ao enviar mensagem.');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Enfileirar Disparo';
      }
    }

    // Modal Chat WhatsApp View
    async function openChatModal(phone) {
      activeChatPhone = phone;
      document.getElementById('modalChat').classList.remove('hidden');
      const feed = document.getElementById('chatMessagesFeed');
      feed.innerHTML = '<div class="text-center text-xs text-slate-500 py-10">Carregando conversa...</div>';

      try {
        const res = await apiFetch('/admin/api/conversation/' + encodeURIComponent(phone));
        if (!res.success) return;
        const d = res.data;

        document.getElementById('chatContactPhone').textContent = d.contact ? d.contact.formattedPhone : phone;
        document.getElementById('chatContactName').textContent = (d.contact && d.contact.name) ? d.contact.name : 'Contato';

        const badge = document.getElementById('chatResponseBadge');
        if (d.contact && d.contact.hasResponded) {
          badge.className = 'text-[10px] px-2 py-0.5 rounded-full font-semibold bg-emerald-500/20 text-emerald-400';
          badge.textContent = 'Respondeu (' + d.contact.totalReceived + ' msgs)';
        } else {
          badge.className = 'text-[10px] px-2 py-0.5 rounded-full font-semibold bg-slate-800 text-slate-400';
          badge.textContent = 'Aguardando Resposta';
        }

        if (d.messages.length === 0) {
          feed.innerHTML = '<div class="text-center text-xs text-slate-500 py-10">Nenhuma mensagem trocada ainda com este contato.</div>';
          return;
        }

        feed.innerHTML = d.messages.map(m => {
          const isOut = m.direction === 'outbound';
          const align = isOut ? 'justify-end' : 'justify-start';
          const bubble = isOut ? 'chat-bubble-out text-emerald-50' : 'chat-bubble-in text-slate-100';
          const time = new Date(m.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
          const checkIcon = isOut ? '<i class="fa-solid fa-check-double text-[10px] text-emerald-400 ml-1"></i>' : '';

          return \`
            <div class="flex \${align}">
              <div class="max-w-[75%] rounded-2xl px-4 py-2.5 shadow text-xs \${bubble}">
                <p class="whitespace-pre-wrap leading-relaxed">\${escapeHtml(m.content)}</p>
                <div class="mt-1 flex items-center justify-end gap-1 text-[10px] opacity-75">
                  <span>\${time}</span>
                  \${checkIcon}
                </div>
              </div>
            </div>
          \`;
        }).join('');

        feed.scrollTop = feed.scrollHeight;

      } catch (e) {
        feed.innerHTML = '<div class="text-center text-rose-400 text-xs py-10">Falha ao carregar histórico.</div>';
      }
    }

    function closeChatModal() {
      document.getElementById('modalChat').classList.add('hidden');
      activeChatPhone = null;
    }

    async function handleChatQuickReply(e) {
      e.preventDefault();
      const input = document.getElementById('chatQuickReplyInput');
      const text = input.value.trim();
      if (!text || !activeChatPhone) return;

      try {
        await apiFetch('/admin/api/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: activeChatPhone,
            message: text,
            priority: 'urgent', // Resposta direta vai como urgente
          }),
        });

        input.value = '';
        setTimeout(() => openChatModal(activeChatPhone), 800);
      } catch (err) {
        alert(err.message || 'Erro ao responder.');
      }
    }

    // Modal Check Phone
    function openCheckPhoneModal() {
      document.getElementById('modalCheckPhone').classList.remove('hidden');
      document.getElementById('checkPhoneResult').classList.add('hidden');
    }
    function closeCheckPhoneModal() {
      document.getElementById('modalCheckPhone').classList.add('hidden');
    }

    async function executeCheckNumber() {
      const phone = document.getElementById('checkPhoneInput').value.trim();
      const box = document.getElementById('checkPhoneResult');
      if (!phone) return;

      box.classList.remove('hidden');
      box.className = 'p-3 rounded-xl border mt-3 text-xs bg-slate-800 text-slate-300';
      box.textContent = 'Consultando rede do WhatsApp...';

      try {
        const res = await apiFetch('/admin/api/check-phone', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone }),
        });

        if (res.data && res.data.exists) {
          box.className = 'p-3 rounded-xl border mt-3 text-xs bg-emerald-950/30 border-emerald-500/50 text-emerald-300 font-semibold';
          box.innerHTML = '<i class="fa-solid fa-circle-check"></i> Número possui WhatsApp ativo!<br><span class="font-mono text-[11px] text-slate-300">JID: ' + res.data.registeredJid + '</span>';
        } else {
          box.className = 'p-3 rounded-xl border mt-3 text-xs bg-rose-950/30 border-rose-500/50 text-rose-300 font-semibold';
          box.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Número NÃO encontrado no WhatsApp. Evite disparar para este número.';
        }
      } catch (e) {
        box.className = 'p-3 rounded-xl border mt-3 text-xs bg-rose-950/30 border-rose-500/50 text-rose-300';
        box.textContent = 'Erro ao consultar WhatsApp.';
      }
    }

    // Modal QR Code
    let qrPollInterval = null;
    async function openQrModal() {
      document.getElementById('modalQr').classList.remove('hidden');
      loadQrCodeRaw();
      if (!qrPollInterval) {
        qrPollInterval = setInterval(loadQrCodeRaw, 4000);
      }
    }
    function closeQrModal() {
      document.getElementById('modalQr').classList.add('hidden');
      if (qrPollInterval) {
        clearInterval(qrPollInterval);
        qrPollInterval = null;
      }
    }

    async function loadQrCodeRaw() {
      const box = document.getElementById('qrCodeContainer');
      try {
        const res = await apiFetch('/auth/status');
        const st = res.data;
        if (st.state === 'CONNECTED') {
          box.innerHTML = '<div class="text-emerald-600 font-bold text-center py-6"><i class="fa-solid fa-circle-check text-3xl mb-2"></i><br>WhatsApp Conectado!</div>';
          return;
        }
        if (st.qrCodeDataUrl) {
          box.innerHTML = '<img src="' + st.qrCodeDataUrl + '" class="w-64 h-64 object-contain" alt="QR Code">';
        } else {
          box.innerHTML = '<div class="text-slate-600 text-xs py-8">Gerando QR Code...</div>';
        }
      } catch (e) {
        box.innerHTML = '<div class="text-rose-500 text-xs py-8">Erro ao buscar QR.</div>';
      }
    }

    // Utility Helpers
    function escapeHtml(text) {
      if (!text) return '';
      return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }

    function formatTimeAgo(isoString) {
      if (!isoString) return '';
      const date = new Date(isoString);
      const now = new Date();
      const diffSec = Math.floor((now - date) / 1000);

      if (diffSec < 60) return 'agora há pouco';
      if (diffSec < 3600) return 'há ' + Math.floor(diffSec / 60) + ' min';
      if (diffSec < 86400) return 'há ' + Math.floor(diffSec / 3600) + ' h';
      return date.toLocaleDateString('pt-BR');
    }

    // Bootstrap
    window.addEventListener('DOMContentLoaded', () => {
      const loggedUser = localStorage.getItem('viamessaging_username') || 'admin';
      const userEl = document.getElementById('headerUsername');
      if (userEl) userEl.textContent = loggedUser;

      refreshAllData();
      // Auto-refresh every 8 seconds
      refreshInterval = setInterval(() => {
        refreshAllData(false);
      }, 8000);
    });
  </script>
</body>
</html>
`;
}
