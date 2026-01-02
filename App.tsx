
import React, { useState, useEffect } from 'react';
import { AppStep, CanMessage, CanSpeed, CanRule, SavedTransmitMessage } from './types';
import SplashScreen from './components/SplashScreen';
import BluetoothConnection from './components/BluetoothConnection';
import CanMonitor from './components/CanMonitor';

const App: React.FC = () => {
  const [step, setStep] = useState<AppStep>(AppStep.Splash);
  const [connectedDevice, setConnectedDevice] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected');
  const [canSpeed, setCanSpeed] = useState<CanSpeed>('250');
  const [isCanOpen, setIsCanOpen] = useState(false);
  const [messages, setMessages] = useState<Map<string, CanMessage>>(new Map());
  
  // Логирование
  const [logs, setLogs] = useState<string[]>([]);
  const [isRecording, setIsRecording] = useState(false);

  // Новые функции: Сохраненные сообщения и Логические правила
  const [savedTxMessages, setSavedTxMessages] = useState<SavedTransmitMessage[]>([]);
  const [canRules, setCanRules] = useState<CanRule[]>([]);

  // Симуляция трафика J1939 и команд Lawicell
  useEffect(() => {
    if (!isCanOpen || connectionStatus !== 'connected') return;

    const interval = setInterval(() => {
      const pgnList = ['0CF00400', '18FEF200', '18FEEE00', '0C000000', '18FECA00'];
      const randomPgn = pgnList[Math.floor(Math.random() * pgnList.length)];
      
      const rawBytes = Array.from({ length: 8 }, () => 
        Math.floor(Math.random() * 256).toString(16).padStart(2, '0').toUpperCase()
      );
      const dataStr = rawBytes.join(' ');
      
      const lawicellFrame = `T${randomPgn}8${rawBytes.join('')}`;
      const timestamp = new Date().toLocaleTimeString('ru-RU', { hour12: false }) + '.' + new Date().getMilliseconds().toString().padStart(3, '0');

      // 1. Обновление "Живого" монитора
      setMessages(prev => {
        const next = new Map<string, CanMessage>(prev);
        const existing = next.get(randomPgn);
        next.set(randomPgn, {
          id: randomPgn,
          data: dataStr,
          count: (existing?.count || 0) + 1,
          timestamp: Date.now(),
          isExtended: true
        });
        return next;
      });

      // 2. Запись в лог
      if (isRecording) {
        setLogs(prev => [...prev, `${timestamp}  RX  ${lawicellFrame}`]);
      }

      // 3. Проверка логических правил
      canRules.forEach(rule => {
        if (rule.enabled && rule.triggerId === randomPgn) {
          if (!rule.triggerData || dataStr.replace(/\s/g, '').includes(rule.triggerData.replace(/\s/g, ''))) {
            const ruleTime = new Date().toLocaleTimeString('ru-RU', { hour12: false }) + '.' + new Date().getMilliseconds().toString().padStart(3, '0');
            const actionFrame = `T${rule.actionId}8${rule.actionData.replace(/\s/g, '')}`;
            
            setLogs(prev => [...prev, `${ruleTime}  [RULE] Match ${rule.triggerId} -> TX ${rule.actionId}`]);
            if (isRecording) {
              setLogs(prev => [...prev, `${ruleTime}  TX  ${actionFrame}`]);
            }
          }
        }
      });
    }, 400);

    return () => clearInterval(interval);
  }, [isCanOpen, isRecording, canRules, connectionStatus]);

  const handleNextFromSplash = () => setStep(AppStep.Bluetooth);
  
  const handleDeviceConnect = (deviceName: string) => {
    setConnectedDevice(deviceName);
    setConnectionStatus('connecting');
    setStep(AppStep.Monitor);
    setLogs(prev => [...prev, `[SYSTEM] Connecting to ${deviceName}...`]);
    
    setTimeout(() => {
      setConnectionStatus('connected');
      setLogs(prev => [...prev, `[SYSTEM] Connected to ${deviceName} at 9600 bps`]);
    }, 1500);
  };

  const handleDisconnect = () => {
    setIsCanOpen(false);
    setIsRecording(false);
    setConnectedDevice(null);
    setConnectionStatus('disconnected');
    setMessages(new Map());
    setLogs([]);
    setStep(AppStep.Bluetooth);
  };

  const toggleCan = (open: boolean) => {
    const speedCmd = canSpeed === '125' ? 'S4' : canSpeed === '250' ? 'S5' : 'S6';
    if (open) {
      setLogs(prev => [...prev, `[TX] ${speedCmd}`, `[TX] O`]);
    } else {
      setLogs(prev => [...prev, `[TX] C`]);
      setIsRecording(false);
    }
    setIsCanOpen(open);
    if (!open) setMessages(new Map());
  };

  return (
    <div className="h-full w-full bg-gray-900 text-gray-100 flex flex-col overflow-hidden select-none">
      {step === AppStep.Splash && (
        <SplashScreen onNext={handleNextFromSplash} />
      )}

      {step === AppStep.Bluetooth && (
        <BluetoothConnection onConnect={handleDeviceConnect} />
      )}

      {step === AppStep.Monitor && (
        <CanMonitor 
          deviceName={connectedDevice || 'Unknown'} 
          connectionStatus={connectionStatus}
          speed={canSpeed}
          onSpeedChange={(s) => {
            setCanSpeed(s);
            setLogs(prev => [...prev, `[SYSTEM] Speed set to ${s} KB/s`]);
          }}
          isCanOpen={isCanOpen}
          onToggleCan={toggleCan}
          messages={Array.from(messages.values())}
          onDisconnect={handleDisconnect}
          logs={logs}
          isRecording={isRecording}
          onToggleRecording={() => setIsRecording(!isRecording)}
          onClearLogs={() => setLogs([])}
          onOpenLogFile={(content) => setLogs(content.split('\n').filter(l => l.trim() !== ''))}
          
          savedTxMessages={savedTxMessages}
          onSaveTxMessage={(msg) => setSavedTxMessages(prev => [...prev, { ...msg, id_key: Date.now().toString() }])}
          onImportTxMessages={(msgs) => setSavedTxMessages(msgs)}
          onDeleteSavedTx={(id) => setSavedTxMessages(prev => prev.filter(m => m.id_key !== id))}
          
          canRules={canRules}
          onAddRule={(rule) => setCanRules(prev => [...prev, { ...rule, id: Date.now().toString() }])}
          onToggleRule={(id) => setCanRules(prev => prev.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r))}
          onDeleteRule={(id) => setCanRules(prev => prev.filter(r => r.id !== id))}
        />
      )}
    </div>
  );
};

export default App;
