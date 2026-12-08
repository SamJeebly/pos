export default function StatusBadge({ isActive, activeLabel = 'Active', inactiveLabel = 'Inactive' }) {
  return (
    <span className={`odms-pill ${isActive ? 'odms-pill-success' : 'odms-pill-neutral'}`}>
      <i
        className={`bi ${isActive ? 'bi-circle-fill' : 'bi-circle'}`}
        style={{ fontSize: '0.45rem' }}
      />
      {isActive ? activeLabel : inactiveLabel}
    </span>
  );
}
