'use client';
import { useState } from 'react';
import TestEditor from './TestEditor';


export default function TestWebSocketPage() {
  const [roomName, setRoomName] = useState('test-room');
  const [wsUrl, setWsUrl] = useState('ws://localhost:1234');

  return (
    <div className="h-screen flex flex-col p-4">
      <div className="mb-4 space-y-2">
        <h1 className="text-2xl font-bold">YJS WebSocket 测试页面2</h1>
        <p className="text-gray-600">
          使用 y-websocket 官方服务器实现进行测试
        </p>
        
        <div className="flex gap-4 items-center">
          <div>
            <label className="block text-sm font-medium mb-1">WebSocket URL:</label>
            <input
              type="text"
              value={wsUrl}
              onChange={(e) => setWsUrl(e.target.value)}
              className="border rounded px-2 py-1 w-64"
              placeholder="ws://localhost:1234"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-1">房间名:</label>
            <input
              type="text"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              className="border rounded px-2 py-1 w-48"
              placeholder="test-room"
            />
          </div>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded p-3 text-sm">
          <p className="font-semibold mb-1">启动服务器命令：</p>
          <code className="bg-white px-2 py-1 rounded block">
            PORT=1234 npx y-websocket
          </code>
          <p className="mt-2 text-gray-600">
            或者：<code className="bg-white px-1 rounded">PORT=1234 node ./node_modules/y-websocket/bin/server.js</code>
          </p>
        </div>
      </div>

      <div className="flex-1 border rounded">
        <TestEditor wsUrl={wsUrl} roomName={roomName} />
      </div>
    </div>
  );
}

