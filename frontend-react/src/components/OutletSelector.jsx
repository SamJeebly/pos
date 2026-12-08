export default function OutletSelector({
  outlets = [],
  selectedIds = [],
  disabled = false,
  onChange,
}) {
  const toggle = (id) => {
    if (disabled) return;
    const next = selectedIds.includes(id)
      ? selectedIds.filter((item) => item !== id)
      : [...selectedIds, id];
    onChange?.(next);
  };

  return (
    <div className="border rounded-3 p-2 bg-white" style={{ maxHeight: 200, overflowY: 'auto' }}>
      {outlets.length === 0 ? (
        <div className="text-muted small text-center py-3">No outlets available in your scope.</div>
      ) : (
        outlets.map((o) => (
          <label
            key={o.id}
            className={`d-flex align-items-center justify-content-between gap-2 py-1 px-2 border-bottom border-light mb-0 ${
              !disabled ? 'cursor-pointer' : ''
            }`}
          >
            <span className="d-flex align-items-center gap-2 small">
              <input
                type="checkbox"
                className="form-check-input mt-0"
                checked={selectedIds.includes(o.id)}
                disabled={disabled}
                onChange={() => toggle(o.id)}
              />
              <span className="fw-medium">{o.name}</span>
              {o.city && <span className="text-muted">({o.city})</span>}
            </span>
            {o.code && <span className="odms-pill odms-pill-neutral">{o.code}</span>}
          </label>
        ))
      )}
    </div>
  );
}
