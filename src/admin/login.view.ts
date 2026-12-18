export function renderLoginHtml(): string {
  return `<!DOCTYPE html>
<html lang="pt-BR" class="h-full bg-slate-950 text-slate-100">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Login - ViAMessaging Admin</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
</head>
<body class="h-full flex items-center justify-center font-sans antialiased bg-slate-950 relative overflow-hidden p-4">

  <!-- Background decorative light orbs -->
  <div class="absolute -top-40 -left-40 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
  <div class="absolute -bottom-40 -right-40 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none"></div>

  <!-- Login Card -->
  <div class="w-full max-w-md bg-slate-900/90 border border-slate-800/90 backdrop-blur-xl rounded-3xl p-8 shadow-2xl shadow-black/60 relative z-10">
    
    <!-- Branding -->
    <div class="text-center mb-8">
      <div class="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center shadow-lg shadow-emerald-500/20 text-white font-bold text-3xl mx-auto mb-4">
        <i class="fa-brands fa-whatsapp"></i>
      </div>
      <h1 class="text-2xl font-black text-white tracking-tight">ViAMessaging</h1>
      <p class="text-xs text-slate-400 mt-1">Painel Administrativo & Gestão de Disparos</p>
    </div>

    <!-- Error Alert Box -->
    <div id="errorAlert" class="hidden mb-5 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5 animate-pulse">
      <i class="fa-solid fa-circle-exclamation text-rose-400 text-sm"></i>
      <span id="errorMessage">Usuário ou senha incorretos.</span>
    </div>

    <!-- Login Form -->
    <form id="loginForm" onsubmit="handleLogin(event)" class="space-y-4">
      
      <!-- Username -->
      <div>
        <label for="username" class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
          Usuário
        </label>
        <div class="relative">
          <span class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500 text-sm">
            <i class="fa-solid fa-user"></i>
          </span>
          <input 
            type="text" 
            id="username" 
            name="username" 
            required 
            autofocus
            placeholder="Seu usuário" 
            class="w-full bg-slate-800/80 border border-slate-700/80 rounded-xl pl-10 pr-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
          >
        </div>
      </div>

      <!-- Password -->
      <div>
        <label for="password" class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
          Senha
        </label>
        <div class="relative">
          <span class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500 text-sm">
            <i class="fa-solid fa-lock"></i>
          </span>
          <input 
            type="password" 
            id="password" 
            name="password" 
            required 
            placeholder="••••••••" 
            class="w-full bg-slate-800/80 border border-slate-700/80 rounded-xl pl-10 pr-10 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
          >
          <button 
            type="button" 
            onclick="togglePasswordVisibility()" 
            class="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-500 hover:text-slate-300 text-sm transition"
            title="Mostrar/Ocultar Senha"
          >
            <i id="passwordToggleIcon" class="fa-solid fa-eye"></i>
          </button>
        </div>
      </div>

      <!-- Remember Me -->
      <div class="flex items-center justify-between text-xs text-slate-400 pt-1">
        <label class="flex items-center gap-2 cursor-pointer select-none">
          <input type="checkbox" id="rememberMe" checked class="rounded bg-slate-800 border-slate-700 text-emerald-500 focus:ring-emerald-500 focus:ring-offset-slate-900 w-3.5 h-3.5">
          <span>Lembrar meu acesso</span>
        </label>
      </div>

      <!-- Submit Button -->
      <button 
        type="submit" 
        id="btnLoginSubmit"
        class="w-full mt-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-xs py-3 rounded-xl shadow-lg shadow-emerald-900/30 flex items-center justify-center gap-2 transition duration-200"
      >
        <span>Acessar Painel</span>
        <i class="fa-solid fa-arrow-right"></i>
      </button>

    </form>

    <!-- Footer Security Note -->
    <div class="mt-8 pt-5 border-t border-slate-800/80 text-center">
      <p class="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
        <i class="fa-solid fa-shield-halved text-emerald-500/80"></i>
        <span>Acesso protegido com autenticação e sessão criptografada</span>
      </p>
    </div>

  </div>

  <script>
    function togglePasswordVisibility() {
      const input = document.getElementById('password');
      const icon = document.getElementById('passwordToggleIcon');
      if (input.type === 'password') {
        input.type = 'text';
        icon.className = 'fa-solid fa-eye-slash';
      } else {
        input.type = 'password';
        icon.className = 'fa-solid fa-eye';
      }
    }

    async function handleLogin(e) {
      e.preventDefault();
      const usernameInput = document.getElementById('username');
      const passwordInput = document.getElementById('password');
      const btn = document.getElementById('btnLoginSubmit');
      const errorBox = document.getElementById('errorAlert');
      const errorMsg = document.getElementById('errorMessage');

      errorBox.classList.add('hidden');
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-circle-notch animate-spin"></i><span>Autenticando...</span>';

      try {
        const res = await fetch('/admin/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: usernameInput.value.trim(),
            password: passwordInput.value,
          }),
        });

        const data = await res.json();

        if (res.ok && data.success) {
          // Salva token no cookie e localStorage
          document.cookie = 'viamessaging_session=' + encodeURIComponent(data.token) + '; path=/; max-age=604800; SameSite=Lax';
          localStorage.setItem('viamessaging_session', data.token);
          localStorage.setItem('viamessaging_username', data.user || '');
          localStorage.setItem('viamessaging_role', data.role || 'admin');
          if (data.accountId) {
            localStorage.setItem('viamessaging_account_id', data.accountId);
          } else {
            localStorage.removeItem('viamessaging_account_id');
          }

          btn.innerHTML = '<i class="fa-solid fa-check"></i><span>Conectado! Redirecionando...</span>';
          setTimeout(() => {
            window.location.href = '/admin';
          }, 350);
        } else {
          errorMsg.textContent = data.message || 'Usuário ou senha incorretos.';
          errorBox.classList.remove('hidden');
          passwordInput.value = '';
          passwordInput.focus();
        }
      } catch (err) {
        errorMsg.textContent = 'Erro de conexão com o servidor.';
        errorBox.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<span>Acessar Painel</span><i class="fa-solid fa-arrow-right"></i>';
      }
    }
  </script>
</body>
</html>`;
}
