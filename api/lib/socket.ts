import { Server as SocketServer, Socket } from "socket.io";
import { Server as HttpServer } from "http";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "./security";

const JWT_SECRET = getJwtSecret();

let io: SocketServer;

export function initSocket(server: HttpServer) {
  io = new SocketServer(server, {
    path: "/api/socket.io",
    cors: {
      origin: [
        "http://localhost:5173",
        "http://localhost:3000",
        "https://localhost",
        "http://localhost",
        "capacitor://localhost",
        "https://chopvela.com.ng",
        "https://www.chopvela.com.ng",
      ],
      methods: ["GET", "POST"],
      credentials: true,
    }
  });

  io.use((socket: Socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ??
      (socket.handshake.headers.authorization?.startsWith("Bearer ")
        ? socket.handshake.headers.authorization.slice(7)
        : undefined);
    if (!token) return next(new Error("Unauthorized"));
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { id: string; role?: string; purpose?: string };
      if (payload.purpose || !payload.id) return next(new Error("Unauthorized"));
      socket.data.userId = payload.id;
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.data.userId as string;
    socket.join(userId);
    console.log(`[socket] User ${userId} connected: ${socket.id}`);

    socket.on("disconnect", () => {
      console.log(`[socket] User ${userId} disconnected: ${socket.id}`);
    });
  });

  return io;
}

export function getIO() {
  if (!io) {
    throw new Error("Socket.io not initialized!");
  }
  return io;
}

export function emitToUser(userId: string, event: string, data: any) {
  if (io) {
    io.to(userId).emit(event, data);
  }
}
