import { Suspense } from "react";

import Spinner from "../ui/Spinner";

export function PageFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <Spinner size="lg" label="Cargando..." />
    </div>
  );
}

export function withSuspense(Component) {
  return (
    <Suspense fallback={<PageFallback />}>
      <Component />
    </Suspense>
  );
}

export default PageFallback;
