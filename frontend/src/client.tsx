import React, { StrictMode } from "react";
import ReactDOM from "react-dom/client";
import { StartClient } from "@tanstack/react-start/client";

ReactDOM.hydrateRoot(
  document,
  <StrictMode>
    <StartClient />
  </StrictMode>,
);
