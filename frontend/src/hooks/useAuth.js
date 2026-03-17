import { useContext } from "react";
import { useNavigate } from "react-router-dom";

import { AuthContext } from "../context/authContextObject";

export function useAuth() {
  const context = useContext(AuthContext);
  const navigate = useNavigate();

  if (!context) {
    throw new Error("useAuth debe usarse dentro de AuthProvider");
  }

  return {
    ...context,
    login: async (emailOrPayload, maybePassword) => {
      return context.login(emailOrPayload, maybePassword);
    },
    logout: async () => {
      await context.logout();
      navigate("/login");
    },
  };
}
