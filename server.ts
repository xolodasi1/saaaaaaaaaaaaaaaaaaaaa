import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import path from 'path';

const players: Record<string, { x: number, y: number, z: number, server: string }> = {};

function getStats() {
  const stats: Record<string, number> = {};
  Object.keys(players).forEach(id => {
    const s = players[id].server;
    stats[s] = (stats[s] || 0) + 1;
  });
  return stats;
}

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*' }
  });
  const PORT = 3000;

  // Vite middleware
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
    });
  }

  // Роутинг действий игроков (Socket.io)
  io.on('connection', (socket) => {
    console.log('User connected:', socket.id);
    // При подключении отправляем текущую статистику
    socket.emit('lobby_stats', getStats());

    socket.on('join_server', (serverName) => {
      // Если уже был на другом сервере - уходим
      if (players[socket.id]) {
        socket.leave(players[socket.id].server);
        socket.to(players[socket.id].server).emit('player_left', socket.id);
      }

      socket.join(serverName);
      players[socket.id] = { x: 0, y: 1, z: 0, server: serverName };
      
      // Отправляем подключившемуся список игроков на этом сервере
      const serverPlayers = Object.entries(players)
        .filter(([id, p]) => p.server === serverName && id !== socket.id)
        .map(([id, p]) => ({ id, x: p.x, y: p.y, z: p.z }));
      
      socket.emit('server_joined', { id: socket.id, players: serverPlayers });
      
      // Говорим остальным, что пришел новый игрок
      socket.to(serverName).emit('player_joined', { id: socket.id, x: 0, y: 1, z: 0 });
      console.log(`User ${socket.id} joined ${serverName}`);
      
      // Обновляем стату для всех в лобби
      io.emit('lobby_stats', getStats());
    });

    socket.on('move', (pos) => {
      if (players[socket.id]) {
        players[socket.id].x = pos.x;
        players[socket.id].y = pos.y;
        players[socket.id].z = pos.z;
        // Оповещаем всех остальных в той же комнате(сервере)
        socket.to(players[socket.id].server).emit('player_moved', { id: socket.id, ...pos });
      }
    });

    socket.on('leave_server', () => {
      const p = players[socket.id];
      if (p) {
        socket.leave(p.server);
        socket.to(p.server).emit('player_left', socket.id);
        delete players[socket.id];
        io.emit('lobby_stats', getStats());
      }
    });

    socket.on('disconnect', () => {
      console.log('User disconnected:', socket.id);
      const p = players[socket.id];
      if (p) {
        socket.to(p.server).emit('player_left', socket.id);
        delete players[socket.id];
        io.emit('lobby_stats', getStats());
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

