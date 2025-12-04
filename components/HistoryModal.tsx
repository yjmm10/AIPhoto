import React, { useRef } from 'react';
import { GeneratedContent } from '../types';
import { Button } from './Button';

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  history: GeneratedContent[];
  onSelect: (item: GeneratedContent) => void;
  onImport: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClear: () => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({ 
  isOpen, 
  onClose, 
  history, 
  onSelect,
  onImport,
  onClear
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleExport = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(history));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", `moment_ai_history_${new Date().toISOString().slice(0,10)}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-card w-full max-w-3xl max-h-[85vh] rounded-2xl border border-white/10 flex flex-col shadow-2xl">
        <div className="p-6 border-b border-white/10 flex justify-between items-center bg-slate-900/50">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
             <svg className="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
             灵感历史 ({history.length})
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {history.length === 0 ? (
            <div className="text-center text-slate-500 py-20 flex flex-col items-center">
              <svg className="w-16 h-16 mb-4 opacity-20" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
              <p>暂无记录。去捕捉你的第一个灵感时刻吧！</p>
            </div>
          ) : (
            history.map((item) => (
              <div 
                key={item.id} 
                className="flex gap-4 p-4 rounded-xl bg-white/5 hover:bg-white/10 transition-all duration-200 cursor-pointer border border-transparent hover:border-primary/30 group"
                onClick={() => {
                  onSelect(item);
                  onClose();
                }}
              >
                {/* Image Thumbnail (Grid of up to 4) */}
                <div className="w-24 h-24 flex-shrink-0 rounded-lg overflow-hidden bg-slate-800 grid grid-cols-2 gap-0.5">
                  {(item.generatedImages || []).slice(0, 4).map((img, i) => (
                     <img 
                       key={i} 
                       src={`data:image/jpeg;base64,${img}`} 
                       alt="Thumbnail" 
                       className={`w-full h-full object-cover ${item.generatedImages.length === 1 ? 'col-span-2 row-span-2' : ''}`} 
                     />
                  ))}
                  {(!item.generatedImages || item.generatedImages.length === 0) && (
                     <div className="col-span-2 row-span-2 flex items-center justify-center text-slate-600">No Image</div>
                  )}
                </div>
                
                <div className="flex-1 min-w-0 flex flex-col justify-between py-1">
                  <div>
                    <div className="flex justify-between items-start mb-2">
                      <p className="text-sm text-primary font-medium flex items-center gap-2">
                        {new Date(item.timestamp).toLocaleDateString()}
                        <span className="text-slate-500 text-xs font-normal">
                          {new Date(item.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                        </span>
                      </p>
                      <span className="text-xs text-slate-500 bg-slate-950 px-2 py-1 rounded border border-white/5">
                         {item.location?.displayName || '未知地点'}
                      </span>
                    </div>
                    
                    <div className="flex gap-2 mb-2">
                        <span className="text-xs bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded border border-blue-500/10">
                           {item.analysis?.weather || 'N/A'}
                        </span>
                        <span className="text-xs bg-purple-500/10 text-purple-400 px-1.5 py-0.5 rounded border border-purple-500/10">
                           {item.analysis?.emotion || 'N/A'}
                        </span>
                    </div>

                    <p className="text-sm text-slate-300 line-clamp-1 italic opacity-80 group-hover:opacity-100 transition-opacity">"{item.copy}"</p>
                  </div>
                  
                  <div className="flex gap-2 overflow-hidden">
                    {item.tags.slice(0, 4).map(tag => (
                      <span key={tag} className="text-[10px] text-slate-500">#{tag}</span>
                    ))}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-6 border-t border-white/10 flex flex-wrap gap-4 justify-between bg-dark/30 rounded-b-2xl">
           <div className="flex gap-2">
             <input 
               type="file" 
               accept=".json" 
               className="hidden" 
               ref={fileInputRef}
               onChange={onImport}
             />
             <Button variant="outline" onClick={() => fileInputRef.current?.click()} className="text-xs h-9">
               导入数据
             </Button>
             <Button variant="outline" onClick={handleExport} disabled={history.length === 0} className="text-xs h-9">
               导出数据
             </Button>
           </div>
           
           <Button variant="ghost" onClick={onClear} disabled={history.length === 0} className="text-red-400 hover:text-red-300 text-xs h-9 hover:bg-red-900/20">
             清空历史
           </Button>
        </div>
      </div>
    </div>
  );
};