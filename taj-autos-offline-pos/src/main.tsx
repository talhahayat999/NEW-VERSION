import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { Toaster as HotToaster } from "react-hot-toast"; // ✅ add this

createRoot(document.getElementById("root")!).render(
  <>
    <App />
    {/* ✅ react-hot-toast global toaster */}
    <HotToaster position="top-right" reverseOrder={false} />
  </>
);
