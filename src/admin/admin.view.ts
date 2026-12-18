export function renderAdminHtml(): string {
  return `<!DOCTYPE html>
<html lang="pt-BR" class="h-full bg-slate-950 text-slate-100">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ViAMessaging - Painel Gerencial</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
  <style>
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-track { background: #0f172a; }
    ::-webkit-scrollbar-thumb { background: #334155; border-radius: 3px; }
    ::-webkit-scrollbar-thumb:hover { background: #475569; }
  </style>
</head>
<body class="h-full flex flex-col font-sans antialiased bg-slate-950">

  <!-- Toast Notification -->
  <div id="toast" class="fixed bottom-5 right-5 z-50 hidden transform transition-all duration-300 translate-y-4 opacity-0">
    <div id="toastBox" class="bg-slate-800 border border-slate-700 text-slate-100 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 text-sm">
      <i id="toastIcon" class="fa-solid fa-circle-check text-emerald-400"></i>
      <span id="toastMsg">Operação realizada com sucesso.</span>
    </div>
  </div>

  <!-- ========================================================= -->
  <!-- TELA 1: ADMIN - TODAS AS CONTAS DO SISTEMA                -->
  <!-- ========================================================= -->
  <div id="adminAccountsScreen" class="hidden min-h-screen flex flex-col">
    <header class="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-30">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-emerald-500/20">
            <i class="fa-brands fa-whatsapp"></i>
          </div>
          <div>
            <h1 class="text-base font-bold text-white leading-tight">ViAMessaging</h1>
            <p class="text-[11px] text-slate-400">Administração de Contas</p>
          </div>
        </div>

        <div class="flex items-center gap-3">
          <button onclick="openAccountModal()" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3.5 py-2 rounded-xl transition flex items-center gap-2 shadow-lg shadow-emerald-900/30">
            <i class="fa-solid fa-plus"></i> Nova Conta
          </button>
          <span id="adminHeaderUser" class="hidden sm:inline text-xs text-slate-400 px-2"></span>
          <button onclick="handleLogout()" class="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium px-3 py-2 rounded-xl border border-slate-700 transition flex items-center gap-1.5" title="Sair">
            <i class="fa-solid fa-right-from-bracket"></i>
            <span class="hidden sm:inline">Sair</span>
          </button>
        </div>
      </div>
    </header>

    <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div class="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 class="text-xl font-bold text-white">Contas Cadastradas</h2>
          <p class="text-xs text-slate-400 mt-1">Selecione qualquer conta para acessar o painel gerencial do número ou gerencie usuários e senhas de acesso.</p>
        </div>
        <button onclick="loadAccountsList()" class="bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs font-medium px-3 py-2 rounded-xl transition flex items-center gap-2 self-start sm:self-auto">
          <i class="fa-solid fa-rotate"></i> Atualizar
        </button>
      </div>

      <div id="accountsGrid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-xs text-slate-400">Carregando contas...</div>
      </div>
    </main>
  </div>

  <!-- ========================================================= -->
  <!-- TELA 2: PAINEL GERENCIAL DO NÚMERO (EXATAMENTE 3 ABAS)    -->
  <!-- ========================================================= -->
  <div id="accountPanelScreen" class="hidden min-h-screen flex flex-col">
    <header class="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-30">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <button id="btnBackToAccounts" onclick="backToAccounts()" class="hidden bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-700 transition flex items-center gap-1.5 shrink-0">
            <i class="fa-solid fa-arrow-left"></i>
            <span>Contas</span>
          </button>

          <div class="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-white font-bold text-lg shrink-0">
            <i class="fa-brands fa-whatsapp"></i>
          </div>

          <div class="min-w-0">
            <h1 id="panelAccountTitle" class="text-sm sm:text-base font-bold text-white truncate">Painel do Número</h1>
            <p id="panelAccountNumber" class="text-[11px] text-slate-400 truncate">Carregando...</p>
          </div>
        </div>

        <div class="flex items-center gap-2.5 shrink-0">
          <div id="waStatusBadge" class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-400 border border-slate-700 flex items-center gap-1.5">
            <span id="waStatusDot" class="w-2 h-2 rounded-full bg-slate-500"></span>
            <span id="waStatusText">Desconectado</span>
          </div>

          <span id="panelHeaderUser" class="hidden md:inline text-xs text-slate-400 px-1"></span>

          <button onclick="handleLogout()" class="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-700 transition flex items-center gap-1.5" title="Sair">
            <i class="fa-solid fa-right-from-bracket"></i>
            <span class="hidden sm:inline">Sair</span>
          </button>
        </div>
      </div>

      <!-- Navegação: 3 Abas -->
      <nav class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-6 border-t border-slate-800/70 text-xs font-semibold">
        <button onclick="switchTab('dashboard')" id="tabBtn-dashboard" class="tab-btn py-3 border-b-2 border-emerald-500 text-emerald-400 flex items-center gap-2 whitespace-nowrap transition">
          <i class="fa-solid fa-chart-column"></i> Dashboard
        </button>
        <button onclick="switchTab('contacts')" id="tabBtn-contacts" class="tab-btn py-3 border-b-2 border-transparent text-slate-400 hover:text-slate-200 flex items-center gap-2 whitespace-nowrap transition">
          <i class="fa-solid fa-user-group"></i> Pessoas
        </button>
        <button onclick="switchTab('settings')" id="tabBtn-settings" class="tab-btn py-3 border-b-2 border-transparent text-slate-400 hover:text-slate-200 flex items-center gap-2 whitespace-nowrap transition">
          <i class="fa-solid fa-sliders"></i> Configurações
        </button>
      </nav>
    </header>

    <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">

      <!-- =================================== -->
      <!-- ABA 1: DASHBOARD                    -->
      <!-- =================================== -->
      <div id="tab-dashboard" class="tab-content space-y-6">
        <!-- KPI Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>Enviadas Hoje</span>
              <i class="fa-solid fa-paper-plane text-emerald-400"></i>
            </div>
            <div id="kpiSentToday" class="text-2xl font-bold text-white mt-2">0</div>
            <p class="text-[11px] text-slate-400 mt-1">Total histórico: <span id="kpiTotalSent" class="text-slate-200 font-semibold">0</span></p>
          </div>

          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>Recebidas Hoje</span>
              <i class="fa-solid fa-inbox text-sky-400"></i>
            </div>
            <div id="kpiReceivedToday" class="text-2xl font-bold text-white mt-2">0</div>
            <p class="text-[11px] text-slate-400 mt-1">Total histórico: <span id="kpiTotalReceived" class="text-slate-200 font-semibold">0</span></p>
          </div>

          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>Média Diária (7 dias)</span>
              <i class="fa-solid fa-chart-line text-teal-400"></i>
            </div>
            <div class="text-lg font-bold text-white mt-2">
              <span id="kpiAvgSent" class="text-emerald-400">0</span> env / <span id="kpiAvgReceived" class="text-sky-400">0</span> rec
            </div>
            <p class="text-[11px] text-slate-400 mt-1">Proporção rec/env: <span id="kpiDialogRatio" class="text-slate-200 font-semibold">0.00</span></p>
          </div>

          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <div class="flex items-center justify-between text-xs text-slate-400">
              <span>Dia de Maior Movimento</span>
              <i class="fa-solid fa-calendar-week text-amber-400"></i>
            </div>
            <div id="kpiPeakWeekday" class="text-xl font-bold text-white mt-2 truncate">-</div>
            <p class="text-[11px] text-slate-400 mt-1">Taxa de resposta: <span id="kpiResponseRate" class="text-slate-200 font-semibold">0%</span></p>
          </div>
        </div>

        <!-- Gráfico por Dia da Semana -->
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 class="text-base font-bold text-white">Mensagens Recebidas e Enviadas por Dia da Semana</h2>
              <p class="text-xs text-slate-400 mt-0.5">Comparativo entre mensagens enviadas e recebidas.</p>
            </div>
            <div class="flex items-center gap-2 bg-slate-950 p-1 rounded-xl border border-slate-800 self-start sm:self-auto">
              <button onclick="setChartMode('7days')" id="chartMode-7days" class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white transition">Últimos 7 dias</button>
              <button onclick="setChartMode('weekday')" id="chartMode-weekday" class="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white transition">Seg a Dom (Total)</button>
            </div>
          </div>

          <div class="h-72 w-full">
            <canvas id="messagesChart"></canvas>
          </div>
        </div>

        <!-- Tabela Resumo por Dia da Semana -->
        <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div class="px-6 py-4 border-b border-slate-800">
            <h3 class="text-sm font-bold text-white">Resumo por Dia da Semana</h3>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-800/60 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                <tr>
                  <th class="px-6 py-3">Dia da Semana</th>
                  <th class="px-6 py-3">Enviadas</th>
                  <th class="px-6 py-3">Recebidas</th>
                  <th class="px-6 py-3">Total</th>
                </tr>
              </thead>
              <tbody id="weekdayTableBody" class="divide-y divide-slate-800 text-slate-300">
                <tr><td colspan="4" class="px-6 py-6 text-center text-slate-500">Carregando...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- =================================== -->
      <!-- ABA 2: PESSOAS QUE FALARAM COMIGO   -->
      <!-- =================================== -->
      <div id="tab-contacts" class="tab-content hidden space-y-4">
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-white">Pessoas que falaram comigo</h2>
            <p class="text-xs text-slate-400">Somente conversas individuais (grupos não são exibidos).</p>
          </div>
          <div class="relative w-full sm:w-80">
            <i class="fa-solid fa-magnifying-glass absolute left-3 top-3 text-slate-500 text-xs"></i>
            <input type="text" id="contactSearchInput" oninput="debounceLoadContacts()" placeholder="Buscar por nome ou número..." class="w-full bg-slate-800 border border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
          </div>
        </div>

        <div class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="bg-slate-800/60 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                <tr>
                  <th class="px-5 py-3">Pessoa / Número</th>
                  <th class="px-4 py-3">Recebidas</th>
                  <th class="px-4 py-3">Enviadas</th>
                  <th class="px-4 py-3">Última Mensagem</th>
                  <th class="px-4 py-3">Data</th>
                  <th class="px-5 py-3 text-right">Conversa</th>
                </tr>
              </thead>
              <tbody id="contactsTableBody" class="divide-y divide-slate-800 text-slate-300">
                <tr><td colspan="6" class="px-5 py-8 text-center text-slate-500">Carregando...</td></tr>
              </tbody>
            </table>
          </div>

          <div class="px-5 py-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
            <span id="contactsPaginationInfo">0 pessoas</span>
            <div class="flex items-center gap-2">
              <button onclick="changeContactPage(-1)" id="btnPrevContact" class="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-40">Anterior</button>
              <span id="contactsCurrentPage" class="font-mono text-slate-200">1</span>
              <button onclick="changeContactPage(1)" id="btnNextContact" class="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        </div>
      </div>

      <!-- =================================== -->
      <!-- ABA 3: CONFIGURAÇÕES DO NÚMERO      -->
      <!-- =================================== -->
      <div id="tab-settings" class="tab-content hidden space-y-6">
        <!-- Conexão WhatsApp -->
        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 class="text-base font-bold text-white">Conexão do WhatsApp</h2>
              <p id="settingsWaInfo" class="text-xs text-slate-400 mt-1">Verificando estado da conexão...</p>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" onclick="openQrModal(currentAccountId)" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 rounded-xl transition flex items-center gap-2">
                <i class="fa-solid fa-qrcode"></i> Conectar / QR Code
              </button>
              <button type="button" id="btnDisconnectWa" onclick="disconnectCurrentAccount()" class="hidden bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-semibold px-4 py-2 rounded-xl transition flex items-center gap-2">
                <i class="fa-solid fa-link-slash"></i> Desconectar
              </button>
            </div>
          </div>
        </div>

        <!-- Parâmetros do Número -->
        <form id="settingsForm" onsubmit="saveSettings(event)" class="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
          <div class="border-b border-slate-800 pb-4">
            <h2 class="text-base font-bold text-white">Parâmetros do Número</h2>
            <p class="text-xs text-slate-400 mt-0.5">Configure os parâmetros operacionais e anti-ban exclusivos deste número.</p>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Nome da Conta</label>
              <input type="text" id="setAccountName" required class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
            </div>

            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Webhook URL</label>
              <input type="url" id="setWebhookUrl" placeholder="https://seu-sistema.com/webhook" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
            </div>

            <div class="md:col-span-2">
              <label class="block text-slate-400 mb-1.5 font-medium">Chave de API (x-api-key)</label>
              <div class="flex gap-2">
                <input type="text" id="setApiKey" readonly class="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-slate-400 font-mono focus:outline-none">
                <button type="button" onclick="copyApiKey()" class="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3.5 py-2 rounded-xl transition shrink-0">
                  <i class="fa-regular fa-copy"></i> Copiar
                </button>
              </div>
            </div>
          </div>

          <div class="border-t border-slate-800 pt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Perfil de Aquecimento</label>
              <select id="setWarmupProfile" onchange="toggleCustomLimitField()" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
                <option value="NEW_CHIP">NEW_CHIP (20/dia)</option>
                <option value="WARMING">WARMING (60/dia)</option>
                <option value="MATURE">MATURE (200/dia)</option>
                <option value="CUSTOM">CUSTOM (Personalizado)</option>
              </select>
            </div>

            <div id="customLimitWrap" class="hidden">
              <label class="block text-slate-400 mb-1.5 font-medium">Limite Diário Personalizado</label>
              <input type="number" id="setCustomDailyLimit" min="1" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
            </div>

            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Delay Mínimo (segundos)</label>
              <input type="number" id="setMinDelay" min="1" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
            </div>

            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Delay Máximo (segundos)</label>
              <input type="number" id="setMaxDelay" min="1" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
            </div>

            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Pausa a cada (mensagens)</label>
              <input type="number" id="setCoolDownEvery" min="1" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
            </div>

            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Duração da pausa (minutos)</label>
              <input type="number" id="setCoolDownMinutes" min="1" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
            </div>

            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Simular Digitação</label>
              <select id="setSimulateTyping" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
                <option value="true">Ativado</option>
                <option value="false">Desativado</option>
              </select>
            </div>

            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Digitação Mín (seg)</label>
              <input type="number" id="setMinTyping" min="1" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
            </div>

            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Digitação Máx (seg)</label>
              <input type="number" id="setMaxTyping" min="1" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
            </div>

            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Sono Noturno</label>
              <select id="setNightSleepEnabled" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
                <option value="true">Ativado</option>
                <option value="false">Desativado</option>
              </select>
            </div>

            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Sono Início (hora 0-23)</label>
              <input type="number" id="setNightStart" min="0" max="23" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
            </div>

            <div>
              <label class="block text-slate-400 mb-1.5 font-medium">Sono Fim (hora 0-23)</label>
              <input type="number" id="setNightEnd" min="0" max="23" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
            </div>
          </div>

          <div class="pt-4 border-t border-slate-800 flex justify-end">
            <button type="submit" id="btnSaveSettings" class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-5 py-2.5 rounded-xl transition flex items-center gap-2 shadow-lg shadow-emerald-900/30">
              <i class="fa-solid fa-floppy-disk"></i> Salvar Configurações
            </button>
          </div>
        </form>
      </div>

    </main>
  </div>

  <!-- ========================================================= -->
  <!-- MODAL: CRIAR / EDITAR CONTA (ADMIN)                       -->
  <!-- ========================================================= -->
  <div id="modalAccount" class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm hidden flex items-center justify-center p-4">
    <div class="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
      <button onclick="closeAccountModal()" class="absolute top-4 right-4 text-slate-400 hover:text-white text-lg">
        <i class="fa-solid fa-xmark"></i>
      </button>

      <h3 id="modalAccountTitle" class="text-base font-bold text-white mb-4">Nova Conta</h3>

      <form id="accountForm" onsubmit="submitAccountForm(event)" class="space-y-4 text-xs">
        <input type="hidden" id="editAccountId">

        <div>
          <label class="block text-slate-400 mb-1 font-medium">Nome da Conta *</label>
          <input type="text" id="accName" required placeholder="Ex: Atendimento Comercial" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-slate-400 mb-1 font-medium">Usuário de Acesso</label>
            <input type="text" id="accUsername" placeholder="Ex: comercial" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
          </div>
          <div>
            <label class="block text-slate-400 mb-1 font-medium">Senha <span id="accPasswordHint" class="text-slate-500"></span></label>
            <input type="password" id="accPassword" placeholder="Mín. 4 caracteres" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
          </div>
        </div>

        <div>
          <label class="block text-slate-400 mb-1 font-medium">Webhook URL (opcional)</label>
          <input type="url" id="accWebhook" placeholder="https://seu-app.com/webhook" class="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-100 focus:outline-none focus:border-emerald-500">
        </div>

        <div id="accActiveWrap" class="hidden">
          <label class="flex items-center gap-2 cursor-pointer text-slate-300">
            <input type="checkbox" id="accActive" class="rounded bg-slate-800 border-slate-700 text-emerald-500">
            <span>Conta ativa</span>
          </label>
        </div>

        <div class="pt-2 flex justify-end gap-2">
          <button type="button" onclick="closeAccountModal()" class="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded-xl font-medium">Cancelar</button>
          <button type="submit" id="btnSaveAccount" class="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-xl font-semibold">Salvar</button>
        </div>
      </form>
    </div>
  </div>

  <!-- ========================================================= -->
  <!-- MODAL: QR CODE WHATSAPP                                   -->
  <!-- ========================================================= -->
  <div id="modalQr" class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm hidden flex items-center justify-center p-4">
    <div class="bg-slate-900 border border-slate-800 rounded-2xl max-w-sm w-full p-6 shadow-2xl relative text-center">
      <button onclick="closeQrModal()" class="absolute top-4 right-4 text-slate-400 hover:text-white text-lg">
        <i class="fa-solid fa-xmark"></i>
      </button>

      <h3 class="text-base font-bold text-white mb-2">Conectar WhatsApp</h3>
      <p class="text-xs text-slate-400 mb-4">Escaneie o QR Code com o WhatsApp do número desta conta.</p>

      <div id="qrBody" class="flex flex-col items-center justify-center min-h-[240px]">
        <div class="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    </div>
  </div>

  <!-- ========================================================= -->
  <!-- MODAL: CONVERSA COM PESSOA                                -->
  <!-- ========================================================= -->
  <div id="modalConversation" class="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm hidden flex items-center justify-center p-4">
    <div class="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl">
      <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h3 id="convTitle" class="text-sm font-bold text-white">Conversa</h3>
          <p id="convSubtitle" class="text-[11px] text-slate-400"></p>
        </div>
        <button onclick="closeConversationModal()" class="text-slate-400 hover:text-white text-lg">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
      <div id="convMessages" class="flex-1 overflow-y-auto p-5 space-y-3 text-xs"></div>
    </div>
  </div>

  <script>
    let sessionInfo = { role: 'admin', username: '', accountId: null };
    let currentAccountId = null;
    let currentTab = 'dashboard';
    let chartMode = '7days';
    let overviewData = null;
    let chartInstance = null;
    let contactPage = 1;
    let contactDebounce = null;
    let qrPollTimer = null;
    let qrTargetAccountId = null;
    let accountsCache = [];

    function showToast(msg, isError = false) {
      const toast = document.getElementById('toast');
      const icon = document.getElementById('toastIcon');
      const text = document.getElementById('toastMsg');
      text.textContent = msg;
      icon.className = isError
        ? 'fa-solid fa-circle-exclamation text-rose-400'
        : 'fa-solid fa-circle-check text-emerald-400';
      toast.classList.remove('hidden');
      requestAnimationFrame(() => {
        toast.classList.remove('translate-y-4', 'opacity-0');
      });
      setTimeout(() => {
        toast.classList.add('translate-y-4', 'opacity-0');
        setTimeout(() => toast.classList.add('hidden'), 300);
      }, 3000);
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function withAccount(url) {
      if (!currentAccountId) return url;
      const sep = url.includes('?') ? '&' : '?';
      return url + sep + 'accountId=' + encodeURIComponent(currentAccountId);
    }

    async function apiFetch(url, options = {}) {
      const res = await fetch(url, options);
      if (res.status === 401) {
        window.location.href = '/login';
        throw new Error('Não autorizado');
      }
      const data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.message || 'Erro na requisição');
      }
      return data;
    }

    async function handleLogout() {
      try {
        await fetch('/admin/api/logout', { method: 'POST' });
      } catch (_) {}
      localStorage.removeItem('viamessaging_session');
      localStorage.removeItem('viamessaging_username');
      localStorage.removeItem('viamessaging_role');
      localStorage.removeItem('viamessaging_account_id');
      window.location.href = '/login';
    }

    // =========================================================
    // BOOTSTRAP
    // =========================================================
    async function init() {
      try {
        const me = await apiFetch('/admin/api/me');
        sessionInfo = me.data;

        if (sessionInfo.role === 'account') {
          currentAccountId = sessionInfo.accountId;
          document.getElementById('btnBackToAccounts').classList.add('hidden');
          document.getElementById('panelHeaderUser').textContent = '@' + sessionInfo.username;
          showAccountPanel();
        } else {
          document.getElementById('adminHeaderUser').textContent = sessionInfo.username;
          document.getElementById('panelHeaderUser').textContent = sessionInfo.username;
          document.getElementById('btnBackToAccounts').classList.remove('hidden');

          const params = new URLSearchParams(window.location.search);
          const urlAcc = params.get('accountId');
          if (urlAcc) {
            currentAccountId = urlAcc;
            showAccountPanel();
          } else {
            showAccountsScreen();
          }
        }
      } catch (err) {
        console.error(err);
      }
    }

    function showAccountsScreen() {
      currentAccountId = null;
      const url = new URL(window.location.href);
      url.searchParams.delete('accountId');
      window.history.replaceState({}, '', url.toString());

      document.getElementById('accountPanelScreen').classList.add('hidden');
      document.getElementById('adminAccountsScreen').classList.remove('hidden');
      loadAccountsList();
    }

    function enterAccount(accountId) {
      currentAccountId = accountId;
      const url = new URL(window.location.href);
      url.searchParams.set('accountId', accountId);
      window.history.replaceState({}, '', url.toString());
      showAccountPanel();
    }

    function backToAccounts() {
      if (sessionInfo.role !== 'admin') return;
      showAccountsScreen();
    }

    function showAccountPanel() {
      document.getElementById('adminAccountsScreen').classList.add('hidden');
      document.getElementById('accountPanelScreen').classList.remove('hidden');
      switchTab('dashboard');
      refreshHeaderStatus();
    }

    // =========================================================
    // TELA DE CONTAS (ADMIN)
    // =========================================================
    async function loadAccountsList() {
      const grid = document.getElementById('accountsGrid');
      try {
        const res = await apiFetch('/accounts');
        accountsCache = res.data || [];

        if (accountsCache.length === 0) {
          grid.innerHTML = '<div class="col-span-full bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-xs text-slate-400">Nenhuma conta criada ainda. Clique em <strong>Nova Conta</strong> para começar.</div>';
          return;
        }

        grid.innerHTML = accountsCache.map(acc => {
          const wa = acc.whatsapp || {};
          const connected = wa.state === 'CONNECTED';
          const statusColor = connected
            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
            : (wa.state === 'QR_READY' || wa.state === 'CONNECTING'
              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              : 'bg-slate-800 text-slate-400 border-slate-700');
          const statusLabel = connected ? 'Conectado' : (wa.state === 'QR_READY' ? 'Aguardando QR' : 'Desconectado');
          const numberText = wa.userJid ? wa.userJid.split('@')[0].split(':')[0] : 'Sem número conectado';

          return \`
            <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-slate-700 transition">
              <div class="space-y-3">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h3 class="text-sm font-bold text-white truncate">\${escapeHtml(acc.name)}</h3>
                    <p class="text-[11px] text-slate-400 mt-0.5 truncate">
                      \${acc.username ? '<i class="fa-solid fa-user mr-1 text-emerald-400"></i>@' + escapeHtml(acc.username) : '<span class="text-slate-500">Sem usuário de acesso</span>'}
                    </p>
                  </div>
                  <span class="px-2.5 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 \${statusColor}">
                    \${statusLabel}
                  </span>
                </div>

                <div class="bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2 text-[11px] text-slate-300 flex items-center justify-between">
                  <span class="truncate"><i class="fa-brands fa-whatsapp text-emerald-400 mr-1.5"></i>\${escapeHtml(numberText)}</span>
                  \${!acc.active ? '<span class="text-rose-400 font-semibold">Inativa</span>' : ''}
                </div>
              </div>

              <div class="flex items-center gap-2 pt-2 border-t border-slate-800/80">
                <button onclick="enterAccount('\${acc.id}')" class="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold py-2 px-3 rounded-xl transition flex items-center justify-center gap-1.5">
                  <i class="fa-solid fa-arrow-right-to-bracket"></i> Entrar
                </button>
                <button onclick="openQrModal('\${acc.id}')" class="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs py-2 px-3 rounded-xl transition" title="Conectar WhatsApp">
                  <i class="fa-solid fa-qrcode"></i>
                </button>
                <button onclick="openEditAccountModal('\${acc.id}')" class="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs py-2 px-3 rounded-xl transition" title="Editar Conta">
                  <i class="fa-solid fa-pen"></i>
                </button>
                <button onclick="deleteAccount('\${acc.id}', '\${escapeHtml(acc.name)}')" class="bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-700 text-xs py-2 px-3 rounded-xl transition" title="Excluir Conta">
                  <i class="fa-solid fa-trash"></i>
                </button>
              </div>
            </div>
          \`;
        }).join('');
      } catch (err) {
        grid.innerHTML = '<div class="col-span-full bg-rose-500/10 border border-rose-500/30 rounded-2xl p-6 text-xs text-rose-300">Erro ao carregar contas: ' + escapeHtml(err.message) + '</div>';
      }
    }

    function openAccountModal() {
      document.getElementById('modalAccountTitle').textContent = 'Nova Conta';
      document.getElementById('editAccountId').value = '';
      document.getElementById('accName').value = '';
      document.getElementById('accUsername').value = '';
      document.getElementById('accPassword').value = '';
      document.getElementById('accPasswordHint').textContent = '';
      document.getElementById('accWebhook').value = '';
      document.getElementById('accActiveWrap').classList.add('hidden');
      document.getElementById('modalAccount').classList.remove('hidden');
    }

    function openEditAccountModal(id) {
      const acc = accountsCache.find(a => a.id === id);
      if (!acc) return;
      document.getElementById('modalAccountTitle').textContent = 'Editar Conta';
      document.getElementById('editAccountId').value = acc.id;
      document.getElementById('accName').value = acc.name || '';
      document.getElementById('accUsername').value = acc.username || '';
      document.getElementById('accPassword').value = '';
      document.getElementById('accPasswordHint').textContent = '(deixe vazio para manter)';
      document.getElementById('accWebhook').value = acc.webhookUrl || '';
      document.getElementById('accActive').checked = acc.active !== false;
      document.getElementById('accActiveWrap').classList.remove('hidden');
      document.getElementById('modalAccount').classList.remove('hidden');
    }

    function closeAccountModal() {
      document.getElementById('modalAccount').classList.add('hidden');
    }

    async function submitAccountForm(e) {
      e.preventDefault();
      const id = document.getElementById('editAccountId').value;
      const payload = {
        name: document.getElementById('accName').value.trim(),
        username: document.getElementById('accUsername').value.trim(),
        webhookUrl: document.getElementById('accWebhook').value.trim(),
      };
      const password = document.getElementById('accPassword').value;
      if (password) payload.password = password;
      if (id) payload.active = document.getElementById('accActive').checked;

      try {
        if (id) {
          await apiFetch('/accounts/' + encodeURIComponent(id), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          showToast('Conta atualizada com sucesso!');
        } else {
          await apiFetch('/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          showToast('Conta criada com sucesso!');
        }
        closeAccountModal();
        loadAccountsList();
      } catch (err) {
        showToast(err.message, true);
      }
    }

    async function deleteAccount(id, name) {
      if (!confirm('Tem certeza que deseja excluir a conta "' + name + '"?')) return;
      try {
        await apiFetch('/accounts/' + encodeURIComponent(id), { method: 'DELETE' });
        showToast('Conta excluída.');
        loadAccountsList();
      } catch (err) {
        showToast(err.message, true);
      }
    }

    // =========================================================
    // NAVEGAÇÃO DE ABAS DO PAINEL
    // =========================================================
    function switchTab(tab) {
      currentTab = tab;
      document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
      document.getElementById('tab-' + tab).classList.remove('hidden');

      document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('border-emerald-500', 'text-emerald-400');
        btn.classList.add('border-transparent', 'text-slate-400');
      });
      const activeBtn = document.getElementById('tabBtn-' + tab);
      activeBtn.classList.remove('border-transparent', 'text-slate-400');
      activeBtn.classList.add('border-emerald-500', 'text-emerald-400');

      if (tab === 'dashboard') loadDashboard();
      if (tab === 'contacts') loadContacts();
      if (tab === 'settings') loadSettings();
    }

    async function refreshHeaderStatus() {
      try {
        const res = await apiFetch(withAccount('/admin/api/settings'));
        const d = res.data;
        document.getElementById('panelAccountTitle').textContent = d.name || 'Painel do Número';
        const wa = d.whatsapp || {};
        const num = wa.userJid ? wa.userJid.split('@')[0].split(':')[0] : 'Número não conectado';
        document.getElementById('panelAccountNumber').textContent = num;

        const dot = document.getElementById('waStatusDot');
        const txt = document.getElementById('waStatusText');
        const badge = document.getElementById('waStatusBadge');
        if (wa.state === 'CONNECTED') {
          dot.className = 'w-2 h-2 rounded-full bg-emerald-400';
          txt.textContent = 'Conectado';
          badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5';
        } else if (wa.state === 'QR_READY' || wa.state === 'CONNECTING') {
          dot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-pulse';
          txt.textContent = 'Conectando';
          badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1.5';
        } else {
          dot.className = 'w-2 h-2 rounded-full bg-slate-500';
          txt.textContent = 'Desconectado';
          badge.className = 'px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-800 text-slate-400 border border-slate-700 flex items-center gap-1.5';
        }
      } catch (err) {
        console.error(err);
      }
    }

    // =========================================================
    // ABA 1: DASHBOARD
    // =========================================================
    async function loadDashboard() {
      try {
        const res = await apiFetch(withAccount('/admin/api/overview'));
        overviewData = res.data;

        document.getElementById('kpiSentToday').textContent = overviewData.sentToday ?? 0;
        document.getElementById('kpiTotalSent').textContent = overviewData.totalSent ?? 0;
        document.getElementById('kpiReceivedToday').textContent = overviewData.receivedToday ?? 0;
        document.getElementById('kpiTotalReceived').textContent = overviewData.totalReceived ?? 0;
        document.getElementById('kpiAvgSent').textContent = overviewData.avgSentPerDay ?? 0;
        document.getElementById('kpiAvgReceived').textContent = overviewData.avgReceivedPerDay ?? 0;
        document.getElementById('kpiDialogRatio').textContent = overviewData.dialogRatio ?? '0.00';
        document.getElementById('kpiPeakWeekday').textContent = overviewData.peakWeekday || '-';
        document.getElementById('kpiResponseRate').textContent = (overviewData.contactResponseRate ?? 0) + '%';

        renderChart();
        renderWeekdayTable();
      } catch (err) {
        showToast('Erro ao carregar dashboard: ' + err.message, true);
      }
    }

    function setChartMode(mode) {
      chartMode = mode;
      const btn7 = document.getElementById('chartMode-7days');
      const btnW = document.getElementById('chartMode-weekday');
      if (mode === '7days') {
        btn7.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white transition';
        btnW.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white transition';
      } else {
        btnW.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white transition';
        btn7.className = 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white transition';
      }
      renderChart();
    }

    function renderChart() {
      if (!overviewData) return;
      const ctx = document.getElementById('messagesChart').getContext('2d');

      let labels = [];
      let sent = [];
      let received = [];

      if (chartMode === '7days') {
        const list = overviewData.history7Days || [];
        labels = list.map(d => d.weekdayLabel || d.label);
        sent = list.map(d => d.sent);
        received = list.map(d => d.received);
      } else {
        const list = overviewData.weekdayStats || [];
        labels = list.map(d => d.shortName);
        sent = list.map(d => d.sent);
        received = list.map(d => d.received);
      }

      if (chartInstance) chartInstance.destroy();
      chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'Enviadas',
              data: sent,
              backgroundColor: 'rgba(16, 185, 129, 0.8)',
              borderColor: 'rgb(16, 185, 129)',
              borderWidth: 1,
              borderRadius: 6,
            },
            {
              label: 'Recebidas',
              data: received,
              backgroundColor: 'rgba(56, 189, 248, 0.8)',
              borderColor: 'rgb(56, 189, 248)',
              borderWidth: 1,
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: '#cbd5e1', font: { size: 12 } } },
          },
          scales: {
            x: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(51, 65, 85, 0.35)' } },
            y: { beginAtZero: true, ticks: { color: '#94a3b8', precision: 0 }, grid: { color: 'rgba(51, 65, 85, 0.35)' } },
          },
        },
      });
    }

    function renderWeekdayTable() {
      const tbody = document.getElementById('weekdayTableBody');
      const list = (overviewData && overviewData.weekdayStats) || [];
      if (list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="px-6 py-6 text-center text-slate-500">Sem dados disponíveis.</td></tr>';
        return;
      }
      tbody.innerHTML = list.map(row => \`
        <tr class="hover:bg-slate-800/40">
          <td class="px-6 py-3 font-medium text-white">\${escapeHtml(row.dayName)}</td>
          <td class="px-6 py-3 text-emerald-400 font-semibold">\${row.sent}</td>
          <td class="px-6 py-3 text-sky-400 font-semibold">\${row.received}</td>
          <td class="px-6 py-3 text-slate-200 font-bold">\${row.total}</td>
        </tr>
      \`).join('');
    }

    // =========================================================
    // ABA 2: PESSOAS QUE FALARAM COMIGO (SEM GRUPOS)
    // =========================================================
    function debounceLoadContacts() {
      clearTimeout(contactDebounce);
      contactDebounce = setTimeout(() => {
        contactPage = 1;
        loadContacts();
      }, 300);
    }

    function changeContactPage(delta) {
      contactPage = Math.max(1, contactPage + delta);
      loadContacts();
    }

    async function loadContacts() {
      const tbody = document.getElementById('contactsTableBody');
      const search = document.getElementById('contactSearchInput').value.trim();
      try {
        const url = withAccount('/admin/api/contacts?chatType=direct&status=responded&page=' + contactPage + '&limit=20&search=' + encodeURIComponent(search));
        const res = await apiFetch(url);
        const data = res.data;
        const contacts = data.contacts || [];

        document.getElementById('contactsPaginationInfo').textContent = data.total + ' pessoa(s)';
        document.getElementById('contactsCurrentPage').textContent = data.page + ' / ' + data.totalPages;
        document.getElementById('btnPrevContact').disabled = data.page <= 1;
        document.getElementById('btnNextContact').disabled = data.page >= data.totalPages;

        if (contacts.length === 0) {
          tbody.innerHTML = '<tr><td colspan="6" class="px-5 py-8 text-center text-slate-500">Nenhuma pessoa encontrada.</td></tr>';
          return;
        }

        tbody.innerHTML = contacts.map(c => {
          const dt = c.lastTimestamp ? new Date(c.lastTimestamp).toLocaleString('pt-BR') : '-';
          const displayName = c.name || 'Sem nome';
          return \`
            <tr class="hover:bg-slate-800/40">
              <td class="px-5 py-3">
                <div class="font-semibold text-white">\${escapeHtml(displayName)}</div>
                <div class="text-[11px] text-slate-400 font-mono">\${escapeHtml(c.formattedPhone || c.phone)}</div>
              </td>
              <td class="px-4 py-3 text-sky-400 font-semibold">\${c.totalReceived || 0}</td>
              <td class="px-4 py-3 text-emerald-400 font-semibold">\${c.totalSent || 0}</td>
              <td class="px-4 py-3 max-w-xs truncate text-slate-300">\${escapeHtml(c.lastMessage || '')}</td>
              <td class="px-4 py-3 text-slate-400 whitespace-nowrap">\${escapeHtml(dt)}</td>
              <td class="px-5 py-3 text-right">
                <button onclick="openConversation('\${escapeHtml(c.phone)}', '\${escapeHtml(displayName)}')" class="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3 py-1.5 rounded-lg text-[11px] font-medium transition">
                  Ver Conversa
                </button>
              </td>
            </tr>
          \`;
        }).join('');
      } catch (err) {
        tbody.innerHTML = '<tr><td colspan="6" class="px-5 py-8 text-center text-rose-400">Erro: ' + escapeHtml(err.message) + '</td></tr>';
      }
    }

    async function openConversation(phone, name) {
      document.getElementById('convTitle').textContent = name || phone;
      document.getElementById('convSubtitle').textContent = phone;
      const box = document.getElementById('convMessages');
      box.innerHTML = '<div class="text-center text-slate-400 py-8">Carregando mensagens...</div>';
      document.getElementById('modalConversation').classList.remove('hidden');

      try {
        const res = await apiFetch(withAccount('/admin/api/conversation/' + encodeURIComponent(phone)));
        const msgs = (res.data && res.data.messages) || [];
        if (msgs.length === 0) {
          box.innerHTML = '<div class="text-center text-slate-500 py-8">Nenhuma mensagem registrada.</div>';
          return;
        }
        box.innerHTML = msgs.map(m => {
          const isOut = m.direction === 'outbound';
          const dt = m.timestamp ? new Date(m.timestamp).toLocaleString('pt-BR') : '';
          return \`
            <div class="flex \${isOut ? 'justify-end' : 'justify-start'}">
              <div class="max-w-[80%] rounded-2xl px-3.5 py-2.5 \${isOut ? 'bg-emerald-600/25 border border-emerald-500/30 text-emerald-50' : 'bg-slate-800 border border-slate-700 text-slate-100'}">
                <p class="whitespace-pre-wrap break-words">\${escapeHtml(m.content)}</p>
                <p class="text-[10px] text-slate-400 mt-1 text-right">\${escapeHtml(dt)}</p>
              </div>
            </div>
          \`;
        }).join('');
        box.scrollTop = box.scrollHeight;
      } catch (err) {
        box.innerHTML = '<div class="text-center text-rose-400 py-8">Erro ao carregar conversa.</div>';
      }
    }

    function closeConversationModal() {
      document.getElementById('modalConversation').classList.add('hidden');
    }

    // =========================================================
    // ABA 3: CONFIGURAÇÕES DO NÚMERO
    // =========================================================
    function toggleCustomLimitField() {
      const val = document.getElementById('setWarmupProfile').value;
      const wrap = document.getElementById('customLimitWrap');
      if (val === 'CUSTOM') wrap.classList.remove('hidden');
      else wrap.classList.add('hidden');
    }

    async function loadSettings() {
      try {
        const res = await apiFetch(withAccount('/admin/api/settings'));
        const d = res.data;
        const ab = d.antiban || {};
        const wa = d.whatsapp || {};

        document.getElementById('setAccountName').value = d.name || '';
        document.getElementById('setWebhookUrl').value = d.webhookUrl || '';
        document.getElementById('setApiKey').value = d.apiKey || '';

        document.getElementById('setWarmupProfile').value = ab.warmupProfile || 'NEW_CHIP';
        document.getElementById('setCustomDailyLimit').value = ab.customDailyLimit || 20;
        toggleCustomLimitField();

        document.getElementById('setMinDelay').value = ab.minDelaySeconds ?? 15;
        document.getElementById('setMaxDelay').value = ab.maxDelaySeconds ?? 35;
        document.getElementById('setCoolDownEvery').value = ab.coolDownEveryN ?? 15;
        document.getElementById('setCoolDownMinutes').value = ab.coolDownMinutes ?? 4;
        document.getElementById('setSimulateTyping').value = String(ab.simulateTyping !== false);
        document.getElementById('setMinTyping').value = ab.minTypingSeconds ?? 3;
        document.getElementById('setMaxTyping').value = ab.maxTypingSeconds ?? 8;
        document.getElementById('setNightSleepEnabled').value = String(ab.nightSleepEnabled !== false);
        document.getElementById('setNightStart').value = ab.nightSleepStartHour ?? 22;
        document.getElementById('setNightEnd').value = ab.nightSleepEndHour ?? 8;

        const btnDisc = document.getElementById('btnDisconnectWa');
        const info = document.getElementById('settingsWaInfo');
        if (wa.state === 'CONNECTED') {
          const num = wa.userJid ? wa.userJid.split('@')[0].split(':')[0] : '';
          info.textContent = 'Conectado como ' + (wa.userName || 'WhatsApp') + (num ? ' (' + num + ')' : '');
          btnDisc.classList.remove('hidden');
        } else {
          info.textContent = 'Estado atual: ' + (wa.state || 'DISCONNECTED');
          btnDisc.classList.add('hidden');
        }
      } catch (err) {
        showToast('Erro ao carregar configurações: ' + err.message, true);
      }
    }

    async function saveSettings(e) {
      e.preventDefault();
      const payload = {
        name: document.getElementById('setAccountName').value.trim(),
        webhookUrl: document.getElementById('setWebhookUrl').value.trim(),
        antiban: {
          warmupProfile: document.getElementById('setWarmupProfile').value,
          customDailyLimit: parseInt(document.getElementById('setCustomDailyLimit').value || '20', 10),
          minDelaySeconds: parseInt(document.getElementById('setMinDelay').value || '15', 10),
          maxDelaySeconds: parseInt(document.getElementById('setMaxDelay').value || '35', 10),
          coolDownEveryN: parseInt(document.getElementById('setCoolDownEvery').value || '15', 10),
          coolDownMinutes: parseInt(document.getElementById('setCoolDownMinutes').value || '4', 10),
          simulateTyping: document.getElementById('setSimulateTyping').value === 'true',
          minTypingSeconds: parseInt(document.getElementById('setMinTyping').value || '3', 10),
          maxTypingSeconds: parseInt(document.getElementById('setMaxTyping').value || '8', 10),
          nightSleepEnabled: document.getElementById('setNightSleepEnabled').value === 'true',
          nightSleepStartHour: parseInt(document.getElementById('setNightStart').value || '22', 10),
          nightSleepEndHour: parseInt(document.getElementById('setNightEnd').value || '8', 10),
        },
      };

      try {
        await apiFetch(withAccount('/admin/api/settings'), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        showToast('Configurações salvas com sucesso!');
        refreshHeaderStatus();
      } catch (err) {
        showToast(err.message, true);
      }
    }

    function copyApiKey() {
      const val = document.getElementById('setApiKey').value;
      if (!val) return;
      navigator.clipboard.writeText(val);
      showToast('Chave de API copiada!');
    }

    async function disconnectCurrentAccount() {
      if (!confirm('Desconectar o WhatsApp desta conta?')) return;
      try {
        await apiFetch(withAccount('/admin/api/whatsapp/disconnect'), { method: 'POST' });
        showToast('WhatsApp desconectado.');
        loadSettings();
        refreshHeaderStatus();
      } catch (err) {
        showToast(err.message, true);
      }
    }

    // =========================================================
    // QR CODE MODAL
    // =========================================================
    function openQrModal(accountId) {
      qrTargetAccountId = accountId;
      document.getElementById('modalQr').classList.remove('hidden');
      pollQrStatus();
      clearInterval(qrPollTimer);
      qrPollTimer = setInterval(pollQrStatus, 3000);
    }

    function closeQrModal() {
      clearInterval(qrPollTimer);
      qrPollTimer = null;
      qrTargetAccountId = null;
      document.getElementById('modalQr').classList.add('hidden');
    }

    async function pollQrStatus() {
      if (!qrTargetAccountId) return;
      const body = document.getElementById('qrBody');
      try {
        const res = await apiFetch('/admin/api/whatsapp/connect?accountId=' + encodeURIComponent(qrTargetAccountId), {
          method: 'POST',
        });
        const wa = res.data || {};
        if (wa.state === 'CONNECTED') {
          body.innerHTML = '<div class="text-emerald-400 text-sm font-semibold py-6"><i class="fa-solid fa-circle-check text-3xl mb-3 block"></i>WhatsApp Conectado!</div>';
          clearInterval(qrPollTimer);
          if (currentAccountId) {
            refreshHeaderStatus();
            if (currentTab === 'settings') loadSettings();
          } else {
            loadAccountsList();
          }
        } else if (wa.qrCodeDataUrl) {
          body.innerHTML = '<div class="bg-white p-3 rounded-xl inline-block"><img src="' + wa.qrCodeDataUrl + '" class="w-56 h-56" alt="QR Code"></div>';
        } else {
          body.innerHTML = '<div class="py-8 text-xs text-slate-400"><div class="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>Aguardando geração do QR Code...</div>';
        }
      } catch (err) {
        body.innerHTML = '<div class="text-rose-400 text-xs py-6">' + escapeHtml(err.message) + '</div>';
      }
    }

    init();
  </script>
</body>
</html>`;
}
