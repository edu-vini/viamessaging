/**
 * Utilitário de sanitização e formatação de números telefônicos para o WhatsApp.
 */
export function sanitizePhoneNumber(input: string): string {
  // Remove tudo que não for dígito
  let digits = input.replace(/\D/g, '');

  // Caso o usuário passe sem DDI (Brasil: 10 ou 11 dígitos, ex: 11999998888 ou 1188887777)
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }

  return digits;
}

/**
 * Converte um número limpo para o formato de JID do WhatsApp
 * Exemplo: 5511999998888 -> 5511999998888@s.whatsapp.net
 */
export function formatToJid(phone: string): string {
  const clean = sanitizePhoneNumber(phone);
  if (clean.includes('@s.whatsapp.net') || clean.includes('@g.us')) {
    return clean;
  }
  return `${clean}@s.whatsapp.net`;
}

/**
 * Para números brasileiros, gera as variações possíveis (com e sem o 9º dígito),
 * pois contas antigas do WhatsApp ainda usam o identificador com 8 dígitos internamente.
 */
export function getBrazilianPhoneVariations(phone: string): string[] {
  const clean = sanitizePhoneNumber(phone);
  
  // Verifica se é Brasil (DDI 55)
  if (clean.startsWith('55') && (clean.length === 12 || clean.length === 13)) {
    const ddd = clean.substring(2, 4);
    const rest = clean.substring(4);

    if (rest.length === 9 && rest.startsWith('9')) {
      // Formato com 9 dígitos -> gera também a variação com 8
      const withEight = `55${ddd}${rest.substring(1)}`;
      return [`${clean}@s.whatsapp.net`, `${withEight}@s.whatsapp.net`];
    } else if (rest.length === 8) {
      // Formato com 8 dígitos -> gera também a variação com 9
      const withNine = `55${ddd}9${rest}`;
      return [`${clean}@s.whatsapp.net`, `${withNine}@s.whatsapp.net`];
    }
  }

  return [`${clean}@s.whatsapp.net`];
}

/**
 * Normaliza um JID de grupo do WhatsApp.
 * Se vier vazio, retorna ''. Se vier apenas o ID numérico/string sem '@', adiciona '@g.us'.
 */
export function normalizeGroupJid(groupJid?: string | null): string {
  const trimmed = (groupJid || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('@')) return trimmed;
  return `${trimmed}@g.us`;
}
