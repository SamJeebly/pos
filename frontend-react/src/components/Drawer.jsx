import { useEffect } from 'react';

export default function Drawer({
  open,
  title,
  subtitle,
  icon,
  size = 'md',
  badgeText,
  badgeClass = 'odms-pill-primary',
  onClose,
  footer,
  children,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      <div className="odms-drawer-backdrop" onClick={onClose} />
      <aside
        className={`odms-drawer odms-drawer-${size}`}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="odms-drawer-header">
          <div className="d-flex align-items-center gap-2 min-w-0">
            {icon && (
              <span
                className="d-inline-flex align-items-center justify-content-center rounded-2 bg-primary bg-opacity-10 text-primary flex-shrink-0"
                style={{ width: 34, height: 34 }}
              >
                <i className={`bi ${icon}`} />
              </span>
            )}
            <div className="min-w-0">
              <div className="d-flex align-items-center gap-2">
                <h6 className="fw-bold mb-0 text-truncate">{title}</h6>
                {badgeText && <span className={`odms-pill ${badgeClass}`}>{badgeText}</span>}
              </div>
              {subtitle && (
                <div className="text-muted text-truncate" style={{ fontSize: '0.75rem' }}>
                  {subtitle}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            className="odms-icon-btn flex-shrink-0"
            onClick={onClose}
            aria-label="Close drawer"
          >
            <i className="bi bi-x-lg" />
          </button>
        </div>

        <div className="odms-drawer-body">{children}</div>

        {footer && <div className="odms-drawer-footer">{footer}</div>}
      </aside>
    </>
  );
}
