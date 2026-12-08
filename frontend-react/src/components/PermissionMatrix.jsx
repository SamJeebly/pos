export default function PermissionMatrix({
  modules = [],
  selected = [],
  disabled = false,
  onChange,
}) {
  const isSelected = (code) => selected.includes(code);

  const isModuleAllSelected = (mod) =>
    mod.permissions.length > 0 && mod.permissions.every((p) => selected.includes(p.code));

  const togglePermission = (code) => {
    if (disabled) return;
    const next = isSelected(code) ? selected.filter((p) => p !== code) : [...selected, code];
    onChange?.(next);
  };

  const toggleModule = (mod) => {
    if (disabled) return;
    const modCodes = mod.permissions.map((p) => p.code);
    if (isModuleAllSelected(mod)) {
      onChange?.(selected.filter((p) => !modCodes.includes(p)));
    } else {
      onChange?.(Array.from(new Set([...selected, ...modCodes])));
    }
  };

  const selectAll = () => {
    const all = modules.flatMap((m) => m.permissions.map((p) => p.code));
    onChange?.(Array.from(new Set(all)));
  };

  const clearAll = () => onChange?.([]);

  return (
    <div className="border rounded-3 p-3 bg-light bg-opacity-50">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 pb-2 mb-3 border-bottom">
        <div className="d-flex align-items-center gap-2">
          <span
            className="fw-bold text-uppercase text-muted"
            style={{ fontSize: '0.72rem', letterSpacing: '0.04em' }}
          >
            Module Permissions
          </span>
          <span className="odms-pill odms-pill-primary">{selected.length} selected</span>
        </div>
        {!disabled && (
          <div className="d-flex gap-1">
            <button
              type="button"
              className="btn btn-sm btn-soft py-0 px-2"
              style={{ fontSize: '0.74rem' }}
              onClick={selectAll}
            >
              Select all
            </button>
            <button
              type="button"
              className="btn btn-sm btn-soft py-0 px-2"
              style={{ fontSize: '0.74rem' }}
              onClick={clearAll}
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {modules.length === 0 ? (
        <div className="text-center py-3 text-muted small">
          <span className="spinner-border spinner-border-sm me-2 text-primary" />
          Loading permission catalogue...
        </div>
      ) : (
        <div className="row g-2">
          {modules.map((mod) => (
            <div className="col-md-6" key={mod.module}>
              <div className="bg-white border rounded-3 h-100 overflow-hidden">
                <div className="px-3 py-2 bg-light border-bottom d-flex align-items-center justify-content-between">
                  <span className="fw-semibold" style={{ fontSize: '0.78rem' }}>
                    {mod.label}
                  </span>
                  {!disabled && (
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 text-decoration-none"
                      style={{ fontSize: '0.74rem' }}
                      onClick={() => toggleModule(mod)}
                    >
                      {isModuleAllSelected(mod) ? 'Clear' : 'All'}
                    </button>
                  )}
                </div>
                <div className="p-2 px-3 d-flex flex-column gap-2">
                  {mod.permissions.map((perm) => (
                    <label
                      key={perm.code}
                      className={`d-flex align-items-start gap-2 mb-0 ${
                        !disabled ? 'cursor-pointer' : ''
                      }`}
                    >
                      <input
                        className="form-check-input mt-1 flex-shrink-0"
                        type="checkbox"
                        checked={isSelected(perm.code)}
                        disabled={disabled}
                        onChange={() => togglePermission(perm.code)}
                      />
                      <span className="lh-sm">
                        <span className="d-block fw-medium" style={{ fontSize: '0.8rem' }}>
                          {perm.label}
                        </span>
                        <span className="d-block text-muted" style={{ fontSize: '0.72rem' }}>
                          {perm.description}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
