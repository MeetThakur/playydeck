import { useState } from 'react';
import { Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { download, slug, toJson, toText } from '../lib/listIO';
import { useSavedLists, type SavedList, type SavedListStore } from '../lib/savedLists';
import { ConfirmButton } from './ui';
import { ListEditor } from './ListEditor';

/** Home-screen manager: create, edit, import, export and delete saved lists. */
export function SavedListsManager({ store }: { store?: SavedListStore }) {
  const { lists, refresh, store: s } = useSavedLists(store);
  const [editing, setEditing] = useState<SavedList | 'new' | null>(null);

  return (
    <section className="card flex flex-col gap-4" aria-labelledby="saved-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="saved-h" className="font-display text-2xl leading-none sm:text-3xl">
            Your saved lists
          </h2>
          <p className="mt-1 text-sm text-on-table-soft">Saved lists stay in this browser and don't sync to other devices.</p>
        </div>
        <button type="button" className="btn-secondary" onClick={() => setEditing('new')}>
          <Plus size={18} strokeWidth={2.8} />
          <span>New list</span>
        </button>
      </div>

      {lists.length === 0 ? (
        <p className="rounded-2xl bg-tray-2 px-4 py-5 text-sm text-on-table-soft">
          Nothing saved yet. Make a list of your own characters, inside jokes or anything else, and the host can play with it.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lists.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-tray-2 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold text-on-table">{l.name}</span>
                <span className="block text-sm text-on-table-soft">{l.items.length} items</span>
              </span>
              <button type="button" className="btn-ghost" onClick={() => setEditing(l)}>
                <Pencil size={16} strokeWidth={2.4} />
                <span>Edit</span>
              </button>
              <button
                type="button"
                className="btn-ghost"
                aria-label={`Export ${l.name} as JSON`}
                onClick={() => download(`${slug(l.name)}.json`, toJson(l.name, l.items), 'application/json')}
              >
                <Download size={16} strokeWidth={2.4} />
                <span>JSON</span>
              </button>
              <button
                type="button"
                className="btn-ghost"
                aria-label={`Export ${l.name} as text`}
                onClick={() => download(`${slug(l.name)}.txt`, toText(l.items), 'text/plain')}
              >
                <Download size={16} strokeWidth={2.4} />
                <span>Text</span>
              </button>
              <ConfirmButton
                label={
                  <>
                    <Trash2 size={16} strokeWidth={2.4} />
                    <span>Delete</span>
                  </>
                }
                className="btn-danger !min-h-10 !px-4 text-sm"
                title={`Delete “${l.name}”?`}
                body="This removes it from this browser. Export it first if you want a copy."
                confirmLabel="Delete"
                onConfirm={() => {
                  s.remove(l.id);
                  refresh();
                }}
              />
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <div className="rounded-3xl bg-tray-2 p-4 sm:p-5">
          <ListEditor
            key={editing === 'new' ? 'new' : editing.id}
            store={s}
            playerCount={2}
            initial={editing === 'new' ? null : editing}
            onSaved={refresh}
            onClose={() => setEditing(null)}
          />
        </div>
      )}
    </section>
  );
}
