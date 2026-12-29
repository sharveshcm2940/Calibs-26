import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { ApiError } from "./api/client";
import { ToastProvider } from "./components/ui/toast";
import "./index.css";
import { ModeProvider } from "./lib/mode";

const client = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) } } });

createRoot(document.getElementById("root")!).render(
  <StrictMode><QueryClientProvider client={client}><MotionConfig reducedMotion="user"><ModeProvider><ToastProvider><BrowserRouter><App /></BrowserRouter></ToastProvider></ModeProvider></MotionConfig></QueryClientProvider></StrictMode>,
);
