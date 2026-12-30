'use client';
import { useId, useState } from 'react';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import { Alert, Button } from './ui';
import { useAction } from '@/lib/hooks';

export type Field = {
  name: string; label: string;
  type?: 'text' | 'email' | 'password' | 'number' | 'textarea' | 'select' | 'checkbox' | 'multi' | 'list' | 'date' | 'datetime' | 'json' | 'file' | 'tel' | 'url';
  required?: boolean; options?: ([string, string] | string)[]; hint?: string; min?: number; max?: number; minLength?: number; maxLength?: number;
  nullable?: boolean; default?: any; match?: string; rows?: number; accept?: string; placeholder?: string; autoComplete?: string; suggest?: string[]; full?: boolean;
};

const pair = (o: any): [string, string] => (Array.isArray(o) ? [o[0], o[1]] : [o, String(o).replace(/_/g, ' ')]);

function toInput(f: Field, v: any) {
  v = v ?? f.default;
  if (f.type === 'checkbox') return !!v;
  if (f.type === 'multi') return Array.isArray(v) ? v : [];
  if (v === undefined || v === null) return '';
  if (f.type === 'list') return Array.isArray(v) ? v.join('\n') : String(v);
  if (f.type === 'json') return typeof v === 'string' ? v : JSON.stringify(v, null, 2);
  if (f.type === 'date') return String(v).slice(0, 10);
  if (f.type === 'datetime') {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  return String(v);
}

function check(f: Field, v: any, all: any): string {
  const empty = f.type === 'multi' ? !v.length : f.type === 'file' ? !v : f.type === 'checkbox' ? !v : !String(v).trim();
  if (empty) return f.required ? `${f.label} is required.` : '';
  if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Enter a valid email address.';
  if (f.type === 'number') {
    const n = Number(v);
    if (!Number.isFinite(n)) return 'Enter a number.';
    if (f.min !== undefined && n < f.min) return `Must be at least ${f.min}.`;
    if (f.max !== undefined && n > f.max) return `Must be at most ${f.max}.`;
  }
  if (f.minLength && v.length < f.minLength) return `Use at least ${f.minLength} characters.`;
  if (f.maxLength && v.length > f.maxLength) return `Use at most ${f.maxLength} characters.`;
  if (f.match && v !== all[f.match]) return 'The two entries do not match.';
  if (f.type === 'json') { try { JSON.parse(v); } catch { return 'This is not valid JSON.'; } }
  return '';
}

/** Converts form state to the request payload. Blank optional values are omitted (or null if nullable and editing). */
function toPayload(fields: Field[], values: any, editing: boolean) {
  const out: any = {};
  for (const f of fields) {
    if (f.match) continue;
    let v = values[f.name];
    if (f.type === 'checkbox') { out[f.name] = !!v; continue; }
    if (f.type === 'file') { if (v) out[f.name] = v; continue; }
    if (f.type === 'multi') { if (v.length || editing) out[f.name] = v; continue; }
    if (f.type !== 'password') v = String(v).trim();
    if (v === '') { if (f.nullable && editing) out[f.name] = null; continue; }
    if (f.type === 'number') v = Number(v);
    else if (f.type === 'list') v = v.split(/[\n,]/).map((s: string) => s.trim()).filter(Boolean);
    else if (f.type === 'json') v = JSON.parse(v);
    else if (f.type === 'datetime') v = new Date(v).toISOString();
    out[f.name] = v;
  }
  return out;
}

export function Form({ fields, initial, onSubmit, submitLabel = 'Save', success, resetOnSuccess, onSuccess, footer, secondary }: any) {
  const seed = () => Object.fromEntries(fields.map((f: Field) => [f.name, f.type === 'file' ? null : toInput(f, initial?.[f.name])]));
  const [values, setValues] = useState<any>(seed);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState('');
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [round, setRound] = useState(0);
  const action = useAction();
  const uid = useId();

  function set(name: string, v: any) {
    setValues((s: any) => ({ ...s, [name]: v }));
    setErrors((e) => ({ ...e, [name]: '' }));
    setDone('');
  }
  async function submit(e: any) {
    e.preventDefault();
    const next: Record<string, string> = {};
    // Fields added after mount (options loaded later) fall back to their blank value.
    const all = Object.fromEntries(fields.map((f: Field) => [f.name, values[f.name] ?? (f.type === 'file' ? null : toInput(f, initial?.[f.name]))]));
    fields.forEach((f: Field) => { const m = check(f, all[f.name], all); if (m) next[f.name] = m; });
    setErrors(next);
    if (Object.keys(next).length) { document.getElementById(`${uid}-${Object.keys(next)[0]}`)?.focus(); return; }
    let result: any;
    const ok = await action.run(async () => { result = await onSubmit(toPayload(fields, all, !!initial)); });
    if (ok) {
      if (success) setDone(success);
      if (resetOnSuccess) { setValues(seed()); setRound((r) => r + 1); }
      onSuccess?.(result);
    }
  }
  // Validation messages from the API usually begin with the property name.
  const apiError = (name: string) => action.error?.details.find((d) => d.toLowerCase().startsWith(name.toLowerCase() + ' '));

  return (
    <form className="form" onSubmit={submit} noValidate>
      {fields.map((f: Field) => {
        const id = `${uid}-${f.name}`;
        const type = f.type || 'text';
        const err = errors[f.name] || apiError(f.name);
        const v = values[f.name] ?? toInput(f, initial?.[f.name]);
        const common: any = { id, name: f.name, 'aria-invalid': !!err || undefined, 'aria-describedby': err ? `${id}-e` : f.hint ? `${id}-h` : undefined };
        const wide = f.full || ['textarea', 'multi', 'json', 'list'].includes(type);
        return (
          <div key={f.name} className={`field${wide ? ' full' : ''}${type === 'checkbox' ? ' check' : ''}`}>
            {type === 'checkbox' ? (
              <label><input type="checkbox" {...common} checked={!!v} onChange={(e) => set(f.name, e.target.checked)} /> <span>{f.label}{f.required ? ' *' : ''}</span></label>
            ) : (
              <>
                <label htmlFor={id}>{f.label}{f.required ? <em aria-hidden> *</em> : null}</label>
                {type === 'textarea' || type === 'json' || type === 'list' ? (
                  <textarea {...common} className={type === 'json' ? 'mono' : ''} rows={f.rows || 4} value={v} placeholder={f.placeholder} onChange={(e) => set(f.name, e.target.value)} />
                ) : type === 'select' ? (
                  <select {...common} value={v} onChange={(e) => set(f.name, e.target.value)}>
                    <option value="">Select…</option>
                    {(f.options || []).map((o) => { const [val, text] = pair(o); return <option key={val} value={val}>{text}</option>; })}
                  </select>
                ) : type === 'multi' ? (
                  <div className="checks" id={id} tabIndex={-1} role="group" aria-label={f.label}>
                    {(f.options || []).length === 0 ? <span className="muted">No options available.</span> : null}
                    {(f.options || []).map((o) => {
                      const [val, text] = pair(o);
                      return <label key={val} className="chip"><input type="checkbox" checked={v.includes(val)} onChange={(e) => set(f.name, e.target.checked ? [...v, val] : v.filter((x: string) => x !== val))} />{text}</label>;
                    })}
                  </div>
                ) : type === 'file' ? (
                  <input key={round} type="file" {...common} accept={f.accept} onChange={(e) => set(f.name, e.target.files?.[0] || null)} />
                ) : (
                  <span className="input-wrap">
                    <input {...common} type={type === 'password' ? (show[f.name] ? 'text' : 'password') : type === 'datetime' ? 'datetime-local' : type} value={v}
                      placeholder={f.placeholder} autoComplete={f.autoComplete} min={f.min} max={f.max} list={f.suggest ? `${id}-l` : undefined}
                      onChange={(e) => set(f.name, e.target.value)} />
                    {type === 'password' ? (
                      <button type="button" className="icon-btn" aria-label={show[f.name] ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => ({ ...s, [f.name]: !s[f.name] }))}>
                        {show[f.name] ? <FiEyeOff /> : <FiEye />}
                      </button>
                    ) : null}
                    {f.suggest ? <datalist id={`${id}-l`}>{f.suggest.map((s) => <option key={s} value={s} />)}</datalist> : null}
                  </span>
                )}
              </>
            )}
            {err ? <small className="error" id={`${id}-e`}>{err}</small> : f.hint ? <small id={`${id}-h`}>{f.hint}</small> : null}
          </div>
        );
      })}
      <div className="full">
        {action.error ? <Alert tone="bad">{action.error.message}</Alert> : null}
        {done ? <Alert tone="ok">{done}</Alert> : null}
        <div className="row">
          <Button type="submit" busy={action.busy}>{submitLabel}</Button>
          {secondary}
        </div>
        {footer}
      </div>
    </form>
  );
}

/** Compact filter bar used above lists. */
export function Filters({ values, onChange, fields }: any) {
  return (
    <div className="filters" role="search">
      {fields.map((f: any) => (
        <label key={f.name}>
          <span className="sr-only">{f.label}</span>
          {f.options ? (
            <select aria-label={f.label} value={values[f.name] || ''} onChange={(e) => onChange({ ...values, [f.name]: e.target.value, page: 1 })}>
              <option value="">{f.label}: all</option>
              {f.options.map((o: any) => { const [val, text] = pair(o); return <option key={val} value={val}>{text}</option>; })}
            </select>
          ) : (
            <input type={f.type || 'search'} aria-label={f.label} placeholder={f.label} value={values[f.name] || ''} onChange={(e) => onChange({ ...values, [f.name]: e.target.value, page: 1 })} />
          )}
        </label>
      ))}
    </div>
  );
}
