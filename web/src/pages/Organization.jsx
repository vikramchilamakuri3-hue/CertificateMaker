import { useEffect, useRef, useState } from 'react';
import { Building2, Globe, Image as ImageIcon, Save, Upload, X } from 'lucide-react';
import {
  Badge, Button, Card, CardHeader, Field, Input, PageHeader, Select, Skeleton, Textarea,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as db from '../lib/db';

export default function Organization() {
  const { organization, organizationId, refresh, caps, isSuperAdmin } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', address: '', website: '', logo_url: '' });
  const [settings, setSettings] = useState({
    certificate_prefix: 'CERT', verification_base_url: '', default_template_id: '',
  });
  const [templates, setTemplates] = useState([]);
  const logoRef = useRef(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        const [settingsRow, templateRows] = await Promise.all([
          db.fetchOrgSettings(organizationId),
          db.fetchTemplates(organizationId),
        ]);
        if (!alive) return;
        setSettings({
          certificate_prefix: settingsRow.certificate_prefix || 'CERT',
          verification_base_url: settingsRow.verification_base_url || '',
          default_template_id: settingsRow.default_template_id || '',
        });
        setTemplates(templateRows);
      } catch {
        /* defaults already set */
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [organizationId]);

  useEffect(() => {
    if (organization) {
      setForm({
        name: organization.name || '',
        address: organization.address || '',
        website: organization.website || '',
        logo_url: organization.logo_url || '',
      });
    }
  }, [organization]);

  const uploadLogo = async (file) => {
    try {
      const url = await db.uploadImage(file, 'organization-logos');
      setForm((current) => ({ ...current, logo_url: url }));
      toast.success('Logo uploaded. Save to apply it.');
    } catch (err) {
      toast.error(err.message || 'Could not upload the logo.');
    }
  };

  const save = async (event) => {
    event.preventDefault();
    setError('');
    if (!form.name.trim()) {
      setError('Organization name is required.');
      return;
    }
    setSaving(true);
    try {
      await db.saveOrganization(organizationId, form);
      await db.saveOrgSettings(organizationId, {
        ...settings,
        default_template_id: settings.default_template_id || null,
        notify_on_generation: true,
        notify_on_revocation: true,
        notify_on_bulk: true,
      });
      await refresh();
      toast.success('Organization updated.');
    } catch (err) {
      setError(err.message || 'Could not save the organization.');
    } finally {
      setSaving(false);
    }
  };

  if (!organizationId) {
    return (
      <Card>
        <p className="text-sm text-muted">No organization is linked to your account yet.</p>
      </Card>
    );
  }

  return (
    <div>
      <PageHeader
        title="Organization"
        description="Branding and certificate defaults. These details appear on every certificate you issue."
        actions={<Badge tone="brand">{organization?.is_active === false ? 'Inactive' : 'Active'}</Badge>}
      />

      {loading ? (
        <Skeleton className="h-80" />
      ) : (
        <form onSubmit={save} className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="Organization details" description="Shown in the certificate header and on the public verification page." />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Organization name" required className="sm:col-span-2">
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Sunrise Institute of Technology" />
              </Field>
              <Field label="Website" hint="Include https://">
                <Input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://example.edu" />
              </Field>
              <Field label="Address" className="sm:col-span-2">
                <Textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} rows={2} placeholder="MG Road, Bengaluru 560001" />
              </Field>
            </div>

            <div className="divider" />

            <CardHeader title="Certificate defaults" description="Used when generating certificates." />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Certificate ID prefix" hint="Applied to new IDs, e.g. CERT-2026-000001.">
                <Input
                  value={settings.certificate_prefix}
                  onChange={(e) => setSettings({ ...settings, certificate_prefix: e.target.value.toUpperCase() })}
                  placeholder="CERT"
                  maxLength={12}
                />
              </Field>
              <Field label="Public verification base URL" hint="Leave empty to use the current site address.">
                <Input
                  value={settings.verification_base_url}
                  onChange={(e) => setSettings({ ...settings, verification_base_url: e.target.value })}
                  placeholder="https://certificates.example.edu"
                />
              </Field>
              <Field label="Default template" className="sm:col-span-2">
                <Select
                  value={settings.default_template_id}
                  onChange={(e) => setSettings({ ...settings, default_template_id: e.target.value })}
                >
                  <option value="">No default</option>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              </Field>
            </div>

            {error && (
              <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                {error}
              </p>
            )}

            <div className="mt-4 flex justify-end">
              <Button type="submit" loading={saving} icon={Save} disabled={!caps.manageOrganization}>
                Save changes
              </Button>
            </div>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader title="Logo" description="PNG, JPG or SVG up to 2 MB." />
              <div className="grid place-items-center rounded-xl border border-dashed border-line bg-surface2 p-6">
                {form.logo_url ? (
                  <img src={form.logo_url} alt="Organization logo" className="max-h-24 max-w-full object-contain" />
                ) : (
                  <div className="text-center text-muted">
                    <ImageIcon className="mx-auto h-8 w-8" />
                    <p className="mt-1 text-xs">No logo yet</p>
                  </div>
                )}
              </div>
              <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])} />
              <div className="mt-3 flex gap-2">
                <Button variant="secondary" icon={Upload} onClick={() => logoRef.current?.click()} disabled={!caps.manageOrganization}>
                  Upload logo
                </Button>
                {form.logo_url && (
                  <Button variant="ghost" icon={X} onClick={() => setForm({ ...form, logo_url: '' })}>Remove</Button>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader title="Access" />
              <ul className="space-y-2 text-sm text-muted">
                <li className="flex items-center gap-2"><Building2 className="h-4 w-4" /> Data is isolated per organization by RLS.</li>
                <li className="flex items-center gap-2"><Globe className="h-4 w-4" /> Verification is public, editing is not.</li>
              </ul>
              {!isSuperAdmin && (
                <p className="mt-3 text-xs text-muted">
                  Only organization administrators can change these details.
                </p>
              )}
            </Card>
          </div>
        </form>
      )}
    </div>
  );
}
