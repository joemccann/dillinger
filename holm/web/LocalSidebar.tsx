import { useState } from 'react';
import { ChevronRight, FileText, Plus, Save, Trash2, X } from 'lucide-react';
import { DocumentList } from '@/components/sidebar/DocumentList';
import { useStore } from '@/stores/store';
import { useToast } from '@/components/ui/Toast';
import { useWorkspace, saveMember } from './memberWorkspace';
import { saveSession } from './session';

const action = 'flex w-full items-center justify-center gap-2 rounded px-4 py-2 font-medium transition-all enabled:hover:opacity-90 enabled:active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-plum';

interface Props {
  onClose: () => void;
  onDelete: (button: HTMLButtonElement) => void;
}

export function LocalSidebar({ onClose, onDelete }: Props) {
  const [expanded, setExpanded] = useState(true);
  const canDelete = useStore(s => s.documents.length > 1);
  const create = useStore(s => s.createDocument);
  const { notify } = useToast();
  async function handleSave() {
    if (useWorkspace.getState().member) { if (await saveMember()) notify('Saved to your account'); }
    else if (await saveSession()) notify('Documents saved');
  }
  return <>
    <div className="absolute inset-0 z-overlay bg-black/50 sm:hidden" aria-hidden="true" onClick={onClose} />
    <aside aria-label="Documents" className="absolute inset-y-0 left-0 z-overlay flex w-sidebar max-w-full shrink-0 flex-col bg-bg-sidebar pt-4 text-text-invert sm:static">
      <nav className="min-h-0 flex-1 overflow-auto px-4">
        <div className="flex items-center justify-between">
          <button aria-expanded={expanded} aria-controls="documents-panel" onClick={() => setExpanded(!expanded)}
            className="flex flex-1 items-center justify-between rounded py-2 text-xs uppercase tracking-wider text-text-muted focus-visible:ring-2 focus-visible:ring-plum">
            <span className="flex items-center gap-2"><FileText size={14} />Documents</span>
            <ChevronRight size={14} className={expanded ? 'rotate-90' : ''} />
          </button>
          <button className="grid min-h-11 min-w-11 place-items-center sm:hidden" aria-label="Close documents" onClick={onClose}><X size={18} /></button>
        </div>
        <div id="documents-panel" hidden={!expanded} className="ml-2 mt-1"><DocumentList /></div>
      </nav>
      <div className="space-y-3 border-t border-border-settings p-4">
        <button className={`${action} bg-plum text-bg-sidebar`} onClick={create}><Plus size={18} />New Document</button>
        <button className={`${action} bg-bg-button-save`} onClick={handleSave}><Save size={18} />Save Session</button>
        <button className={`${action} bg-red-600 disabled:cursor-not-allowed disabled:opacity-60`} disabled={!canDelete} onClick={e => onDelete(e.currentTarget)}><Trash2 size={18} />Delete Document</button>
      </div>
    </aside>
  </>;
}
