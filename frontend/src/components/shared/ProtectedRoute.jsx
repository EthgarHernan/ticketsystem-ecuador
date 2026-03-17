import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../../hooks/useAuth";

function matchesRequirement(currentValues, requiredValues) {
  const requiredList = Array.isArray(requiredValues) ? requiredValues : [requiredValues];
  return requiredList.some((value) => currentValues.includes(value));
}

export default function ProtectedRoute({ requiredPermission, requiredRole }) {
  const location = useLocation();
  const { isAuthenticated, loading, permissions, roles } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bgDark text-textLight">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (requiredPermission && !matchesRequirement(permissions, requiredPermission)) {
    return <Navigate to="/403" replace />;
  }

  if (requiredRole && !matchesRequirement(roles, requiredRole)) {
    return <Navigate to="/403" replace />;
  }

  return <Outlet />;
}
