import { useState, type ChangeEvent, type FormEvent } from 'react';
import { FileUp, FlaskConical, GitFork, Plus, Sparkles } from 'lucide-react';
import { useWorkspace } from '../store/useWorkspace';

export function Sidebar() {
  const activeWorkspaceId = useWorkspace((s) => s.activeWorkspaceId);
  const selectedNodeId = useWorkspace((s) => s.selectedNodeId);
  const nodes = useWorkspace((s) => s.nodes);
  const addPaper = useWorkspace((s) => s.addPaper);
  const uploadPdf = useWorkspace((s) => s.uploadPdf);
  const loadDemo = useWorkspace((s) => s.loadDemo);
  const addNode = useWorkspace((s) => s.addNode);
  const replicateClaim = useWorkspace((s) => s.replicateClaim);
  const forkBranch = useWorkspace((s) => s.forkBranch);

  const [paperTitle, setPaperTitle] = useState('');
  const [paperText, setPaperText] = useState('');
  const [paperUrl, setPaperUrl] = useState('');

  const [nodeType, setNodeType] = useState('note');
  const [nodeTitle, setNodeTitle] = useState('');
  const [nodePreview, setNodePreview] = useState('');
  const [nodeLink, setNodeLink] = useState('');
  const [nodeTags, setNodeTags] = useState('');
  const [forkLr, setForkLr] = useState('');

  const selectedClaim = nodes.find((n) => n.id === selectedNodeId && n.type === 'claim');

  const handlePaperSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!paperText.trim() && !paperUrl.trim()) return;
    await addPaper({ title: paperTitle, text: paperText, url: paperUrl });
    setPaperTitle('');
    setPaperText('');
    setPaperUrl('');
  };

  const handlePdfChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    await uploadPdf(file);
  };

  const handleNodeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!nodeTitle.trim()) return;
    await addNode({
      type: nodeType,
      title: nodeTitle.trim(),
      preview: nodePreview.trim(),
      link: nodeLink.trim(),
      tags: nodeTags.trim(),
    });
    setNodeTitle('');
    setNodePreview('');
    setNodeLink('');
    setNodeTags('');
  };

  const disabled = !activeWorkspaceId;

  return (
    <aside className="flex w-72 shrink-0 flex-col gap-4 overflow-y-auto border-r border-[var(--line)] bg-[var(--panel)] p-3 text-sm">
      <section className="space-y-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[#e8a33d]">
          Ingest Papers
        </h2>
        <form onSubmit={(e) => void handlePaperSubmit(e)} className="space-y-1.5">
          <input
            value={paperTitle}
            onChange={(e) => setPaperTitle(e.target.value)}
            placeholder="Paper title"
            disabled={disabled}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[#e8a33d] focus:outline-none"
          />
          <textarea
            rows={3}
            value={paperText}
            onChange={(e) => setPaperText(e.target.value)}
            placeholder="Paste abstract or paper text"
            disabled={disabled}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[#e8a33d] focus:outline-none"
          />
          <input
            value={paperUrl}
            onChange={(e) => setPaperUrl(e.target.value)}
            placeholder="or arXiv URL (e.g. 2401.12345)"
            disabled={disabled}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[#e8a33d] focus:outline-none"
          />
          <button
            type="submit"
            disabled={disabled}
            className="w-full rounded-lg bg-[#e8a33d] px-3 py-1.5 text-xs font-semibold text-[#111] hover:opacity-90 disabled:opacity-50"
          >
            Add paper
          </button>
        </form>

        <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--mut)] hover:border-[#e8a33d] hover:text-[var(--tx)]">
          <FileUp className="h-3.5 w-3.5" />
          Upload PDF
          <input
            type="file"
            accept=".pdf"
            disabled={disabled}
            onChange={(e) => void handlePdfChange(e)}
            className="hidden"
          />
        </label>

        <button
          type="button"
          disabled={disabled}
          onClick={() => void loadDemo()}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs hover:border-[#e8a33d] disabled:opacity-50"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#e8a33d]" />
          Load demo papers
        </button>
      </section>

      <section className="space-y-2 border-t border-[var(--line)] pt-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[#e8a33d]">
          Manual Node
        </h2>
        <form onSubmit={(e) => void handleNodeSubmit(e)} className="space-y-1.5">
          <select
            aria-label="Node type"
            value={nodeType}
            onChange={(e) => setNodeType(e.target.value)}
            disabled={disabled}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[#e8a33d] focus:outline-none"
          >
            <option value="note">note</option>
            <option value="dataset">dataset</option>
            <option value="code">code</option>
            <option value="paper">paper</option>
            <option value="claim">claim</option>
          </select>
          <input
            value={nodeTitle}
            onChange={(e) => setNodeTitle(e.target.value)}
            placeholder="Node title"
            disabled={disabled}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[#e8a33d] focus:outline-none"
          />
          <textarea
            rows={2}
            value={nodePreview}
            onChange={(e) => setNodePreview(e.target.value)}
            placeholder="Content / summary"
            disabled={disabled}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[#e8a33d] focus:outline-none"
          />
          <input
            value={nodeLink}
            onChange={(e) => setNodeLink(e.target.value)}
            placeholder="Source URL (optional)"
            disabled={disabled}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[#e8a33d] focus:outline-none"
          />
          <input
            value={nodeTags}
            onChange={(e) => setNodeTags(e.target.value)}
            placeholder="Tags (comma separated)"
            disabled={disabled}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[#e8a33d] focus:outline-none"
          />
          <button
            type="submit"
            disabled={disabled}
            className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs hover:border-[#e8a33d] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add node
          </button>
        </form>
      </section>

      <section className="space-y-2 border-t border-[var(--line)] pt-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[#e8a33d]">
          Replication &amp; Branch
        </h2>
        <button
          type="button"
          disabled={disabled || !selectedClaim}
          onClick={() => selectedClaim && void replicateClaim(selectedClaim.id)}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs hover:border-[#e8a33d] disabled:opacity-40"
          title={selectedClaim ? 'Replicate selected claim' : 'Select a claim node first'}
        >
          <FlaskConical className="h-3.5 w-3.5 text-[#b392e8]" />
          Replicate selected claim
        </button>
        <div className="flex gap-1.5">
          <input
            value={forkLr}
            onChange={(e) => setForkLr(e.target.value)}
            placeholder="What-if lr (e.g. 0.1)"
            disabled={disabled}
            className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs focus:border-[#e8a33d] focus:outline-none"
          />
          <button
            type="button"
            disabled={disabled || !Number.isFinite(parseFloat(forkLr))}
            onClick={() => {
              const lr = parseFloat(forkLr);
              if (Number.isFinite(lr)) {
                void forkBranch(`lr=${lr}`, { lr });
                setForkLr('');
              }
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs hover:border-[#e8a33d] disabled:opacity-40"
          >
            <GitFork className="h-3.5 w-3.5" />
            Fork
          </button>
        </div>
      </section>
    </aside>
  );
}
