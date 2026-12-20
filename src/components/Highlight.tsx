import type { ReactNode } from 'react';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function freeTerms(query: string): string[] {
  const tokens = query.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
  const terms: string[] = [];
  for (let token of tokens) {
    token = token.replace(/^"|"$/g, '').trim();
    if (!token || token.startsWith('-') || token.includes(':')) continue;
    if (token.length >= 1) terms.push(token);
  }
  return terms;
}

export function Highlight({ text, terms }: { text: string; terms: string[] }) {
  const value = text || '';
  const cleaned = terms.map((term) => term.trim()).filter((term) => term.length > 0);
  if (cleaned.length === 0 || !value) return <>{value}</>;
  const pattern = new RegExp(`(${cleaned.map(escapeRegex).join('|')})`, 'ig');
  const parts = value.split(pattern);
  const nodes: ReactNode[] = parts.map((part, index) => {
    if (!part) return null;
    const isMatch = cleaned.some((term) => term.toLowerCase() === part.toLowerCase());
    return isMatch ? <mark key={index} className="hl">{part}</mark> : <span key={index}>{part}</span>;
  });
  return <>{nodes}</>;
}
