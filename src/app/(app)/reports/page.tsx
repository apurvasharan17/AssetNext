'use client';

import { useEffect, useState } from 'react';
import { statsService } from '@/lib/api/services';
import type { ReactNode } from 'react';
import { Badge, TagChip, Empty, Loading, useToast, errMsg } from '@/components/ui';
import { RequireRole } from '@/components/guards';
import type { ReportsData } from '@/types';

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function downloadCsv(filename: string, rows: (string | number | undefined)[][]) {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = rows.map((r) => r.map(esc).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

interface SectionProps { title: string; sub?: string; onExport?: () => void; children: ReactNode }
function Section({ title, sub, onExport, children }: SectionProps) {
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="card-pad" style={{ paddingBottom: 10, display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ flex: 1 }}>
          <h3 style={{ fontSize: 15 }}>{title}</h3>
          {sub && <div className="small muted">{sub}</div>}
        </div>
        {onExport && <button className="btn btn-outline btn-sm" onClick={onExport}>Export CSV</button>}
      </div>
      {children}
    </div>
  );
}

type Bar = { label: string; value: number };
function Bars({ data, color = 'var(--brand)' }: { data: Bar[]; color?: string }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div style={{ padding: '4px 20px 18px', display: 'grid', gap: 8 }}>
      {data.map((d) => (
        <div key={d.label} style={{ display: 'grid', gridTemplateColumns: '160px 1fr 36px', gap: 10, alignItems: 'center' }}>
          <span className="small" style={{ textAlign: 'right', color: 'var(--ink-soft)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.label}</span>
          <div style={{ background: 'var(--gray-soft)', borderRadius: 4, height: 16 }}>
            <div style={{ width: `${(d.value / max) * 100}%`, background: color, height: '100%', borderRadius: 4, minWidth: d.value ? 4 : 0 }} />
          </div>
          <b className="mono small">{d.value}</b>
        </div>
      ))}
    </div>
  );
}

export default function ReportsPage() {
  return (
    <RequireRole roles={['Admin', 'Asset Manager', 'Department Head']}>
      <Reports />
    </RequireRole>
  );
}

function Reports() {
  const toast = useToast();
  const [data, setData] = useState<ReportsData | null>(null);

  useEffect(() => {
    statsService.reports().then(setData).catch((e) => toast(errMsg(e), 'error'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data) return <Loading label="Crunching the numbers…" />;

  const statusData = Object.entries(data.statusBreakdown).map(([label, value]) => ({ label, value }));
  const maintCatData = Object.entries(data.maintByCategory).map(([label, value]) => ({ label, value }));
  const heatMax = Math.max(...data.heatmap.flat(), 1);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Reports & Analytics</h1>
          <div className="page-sub">Operational insight across assets, maintenance, allocations and bookings.</div>
        </div>
      </div>

      <Section title="Asset lifecycle breakdown" sub="Where every asset sits right now."
        onExport={() => downloadCsv('lifecycle-breakdown.csv', [['Status', 'Count'], ...statusData.map((d) => [d.label, d.value])])}>
        <Bars data={statusData} />
      </Section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16, marginBottom: 16 }}>
        <Section title="Most-used assets" sub="Ranked by allocation + booking activity."
          onExport={() => downloadCsv('most-used.csv', [['Tag', 'Asset', 'Allocations', 'Bookings'], ...data.mostUsed.map((x) => [x.asset.tag, x.asset.name, x.allocations, x.bookings])])}>
          {data.mostUsed.length === 0 ? <Empty icon="▤" title="No activity yet" /> : (
            <table className="data">
              <thead><tr><th>Asset</th><th>Alloc.</th><th>Bookings</th></tr></thead>
              <tbody>
                {data.mostUsed.map((x) => (
                  <tr key={x.asset.id}>
                    <td><TagChip tag={x.asset.tag} /> <span style={{ marginLeft: 6 }}>{x.asset.name}</span></td>
                    <td className="mono">{x.allocations}</td>
                    <td className="mono">{x.bookings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>

        <Section title="Idle assets" sub="Never allocated or booked — candidates for redeployment."
          onExport={() => downloadCsv('idle-assets.csv', [['Tag', 'Asset', 'Status'], ...data.idle.map((a) => [a.tag, a.name, a.status])])}>
          {data.idle.length === 0 ? <Empty icon="✓" title="No idle assets" hint="Everything has seen some use." /> : (
            <table className="data">
              <thead><tr><th>Asset</th><th>Status</th></tr></thead>
              <tbody>
                {data.idle.map((a) => (
                  <tr key={a.id}>
                    <td><TagChip tag={a.tag} /> <span style={{ marginLeft: 6 }}>{a.name}</span></td>
                    <td><Badge status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16, marginBottom: 16 }}>
        <Section title="Maintenance frequency by category"
          onExport={() => downloadCsv('maintenance-by-category.csv', [['Category', 'Requests'], ...maintCatData.map((d) => [d.label, d.value])])}>
          {maintCatData.length === 0 ? <Empty icon="✚" title="No maintenance yet" /> : <Bars data={maintCatData} color="var(--amber)" />}
        </Section>

        <Section title="Needs attention" sub="Open maintenance, poor condition, or nearing retirement."
          onExport={() => downloadCsv('needs-attention.csv', [['Tag', 'Asset', 'Reasons'], ...data.attention.map((x) => [x.asset.tag, x.asset.name, x.reasons.join('; ')])])}>
          {data.attention.length === 0 ? <Empty icon="✓" title="All clear" /> : (
            <table className="data">
              <thead><tr><th>Asset</th><th>Why</th></tr></thead>
              <tbody>
                {data.attention.map((x) => (
                  <tr key={x.asset.id}>
                    <td><TagChip tag={x.asset.tag} /> <span style={{ marginLeft: 6 }}>{x.asset.name}</span></td>
                    <td>{x.reasons.map((r) => <span key={r} className="badge amber" style={{ marginRight: 6 }}>{r}</span>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Section>
      </div>

      <Section title="Department-wise allocation summary" sub="Active allocations and the acquisition value held."
        onExport={() => downloadCsv('department-summary.csv', [['Department', 'Active allocations', 'Value held'], ...data.deptSummary.map((d) => [d.department, d.count, d.value])])}>
        <table className="data">
          <thead><tr><th>Department</th><th>Active allocations</th><th>Value held</th></tr></thead>
          <tbody>
            {data.deptSummary.map((d) => (
              <tr key={d.department}>
                <td><b>{d.department}</b></td>
                <td className="mono">{d.count}</td>
                <td className="mono">{money(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Booking heatmap" sub="Peak usage windows across all shared resources (8:00–20:00)."
        onExport={() => downloadCsv('booking-heatmap.csv',
          [['Day', ...Array.from({ length: 12 }, (_, h) => `${h + 8}:00`)],
           ...data.heatmap.map((row, d) => [DAYS[d], ...row])])}>
        <div style={{ padding: '4px 20px 20px', overflowX: 'auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '44px repeat(12, minmax(28px, 1fr))', gap: 3, minWidth: 460 }}>
            <span />
            {Array.from({ length: 12 }, (_, h) => (
              <span key={h} className="small muted mono" style={{ textAlign: 'center' }}>{h + 8}</span>
            ))}
            {data.heatmap.map((row, d) => (
              [<span key={`d${d}`} className="small muted" style={{ alignSelf: 'center' }}>{DAYS[d]}</span>,
                ...row.map((v, h) => (
                  <div key={`${d}-${h}`} title={`${DAYS[d]} ${h + 8}:00 — ${v} booking${v === 1 ? '' : 's'}`}
                    style={{
                      height: 26, borderRadius: 4,
                      background: v === 0 ? 'var(--gray-soft)' : `rgba(30, 110, 92, ${0.25 + 0.75 * (v / heatMax)})`,
                    }} />
                ))]
            ))}
          </div>
        </div>
      </Section>
    </>
  );
}
