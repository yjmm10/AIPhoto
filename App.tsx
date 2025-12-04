import React, { useState, useEffect, useRef } from 'react';
import { Button } from './components/Button';
import { Card } from './components/Card';
import { HistoryModal } from './components/HistoryModal';
import { ImageViewer } from './components/ImageViewer';
import { GeneratedContent, LocationData, DetailedAnalysis } from './types';
import { fileToBase64, fileToDataURL, generateCreativeContent, generateArtisticImages } from './services/geminiService';
import { saveHistoryItem, getHistory, clearHistory, saveHistoryItems } from './services/storageService';

const App: React.FC = () => {
  // State
  const [history, setHistory] = useState<GeneratedContent[]>([]);
  const [currentContent, setCurrentContent] = useState<GeneratedContent | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Image Viewer State
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerImages, setViewerImages] = useState<string[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  
  // Settings
  const [generateCount, setGenerateCount] = useState<number>(4); // 1, 4, 9
  
  // Inputs
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [location, setLocation] = useState<LocationData | null>(null);

  // Initialize Data: Migrate from LocalStorage if needed, then load from IndexedDB
  useEffect(() => {
    const initializeData = async () => {
      try {
        // 1. Check for legacy LocalStorage data
        const legacyData = localStorage.getItem('momentai_history');
        if (legacyData) {
          console.log("Migrating legacy data from LocalStorage to IndexedDB...");
          try {
            const parsed = JSON.parse(legacyData);
            if (Array.isArray(parsed) && parsed.length > 0) {
              // Migration logic for old data format
              const migrated = parsed.map((item: any) => ({
                ...item,
                generatedImages: item.generatedImages || (item.generatedImage ? [item.generatedImage] : []),
                analysis: item.analysis || {
                  visualTime: 'Unknown',
                  visualLocation: 'Unknown',
                  weather: item.weatherDescription || 'Unknown',
                  characterState: 'Unknown',
                  emotion: 'Unknown'
                }
              }));
              
              // Save to IndexedDB
              await saveHistoryItems(migrated);
            }
            // Clear LocalStorage to free up space
            localStorage.removeItem('momentai_history');
            console.log("Migration complete.");
          } catch (e) {
            console.error("Failed to migrate legacy data", e);
          }
        }

        // 2. Load from IndexedDB
        const dbHistory = await getHistory();
        setHistory(dbHistory);

      } catch (err) {
        console.error("Error initializing data:", err);
        setError("加载历史记录失败");
      }
    };

    initializeData();
  }, []);

  // Get Location
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            displayName: `${position.coords.latitude.toFixed(2)}, ${position.coords.longitude.toFixed(2)}`
          });
        },
        (err) => {
          console.warn("Geolocation permission denied or failed", err);
        }
      );
    }
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      const url = await fileToDataURL(file);
      setPreviewUrl(url);
      setError(null);
      setCurrentContent(null);
    }
  };

  const handleGenerate = async () => {
    if (!selectedFile) {
      setError("请先上传一张图片或拍摄照片。");
      return;
    }

    setIsGenerating(true);
    setError(null);

    try {
      const now = new Date();
      const imageBase64 = await fileToBase64(selectedFile);
      
      // Step 1: Analyze and get specific prompts for consistency
      const result = await generateCreativeContent(imageBase64, location, now, generateCount);
      
      // Step 2: Generate Images using Original Image as Reference
      // We pass imageBase64 here so Gemini can use it as a visual anchor (Image-to-Image)
      const generatedImages = await generateArtisticImages(imageBase64, result.imagePrompts);

      const newContent: GeneratedContent = {
        id: Date.now().toString(),
        timestamp: now.getTime(),
        location: location || undefined,
        originalImage: previewUrl || undefined,
        analysis: result.analysis,
        copy: result.copy,
        generatedImages: generatedImages,
        tags: result.tags
      };

      // Save to State
      setCurrentContent(newContent);
      setHistory(prev => [newContent, ...prev]);

      // Save to IndexedDB
      await saveHistoryItem(newContent);

    } catch (err: any) {
      console.error(err);
      setError(err.message || "生成过程中发生了错误。");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const imported = JSON.parse(event.target?.result as string);
          if (Array.isArray(imported)) {
            // Migration logic for imported data
            const migrated = imported.map((item: any) => ({
              ...item,
              generatedImages: item.generatedImages || (item.generatedImage ? [item.generatedImage] : []),
              analysis: item.analysis || {
                 visualTime: 'N/A', visualLocation: 'N/A', weather: item.weatherDescription || 'N/A', characterState: 'N/A', emotion: 'N/A'
              }
            }));
            
            // Save to DB
            await saveHistoryItems(migrated);
            
            // Reload from DB to ensure consistency and sort
            const updatedHistory = await getHistory();
            setHistory(updatedHistory);
            
            alert("导入成功！");
          } else {
            throw new Error("Invalid format");
          }
        } catch (err) {
          console.error(err);
          alert("导入失败：文件格式不正确");
        }
      };
      reader.readAsText(file);
    }
  };

  const handleClearHistory = async () => {
    if(confirm("确定清空所有历史记录吗？")) {
       try {
         await clearHistory();
         setHistory([]);
         setCurrentContent(null);
       } catch (e) {
         alert("清空失败");
       }
    }
  };

  const openViewer = (images: string[], index: number) => {
    // Format to data URL if not already (images are base64 in history)
    const formattedImages = images.map(img => img.startsWith('data:') ? img : `data:image/jpeg;base64,${img}`);
    setViewerImages(formattedImages);
    setViewerIndex(index);
    setViewerOpen(true);
  };

  // Helper to determine grid cols based on image count
  const getGridClass = (count: number) => {
    if (count === 1) return 'grid-cols-1';
    if (count === 4) return 'grid-cols-2';
    return 'grid-cols-3';
  };

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-dark to-black p-4 md:p-8 font-sans">
      
      {/* Header */}
      <header className="max-w-6xl mx-auto flex justify-between items-center mb-10">
        <div>
          <h1 className="text-3xl md:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-primary to-secondary">
            MomentAI
          </h1>
          <p className="text-slate-400 text-sm mt-1">捕捉此时此刻，生成无限灵感</p>
        </div>
        <Button variant="outline" onClick={() => setIsHistoryOpen(true)}>
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          历史记录
        </Button>
      </header>

      <main className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: Input (4 columns) */}
        <div className="lg:col-span-4 space-y-6">
          <Card title="捕捉 · 时刻">
            
            {/* Context Info */}
            <div className="flex gap-4 mb-6 text-sm text-slate-400">
               <div className="flex items-center gap-1">
                 <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                 <span>{new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
               </div>
               <div className="flex items-center gap-1">
                 <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                 <span>{location?.displayName || "定位中..."}</span>
               </div>
            </div>

            {/* Image Upload Area */}
            <div className="relative group w-full aspect-[4/3] rounded-xl overflow-hidden bg-slate-800 border-2 border-dashed border-slate-600 hover:border-primary transition-colors cursor-pointer mb-6">
              <input 
                type="file" 
                accept="image/*" 
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                onChange={handleFileChange}
              />
              
              {previewUrl ? (
                <img src={previewUrl} alt="Preview" className="w-full h-full object-cover" />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 group-hover:text-primary transition-colors">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  <span className="font-medium">点击上传或拍照</span>
                </div>
              )}
            </div>

            {/* Settings */}
            <div className="mb-6">
              <label className="text-sm text-slate-400 mb-2 block">生成图片数量</label>
              <div className="flex bg-slate-800 p-1 rounded-lg">
                {[1, 4, 9].map(num => (
                  <button
                    key={num}
                    onClick={() => setGenerateCount(num)}
                    className={`flex-1 py-1.5 text-sm rounded-md transition-all ${generateCount === num ? 'bg-primary text-white shadow-md' : 'text-slate-400 hover:text-white'}`}
                  >
                    {num} 张
                  </button>
                ))}
              </div>
            </div>

            <Button 
              className="w-full py-4 text-lg" 
              onClick={handleGenerate} 
              isLoading={isGenerating}
              disabled={!selectedFile}
            >
              {isGenerating ? "AI 正在构思..." : "生成灵感内容"}
            </Button>
            
            {error && (
              <div className="mt-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm">
                {error}
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Output (8 columns) */}
        <div className="lg:col-span-8 space-y-6">
           {currentContent ? (
             <div className="animate-[fadeIn_0.5s_ease-out] grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Visual Output */}
                <div className="space-y-4">
                  <div className={`grid gap-2 ${getGridClass(currentContent.generatedImages.length)} w-full aspect-square bg-black/20 rounded-2xl overflow-hidden`}>
                    {currentContent.generatedImages.map((img, idx) => (
                      <div 
                        key={idx} 
                        className="relative group overflow-hidden bg-slate-800 w-full h-full cursor-pointer"
                        onClick={() => openViewer(currentContent.generatedImages, idx)}
                      >
                         <img 
                           src={`data:image/jpeg;base64,${img}`} 
                           alt={`Generated ${idx}`} 
                           className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                         />
                         
                         {/* Hover overlay with zoom icon */}
                         <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-white/80" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
                            </svg>
                         </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Analysis & Text Output */}
                <div className="flex flex-col gap-4">
                   <Card className="flex-1 border-primary/20 bg-gradient-to-br from-card to-slate-900">
                     <div className="mb-4 space-y-2">
                       <h3 className="text-lg font-bold text-white flex items-center gap-2">
                         <span className="w-1.5 h-6 bg-primary rounded-full"></span>
                         场景分析
                       </h3>
                       <div className="grid grid-cols-2 gap-3 text-sm mt-3">
                         <div className="bg-white/5 p-2 rounded border border-white/5">
                            <span className="text-slate-400 block text-xs mb-1">天气氛围</span>
                            <span className="text-slate-200">{currentContent.analysis.weather}</span>
                         </div>
                         <div className="bg-white/5 p-2 rounded border border-white/5">
                            <span className="text-slate-400 block text-xs mb-1">视觉时间</span>
                            <span className="text-slate-200">{currentContent.analysis.visualTime}</span>
                         </div>
                         <div className="bg-white/5 p-2 rounded border border-white/5 col-span-2">
                            <span className="text-slate-400 block text-xs mb-1">人物与行为</span>
                            <span className="text-slate-200">{currentContent.analysis.characterState}</span>
                         </div>
                         <div className="bg-white/5 p-2 rounded border border-white/5 col-span-2">
                            <span className="text-slate-400 block text-xs mb-1">情绪感知</span>
                            <span className="text-slate-200">{currentContent.analysis.emotion}</span>
                         </div>
                       </div>
                     </div>

                     <div className="mt-6">
                        <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-3">
                          <span className="w-1.5 h-6 bg-secondary rounded-full"></span>
                          灵感文案
                        </h3>
                        <p className="whitespace-pre-wrap text-base leading-relaxed font-light text-slate-100 italic bg-white/5 p-4 rounded-xl border border-white/5">
                          "{currentContent.copy}"
                        </p>
                     </div>

                     <div className="mt-6 flex flex-wrap gap-2">
                       {currentContent.tags.map(tag => (
                         <span key={tag} className="text-xs bg-slate-800 text-primary px-2 py-1 rounded-full border border-slate-700">#{tag}</span>
                       ))}
                     </div>
                     
                     <div className="mt-6 pt-4 border-t border-white/10 flex justify-end">
                        <Button 
                          variant="ghost" 
                          onClick={() => navigator.clipboard.writeText(currentContent.copy)}
                          className="text-xs"
                        >
                          复制文案
                        </Button>
                     </div>
                   </Card>
                </div>
             </div>
           ) : (
             <div className="h-full min-h-[400px] flex flex-col items-center justify-center p-12 text-center text-slate-500 border-2 border-dashed border-slate-700 rounded-2xl bg-white/5">
                {isGenerating ? (
                   <div className="flex flex-col items-center animate-pulse-slow">
                     <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-primary to-secondary mb-6 animate-spin blur-xl opacity-50 absolute"></div>
                     <div className="w-20 h-20 rounded-full bg-slate-800 relative z-10 flex items-center justify-center mb-6 border border-white/10">
                        <svg className="w-8 h-8 text-primary animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                     </div>
                     <h3 className="text-xl font-medium text-white mb-2">AI 正在深度创作</h3>
                     <p className="text-sm text-slate-400 max-w-xs mx-auto">
                       正在分析光影细节、解构人物情绪、生成多维度的视觉灵感...
                     </p>
                   </div>
                ) : (
                  <>
                    <svg className="w-20 h-20 mb-6 opacity-30" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={0.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <h3 className="text-xl font-medium text-slate-300 mb-2">等待灵感降临</h3>
                    <p className="max-w-sm mx-auto">上传图片，让 AI 识别此时此地的环境与情绪，为您生成专属的影像与文字。</p>
                  </>
                )}
             </div>
           )}
        </div>
      </main>

      <HistoryModal 
        isOpen={isHistoryOpen} 
        onClose={() => setIsHistoryOpen(false)} 
        history={history}
        onSelect={setCurrentContent}
        onImport={handleImport}
        onClear={handleClearHistory}
      />

      <ImageViewer 
        isOpen={viewerOpen} 
        onClose={() => setViewerOpen(false)} 
        images={viewerImages}
        initialIndex={viewerIndex}
      />
    </div>
  );
};

export default App;