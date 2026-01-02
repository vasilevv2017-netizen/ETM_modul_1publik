
import React, { useState, useEffect } from 'react';

interface Props {
  onConnect: (name: string) => void;
}

const BluetoothConnection: React.FC<Props> = ({ onConnect }) => {
  const [isScanning, setIsScanning] = useState(false);
  const [devices, setDevices] = useState<{ name: string; id: string }[]>([]);

  const startScan = () => {
    setIsScanning(true);
    setDevices([]);
    setTimeout(() => {
      setDevices([
        { name: 'HC-05', id: '00:11:22:33:44:55' },
        { name: 'ELM327-BT', id: 'AA:BB:CC:DD:EE:FF' },
        { name: 'OBDII-J1939', id: '11:22:33:44:55:66' }
      ]);
      setIsScanning(false);
    }, 1500);
  };

  useEffect(() => {
    startScan();
  }, []);

  return (
    <div className="flex-1 flex flex-col p-6 bg-gray-900 overflow-hidden">
      <div className="mb-8">
        <h2 className="text-3xl font-black text-gray-100 tracking-tight">Bluetooth</h2>
        <p className="text-gray-500 text-sm font-medium mt-1">Выберите адаптер (9600 bps)</p>
      </div>

      <div className="flex-1 bg-gray-800/40 backdrop-blur-sm rounded-2xl border border-white/5 overflow-hidden mb-6 shadow-2xl flex flex-col">
        {isScanning ? (
          <div className="flex flex-col items-center justify-center flex-1 space-y-6">
            <div className="relative">
               <div className="w-16 h-16 border-4 border-red-600/20 border-t-red-600 rounded-full animate-spin"></div>
               <div className="absolute inset-0 bg-red-600/5 blur-xl rounded-full"></div>
            </div>
            <span className="text-gray-500 font-mono text-xs uppercase tracking-widest animate-pulse">Поиск устройств...</span>
          </div>
        ) : (
          <div className="overflow-y-auto divide-y divide-white/5 scrollbar-hide">
            {devices.map((device) => (
              <button
                key={device.id}
                onClick={() => onConnect(device.name)}
                className="w-full flex items-center justify-between p-6 hover:bg-white/5 active:bg-white/10 transition-all group"
              >
                <div className="flex flex-col items-start">
                  <span className={`text-lg font-bold tracking-tight ${device.name === 'HC-05' ? 'text-red-500' : 'text-gray-200'}`}>
                    {device.name}
                  </span>
                  <span className="text-[10px] text-gray-500 font-mono mt-1 opacity-60 tracking-wider">{device.id}</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-gray-900/50 flex items-center justify-center text-gray-600 group-hover:text-red-500 group-hover:bg-red-500/10 transition-all border border-white/5 shadow-inner">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        onClick={startScan}
        disabled={isScanning}
        className="w-full py-5 bg-gray-800 hover:bg-gray-750 text-gray-300 font-black rounded-xl transition-all border border-white/5 shadow-xl disabled:opacity-50 active:scale-[0.98]"
      >
        ОБНОВИТЬ СПИСОК
      </button>
    </div>
  );
};

export default BluetoothConnection;
