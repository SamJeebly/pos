export default function FieldError({ message }) {
  if (!message) return null;
  return (
    <div className="odms-field-error">
      <i className="bi bi-exclamation-circle-fill" />
      <span>{message}</span>
    </div>
  );
}
