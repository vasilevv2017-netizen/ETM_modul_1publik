
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { CanMessage, CanSpeed, MonitorView, CanRule, SavedTransmitMessage, ComButton } from '../types';
import TransmitDialog from './TransmitDialog';
import GraphView from './GraphView';

interface Props {
  deviceName: string;
  connectionStatus: 'connecting' | 'connected' | 'disconnected';
  speed: CanSpeed;
  onSpeedChange: (s: CanSpeed) => void;
  isCanOpen: boolean;
  onToggleCan: (open: boolean) => void;
  messages: CanMessage[];
  onDisconnect: () => void;
  logs: string[];
  isRecording: boolean;
  onToggleRecording: () => void;
  onClearLogs: () => void;
  onOpenLogFile: (content: string) => void;
  
  savedTxMessages: SavedTransmitMessage[];
  onSaveTxMessage: (msg: { name: string, id: string, data: string, period: number }) => void;
  onImportTxMessages: (messages: SavedTransmitMessage[]) => void;
  onDeleteSavedTx: (id: string) => void;
  
  canRules: CanRule[];
  onAddRule: (rule: Omit<CanRule, 'id'>) => void;
  onToggleRule: (id: string) => void;
  onDeleteRule: (id: string) => void;
}

const CanMonitor: React.FC<Props> = ({
  deviceName, connectionStatus, speed, onSpeedChange, isCanOpen, onToggleCan, messages, onDisconnect,
  logs, isRecording, onToggleRecording, onClearLogs, onOpenLogFile,
  savedTxMessages, onSaveTxMessage, onImportTxMessages, onDeleteSavedTx,
  canRules, onAddRule, onToggleRule, onDeleteRule
}) => {
  const [activeView, setActiveView] = useState<MonitorView>(MonitorView.Live);
  const [isTransmitOpen, setIsTransmitOpen] = useState(false);
  const [isConfirmSendOpen, setIsConfirmSendOpen] = useState(false);
  const [txMessage, setTxMessage] = useState({ id: '18FEF100', data: '00 FF 23 44 00 00 FF FF', period: 1000 });
  const [txSessionCount, setTxSessionCount] = useState(0);
  
  // Multiple periodic TX management
  const [activePeriodicIds, setActivePeriodicIds] = useState<Set<string>>(new Set());
  const intervalsRef = useRef<Map<string, number>>(new Map());
  
  const [newRule, setNewRule] = useState({ triggerId: '', triggerData: '', actionId: '', actionData: '' });
  const [playbackIndex, setPlaybackIndex] = useState(-1);
  const [isPlaybackActive, setIsPlaybackActive] = useState(false);
  const [isPlaybackLoop, setIsPlaybackLoop] = useState(false);

  const [comLogs, setComLogs] = useState<string[]>([]);
  const [comInput, setComInput] = useState('');
  const [comButtons, setComButtons] = useState<ComButton[]>([
    { id: '1', name: 'CMD 1', command: 'V', mode: 'text', repeatCount: 1, repeatPeriod: 1000 },
    { id: '2', name: 'CMD 2', command: 'N', mode: 'text', repeatCount: 1, repeatPeriod: 1000 },
    { id: '3', name: 'CMD 3', command: 'S5', mode: 'text', repeatCount: 1, repeatPeriod: 1000 },
    { id: '4', name: 'CMD 4', command: 'O', mode: 'text', repeatCount: 1, repeatPeriod: 1000 },
    { id: '5', name: 'CMD 5', command: 'C', mode: 'text', repeatCount: 1, repeatPeriod: 1000 },
    { id: '6', name: 'CMD 6', command: 'L', mode: 'text', repeatCount: 1, repeatPeriod: 1000 },
  ]);
  const [editingButton, setEditingButton] = useState<ComButton | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const txImportTxtRef = useRef<HTMLInputElement>(null);
  const comConfigInputRef = useRef<HTMLInputElement>(null);
  const logEndRef = useRef<HTMLDivElement>(null);
  const comLogEndRef = useRef<HTMLDivElement>(null);
  const longPressTimer = useRef<number | null>(null);

  const totalRx = useMemo(() => messages.reduce((acc, msg) => acc + msg.count, 0), [messages]);

  useEffect(() => {
    if (activeView === MonitorView.Logs) {
      logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    if (activeView === MonitorView.ComPort) {
      comLogEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, comLogs, activeView]);

  // Periodic TX Effect for multiple messages
  useEffect(() => {
    intervalsRef.current.forEach(id => clearInterval(id));
    intervalsRef.current.clear();

    if (isCanOpen && connectionStatus === 'connected') {
      activePeriodicIds.forEach(id_key => {
        const msg = savedTxMessages.find(m => m.id_key === id_key);
        if (msg) {
          const intervalId = window.setInterval(() => {
            setTxSessionCount(prev => prev + 1);
          }, Math.max(10, msg.period));
          intervalsRef.current.set(id_key, intervalId);
        }
      });
    }

    return () => {
      intervalsRef.current.forEach(id => clearInterval(id));
      intervalsRef.current.clear();
    };
  }, [activePeriodicIds, isCanOpen, connectionStatus, savedTxMessages]);

  const handleTogglePeriodic = (id_key: string) => {
    setActivePeriodicIds(prev => {
      const next = new Set(prev);
      if (next.has(id_key)) {
        next.delete(id_key);
      } else {
        next.add(id_key);
      }
      return next;
    });
  };

  const stopAllPeriodic = () => {
    setActivePeriodicIds(new Set());
  };

  const handleConfirmSend = () => {
    setTxSessionCount(prev => prev + 1);
    setIsConfirmSendOpen(false);
  };

  const handleClearMonitor = () => {
    onClearLogs(); 
    setPlaybackIndex(-1);
    setIsPlaybackActive(false);
  };

  // TX Export as TXT (Format: Name|ID|Data|Period)
  const exportSavedTxTxt = () => {
    if (savedTxMessages.length === 0) {
      alert('Список сохраненных сообщений пуст.');
      return;
    }
    try {
      const lines = savedTxMessages.map(m => `${m.name}|${m.id}|${m.data}|${m.period}`);
      const content = lines.join('\n');
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `etm_tx_list_${Date.now()}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Ошибка экспорта TXT: ' + err);
    }
  };

  // TX Import from TXT
  const importSavedTxTxt = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const lines = text.split('\n').filter(l => l.trim() !== '');
        const newMsgs: SavedTransmitMessage[] = lines.map((line, index) => {
          const [name, id, data, period] = line.split('|');
          return {
            id_key: `imported_${Date.now()}_${index}`,
            name: name || `MSG ${id}`,
            id: id || '000',
            data: data || '',
            period: parseInt(period) || 1000
          };
        });
        onImportTxMessages(newMsgs);
      } catch (err) {
        alert('Ошибка импорта TXT: ' + err);
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const exportComButtons = () => {
    if (comButtons.length === 0) return;
    const data = JSON.stringify(comButtons, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `etm_com_buttons_${new Date().getTime()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const importComButtons = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target?.result as string);
        if (Array.isArray(data)) {
          setComButtons(data);
        }
      } catch (err) {
        alert('Ошибка импорта кнопок');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const addNewComButton = () => {
    const newBtn: ComButton = {
      id: Date.now().toString(),
      name: `NEW CMD ${comButtons.length + 1}`,
      command: '',
      mode: 'text',
      repeatCount: 1,
      repeatPeriod: 1000
    };
    setComButtons(prev => [...prev, newBtn]);
    setEditingButton(newBtn);
  };

  const deleteComButton = (id: string) => {
    if (confirm('Удалить кнопку?')) {
      setComButtons(prev => prev.filter(b => b.id !== id));
      setEditingButton(null);
    }
  };

  const addComLog = (msg: string, type: 'tx' | 'rx') => {
    const time = new Date().toLocaleTimeString('ru-RU', { hour12: false });
    setComLogs(prev => [...prev, `[${time}] ${type === 'tx' ? '>>' : '<<'} ${msg}`]);
  };

  const sendComCommand = (cmd: string, mode: 'text' | 'hex', repeat: number = 1, period: number = 1000) => {
    if (!cmd) return;
    let count = 0;
    const interval = setInterval(() => {
      addComLog(cmd, 'tx');
      setTimeout(() => addComLog('\r', 'rx'), 50);
      count++;
      if (count >= repeat) clearInterval(interval);
    }, period);
    if (repeat <= 1) clearInterval(interval);
  };

  const handleButtonTouchStart = (btn: ComButton) => {
    longPressTimer.current = window.setTimeout(() => {
      setEditingButton(btn);
      longPressTimer.current = null;
    }, 2000);
  };

  const handleButtonTouchEnd = (btn: ComButton) => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
      sendComCommand(btn.command, btn.mode, btn.repeatCount, btn.repeatPeriod);
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-gray-950">
      <div className="bg-gray-900 border-b border-white/5 p-3 flex justify-between items-center shrink-0 shadow-lg z-10">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className={`w-2.5 h-2.5 rounded-full shadow-lg transition-all duration-500 ${
              connectionStatus === 'connected' ? 'bg-green-500 shadow-green-500/50' :
              connectionStatus === 'connecting' ? 'bg-yellow-500 shadow-yellow-500/50 animate-pulse' :
              'bg-red-500 shadow-red-500/50'
            }`}></div>
          </div>
          <div>
            <h3 className="text-[8px] font-mono text-gray-600 uppercase tracking-widest leading-none mb-1">
              {connectionStatus === 'connected' ? 'CONNECTED' : connectionStatus === 'connecting' ? 'CONNECTING...' : 'DISCONNECTED'}
            </h3>
            <p className="font-black text-red-500 text-xs tracking-tight leading-none uppercase">
              {deviceName}
            </p>
          </div>
        </div>
        <div className="text-right">
          <h3 className="text-[8px] font-mono text-gray-600 uppercase tracking-widest leading-none mb-1">Protocol</h3>
          <p className="font-black text-gray-300 text-xs leading-none">Lawicell J1939</p>
        </div>
      </div>

      <div className="flex bg-gray-900/50 p-1.5 gap-2 shrink-0 overflow-x-auto scrollbar-hide border-b border-white/5">
        {(Object.values(MonitorView) as MonitorView[]).map(view => (
          <button 
            key={view}
            onClick={() => setActiveView(view)}
            className={`min-w-[70px] flex-1 py-2 text-[8px] font-black tracking-widest transition-all rounded-lg ${
              activeView === view 
                ? 'bg-red-600 text-white shadow-lg shadow-red-900/30' 
                : 'text-gray-500 hover:text-gray-400'
            }`}
          >
            {view}
          </button>
        ))}
      </div>

      <div className="flex-1 flex flex-col overflow-hidden relative">
        {activeView === MonitorView.Live && (
          <div className="flex-1 flex flex-col overflow-hidden bg-gray-950">
            <div className="p-3 grid grid-cols-3 gap-2 shrink-0">
              {(['125', '250', '500'] as CanSpeed[]).map((s) => (
                <button
                  key={s}
                  onClick={() => onSpeedChange(s)}
                  disabled={isCanOpen || connectionStatus !== 'connected'}
                  className={`py-2 rounded-lg font-mono text-[10px] font-bold border transition-all ${
                    speed === s 
                      ? 'bg-gradient-to-b from-red-500 to-red-700 border-red-400 text-white shadow-md shadow-red-900/20' 
                      : 'bg-gray-900 border-white/5 text-gray-500'
                  } disabled:opacity-40`}
                >
                  {s}K
                </button>
              ))}
            </div>

            <div className="px-3 pb-3 shrink-0 flex gap-2">
              <button
                onClick={() => onToggleCan(!isCanOpen)}
                disabled={connectionStatus !== 'connected'}
                className={`flex-1 py-2.5 rounded-lg font-black transition-all shadow-lg text-[10px] uppercase tracking-widest border border-t-white/10 ${
                  isCanOpen 
                    ? 'bg-gray-800 text-gray-500 border-white/5' 
                    : 'bg-gradient-to-b from-green-500 to-green-700 text-white shadow-green-900/20 border-green-400'
                } active:scale-[0.98] disabled:opacity-30`}
              >
                {isCanOpen ? 'CLOSE BUS' : 'OPEN BUS'}
              </button>
              <button 
                onClick={handleClearMonitor}
                className="px-4 py-2.5 bg-gray-900 border border-white/5 rounded-lg font-black text-[9px] text-gray-600 uppercase tracking-widest hover:text-white transition-all active:scale-95"
              >
                Clear
              </button>
            </div>

            <div className="px-4 pb-1.5 flex justify-between items-center shrink-0">
               <span className="text-[8px] font-mono text-gray-700 uppercase tracking-widest font-black">Received Messages</span>
               <div className="flex items-center gap-1.5">
                 <span className="text-[8px] font-mono text-gray-800">RX:</span>
                 <span className="text-[9px] font-mono font-black text-green-500/70 tabular-nums">{totalRx}</span>
               </div>
            </div>

            <div className="flex-1 flex flex-col px-3 pb-3 overflow-hidden">
              <div className="bg-black/40 rounded-t-xl border-x border-t border-white/5 flex text-[8px] font-mono text-gray-600 p-2 uppercase tracking-widest shrink-0">
                <div className="w-[28%]">CAN ID</div>
                <div className="flex-1">DATA PAYLOAD</div>
                <div className="w-10 text-right">CNT</div>
              </div>
              <div className="flex-1 bg-black/60 border border-white/5 overflow-y-auto monitor-scroll font-mono text-[10px] rounded-b-xl shadow-inner">
                {messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-800 italic space-y-2 opacity-30">
                    <span className="text-[9px] tracking-[0.2em] uppercase font-black">{isCanOpen && connectionStatus === 'connected' ? 'BUS LISTENING...' : 'BUS CLOSED'}</span>
                  </div>
                ) : (
                  <div className="divide-y divide-white/5">
                    {messages.sort((a, b) => a.id.localeCompare(b.id)).map((msg) => (
                      <div key={msg.id} className="flex p-2 items-center hover:bg-white/5 transition-colors group">
                        <div className="w-[28%] text-red-500 font-black truncate pr-2 tracking-tighter">{msg.id}</div>
                        <div className="flex-1 text-gray-400 break-all leading-tight text-[10px] tracking-tight">{msg.data}</div>
                        <div className="w-10 text-right">
                          <span 
                            key={msg.count} 
                            className="inline-block px-1.5 py-0.5 bg-green-500/10 text-green-500 font-black rounded-md text-[9px] tabular-nums"
                          >
                            {msg.count}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeView === MonitorView.TX && (
          <div className="flex-1 flex flex-col overflow-hidden bg-gray-950 p-4">
            <div className="flex justify-between items-center mb-4 shrink-0">
              <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest">TX Message List (.txt)</h4>
              <div className="flex gap-2">
                <button onClick={stopAllPeriodic} className="px-3 py-1.5 bg-red-600/10 text-red-500 border border-red-600/30 rounded-lg text-[8px] font-black uppercase tracking-widest shadow-lg">Stop All</button>
                <button onClick={exportSavedTxTxt} className="px-3 py-1.5 bg-gray-800 text-gray-300 rounded-lg text-[8px] font-black uppercase tracking-widest border border-white/5">Export .txt</button>
                <button onClick={() => txImportTxtRef.current?.click()} className="px-3 py-1.5 bg-gray-800 text-gray-300 rounded-lg text-[8px] font-black uppercase tracking-widest border border-white/5">Import .txt</button>
                <input type="file" ref={txImportTxtRef} className="hidden" accept=".txt" onChange={importSavedTxTxt} />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto monitor-scroll space-y-3 pr-1">
              {savedTxMessages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-gray-700 opacity-30 italic uppercase tracking-[0.2em] text-[10px]">
                  No saved messages
                </div>
              ) : (
                savedTxMessages.map(msg => {
                  const isActive = activePeriodicIds.has(msg.id_key);
                  return (
                    <div key={msg.id_key} className="bg-gray-900 border border-white/5 rounded-xl p-4 shadow-lg flex flex-col gap-3 group transition-all hover:border-white/10">
                      <div className="flex justify-between items-start">
                        <div className="overflow-hidden">
                          <div className="text-[10px] font-black text-gray-300 uppercase mb-1 truncate">{msg.name || msg.id}</div>
                          <div className="flex gap-2 text-[10px] font-mono">
                            <span className="text-red-500 font-bold">{msg.id}</span>
                            <span className="text-gray-500 truncate opacity-60 italic">{msg.data}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[8px] font-mono text-gray-600 bg-black/40 px-1.5 py-0.5 rounded tracking-tighter">{msg.period}ms</span>
                          <button onClick={() => onDeleteSavedTx(msg.id_key)} className="text-gray-700 hover:text-red-500 px-1 font-black transition-colors">×</button>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-2">
                        <button 
                          onClick={() => {
                            setTxMessage({ id: msg.id, data: msg.data, period: msg.period });
                            setIsConfirmSendOpen(true);
                          }}
                          disabled={!isCanOpen || connectionStatus !== 'connected'}
                          className="py-2.5 bg-blue-600/10 text-blue-500 border border-blue-600/30 rounded-lg text-[8px] font-black uppercase tracking-widest hover:bg-blue-600 hover:text-white transition-all disabled:opacity-20"
                        >
                          Send Once
                        </button>
                        <button 
                          onClick={() => handleTogglePeriodic(msg.id_key)}
                          disabled={!isCanOpen || connectionStatus !== 'connected'}
                          className={`py-2.5 rounded-lg text-[8px] font-black uppercase tracking-widest transition-all border disabled:opacity-20 ${isActive ? 'bg-red-600 text-white border-red-400 animate-pulse' : 'bg-green-600/10 text-green-500 border-green-600/30 hover:bg-green-600 hover:text-white'}`}
                        >
                          {isActive ? 'Stop' : 'Start Continuous'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {activeView === MonitorView.Logs && (
          <div className="flex-1 flex flex-col overflow-hidden bg-gray-950">
            <div className="p-3 grid grid-cols-4 gap-2 shrink-0">
              <button onClick={onToggleRecording} disabled={!isCanOpen || connectionStatus !== 'connected'} className={`py-2 rounded-lg font-black text-[9px] border transition-all ${isRecording ? 'bg-red-600 text-white animate-pulse shadow-lg shadow-red-900/40' : 'bg-gray-900 text-gray-500 disabled:opacity-20'}`}>{isRecording ? 'STOP' : 'REC'}</button>
              <button onClick={() => {
                if (logs.length === 0) return;
                const blob = new Blob([logs.join('\n')], { type: 'text/plain' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `can_logs_${new Date().getTime()}.txt`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
              }} disabled={logs.length === 0} className="py-2 bg-gray-900 text-gray-400 rounded-lg font-black text-[9px] disabled:opacity-20">SAVE</button>
              <button onClick={() => fileInputRef.current?.click()} className="py-2 bg-gray-900 text-gray-400 rounded-lg font-black text-[9px]">OPEN</button>
              <button onClick={handleClearMonitor} className="py-2 bg-red-900/10 text-red-600 rounded-lg font-black text-[9px]">CLEAR</button>
              <input type="file" ref={fileInputRef} className="hidden" accept=".txt" onChange={e => {
                const f = e.target.files?.[0];
                if (f) {
                  const r = new FileReader();
                  r.onload = ev => onOpenLogFile(ev.target?.result as string);
                  r.readAsText(f);
                }
              }} />
            </div>

            <div className="px-3 pb-3 shrink-0">
              <div className="bg-gray-900/40 border border-white/5 rounded-lg p-2.5 flex items-center justify-between shadow-inner">
                <div className="flex items-center gap-3">
                   <button 
                     onClick={() => setIsPlaybackActive(!isPlaybackActive)}
                     disabled={!isCanOpen || connectionStatus !== 'connected' || logs.length === 0}
                     className={`w-10 h-10 flex items-center justify-center rounded-lg transition-all ${isPlaybackActive ? 'bg-red-600 text-white' : 'bg-gray-800 text-gray-400'} disabled:opacity-20 shadow-md`}
                   >
                     {isPlaybackActive ? (
                       <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd"/></svg>
                     ) : (
                       <svg className="w-4 h-4 translate-x-0.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd"/></svg>
                     )}
                   </button>
                   <div className="flex flex-col">
                      <span className="text-[8px] font-mono text-gray-600 uppercase tracking-widest font-black leading-none mb-1.5">REPLAY BUS</span>
                      <span className="text-[10px] font-mono text-red-500 font-bold leading-none tabular-nums">
                        {playbackIndex + 1} / {logs.length}
                      </span>
                   </div>
                </div>
                <div className="flex items-center gap-3">
                   <button 
                     onClick={() => setIsPlaybackLoop(!isPlaybackLoop)}
                     className={`px-3 py-2 rounded-md font-black text-[8px] uppercase tracking-widest transition-all border ${isPlaybackLoop ? 'bg-blue-600 text-white border-blue-400' : 'bg-gray-800 text-gray-600 border-white/5'}`}
                   >
                     LOOP
                   </button>
                   <button 
                     onClick={() => { setPlaybackIndex(-1); setIsPlaybackActive(false); }}
                     className="px-3 py-2 bg-gray-900 border border-white/5 rounded-md text-[8px] font-black text-gray-600 hover:text-white uppercase tracking-widest"
                   >
                     RESET
                   </button>
                </div>
              </div>
            </div>

            <div className="flex-1 mx-3 mb-3 bg-black/40 border border-white/5 overflow-y-auto monitor-scroll p-3 font-mono text-[10px] rounded-xl shadow-inner text-gray-500 leading-relaxed">
              {logs.length === 0 ? <div className="flex items-center justify-center h-full opacity-20 uppercase tracking-[0.3em]">No Data</div> : (
                <div className="space-y-1">
                  {logs.map((log, i) => {
                    const isActiveLine = i === playbackIndex;
                    return (
                      <div key={i} className={`flex items-center justify-between group py-1 rounded-md px-1 transition-colors ${isActiveLine ? 'bg-red-600/20 border-l-2 border-red-600' : 'hover:bg-white/5'}`}>
                        <span className={`${isActiveLine ? 'text-red-500 font-bold' : log.includes('[TX]') ? 'text-blue-500' : log.includes('[RULE]') ? 'text-green-500' : 'text-gray-500'} truncate flex-1`}>
                          {log}
                        </span>
                      </div>
                    );
                  })}
                  <div ref={logEndRef} />
                </div>
              )}
            </div>
          </div>
        )}

        {activeView === MonitorView.Logic && (
          <div className="flex-1 flex flex-col overflow-hidden bg-gray-950 p-4">
            <div className="bg-gray-900/50 p-5 rounded-2xl border border-white/5 shadow-inner mb-6 space-y-4">
              <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                <span className="w-1.5 h-1.5 bg-red-600 rounded-full"></span> New Relay Rule
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <input type="text" placeholder="Trigger ID" value={newRule.triggerId} onChange={e => setNewRule({...newRule, triggerId: e.target.value.toUpperCase()})} className="bg-black/40 border border-white/5 rounded-lg p-3 text-xs font-mono text-red-500 focus:outline-none" />
                <input type="text" placeholder="Trigger Data (opt)" value={newRule.triggerData} onChange={e => setNewRule({...newRule, triggerData: e.target.value.toUpperCase()})} className="bg-black/40 border border-white/5 rounded-lg p-3 text-xs font-mono text-gray-400 focus:outline-none" />
                <input type="text" placeholder="Action ID" value={newRule.actionId} onChange={e => setNewRule({...newRule, actionId: e.target.value.toUpperCase()})} className="bg-black/40 border border-white/5 rounded-lg p-3 text-xs font-mono text-blue-500 focus:outline-none" />
                <input type="text" placeholder="Action Data" value={newRule.actionData} onChange={e => setNewRule({...newRule, actionData: e.target.value.toUpperCase()})} className="bg-black/40 border border-white/5 rounded-lg p-3 text-xs font-mono text-gray-300 focus:outline-none" />
              </div>
              <button 
                onClick={() => {
                  if (newRule.triggerId && newRule.actionId && newRule.actionData) {
                    onAddRule({ ...newRule, enabled: true });
                    setNewRule({ triggerId: '', triggerData: '', actionId: '', actionData: '' });
                  }
                }}
                className="w-full py-3 bg-red-600/20 text-red-500 border border-red-600/30 rounded-lg font-black text-[10px] uppercase hover:bg-red-600 hover:text-white transition-all"
              >
                Add Condition Rule
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 monitor-scroll pr-1">
              {canRules.length === 0 ? <div className="text-center py-10 text-gray-700 uppercase tracking-widest text-[10px]">No logic rules set</div> : (
                canRules.map(rule => (
                  <div key={rule.id} className="bg-gray-900 border border-white/5 rounded-xl p-4 shadow-lg flex items-center gap-4 group">
                    <button onClick={() => onToggleRule(rule.id)} className={`w-10 h-10 rounded-lg flex items-center justify-center transition-all ${rule.enabled ? 'bg-green-600 text-white shadow-lg shadow-green-900/30' : 'bg-gray-800 text-gray-600'}`}>
                      {rule.enabled ? 'ON' : 'OFF'}
                    </button>
                    <div className="flex-1 overflow-hidden">
                      <div className="flex items-center gap-2 text-[10px] font-mono text-gray-500 mb-1">
                        <span className="text-red-500 font-bold">{rule.triggerId}</span>
                        <span>{rule.triggerData ? `[${rule.triggerData}]` : '*'}</span>
                        <svg className="w-3 h-3 rotate-90 opacity-30" fill="currentColor" viewBox="0 0 20 20"><path d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v2H7a1 1 0 100 2h2v2a1 1 0 102 0v-2h2a1 1 0 100-2h-2V7z"/></svg>
                        <span className="text-blue-500 font-bold">{rule.actionId}</span>
                      </div>
                      <div className="text-[9px] font-mono text-gray-400 truncate opacity-60 italic">{rule.actionData}</div>
                    </div>
                    <button onClick={() => onDeleteRule(rule.id)} className="w-8 h-8 rounded-lg bg-red-900/10 text-red-900 opacity-0 group-hover:opacity-100 transition-opacity">×</button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeView === MonitorView.ComPort && (
          <div className="flex-1 flex flex-col overflow-hidden bg-gray-950 p-4">
            <div className="h-1/3 bg-black/60 border border-white/5 rounded-xl p-4 overflow-y-auto font-mono text-[10px] leading-relaxed monitor-scroll flex flex-col shadow-inner">
              {comLogs.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-gray-700 uppercase tracking-widest opacity-30 italic">No Traffic</div>
              ) : (
                comLogs.map((log, i) => (
                  <div key={i} className={log.includes('>>') ? 'text-red-500' : 'text-green-500'}>{log}</div>
                ))
              )}
              <div ref={comLogEndRef} />
            </div>

            <div className="flex justify-between items-center py-2 px-1 shrink-0">
               <span className="text-[10px] font-black text-gray-600 uppercase tracking-widest">Programmable Buttons</span>
               <div className="flex gap-2">
                 <button onClick={exportComButtons} className="px-3 py-1 bg-gray-900 border border-white/5 rounded-md text-[8px] font-black text-gray-500 hover:text-white uppercase tracking-tighter">Export</button>
                 <button onClick={() => comConfigInputRef.current?.click()} className="px-3 py-1 bg-gray-900 border border-white/5 rounded-md text-[8px] font-black text-gray-500 hover:text-white uppercase tracking-tighter">Import</button>
                 <button onClick={addNewComButton} className="px-3 py-1 bg-red-600/20 border border-red-600/30 rounded-md text-[8px] font-black text-red-500 hover:bg-red-600 hover:text-white uppercase tracking-tighter">Add Button</button>
                 <input type="file" ref={comConfigInputRef} className="hidden" accept=".json" onChange={importComButtons} />
               </div>
            </div>

            <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-3 py-2 overflow-y-auto monitor-scroll">
              {comButtons.map((btn) => (
                <button
                  key={btn.id}
                  onTouchStart={() => handleButtonTouchStart(btn)}
                  onTouchEnd={() => handleButtonTouchEnd(btn)}
                  onMouseDown={() => handleButtonTouchStart(btn)}
                  onMouseUp={() => handleButtonTouchEnd(btn)}
                  className="bg-gray-900 border border-white/5 rounded-xl p-3 flex flex-col items-center justify-center transition-all active:scale-95 active:bg-red-900/10 group relative min-h-[70px] shadow-lg"
                >
                  <span className="text-gray-100 font-black text-xs tracking-tight group-hover:text-red-500 text-center line-clamp-1">{btn.name}</span>
                  <span className="text-[9px] font-mono text-gray-600 mt-1 uppercase truncate w-full px-2 text-center opacity-70">{btn.command || 'EMPTY'}</span>
                  {btn.repeatCount > 1 && (
                    <span className="absolute top-1.5 right-1.5 text-[8px] bg-blue-600 text-white px-1.5 rounded-full font-black shadow-md shadow-blue-900/50">×{btn.repeatCount}</span>
                  )}
                </button>
              ))}
            </div>

            <div className="flex gap-2 shrink-0 pt-2">
              <input
                type="text"
                value={comInput}
                onChange={(e) => setComInput(e.target.value)}
                placeholder="Enter command..."
                className="flex-1 bg-black/60 border border-white/5 rounded-xl p-3 font-mono text-sm text-gray-100 focus:outline-none focus:border-red-600/50"
              />
              <button
                onClick={() => {
                  if (comInput) {
                    sendComCommand(comInput, 'text');
                    setComInput('');
                  }
                }}
                className="bg-red-600 text-white font-black px-5 rounded-xl text-[10px] uppercase tracking-widest active:scale-95 shadow-lg shadow-red-900/30"
              >
                Send
              </button>
            </div>
          </div>
        )}

        {activeView === MonitorView.Graph && (
          <GraphView messages={messages} />
        )}
      </div>

      <div className="p-4 bg-gray-900/90 backdrop-blur-md space-y-3 shrink-0 border-t border-white/5 rounded-t-2xl shadow-[0_-10px_30px_rgba(0,0,0,0.5)]">
        <div className="bg-black/50 border border-white/5 p-2.5 rounded-xl flex items-center justify-between shadow-inner">
          <div onClick={() => setIsTransmitOpen(true)} className="flex-1 cursor-pointer">
            <div className="flex items-center gap-2 mb-1">
              <h4 className="text-[8px] text-gray-600 font-mono uppercase tracking-widest">Selected TX</h4>
              <span className={`text-[8px] font-mono font-black tabular-nums px-1.5 rounded transition-colors bg-blue-500/10 text-blue-500`}>
                SNT: {txSessionCount}
              </span>
            </div>
            <div className="flex gap-3 text-xs font-mono items-center">
              <span className="text-red-600 font-black">{txMessage.id}</span>
              <span className="text-gray-500 truncate max-w-[120px]">{txMessage.data}</span>
              <span className="text-[8px] text-gray-700 bg-gray-800/50 px-1 rounded font-black tabular-nums">{txMessage.period}ms</span>
            </div>
          </div>
          <button 
            onClick={() => {
              const name = prompt('Введите название для этого сообщения:', `MSG ${txMessage.id}`);
              if (name) onSaveTxMessage({ ...txMessage, name });
            }}
            className="w-8 h-8 rounded-lg bg-gray-800 flex items-center justify-center text-gray-500 shadow-lg border border-white/5 hover:text-red-500 transition-all"
            title="Save Message"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
            </svg>
          </button>
        </div>

        <div className="flex gap-2">
          <button 
            disabled={!isCanOpen || connectionStatus !== 'connected'} 
            onClick={() => setIsConfirmSendOpen(true)}
            className="flex-1 py-2.5 bg-gradient-to-b from-blue-500 to-blue-700 disabled:from-gray-800 disabled:to-gray-900 text-white font-black rounded-xl transition-all text-[10px] uppercase shadow-lg shadow-blue-900/20 active:scale-95 border-t border-white/10"
          >
            SEND ONCE
          </button>
          <button onClick={onDisconnect} className="w-1/4 py-2.5 bg-gray-800 text-gray-500 border border-white/5 font-black rounded-xl active:bg-red-900/40 transition-all text-[9px] uppercase tracking-tighter">DISC</button>
        </div>
      </div>

      {editingButton && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-6 bg-black/95 backdrop-blur-xl">
          <div className="w-full max-w-sm bg-gray-900 border border-white/10 rounded-2xl p-6 shadow-2xl relative">
            <button 
              onClick={() => deleteComButton(editingButton.id)}
              className="absolute top-6 right-16 w-8 h-8 rounded-lg bg-red-900/20 text-red-500 flex items-center justify-center text-lg shadow-lg border border-red-900/30 hover:bg-red-600 hover:text-white transition-all"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
            </button>
            <h3 className="text-lg font-black text-gray-100 uppercase mb-5 tracking-tight">Настройка кнопки</h3>
            <div className="space-y-3">
              <input type="text" placeholder="Название" value={editingButton.name} onChange={e => setEditingButton({...editingButton, name: e.target.value})} className="w-full bg-black/60 border border-white/5 rounded-lg p-2.5 font-mono text-xs text-gray-100" />
              <input type="text" placeholder="Команда" value={editingButton.command} onChange={e => setEditingButton({...editingButton, command: e.target.value})} className="w-full bg-black/60 border border-white/5 rounded-lg p-2.5 font-mono text-xs text-red-500" />
              <div className="flex gap-2 pt-3">
                <button 
                  onClick={() => {
                    setComButtons(prev => prev.map(b => b.id === editingButton.id ? editingButton : b));
                    setEditingButton(null);
                  }}
                  className="flex-1 py-3 bg-red-600 text-white font-black rounded-xl uppercase text-[10px] tracking-widest shadow-lg"
                >
                  Save
                </button>
                <button onClick={() => setEditingButton(null)} className="flex-1 py-3 bg-gray-800 text-gray-400 font-black rounded-xl uppercase text-[10px] tracking-widest border border-white/5">Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isConfirmSendOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-6 bg-black/90 backdrop-blur-xl">
          <div className="w-full max-w-sm bg-gray-900 border border-white/10 rounded-2xl p-7 shadow-2xl">
            <h3 className="text-xl font-black text-white uppercase mb-1.5">Send Packet?</h3>
            <div className="bg-black/50 rounded-xl p-4 mb-6 border border-white/5 shadow-inner font-mono text-xs">
               <div className="flex justify-between mb-2"><span className="text-gray-600">ID:</span><span className="text-red-500 font-black">{txMessage.id}</span></div>
               <div className="text-gray-400 break-all">{txMessage.data}</div>
            </div>
            <div className="flex flex-col gap-2.5">
               <button onClick={handleConfirmSend} className="w-full py-3.5 bg-red-600 text-white font-black rounded-xl shadow-xl text-[10px] uppercase tracking-widest">Confirm Send</button>
               <button onClick={() => setIsConfirmSendOpen(false)} className="w-full py-3.5 bg-gray-800 text-gray-400 font-black rounded-xl border border-white/5 text-[10px] uppercase tracking-widest">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {isTransmitOpen && (
        <TransmitDialog 
          initialMsg={txMessage}
          onSave={(msg) => { setTxMessage(msg); setIsTransmitOpen(false); }}
          onClose={() => setIsTransmitOpen(false)}
        />
      )}
    </div>
  );
};

export default CanMonitor;
