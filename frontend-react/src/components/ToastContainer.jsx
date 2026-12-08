import { useUi } from '../context/UiContext';

export default function ToastContainer() {
  const { toasts, dismissToast } = useUi();
  if (toasts.length === 0) return null;

  return (
    <div
      className="toast-container position-fixed top-0 end-0 p-3 d-flex flex-column gap-2"
      style={{ zIndex: 1090 }}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast show border-0 shadow-lg text-bg-${t.type}`}
          role="alert"
        >
          <div className="d-flex align-items-center">
            <div className="toast-body small fw-medium">
              {t.title && <strong className="me-1">{t.title}:</strong>}
              {t.message}
            </div>
            <button
              type="button"
              className="btn-close btn-close-white me-2 m-auto"
              onClick={() => dismissToast(t.id)}
              aria-label="Close"
            />
          </div>
        </div>
      ))}
    </div>
  );
}
