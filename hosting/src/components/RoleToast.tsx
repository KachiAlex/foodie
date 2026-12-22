import { Ic } from "@/components/redesign/ui";

interface RoleToastProps {
  message: string | null;
  onDismiss?: () => void;
  offset?: number;
}

export function RoleToast({ message, onDismiss }: RoleToastProps) {
  if (!message) return null;
  return (
    <div className="toast" role="status">
      <Ic n="check" />
      <span>{message}</span>
      {onDismiss && (
        <button
          type="button"
          className="textlink"
          style={{ color: "#d9e4da", fontSize: 12, marginLeft: 6 }}
          onClick={onDismiss}
        >
          Close
        </button>
      )}
    </div>
  );
}
