import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";

import { Sistema } from "./Sistema";
import "./sistema.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <Sistema />
    </MotionConfig>
  </StrictMode>,
);
