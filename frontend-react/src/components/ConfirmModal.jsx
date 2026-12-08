import { useUi } from '../context/UiContext';

export default function ConfirmModal() {
  const { confirmState, resolveConfirm } = useUi();
  if (!confirmState) return null;

  const iconBg = {
    danger: 'bg-danger bg-opacity-10 text-danger',
    primary: 'bg-primary bg-opacity-10 text-primary',
    success: 'bg-success bg-opacity-10 text-success',
    warning: 'bg-warning bg-opacity-10 text-warning',
  };

  return (
    <div
      className="modal fade show d-block"
      tabIndex="-1"
      style={{ background: 'rgba(15, 23, 42, 0.55)', zIndex: 1085 }}
    >
      <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: 420 }}>
        <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden">
          <div className="modal-body p-4 text-center">
            <div
              className={`d-inline-flex align-items-center justify-content-center rounded-circle mb-3 ${
                iconBg[confirmState.variant] || iconBg.primary
              }`}
              style={{ width: 54, height: 54 }}
            >
              <i className={`bi fs-3 ${confirmState.icon}`} />
            </div>
            <h6 className="fw-bold mb-2">{confirmState.title}</h6>
            <p className="text-muted small mb-0">{confirmState.message}</p>
          </div>
          <div className="modal-footer border-0 bg-light px-4 py-3 d-flex justify-content-center gap-2">
            <button
              type="button"
              className="btn btn-soft px-4"
              onClick={() => resolveConfirm(false)}
            >
              {confirmState.cancelText}
            </button>
            <button
              type="button"
              className={`btn btn-${confirmState.variant} px-4`}
              onClick={() => resolveConfirm(true)}
            >
              {confirmState.confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
