import { Navigate, useLocation } from "react-router-dom";

import { LoadingSpinner } from "../ui/LoadingSpinner";
import { useAuth } from "../../hooks/useAuth";

function ProtectedRoute({ children, roles = [] }) {
  const location = useLocation();
  const { loading, isAuthenticated, hasRole } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center bg-surface">
        <LoadingSpinner label="Cargando sesion" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (roles.length && !hasRole(roles)) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default ProtectedRoute;
