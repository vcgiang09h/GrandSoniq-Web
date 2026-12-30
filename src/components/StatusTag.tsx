import { STATE_LABELS } from '@/lib/format';

export function StatusTag({ code }: { code: string }) {
  const tone = ['approved', 'active', 'resolved'].includes(code)
    ? 'good'
    : ['rejected', 'locked', 'removed'].includes(code)
      ? 'bad'
      : ['draft', 'dismissed'].includes(code)
        ? 'dim'
        : '';
  return <span className={`tag ${tone}`}>{STATE_LABELS[code] || code}</span>;
}

export function TierPill({
  children,
  tone = '',
  className = '',
}: {
  children: React.ReactNode;
  tone?: '' | 'lime' | 'bad' | 'warn' | 'info';
  className?: string;
}) {
  return <span className={`tier-pill ${tone} ${className}`.trim()}>{children}</span>;
}

export function EmptyState({ message = 'Không có kết quả phù hợp.' }: { message?: string }) {
  return <p className="empty">{message}</p>;
}

export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: string;
  sub?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {sub ? <span className="sub">{sub}</span> : null}
      </div>
      {actions ? <div className="tools">{actions}</div> : null}
    </div>
  );
}

export function SectionBlock({
  title,
  count,
  action,
  children,
}: {
  title: string;
  count?: number;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="block">
      <div className="line">
        <h2>
          {title}
          {typeof count === 'number' ? <span className="total">{count}</span> : null}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
