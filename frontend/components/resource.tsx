'use client';
import { useState } from 'react';
import { FiPlus } from 'react-icons/fi';
import { api } from '@/lib/api';
import { asList } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import { ActionButton, Async, Button, Card, Modal, Pagination, Table, useToast } from './ui';
import { Filters, Form } from './form';

/**
 * Generic admin list with optional create / edit / remove, driven entirely by documented endpoints.
 * A capability only appears when its path is supplied.
 */
export function Resource({ list, paged = true, filters, columns, noun, createPath, createFields, updatePath, editFields, fetchOne, initial, toBody, remove, rowActions, search, empty, limit = 15 }: any) {
  const [f, setF] = useState<any>({ page: 1 });
  const { page, q: term, ...rest } = f;
  const query = { ...rest, ...(paged ? { page, limit } : {}) };
  const q = useApi(list, query);
  const [editing, setEditing] = useState<any>(null);
  const [opening, setOpening] = useState('');
  const toast = useToast();

  async function edit(row: any) {
    if (!fetchOne) return setEditing(row);
    setOpening(row.id);
    try { setEditing(await api(fetchOne(row))); } catch (e: any) { toast(e.message, 'bad'); } finally { setOpening(''); }
  }
  const save = (row: any) => async (values: any) => {
    const body = toBody ? await toBody(values, row) : values;
    await api(row ? updatePath(row) : createPath, { method: row ? 'PATCH' : 'POST', body });
  };
  const after = () => { toast(`${noun} saved.`); setEditing(null); q.reload(); };
  const hasActions = updatePath || remove || rowActions;
  const cols = hasActions ? [...columns, {
    header: 'Actions',
    cell: (row: any) => (
      <div className="row tight">
        {rowActions?.(row, q.reload)}
        {updatePath ? <Button size="sm" variant="secondary" busy={opening === row.id} onClick={() => edit(row)}>Edit</Button> : null}
        {remove && (!remove.when || remove.when(row)) ? (
          <ActionButton variant="danger" confirm={remove.confirm} run={() => api(remove.path(row), { method: 'DELETE' })} success={`${noun}: ${remove.label.toLowerCase()} done.`} onDone={q.reload}>{remove.label}</ActionButton>
        ) : null}
      </div>
    ),
  }] : columns;

  return (
    <Card>
      <div className="toolbar">
        {filters || search ? <Filters values={f} onChange={setF} fields={[...(search ? [{ name: 'q', label: 'Filter this list' }] : []), ...(filters || [])]} /> : <span />}
        {createPath ? <Button onClick={() => setEditing('new')}><FiPlus /> New {noun.toLowerCase()}</Button> : null}
      </div>
      <Async q={q}>
        {(data: any) => {
          let rows = asList(data);
          if (term) rows = rows.filter((r) => JSON.stringify(r).toLowerCase().includes(String(term).toLowerCase()));
          return (
            <>
              <Table rows={rows} columns={cols} empty={empty} />
              <Pagination meta={data?.meta} page={page} onPage={(p: number) => setF({ ...f, page: p })} />
            </>
          );
        }}
      </Async>
      {editing ? (
        <Modal wide title={editing === 'new' ? `New ${noun.toLowerCase()}` : `Edit ${noun.toLowerCase()}`} onClose={() => setEditing(null)}>
          <Form
            fields={editing === 'new' ? createFields : editFields || createFields}
            initial={editing === 'new' ? undefined : initial ? initial(editing) : editing}
            onSubmit={save(editing === 'new' ? null : editing)} onSuccess={after}
            secondary={<Button variant="ghost" onClick={() => setEditing(null)}>Close</Button>}
          />
        </Modal>
      ) : null}
    </Card>
  );
}
