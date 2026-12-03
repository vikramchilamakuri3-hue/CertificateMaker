import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Copy, Eye, LayoutTemplate, Pencil, Plus, Trash2,
} from 'lucide-react';
import {
  Badge, Button, Card, EmptyState, Modal, PageHeader, Skeleton,
} from '../components/ui';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import CertificateDocument from '../components/certificate/CertificateDocument';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';
import { normaliseConfig, DESIGN_PRESETS } from '../lib/designPresets';

const SAMPLE = {
  student_name: 'Aarav Sharma',
  student_id: 'STU-2026-001',
  course_name: 'B.Tech Computer Science',
  certificate_title: 'Certificate of Achievement',
  organization_name: 'Your Organization',
  issue_date: '04 Dec 2026',
  certificate_id: 'CERT-2026-000001',
  grade: 'A+',
};

export default function Templates() {
  const { organizationId, organization, caps } = useAuth();
  const toast = useToast();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewing, setPreviewing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const data = await db.fetchTemplates(organizationId);
        if (alive) setTemplates(data);
      } catch (err) {
        if (alive) setError(err.message || 'Could not load templates.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [organizationId, reloadKey]);

  const reload = () => setReloadKey((k) => k + 1);

  const duplicate = async (template) => {
    setBusy(true);
    try {
      await db.duplicateTemplate(template.id, { organizationId, userId: undefined });
      toast.success('Template duplicated.');
      reload();
    } catch (err) {
      toast.error(err.message || 'Could not duplicate the template.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await db.deleteTemplate(deleting.id);
      toast.success('Template deleted.');
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error(err.message || 'Could not delete the template.');
    } finally {
      setBusy(false);
    }
  };

  const cards = useMemo(
    () => templates.map((t) => ({ ...t, config: normaliseConfig(t.design_config) })),
    [templates]
  );

  return (
    <div>
      <PageHeader
        title="Certificate templates"
        description="Design once, issue many times. Six professional designs are available to start from."
        actions={
          caps.manageTemplates && (
            <Link to="/app/templates/new" className="btn btn-primary">
              <Plus className="h-4 w-4" /> New template
            </Link>
          )
        }
      />

      {error && (
        <Card className="mb-4 border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/60">
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
        </Card>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} pad={false}>
              <Skeleton className="h-44 w-full rounded-b-none" />
              <div className="space-y-2 p-4">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </Card>
          ))}
        </div>
      ) : cards.length === 0 ? (
        <Card>
          <EmptyState
            icon={LayoutTemplate}
            title="No templates yet"
            description="Create your first template — start from a professional preset and customise the colours, fonts and wording."
            action={
              caps.manageTemplates && (
                <Link to="/app/templates/new" className="btn btn-primary btn-sm">
                  <Plus className="h-4 w-4" /> New template
                </Link>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((template) => (
            <Card key={template.id} pad={false} className="overflow-hidden transition hover:shadow-pop">
              <div className="pointer-events-none select-none overflow-hidden border-b border-line bg-surface2 p-2">
                <div className="mx-auto" style={{ width: 300 }}>
                  <CertificateDocument
                    config={template.config}
                    values={{ ...SAMPLE, organization_name: organization?.name || SAMPLE.organization_name }}
                    logoUrl={template.config.logoUrl || organization?.logo_url}
                    width={300}
                    showWatermark
                  />
                </div>
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{template.name}</p>
                    <p className="mt-0.5 text-xs text-muted">{template.category}</p>
                  </div>
                  <Badge tone={template.is_active === false ? 'slate' : 'green'}>
                    {template.is_active === false ? 'Inactive' : 'Active'}
                  </Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  <Button variant="secondary" size="sm" icon={Eye} onClick={() => setPreviewing(template)}>Preview</Button>
                  {caps.manageTemplates && (
                    <Link to={`/app/templates/${template.id}`} className="btn btn-secondary btn-sm">
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Link>
                  )}
                  {caps.manageTemplates && (
                    <Button variant="ghost" size="sm" icon={Copy} onClick={() => duplicate(template)} disabled={busy}>
                      Duplicate
                    </Button>
                  )}
                  {caps.deleteTemplates && (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      className="text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      onClick={() => setDeleting(template)}
                    >
                      Delete
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(previewing)}
        onClose={() => setPreviewing(null)}
        size="full"
        title={previewing?.name}
        description={previewing?.category}
      >
        {previewing && (
          <div className="mx-auto" style={{ maxWidth: 900 }}>
            <CertificateDocument
              config={previewing.config}
              values={{ ...SAMPLE, organization_name: organization?.name || SAMPLE.organization_name }}
              logoUrl={previewing.config.logoUrl || organization?.logo_url}
              width={860}
            />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        busy={busy}
        danger
        confirmLabel="Delete template"
        title="Delete this template?"
        description={
          deleting
            ? `"${deleting.name}" will be deleted. Certificates already issued keep their design snapshot, so they stay valid.`
            : ''
        }
      />
    </div>
  );
}

export { DESIGN_PRESETS };
