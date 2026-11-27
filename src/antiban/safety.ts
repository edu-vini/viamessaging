/**
 * Módulo de Análise e Triagem de Segurança Anti-Spam
 * Identifica gatilhos textuais e de links que frequentemente disparam alertas
 * nos servidores de inteligência anti-abuso da Meta.
 */

const HIGH_RISK_KEYWORDS = [
  'renda extra',
  'ganhe dinheiro',
  'trabalhe em casa',
  'parabens voce foi selecionado',
  'parabéns você foi selecionado',
  'emprestimo liberado',
  'empréstimo liberado',
  'clique no link abaixo',
  'clique aqui para resgatar',
  'cartao de credito aprovado',
  'cartão de crédito aprovado',
  'urgente sua conta',
  'pix premiado',
  'urubu do pix',
];

const SUSPICIOUS_URL_SHORTENERS = [
  'bit.ly',
  'tinyurl.com',
  'cutt.ly',
  't.co',
  'is.gd',
  'goo.gl',
];

export interface SafetyCheckResult {
  safe: boolean;
  warnings: string[];
  riskScore: number; // 0 (muito seguro) a 100 (alto risco de ban)
}

export function evaluateMessageSafety(text: string): SafetyCheckResult {
  const warnings: string[] = [];
  let riskScore = 0;
  const lower = text.toLowerCase();

  // 1. Verificar palavras-chave perigosas
  for (const keyword of HIGH_RISK_KEYWORDS) {
    if (lower.includes(keyword)) {
      warnings.push(`Palavra-chave de alto risco de denúncia detectada: "${keyword}"`);
      riskScore += 35;
    }
  }

  // 2. Verificar encurtadores de link suspeitos
  for (const shortener of SUSPICIOUS_URL_SHORTENERS) {
    if (lower.includes(shortener)) {
      warnings.push(`Encurtador de URL suspeito detectado: "${shortener}". Provedores de e-mail e mensageiros bloqueiam rotineiramente.`);
      riskScore += 40;
    }
  }

  // 3. Proporção excessiva de CAIXA ALTA (Grito/Spam)
  const lettersOnly = text.replace(/[^a-zA-Z]/g, '');
  if (lettersOnly.length > 20) {
    const uppercaseLetters = text.replace(/[^A-Z]/g, '').length;
    const upperRatio = uppercaseLetters / lettersOnly.length;
    if (upperRatio > 0.6) {
      warnings.push('Mensagem contém mais de 60% de letras maiúsculas (Caixa Alta excessiva).');
      riskScore += 20;
    }
  }

  // 4. Quantidade excessiva de links
  const urlMatches = text.match(/https?:\/\/[^\s]+/g);
  if (urlMatches && urlMatches.length > 2) {
    warnings.push(`Mensagem contém múltiplos links (${urlMatches.length}). Contatos frios costumam denunciar.`);
    riskScore += 25;
  }

  return {
    safe: riskScore < 60,
    warnings,
    riskScore: Math.min(riskScore, 100),
  };
}
