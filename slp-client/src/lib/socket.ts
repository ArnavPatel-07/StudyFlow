import { io, type Socket } from "socket.io-client";
import { SOCKET_URL } from "@/lib/api";

let socket: Socket | null = null;
let socketToken: string | null = null;

// One shared connection for the whole app (notifications, group chat, live note editing).
export function getSocket(): Socket | null {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem("slp_token");
  if (!token) return null;
  if (socket && socketToken === token) return socket;
  socket?.disconnect();
  socketToken = token;
  socket = io(SOCKET_URL, { auth: { token } });
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
  socketToken = null;
}
