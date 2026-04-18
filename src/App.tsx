import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import { io } from 'socket.io-client';

// Открываем WebSocket-подключение с сервером
const socket = io();

// Глобальная позиция локального игрока для вычисления чанков
const playerPosGlobal = new THREE.Vector3();

// Кастомный хук для обработки нажатий клавиш клавиатуры
function usePlayerControls() {
  const [movement, setMovement] = useState({ forward: false, backward: false, left: false, right: false, jump: false });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      switch(e.code) {
        case 'KeyW': case 'ArrowUp': setMovement(m => ({...m, forward: true})); break;
        case 'KeyS': case 'ArrowDown': setMovement(m => ({...m, backward: true})); break;
        case 'KeyA': case 'ArrowLeft': setMovement(m => ({...m, left: true})); break;
        case 'KeyD': case 'ArrowRight': setMovement(m => ({...m, right: true})); break;
        case 'Space': setMovement(m => ({...m, jump: true})); break;
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      switch(e.code) {
        case 'KeyW': case 'ArrowUp': setMovement(m => ({...m, forward: false})); break;
        case 'KeyS': case 'ArrowDown': setMovement(m => ({...m, backward: false})); break;
        case 'KeyA': case 'ArrowLeft': setMovement(m => ({...m, left: false})); break;
        case 'KeyD': case 'ArrowRight': setMovement(m => ({...m, right: false})); break;
        case 'Space': setMovement(m => ({...m, jump: false})); break;
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keyup', handleKeyUp);
    };
  }, []);
  return movement;
}

// Генерация процедурных текстур
function generateTexture(type: 'grass' | 'wood' | 'leaves' | 'water') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  
  if (type === 'grass') {
    ctx.fillStyle = '#3a5a28';
    ctx.fillRect(0, 0, 512, 512);
    for(let i=0; i<8000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#2a451a' : '#4c7335';
      ctx.fillRect(Math.random()*512, Math.random()*512, 2+(Math.random()*4), 2+(Math.random()*4));
    }
  } else if (type === 'wood') {
    ctx.fillStyle = '#4a3320';
    ctx.fillRect(0, 0, 512, 512);
    for(let i=0; i<3000; i++) {
      ctx.fillStyle = '#302012';
      ctx.fillRect(Math.random()*512, Math.random()*512, 2, 20+(Math.random()*30));
    }
  } else if (type === 'leaves') {
    ctx.fillStyle = '#264a1f';
    ctx.fillRect(0, 0, 512, 512);
    for(let i=0; i<4000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#1b3615' : '#336129';
      ctx.beginPath();
      ctx.arc(Math.random()*512, Math.random()*512, 4+(Math.random()*6), 0, Math.PI*2);
      ctx.fill();
    }
  } else if (type === 'water') {
    ctx.fillStyle = '#10304a'; // Глубокая вода
    ctx.fillRect(0, 0, 512, 512);
    for(let i=0; i<3000; i++) {
      ctx.fillStyle = '#1e5f8c'; // Рябь
      ctx.fillRect(Math.random()*512, Math.random()*512, 10+(Math.random()*30), Math.random()*3);
    }
  }
  
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// === КОМПОНЕНТЫ ИЛЛЮЗИИ БЕСКОНЕЧНОСТИ ===

function InfiniteGround({ tex }: { tex: THREE.Texture }) {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame(() => {
    if (!ref.current) return;
    // Двигаем меш вместе с игроком, чтобы земля никогда не заканчивалась
    ref.current.position.x = playerPosGlobal.x;
    ref.current.position.z = playerPosGlobal.z;
    // Но смещаем текстуру в обратную сторону, чтобы оставалась иллюзия движения
    // Текстура повторяется 100 раз на размере 600. Значит 1 тайл = 6 юнитов.
    tex.offset.x = playerPosGlobal.x / 6;
    tex.offset.y = -playerPosGlobal.z / 6;
  });
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      {/* 600x600 - Достаточный размер чтобы перекрыть видимую часть сквозь туман */}
      <planeGeometry args={[600, 600]} />
      <meshStandardMaterial map={tex} />
    </mesh>
  );
}

// Бесконечное дерево: если уходит за границу тумана, телепортируется вперед по курсу движения
function InfiniteTree({ initX, initZ, woodTex, leavesTex }: { initX: number, initZ: number, woodTex: THREE.Texture, leavesTex: THREE.Texture }) {
  const ref = useRef<THREE.Group>(null!);
  const scale = useMemo(() => 0.5 + Math.random() * 0.8, []);
  
  useFrame(() => {
    if (!ref.current) return;
    const dx = playerPosGlobal.x - ref.current.position.x;
    const dz = playerPosGlobal.z - ref.current.position.z;
    const limitX = 200;
    const limitZ = 200;
    // Оборачивание координат (Treadmill effect)
    if (dx > limitX) ref.current.position.x += limitX * 2;
    if (dx < -limitX) ref.current.position.x -= limitX * 2;
    if (dz > limitZ) ref.current.position.z += limitZ * 2;
    if (dz < -limitZ) ref.current.position.z -= limitZ * 2;
  });

  return (
    <group ref={ref} position={[initX, 0, initZ]} scale={scale}>
      <mesh position={[0, 1.5, 0]} castShadow>
        <cylinderGeometry args={[0.4, 0.6, 3, 8]} />
        <meshStandardMaterial map={woodTex} />
      </mesh>
      <mesh position={[0, 4, 0]} castShadow>
        <dodecahedronGeometry args={[2.5]} />
        <meshStandardMaterial map={leavesTex} />
      </mesh>
    </group>
  );
}

// Водоемы (Озера и Реки)
function InfiniteWaterBody({ initX, initZ, rot, sX, sZ, waterTex }: any) {
  const ref = useRef<THREE.Mesh>(null!);
  useFrame(() => {
    if (!ref.current) return;
    const dx = playerPosGlobal.x - ref.current.position.x;
    const dz = playerPosGlobal.z - ref.current.position.z;
    const limitX = 200;
    const limitZ = 200;
    if (dx > limitX) ref.current.position.x += limitX * 2;
    if (dx < -limitX) ref.current.position.x -= limitX * 2;
    if (dz > limitZ) ref.current.position.z += limitZ * 2;
    if (dz < -limitZ) ref.current.position.z -= limitZ * 2;
  });

  return (
    <mesh ref={ref} position={[initX, 0.05, initZ]} rotation={[-Math.PI / 2, 0, rot]} scale={[sX, sZ, 1]} receiveShadow>
      <circleGeometry args={[1, 32]} />
      <meshStandardMaterial map={waterTex} transparent opacity={0.85} color="#00ffff" />
    </mesh>
  );
}

// Природа: Бесконечный лес и водоемы
function WorldEnvironment() {
  const textures = useMemo(() => {
    const grass = generateTexture('grass');
    grass.repeat.set(100, 100);
    const wood = generateTexture('wood');
    const leaves = generateTexture('leaves');
    const water = generateTexture('water');
    water.repeat.set(5, 5);
    return { grass, wood, leaves, water };
  }, []);

  const treesData = useMemo(() => {
    return Array.from({ length: 150 }).map(() => ({
      x: (Math.random() - 0.5) * 400,
      z: (Math.random() - 0.5) * 400
    }));
  }, []);

  const waterData = useMemo(() => {
    return Array.from({ length: 25 }).map(() => {
      const isRiver = Math.random() > 0.5; // С шансом 50% водоем вытянут как река
      return {
        x: (Math.random() - 0.5) * 400,
        z: (Math.random() - 0.5) * 400,
        sX: isRiver ? 2 + Math.random() * 5 : 10 + Math.random() * 15,
        sZ: isRiver ? 50 + Math.random() * 80 : 10 + Math.random() * 15,
        rot: Math.random() * Math.PI
      }
    });
  }, []);

  return (
    <>
      <Sky sunPosition={[100, 20, 100]} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[10, 20, 10]} intensity={1.5} castShadow />
      
      <InfiniteGround tex={textures.grass} />

      {waterData.map((data, i) => (
        <InfiniteWaterBody key={`water-${i}`} initX={data.x} initZ={data.z} sX={data.sX} sZ={data.sZ} rot={data.rot} waterTex={textures.water} />
      ))}

      {treesData.map((data, i) => (
        <InfiniteTree key={`tree-${i}`} initX={data.x} initZ={data.z} woodTex={textures.wood} leavesTex={textures.leaves} />
      ))}
    </>
  );
}

// Компонент локального игрока (цифровой аватар)
function Player() {
  const ref = useRef<THREE.Mesh>(null!);
  const controls = usePlayerControls();
  const speed = 15; // Сделал чуть быстрее для исследования огромного мира
  const gravity = 30;
  const jumpForce = 15;
  const physics = useRef({ vy: 0, isGrounded: true });
  const lastEmit = useRef(0);

  useFrame((state, delta) => {
    if (!ref.current) return;
    
    // --- Движение (X, Z) ---
    const moveZ = (controls.backward ? 1 : 0) - (controls.forward ? 1 : 0);
    const moveX = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
    const vector = new THREE.Vector3(moveX, 0, moveZ).normalize().multiplyScalar(speed * delta);
    ref.current.position.add(vector);

    // --- Прыжок и Гравитация (Y) ---
    let currentVy = physics.current.vy;
    currentVy -= gravity * delta; 
    ref.current.position.y += currentVy * delta;

    if (ref.current.position.y <= 1) {
      ref.current.position.y = 1;
      currentVy = 0;
      physics.current.isGrounded = true;
    } else {
      physics.current.isGrounded = false;
    }

    if (controls.jump && physics.current.isGrounded) {
      currentVy = jumpForce;
      physics.current.isGrounded = false;
    }
    physics.current.vy = currentVy;

    playerPosGlobal.copy(ref.current.position);

    // --- Камера ---
    const targetCameraPos = new THREE.Vector3(
      ref.current.position.x,
      ref.current.position.y + 12,
      ref.current.position.z + 15
    );
    state.camera.position.lerp(targetCameraPos, 0.1);
    state.camera.lookAt(ref.current.position);

    // --- Сетевая синхронизация ---
    const now = Date.now();
    const isMoving = moveX !== 0 || moveZ !== 0 || !physics.current.isGrounded;
    if (now - lastEmit.current > 50 && isMoving) {
      socket.emit('move', { x: ref.current.position.x, y: ref.current.position.y, z: ref.current.position.z });
      lastEmit.current = now;
    }
  });

  return (
    <mesh ref={ref} position={[0, 1, 0]}>
      <boxGeometry args={[1, 2, 1]} />
      <meshStandardMaterial color="#00ffff" wireframe />
      <mesh position={[0, 0.5, -0.5]}>
        <boxGeometry args={[0.6, 0.6, 0.6]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
    </mesh>
  );
}

// Сетевой игрок (аватары других людей на том же сервере)
function RemotePlayer({ id, positions }: { id: string, positions: React.MutableRefObject<Record<string, {x: number, y: number, z: number}>> }) {
  const ref = useRef<THREE.Mesh>(null!);
  
  useFrame(() => {
    if (ref.current && positions.current[id]) {
      const pos = positions.current[id];
      ref.current.position.lerp(new THREE.Vector3(pos.x, pos.y, pos.z), 0.2); 
    }
  });

  return (
    <mesh ref={ref} position={[0, 1, 0]}>
      <boxGeometry args={[1, 2, 1]} />
      <meshStandardMaterial color="#ff0055" wireframe />
      <mesh position={[0, 0.5, -0.5]}>
        <boxGeometry args={[0.6, 0.6, 0.6]} />
        <meshStandardMaterial color="#ffaaaa" />
      </mesh>
    </mesh>
  );
}

// Слой, управляющий отрисовкой других подключенных игроков
function MultiplayerLayer() {
  const [players, setPlayers] = useState<string[]>([]);
  const positions = useRef<Record<string, {x: number, y: number, z: number}>>({});

  useEffect(() => {
    const onJoined = (data: any) => {
      const newPlayers = [];
      for (let p of data.players) {
        newPlayers.push(p.id);
        positions.current[p.id] = { x: p.x, y: p.y, z: p.z };
      }
      setPlayers(newPlayers);
    };
    
    const onPlayerJoined = (p: any) => {
      positions.current[p.id] = { x: p.x, y: p.y, z: p.z };
      setPlayers(prev => [...prev, p.id]);
    };
    
    const onPlayerLeft = (id: string) => {
      delete positions.current[id];
      setPlayers(prev => prev.filter(p => p !== id));
    };
    
    const onPlayerMoved = (p: any) => {
      if (positions.current[p.id]) {
        positions.current[p.id] = { x: p.x, y: p.y, z: p.z };
      }
    };

    socket.on('server_joined', onJoined);
    socket.on('player_joined', onPlayerJoined);
    socket.on('player_left', onPlayerLeft);
    socket.on('player_moved', onPlayerMoved);

    return () => {
      socket.off('server_joined', onJoined);
      socket.off('player_joined', onPlayerJoined);
      socket.off('player_left', onPlayerLeft);
      socket.off('player_moved', onPlayerMoved);
    };
  }, []);

  return (
    <>
      {players.map(id => (
         <RemotePlayer key={id} id={id} positions={positions} />
      ))}
    </>
  );
}

export default function App() {
  const [status, setStatus] = useState('CONNECTING...');
  const [activeServer, setActiveServer] = useState<string | null>(null);
  const [lobbyStats, setLobbyStats] = useState<Record<string, number>>({});

  useEffect(() => {
    socket.on('connect', () => setStatus('CONNECTED [LOBBY]'));
    socket.on('disconnect', () => {
      setStatus('CONNECTION LOST');
      setActiveServer(null);
    });
    socket.on('lobby_stats', (stats) => setLobbyStats(stats));

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('lobby_stats');
    };
  }, []);

  const joinServer = (name: string) => {
    if (socket.connected) {
      socket.emit('join_server', name);
      setActiveServer(name);
      setStatus(`LINK START: ${name}`);
    } else {
      alert("WARNING: Backend connection lost. Cannot link start.");
    }
  };

  const leaveServer = () => {
    socket.emit('leave_server');
    setActiveServer(null);
    setStatus('CONNECTED [LOBBY]');
  };

  return (
    <div className="min-h-screen flex flex-col p-8 border-2 border-blue-900 bg-black">
      <header className="border-b-2 border-blue-900 pb-4 mb-4 flex justify-between items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-widest text-blue-300">SAO MULTIPLAYER TERMINAL</h1>
          <p className="text-xs text-blue-700">STATUS: {status}</p>
        </div>
        {activeServer && (
           <button onClick={leaveServer} className="text-xs font-bold border border-red-900 text-red-500 hover:bg-red-950/50 px-4 py-2 transition-colors">
             [ LOGOUT // RETURN TO LOBBY ]
           </button>
        )}
      </header>

      {!activeServer ? (
        <main className="flex-1 flex items-center justify-center relative z-10">
          <div className="border border-blue-900 p-8 w-full max-w-xl bg-black shadow-2xl shadow-blue-900/10">
            <h2 className="text-xl font-bold text-blue-400 border-b border-blue-800 pb-4 mb-6">AVAILABLE SERVERS</h2>
            <div className="flex flex-col gap-4">
              {['Aincrad_01_Nature', 'Aincrad_02_Dungeon', 'Lobby_ALPHA'].map(server => (
                <button 
                  key={server} 
                  onClick={() => joinServer(server)}
                  className="group border border-blue-900 p-4 text-left font-mono text-blue-300 hover:bg-blue-900/30 hover:border-blue-500 transition-all flex justify-between focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <span className="tracking-wide text-blue-400 group-hover:text-blue-200 uppercase">&gt; {server}</span>
                  <div className="flex gap-4">
                    <span className="text-blue-600 group-hover:text-cyan-400">
                      [ {lobbyStats[server] || 0} PLAYERS ]
                    </span>
                    <span className="text-blue-800 group-hover:text-blue-400">
                      [ JOIN ]
                    </span>
                  </div>
                </button>
              ))}
            </div>
            <p className="text-center text-xs text-blue-800 mt-8">// SELECT A SERVER TO LINK START</p>
          </div>
          
          <div className="absolute inset-0 pointer-events-none opacity-20 -z-10 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-blue-900 via-black to-black"></div>
        </main>
      ) : (
        <main className="flex-1 border border-blue-900 relative outline-none bg-black overflow-hidden flex flex-col" tabIndex={0}>
          <div className="absolute inset-0">
            <Canvas camera={{ position: [0, 10, 15], fov: 60 }} shadows>
              <color attach="background" args={['#050510']} />
              <fog attach="fog" args={['#050510', 50, 150]} />
              
              <WorldEnvironment />
              <Player />
              <MultiplayerLayer />
            </Canvas>
          </div>
          <div className="absolute top-4 left-4 text-xs z-10 pointer-events-none text-blue-300 drop-shadow-md bg-black/50 p-2 border border-blue-900/50">
            // ACTIVE SERVER: {activeServer}
            <br/>// REALTIME PROCEDURAL TEXTURES ACTIVE
            <br/>// INFINITE WORLD GEN ACTIVE
            <br/>// MULTIPLAYER OVERRIDE ACTIVE
          </div>
          <div className="absolute bottom-4 left-4 border border-blue-900 p-4 bg-black/80 pointer-events-none z-10">
            <h3 className="text-sm font-bold text-blue-500 mb-2">CONTROLS:</h3>
            <ul className="text-xs text-blue-600 space-y-1">
              <li>[W] / [&uarr;] - FORWARD</li>
              <li>[S] / [&darr;] - BACKWARD</li>
              <li>[A] / [&larr;] - LEFT</li>
              <li>[D] / [&rarr;] - RIGHT</li>
              <li>[SPACE] - JUMP</li>
            </ul>
          </div>
        </main>
      )}
    </div>
  );
}
