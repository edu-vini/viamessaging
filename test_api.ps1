# Script de Teste Rápido da ViAMessaging API no PowerShell
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$API_URL = "http://localhost:3333"
$API_KEY = "via_secret_token_123456"

$headers = @{
    "x-api-key" = $API_KEY
}

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "   TESTE DE STATUS DA VIAMESSAGING API   " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

# 1. Health check
Write-Host "`n1. Verificando Health Check..." -ForegroundColor Yellow
try {
    $health = Invoke-RestMethod -Uri "$API_URL/health" -Method Get
    Write-Host "Status: $($health.status) | WhatsApp State: $($health.whatsappState)" -ForegroundColor Green
} catch {
    Write-Host "Erro ao conectar na API: $_" -ForegroundColor Red
    exit 1
}

# 2. Status do WhatsApp
Write-Host "`n2. Verificando Status da Conexão WhatsApp..." -ForegroundColor Yellow
$status = Invoke-RestMethod -Uri "$API_URL/auth/status" -Method Get -Headers $headers
Write-Host "Estado: $($status.data.state)" -ForegroundColor Cyan
if ($status.data.state -eq "CONNECTED") {
    Write-Host "Conectado como: $($status.data.userName) ($($status.data.userJid))" -ForegroundColor Green
} elseif ($status.data.state -eq "SCAN_QR") {
    Write-Host "QR Code gerado! Abra http://localhost:3333/auth/qr no navegador para escanear." -ForegroundColor Magenta
} else {
    Write-Host "Aguardando inicialização..." -ForegroundColor DarkYellow
}

# 3. Estatísticas de Aquecimento e Anti-Ban
Write-Host "`n3. Verificando Saúde e Cotas de Aquecimento (Anti-Ban)..." -ForegroundColor Yellow
$antiban = Invoke-RestMethod -Uri "$API_URL/antiban/stats" -Method Get -Headers $headers
Write-Host "Perfil Atual: $($antiban.data.warmup.profile)" -ForegroundColor Cyan
Write-Host "Disparos Hoje: $($antiban.data.warmup.sentToday) / $($antiban.data.warmup.dailyLimit)" -ForegroundColor Cyan
Write-Host "Status de Saúde: $($antiban.data.warmup.healthStatus)" -ForegroundColor Green

Write-Host "`nPara enviar mensagens de teste com UTF-8 correto no PowerShell:" -ForegroundColor Yellow
Write-Host '$body = [System.Text.Encoding]::UTF8.GetBytes(''{"phone": "5511999998888", "message": "{Olá|Oi} {{nome}}, teste!", "variables": {"nome": "Teste"}}'')' -ForegroundColor Gray
Write-Host 'Invoke-RestMethod -Uri "http://localhost:3333/message/send" -Method Post -Headers $headers -ContentType "application/json; charset=utf-8" -Body $body' -ForegroundColor Gray
