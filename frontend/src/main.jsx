import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";

import App from "./App";
import ErrorBoundary from "./components/shared/ErrorBoundary";
import { AuthProvider } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import { queryClient } from "./lib/queryClient";
import { loadTheme } from "./lib/theme";
import "./index.css";

async function bootstrap() {
  const themeTimeout = new Promise((resolve) => {
    window.setTimeout(resolve, 3000);
  });

  await Promise.race([loadTheme(), themeTimeout]);

  ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <AuthProvider>
              <CartProvider>
                <App />
                <Toaster position="top-right" toastOptions={{ duration: 3200 }} />
              </CartProvider>
            </AuthProvider>
          </BrowserRouter>
        </QueryClientProvider>
      </ErrorBoundary>
    </React.StrictMode>,
  );
}

bootstrap();
