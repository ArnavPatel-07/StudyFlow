import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("slp_token") : null;
    if (token) throw redirect({ to: "/dashboard" });
    throw redirect({ to: "/auth" });
  },
});