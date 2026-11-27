import { useEffect, useState } from 'react';
import type { ShjLanguage, ShjToken } from '@speed-highlight/core';

const LANGUAGES = new Set<string>('asm bash c css csv diff docker go html http ini java js json lua make md py regex rs sql toml ts xml yaml'.split(' '));
const aliases: Record<string, string> = { javascript: 'js', jsx: 'js', typescript: 'ts', tsx: 'ts', python: 'py', sh: 'bash', shell: 'bash', yml: 'yaml', rust: 'rs' };
const color: Partial<Record<ShjToken, string>> = {
  kwd: 'text-violet-300', str: 'text-emerald-300', cmnt: 'text-slate-400',
  num: 'text-amber-300', bool: 'text-amber-300', func: 'text-sky-300',
  class: 'text-sky-300', type: 'text-sky-300', esc: 'text-amber-300',
};

export function DocCode({ code, language }: { code: string; language: string }) {
  const lang = aliases[language] ?? language;
  const [highlight, setHighlight] = useState<{ code: string; lang: string; tokens: Array<{ text: string; type?: ShjToken }> }>();
  useEffect(() => {
    if (!LANGUAGES.has(lang) || code.length > 20_000) return;
    let active = true;
    void import('@speed-highlight/core').then(async ({ tokenize }) => {
      const tokens: Array<{ text: string; type?: ShjToken }> = [];
      await tokenize(code, lang as ShjLanguage, (text, type) => tokens.push({ text, type }));
      if (active && tokens.map((token) => token.text).join('') === code) setHighlight({ code, lang, tokens });
    }).catch(() => { /* Plain text remains readable if the highlighter fails to load. */ });
    return () => { active = false; };
  }, [code, lang]);

  const tokens = highlight?.code === code && highlight.lang === lang ? highlight.tokens : null;
  return <pre><code>{tokens ? tokens.map(({ text, type }, index) => (
    <span key={index} className={type ? color[type] : undefined}>{text}</span>
  )) : code}</code></pre>;
}
