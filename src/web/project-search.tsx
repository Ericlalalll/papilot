import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ProjectSearchHit, ProjectSearchResult } from '../shared.ts';
import { PROJECT_QUERY_LIMIT } from '../project-search.ts';
import { Icon } from './icons.tsx';
import { t, tn } from './i18n.ts';
import './project-search.css';

type Api = <T>(route: string, body: unknown, signal: AbortSignal) => Promise<T>;

export function ProjectSearch({ api, projectId, version, dirty, onOpen, onClose }: {
  api: Api;
  projectId: string;
  version?: number;
  dirty?: boolean;
  onOpen: (hit: ProjectSearchHit) => void;
  onClose: () => void;
}) {
  const id = useId(), input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(''), [caseSensitive, setCaseSensitive] = useState(false);
  const [retry, setRetry] = useState(0);
  const [current, setCurrent] = useState<ProjectSearchHit | null>(null);
  const [result, setResult] = useState<ProjectSearchResult | 'error' | null>(null);
  useEffect(() => {
    setResult(null);
    setCurrent(null);
    if (!query) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const data = await api<ProjectSearchResult>('/projects/' + encodeURIComponent(projectId) + '/files/search', { query, caseSensitive }, controller.signal);
        if (!controller.signal.aborted) setResult(data);
      } catch {
        if (!controller.signal.aborted) setResult('error');
      }
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [api, projectId, query, caseSensitive, retry, version]);

  const groups = useMemo(() => {
    const files = new Map<string, ProjectSearchHit[]>();
    if (result && result !== 'error') for (const hit of result.hits) {
      if (!files.has(hit.file)) files.set(hit.file, []);
      files.get(hit.file)!.push(hit);
    }
    return files;
  }, [result]);

  return <search className="project-search" aria-label={t('Search project files')} onKeyDown={event => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    } else if (event.key === 'Enter' && event.target === input.current) {
      event.preventDefault();
      event.currentTarget.querySelector<HTMLButtonElement>('details[open] .project-search-hit')?.click();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const hits = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('details[open] .project-search-hit')];
      const index = hits.indexOf(event.target as HTMLButtonElement);
      if (index < 0 && event.target !== input.current) return;
      event.preventDefault();
      const next = event.key === 'ArrowDown' ? index + 1 : index === -1 ? hits.length - 1 : index - 1;
      (hits[next] ?? input.current)?.focus();
    }
  }}>
    <div className="project-search-header">
      <label htmlFor={id}>{t('Search project files')}</label>
      <button type="button" className="icon-button project-search-close" aria-label={t('Close project search')} title={t('Close project search')} onClick={onClose}><Icon name="close" size={15}/></button>
    </div>
    <div className="project-search-field">
      <Icon name="search" size={14}/>
      <input ref={input} type="search" id={id} autoFocus autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
        maxLength={PROJECT_QUERY_LIMIT} value={query} onChange={e => setQuery(e.target.value)}/>
      <button type="button" title={t('Match case')} aria-label={t('Match case')} aria-pressed={caseSensitive} onClick={() => setCaseSensitive(value => !value)}>Aa</button>
    </div>
    <div className="project-search-status" role="status">
      {!query ? t('Search saved LaTeX source files across this project.') : !result ? t('Searching…')
        : result === 'error' ? <>{t('Could not search project files.')} <button type="button" onClick={() => setRetry(n => n + 1)}>{t('Retry')}</button></>
        : <>
          {result.hits.length ? tn(result.hits.length, '{n} match', '{n} matches') + ' · ' + tn(groups.size, '{n} file', '{n} files') : !result.truncated && t('No matches')}
          {dirty && <div>{t('Search saved LaTeX source files across this project.')}</div>}
          {result.truncated && <div>{t('Partial results. Try a more specific search.')}</div>}
        </>}
    </div>
    <div className="project-search-results">
      {[...groups].map(([file, hits]) => <details open key={file}>
        <summary className="project-search-file"><Icon name="chevronRight" size={13}/><span dir="auto">{file}</span><small>{hits.length}</small></summary>
        {hits.map(hit => <button key={hit.line + '-' + hit.column} className="project-search-hit" type="button" aria-current={current === hit || undefined}
          onClick={() => { setCurrent(hit); onOpen(hit); }}>
          <span>{hit.line + 1}</span>
          <code dir="ltr">{hit.before.length > 24 ? '…' + Array.from(hit.before).slice(-24).join('') : hit.before}<mark>{hit.match}</mark>{hit.after.length > 40 ? Array.from(hit.after).slice(0, 40).join('') + '…' : hit.after}</code>
        </button>)}
      </details>)}
    </div>
  </search>;
}
