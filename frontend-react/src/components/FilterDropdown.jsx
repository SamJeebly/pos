import { useEffect, useRef, useState } from 'react';

export default function FilterDropdown({ activeCount = 0, onReset, children }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <div className="position-relative d-inline-block" ref={wrapRef}>
      <button
        type="button"
        className={`odms-filter-trigger ${activeCount > 0 || open ? 'has-active' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <i className="bi bi-sliders2" />
        <span>Filters</span>
        {activeCount > 0 && <span className="odms-filter-count">{activeCount}</span>}
        <i className="bi bi-chevron-down" style={{ fontSize: '0.7rem' }} />
      </button>

      {open && (
        <div className="odms-filter-popover">
          <div className="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
            <span className="fw-semibold" style={{ fontSize: '0.8rem' }}>
              <i className="bi bi-funnel me-1 text-primary" />
              Filter Records
            </span>
            {activeCount > 0 && (
              <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none"
                style={{ fontSize: '0.75rem' }}
                onClick={() => {
                  onReset?.();
                  setOpen(false);
                }}
              >
                Reset all
              </button>
            )}
          </div>
          <div className="p-3 d-flex flex-column gap-3">{children}</div>
          <div className="px-3 py-2 border-top bg-light d-flex justify-content-end rounded-bottom">
            <button
              type="button"
              className="btn btn-sm btn-primary px-3"
              onClick={() => setOpen(false)}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
