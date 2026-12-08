export type TokenKind =
  | "text"
  | "bold"
  | "unit"
  | "code"
  | "time"
  | "money"
  | "rut"
  | "status_ok"
  | "status_alert";

export interface ParsedToken {
  kind: TokenKind;
  value: string;
}

const TOKEN_PATTERN =
  /(\*\*[^*\n]+\*\*|\b(?:depto\.?|departamento|unidad)\s+\d+[A-Za-z0-9-]*\b|\$\s?\d{1,3}(?:\.\d{3})+(?:,\d+)?|\b\d{1,2}\.\d{3}\.\d{3}-[\dkK]\b|\b\d{7,8}-[\dkK]\b|\b[a-z]{2,4}\d{3,6}\b|\b\d{1,2}:\d{2}(?:\s?[-–]\s?\d{1,2}:\d{2})?\b)/gi;

export function parseAssistantTokens(text: string): ParsedToken[] {
  const result: ParsedToken[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(TOKEN_PATTERN.source, TOKEN_PATTERN.flags);

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      result.push({ kind: "text", value: text.slice(lastIndex, match.index) });
    }
    const token = match[0];

    if (token.startsWith("**") && token.endsWith("**")) {
      const inner = token.slice(2, -2);
      if (/^\d{2,4}[A-Za-z]?$/.test(inner.trim())) {
        result.push({ kind: "unit", value: inner });
      } else if (
        /^(ingres[oó]|lleg[oó]|disponible|reservado|vigente|pagado)$/i.test(
          inner.trim(),
        )
      ) {
        result.push({ kind: "status_ok", value: inner });
      } else if (
        /^(cancelad[oa]|ocupad[oa]|pendiente|moros[oa]|bloquead[oa])$/i.test(
          inner.trim(),
        )
      ) {
        result.push({ kind: "status_alert", value: inner });
      } else {
        result.push({ kind: "bold", value: inner });
      }
    } else if (/^(?:depto\.?|departamento|unidad)\s+/i.test(token)) {
      result.push({ kind: "unit", value: token });
    } else if (token.startsWith("$")) {
      result.push({ kind: "money", value: token });
    } else if (/^\d{1,2}:\d{2}/.test(token)) {
      result.push({ kind: "time", value: token });
    } else if (/^\d[\d.]*-[\dkK]$/.test(token)) {
      result.push({ kind: "rut", value: token });
    } else if (/^[a-z]{2,4}\d{3,6}$/i.test(token)) {
      result.push({ kind: "code", value: token });
    } else {
      result.push({ kind: "text", value: token });
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    result.push({ kind: "text", value: text.slice(lastIndex) });
  }

  return result;
}
