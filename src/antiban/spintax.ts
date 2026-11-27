/**
 * Processador de Spintax
 * Transforma padrões como "{Olá|Oi|Tudo bem?} {{nome}}, seu código é {{codigo}}."
 * em variações únicas para que cada mensagem tenha um hash SHA256 distinto,
 * evitando que os algoritmos de telemetria da Meta detectem mensagens em massa idênticas.
 */

export function parseSpintax(text: string, variables: Record<string, string> = {}): string {
  if (!text) return '';

  // 1. Substituir variáveis personalizadas, ex: {{nome}} ou {nome}
  let result = text;
  for (const [key, val] of Object.entries(variables)) {
    const regex = new RegExp(`\\{\\{?\\s*${key}\\s*\\}?}`, 'gi');
    result = result.replace(regex, val);
  }

  // 2. Resolver Spintax aninhado ou simples: {opção 1|opção 2|opção 3}
  const spintaxRegex = /\{([^{}]+)\}/g;
  while (spintaxRegex.test(result)) {
    result = result.replace(spintaxRegex, (_, match: string) => {
      const choices = match.split('|');
      const randomIndex = Math.floor(Math.random() * choices.length);
      return choices[randomIndex].trim();
    });
  }

  return result;
}

/**
 * Adiciona uma sutil micro-variação invisível de pontuação ou espaçamento
 * caso a mensagem não use spintax, garantindo que mesmo textos repetidos não sejam 100% idênticos em hash.
 */
export function addAntiHashJitter(text: string): string {
  // Array de espaços de largura zero e variações invisíveis Unicode
  const invisibleMarkers = [
    '\u200B', // Zero-width space
    '\u200C', // Zero-width non-joiner
    '\u200D', // Zero-width joiner
    ' ',      // Espaço normal no final
    '',       // Sem alteração
  ];

  const marker = invisibleMarkers[Math.floor(Math.random() * invisibleMarkers.length)];
  return `${text}${marker}`;
}
