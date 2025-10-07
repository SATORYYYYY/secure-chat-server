const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// In-memory storage (в продакшене используйте базу данных)
const users = [
  { id: '1', username: 'user1', password: '$2a$10$N9qo8uLOickgx2ZMRZoMye.KB1zQk.Q6ZRkq7K/6PJ.7QJQYQYQYQ' }, // password1
  { id: '2', username: 'user2', password: '$2a$10$N9qo8uLOickgx2ZMRZoMye.KB1zQk.Q6ZRkq7K/6PJ.7QJQYQYQYQ' }, // password2
  { id: '3', username: 'user3', password: '$2a$10$N9qo8uLOickgx2ZMRZoMye.KB1zQk.Q6ZRkq7K/6PJ.7QJQYQYQYQ' }, // password3
  { id: '4', username: 'user4', password: '$2a$10$N9qo8uLOickgx2ZMRZoMye.KB1zQk.Q6ZRkq7K/6PJ.7QJQYQYQYQ' }, // password4
  { id: '5', username: 'user5', password: '$2a$10$N9qo8uLOickgx2ZMRZoMye.KB1zQk.Q6ZRkq7K/6PJ.7QJQYQYQYQ' }, // password5
  { id: '6', username: 'user6', password: '$2a$10$N9qo8uLOickgx2ZMRZoMye.KB1zQk.Q6ZRkq7K/6PJ.7QJQYQYQYQ' }, // password6
  { id: '7', username: 'user7', password: '$2a$10$N9qo8uLOickgx2ZMRZoMye.KB1zQk.Q6ZRkq7K/6PJ.7QJQYQYQYQ' }, // password7
  { id: '8', username: 'user8', password: '$2a$10$N9qo8uLOickgx2ZMRZoMye.KB1zQk.Q6ZRkq7K/6PJ.7QJQYQYQYQ' }, // password8
  { id: '9', username: 'user9', password: '$2a$10$N9qo8uLOickgx2ZMRZoMye.KB1zQk.Q6ZRkq7K/6PJ.7QJQYQYQYQ' }, // password9
  { id: '10', username: 'user10', password: '$2a$10$N9qo8uLOickgx2ZMRZoMye.KB1zQk.Q6ZRkq7K/6PJ.7QJQYQYQYQ' } // password10
];

const chats = [];
const invitations = [];
const JWT_SECRET = 'your-secret-key-change-in-production';

// Аутентификация пользователя
app.post('/auth', (req, res) => {
  const { username, password } = req.body;
  
  const user = users.find(u => u.username === username);
  if (!user) {
    return res.status(401).json({ success: false, message: 'User not found' });
  }

  // В реальном приложении используйте bcrypt.compare
  // Для демо просто проверяем что пароль соответствует шаблону
  const expectedPassword = `password${username.replace('user', '')}`;
  if (password !== expectedPassword) {
    return res.status(401).json({ success: false, message: 'Invalid password' });
  }

  const token = jwt.sign({ userId: user.id, username: user.username }, JWT_SECRET);
  res.json({ success: true, token, user: { id: user.id, username: user.username } });
});

// Socket.io соединения
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Аутентификация через socket
  socket.on('authenticate', (data) => {
    try {
      const { username, password } = data;
      const user = users.find(u => u.username === username);
      
      if (user) {
        const expectedPassword = `password${username.replace('user', '')}`;
        if (password === expectedPassword) {
          const token = jwt.sign({ userId: user.id, username: user.username }, JWT_SECRET);
          socket.emit('authentication', { success: true, token });
          socket.userId = user.id;
          socket.username = user.username;
        } else {
          socket.emit('authentication', { success: false, message: 'Invalid credentials' });
        }
      } else {
        socket.emit('authentication', { success: false, message: 'User not found' });
      }
    } catch (error) {
      socket.emit('authentication', { success: false, message: 'Authentication error' });
    }
  });

  // Создание чата
  socket.on('create_chat', (data) => {
    try {
      const { id, name, type, creatorId, createdAt, memberIds, token } = data;
      
      // Валидация токена
      jwt.verify(token, JWT_SECRET);
      
      const chat = {
        id,
        name,
        type,
        creatorId,
        createdAt,
        memberIds
      };
      
      chats.push(chat);
      
      // Уведомляем всех участников о новом чате
      memberIds.forEach(memberId => {
        io.emit('chat_updated', chat);
      });
      
      socket.emit('chat_created', { success: true });
    } catch (error) {
      socket.emit('chat_created', { success: false, message: 'Failed to create chat' });
    }
  });

  // Отправка сообщения
  socket.on('message', (data) => {
    try {
      const { token, ...messageData } = data;
      
      // Валидация токена
      jwt.verify(token, JWT_SECRET);
      
      // Рассылаем сообщение всем подключенным клиентам
      io.emit('message', messageData);
    } catch (error) {
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  // Приглашение в чат
  socket.on('invite_to_chat', (data) => {
    try {
      const { token, ...invitationData } = data;
      
      // Валидация токена
      jwt.verify(token, JWT_SECRET);
      
      invitations.push(invitationData);
      
      // Уведомляем приглашенного пользователя
      io.emit('new_invitation', invitationData);
      
      socket.emit('invitation_sent', { success: true });
    } catch (error) {
      socket.emit('invitation_sent', { success: false, message: 'Failed to send invitation' });
    }
  });

  // Ответ на приглашение
  socket.on('respond_to_invitation', (data) => {
    try {
      const { invitationId, status, token } = data;
      
      // Валидация токена
      jwt.verify(token, JWT_SECRET);
      
      const invitation = invitations.find(inv => inv.id === invitationId);
      if (invitation) {
        invitation.status = status;
        
        if (status === 'accepted') {
          // Добавляем пользователя в чат
          const chat = chats.find(c => c.id === invitation.chatId);
          if (chat && !chat.memberIds.includes(invitation.inviteeId)) {
            chat.memberIds.push(invitation.inviteeId);
            io.emit('chat_updated', chat);
          }
        }
        
        socket.emit('invitation_responded', { success: true });
      } else {
        socket.emit('invitation_responded', { success: false, message: 'Invitation not found' });
      }
    } catch (error) {
      socket.emit('invitation_responded', { success: false, message: 'Failed to respond to invitation' });
    }
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Получение всех пользователей
app.get('/users', (req, res) => {
  res.json(users.map(user => ({ id: user.id, username: user.username })));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});