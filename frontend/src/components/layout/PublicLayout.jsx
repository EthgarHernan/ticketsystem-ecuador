import { Outlet } from "react-router-dom";

import Footer from "./Footer";
import Header from "./Header";

function PublicLayout() {
  return (
    <div className="min-h-screen bg-white">
      <Header />
      <Outlet />
      <Footer />
    </div>
  );
}

export default PublicLayout;
