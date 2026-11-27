# 📱 ViAMessaging - WhatsApp Anti-Ban API

Uma API moderna, autônoma e gratuita baseada no protocolo WhatsApp Web (Multi-Device via Baileys), arquitetada especificamente com **mecanismos de proteção comportamental contra bloqueios (anti-ban)**, emulação de digitação humana, dispersão de hash via Spintax, controle de fluxo e esteira progressiva de aquecimento (warm-up) de números novos.

---

## ⚠️ Análise Crítica: O Mito do "Zero Ban" no WhatsApp Web

O WhatsApp (Meta) opera sistemas avançados de machine learning para identificar abuso e automação. **Não existe nenhuma biblioteca ou API no mundo que garanta 100% de imunidade a bloqueios se o comportamento for abusivo.**

### Por que números são bloqueados no WhatsApp?

1. **Denúncias e Bloqueios dos Usuários (O Fator #1 de Ban)**:
   - Quando alguém recebe uma mensagem de um número desconhecido, o WhatsApp exibe em destaque dois botões vermelhos: `[Bloquear]` e `[Denunciar]`.
   - Em chips novos, basta **3 a 5 denúncias em 24 a 48 horas** para a conta ser sumariamente banida pelos servidores da Meta.
2. **Cadência Mecânica e Disparos em Rajada (Bursting)**:
   - Enviar 30 mensagens por minuto ou usar intervalos milimetricamente fixos (ex: exatamente a cada 5 segundos) denuncia automação via detecção de desvio padrão zero.
3. **Assimetria Conversacional (Razão Inbound/Outbound)**:
   - Contas legítimas humanas conversam nos dois sentidos: enviam e recebem mensagens (razão próxima de 1:1). Contas de spam enviam 1.000 mensagens e recebem 2 respostas.
4. **Falta de Aquecimento do Chip (Maturação Zero)**:
   - Cadastrar um chip pré-pago virgem e disparar dezenas de mensagens no primeiro dia gera suspensão quase imediata.
5. **Hashes de Texto e Links Idênticos**:
   - Enviar exatamente a mesma frase para 200 pessoas gera a mesma impressão digital (hash) criptográfica e textual. O uso de encurtadores de links (bit.ly, etc.) aciona filtros severos.

---

## 🛡️ Como a ViAMessaging Protege seu Número

Nossa API foi construída com um **motor de segurança em camadas**:

| Camada de Proteção | Como Funciona |
| :--- | :--- |
| **Jitter Gaussiano Aleatório** | Pausa dinâmica entre 15s e 35s entre mensagens, variando os intervalos a cada disparo. |
| **Emulação de Presença Humana** | Envia o status `"digitando..."` (`composing`) proporcional ao tamanho do texto antes de disparar. |
| **Pausa de Resfriamento (Cool-down)** | A cada 15 mensagens enviadas, a fila pausa automaticamente por 4 minutos para quebrar padrões contínuos. |
| **Repouso Noturno (Sleep Mode)** | Pausa o processamento entre 22:00 e 08:00 para simular hábitos de sono humanos. |
| **Motor Spintax & Variação Anti-Hash** | Suporte a `{Olá\|Oi\|Tudo bem?}` e micro-marcadores invisíveis Unicode para que nenhuma mensagem tenha o mesmo hash. |
| **Esteira de Aquecimento (Warm-up Engine)** | Trava diária de segurança configurável por perfil de maturidade do chip (`NEW_CHIP`, `WARMING`, `MATURE`). |
| **Validação Prévia do Número** | Checa se o contato existe no WhatsApp (`onWhatsApp`) antes de enviar, evitando penalidades de entrega falha. |
| **Webhook de Diálogo Bilateral** | Recebe mensagens de resposta e contabiliza o índice de diálogo da conta para monitorar a saúde do chip. |

---

## 🚀 Como Iniciar

### 1. Clonar e Configurar Variáveis
Copie o arquivo de exemplo de ambiente:
```bash
cp .env.example .env
```
*(Opcional)* Edite o arquivo `.env` para ajustar sua chave `API_KEY` ou parâmetros de tempo da fila.

### 2. Subir o Serviço com Docker
```bash
docker compose up -d
```

### 3. Painel Administrativo & Conexão WhatsApp
Abra no seu navegador:
👉 **[http://localhost:3333/](http://localhost:3333/)** (Redireciona automaticamente para a tela de Login)  
👉 **[http://localhost:3333/login](http://localhost:3333/login)** (Tela de Login direto)  
👉 **[http://localhost:3333/admin](http://localhost:3333/admin)** (Painel Administrativo)  
👉 **[http://localhost:3333/auth/qr](http://localhost:3333/auth/qr)** (Página direta do QR Code)

**Credenciais Padrão de Acesso:**
* **Usuário:** `admin` *(configurável via `ADMIN_USERNAME` no `.env`)*
* **Senha:** `admin123` *(configurável via `ADMIN_PASSWORD` no `.env`)*

No **Painel Administrativo**, você pode:
- Acompanhar **quantas mensagens foram enviadas** (hoje e geral).
- Monitorar **quantas foram respondidas** e a **taxa de resposta (%)**.
- Visualizar **para quais números foram enviadas** com métricas detalhadas de cada contato.
- Abrir a visualização de **conversa estilo WhatsApp Web** de qualquer número.
- Enviar mensagens rápidas com pré-visualização em tempo real de Spintax e Variáveis.
- Verificar se qualquer número existe na rede do WhatsApp antes de disparar.
- Alternar o perfil de aquecimento (`NEW_CHIP`, `WARMING`, `MATURE`, `CUSTOM`) com 1 clique.
- Monitorar e pausar/limpar a fila de disparos anti-ban.
- Exportar contatos e histórico em arquivo CSV compatível com Excel.

> **Nota:** A sessão do WhatsApp é gravada na pasta `./data/sessions`, persistindo mesmo ao reiniciar ou recriar os containers Docker.

---

## 📚 Documentação dos Endpoints da API

Todas as rotas (exceto a interface web `/auth/qr` e `/health`) requerem o cabeçalho HTTP:
`x-api-key: via_secret_token_123456`

---

### 1. Enviar Mensagem (Fila Anti-Ban Inteligente)
Coloca a mensagem na fila de envio respeitando simulação de digitação, spintax e atrasos dinâmicos.

* **Endpoint:** `POST /message/send`
* **Exemplo de Body (JSON):**
```json
{
  "phone": "5511999998888",
  "message": "{Olá|Oi|Bom dia} {{nome}}! {Seu pedido|Sua solicitação} foi recebida com sucesso.",
  "variables": {
    "nome": "Carlos"
  },
  "priority": "normal"
}
```

* **Exemplo de Resposta:**
```json
{
  "success": true,
  "data": {
    "id": "msg_17125482910_a8bc1",
    "queued": true,
    "message": "Mensagem aceita e agendada na fila anti-ban com cadência humana."
  }
}
```

---

### 2. Verificar se Número Existe no WhatsApp
Valida se um número está registrado no WhatsApp antes de adicioná-lo a qualquer campanha.

* **Endpoint:** `POST /message/check-number`
* **Body:**
```json
{
  "phone": "5511999998888"
}
```
* **Resposta:**
```json
{
  "success": true,
  "data": {
    "inputPhone": "5511999998888",
    "exists": true,
    "registeredJid": "5511999998888@s.whatsapp.net"
  }
}
```

---

### 3. Consultar Status da Fila
Exibe a fila atual, total de mensagens pendentes e histórico recente.

* **Endpoint:** `GET /message/queue`
* **Resposta:**
```json
{
  "success": true,
  "data": {
    "isProcessing": true,
    "queueLength": 3,
    "pendingCount": 3,
    "consecutiveSentInBatch": 5,
    "coolDownThreshold": 15
  }
}
```

---

### 4. Consultar Saúde do Chip e Limites de Aquecimento
Exibe a cota diária utilizada, mensagens restantes hoje e a taxa de diálogo inbound/outbound.

* **Endpoint:** `GET /antiban/stats`
* **Resposta:**
```json
{
  "success": true,
  "data": {
    "warmup": {
      "date": "2026-11-08",
      "profile": "NEW_CHIP",
      "dailyLimit": 20,
      "sentToday": 4,
      "remainingToday": 16,
      "inboundReceivedToday": 2,
      "failedToday": 0,
      "inboundOutboundRatio": "0.50",
      "healthStatus": "EXCELENTE (Conversa bidirecional ativa)"
    }
  }
}
```

---

### 5. Alterar Perfil de Aquecimento do Chip
Permite subir de nível à medida que o chip envelhece:

* **Endpoint:** `POST /antiban/profile`
* **Body:**
```json
{
  "profile": "WARMING"
}
```
*Perfis disponíveis:* `NEW_CHIP` (máx 20/dia), `WARMING` (máx 60/dia), `MATURE` (máx 200/dia), `CUSTOM` (especificar `"customLimit": 50`).

---

### 6. Desconectar / Trocar de WhatsApp
Limpa a sessão atual e força a geração de um novo QR Code.

* **Endpoint:** `POST /auth/logout`

---

## 💡 Manual de Boas Práticas: Como Nunca Perder o Número

1. **Nunca faça disparos frios em massa (Cold Mass Outreach)**: Envie mensagens apenas para quem solicitou (opt-in explícito, confirmação de pedido, aviso de agendamento).
2. **Faça o cliente salvar seu contato**: Quando o usuário tem seu número salvo na agenda dele, o WhatsApp **não exibe o botão de Denunciar**.
3. **Responda aos clientes**: Estimule respostas com perguntas abertas (ex: *"Por favor, confirme se recebeu esta mensagem digitando 1"*). Quanto mais mensagens você receber, maior o trust score da sua conta na Meta.
4. **Respeite a esteira de aquecimento**:
   - **Semana 1:** Máximo de 15 a 20 mensagens/dia, converse com amigos e familiares.
   - **Semana 2:** Máximo de 40 a 60 mensagens/dia.
   - **Semana 3 em diante:** Aumente gradualmente até 150-200 mensagens/dia.
