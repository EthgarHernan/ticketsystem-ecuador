import Spinner from "./Spinner";

export function LoadingSpinner({ label = "Cargando", size = "md", className = "" }) {
  return <Spinner label={label} size={size} className={className} />;
}
