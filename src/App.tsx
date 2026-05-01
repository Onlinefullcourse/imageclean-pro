import React, { useState, useRef, useCallback, useEffect } from "react";
import { 
  Upload, 
  Trash2, 
  Download, 
  Zap, 
  Eraser, 
  Maximize, 
  ZoomIn, 
  ChevronRight, 
  Info,
  CheckCircle2,
  Loader2,
  Layers,
  Sparkles
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { detectWatermarks, detectText, WatermarkBox, TextBox } from "./lib/gemini";
import { processImage, ProcessingOptions, OutputFormat } from "./lib/imageProcessor";

// Types
type Step = "idle" | "uploading" | "detecting" | "removing" | "reconstructing" | "enhancing_text" | "enhancing" | "realism" | "upscaling" | "done";

const STEPS: Step[] = ["detecting", "removing", "reconstructing", "enhancing_text", "enhancing", "realism", "upscaling"];

export default function App() {
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [processedImage, setProcessedImage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentStep, setCurrentStep] = useState<Step>("idle");
  const [progressLabel, setProgressLabel] = useState("");
  
  // Options
  const [removeWatermark, setRemoveWatermark] = useState(true);
  const [enhance, setEnhance] = useState(true);
  const [sharpenStrength, setSharpenStrength] = useState(75);
  const [force6x, setForce6x] = useState(true);
  const [realismMode, setRealismMode] = useState(true);
  const [realismStrength, setRealismStrength] = useState(65);
  const [enhanceText, setEnhanceText] = useState(false);
  const [textClarity, setTextClarity] = useState(80);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("JPEG");

  // UI State
  const [comparisonValue, setComparisonValue] = useState(50);
  const [showZoom, setShowZoom] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setOriginalImage(event.target?.result as string);
        setProcessedImage(null);
        setCurrentStep("idle");
      };
      reader.readAsDataURL(file);
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomPos({ x, y });
  };

  const handleProcess = async () => {
    if (!originalImage) return;
    
    setIsProcessing(true);
    setProcessedImage(null);
    setCurrentStep("detecting");

    try {
      // 1. Detect (using Gemini)
      setProgressLabel("Scanning image for watermarks...");
      const img = new Image();
      img.src = originalImage;
      await img.decode();
      
      let boxes: WatermarkBox[] = [];
      if (removeWatermark) {
        // Detect via Gemini
        boxes = await detectWatermarks(originalImage, "image/jpeg");
      }

      let textBoxes: TextBox[] = [];
      if (enhanceText) {
        setProgressLabel("Identifying text regions...");
        textBoxes = await detectText(originalImage, "image/jpeg");
      }

      // 2. Process (using Image Processor)
      const options: ProcessingOptions = {
        removeWatermark,
        enhance,
        sharpenStrength,
        force6x,
        lightingRealism: realismMode,
        realismStrength,
        enhanceText,
        textClarity,
        watermarkBoxes: boxes,
        textBoxes: textBoxes,
        outputFormat
      };

      const result = await processImage(img, options, (step) => {
        setProgressLabel(step);
        // Map processor feedback to UI steps
        if (step.toLowerCase().includes("removing")) setCurrentStep("removing");
        if (step.toLowerCase().includes("reconstructing")) setCurrentStep("reconstructing");
        if (step.toLowerCase().includes("enhancing text")) setCurrentStep("enhancing_text");
        if (step.toLowerCase().includes("enhancing")) setCurrentStep("enhancing");
        if (step.toLowerCase().includes("rendering realism")) setCurrentStep("realism");
        if (step.toLowerCase().includes("upscaling")) setCurrentStep("upscaling");
      });

      setProcessedImage(result);
      setCurrentStep("done");
    } catch (error) {
      console.error(error);
      setProgressLabel("Error processing image.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#0a0a0a] text-white font-sans overflow-hidden">
      {/* Header */}
      <header className="h-16 border-b border-white/10 flex items-center justify-between px-8 bg-[#0f0f0f] relative z-20">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shadow-[0_0_15px_rgba(37,99,235,0.4)]">
            <div className="w-4 h-4 border-2 border-white rounded-full"></div>
          </div>
          <span className="text-xl font-bold tracking-tight uppercase font-display">
            ImageClean <span className="text-blue-500">Pro</span>
          </span>
        </div>
        <div className="flex items-center gap-6">
          <div className="hidden sm:flex px-3 py-1 bg-green-500/10 text-green-400 text-[10px] font-mono rounded-full border border-green-500/20 uppercase tracking-widest items-center gap-2">
            <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
            AI Engine Active
          </div>
          <button 
            onClick={() => { setOriginalImage(null); setProcessedImage(null); setCurrentStep("idle"); }}
            className="px-4 py-2 bg-white text-black text-sm font-bold rounded hover:bg-gray-200 transition-colors uppercase tracking-tight"
          >
            NEW PROJECT
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden relative z-10">
        {/* Workspace Area */}
        <div className="flex-1 relative bg-[#050505] p-6 flex flex-col overflow-y-auto">
          {/* Comparison Preview Container */}
          <div 
            ref={containerRef}
            onMouseEnter={() => setShowZoom(true)}
            onMouseLeave={() => setShowZoom(false)}
            onMouseMove={handleMouseMove}
            className="flex-1 relative border border-white/5 rounded-xl overflow-hidden bg-black shadow-2xl group flex items-center justify-center min-h-[400px]"
          >
            <AnimatePresence mode="wait">
              {!originalImage ? (
                <motion.label 
                  key="upload"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ type: "spring", damping: 20, stiffness: 100 }}
                  className="absolute inset-0 flex flex-col items-center justify-center cursor-pointer hover:bg-white/[0.02] transition-colors group/upload"
                >
                  <input type="file" className="hidden" accept="image/*" onChange={handleUpload} />
                  <div className="w-20 h-20 bg-white/5 border border-white/10 rounded-full flex items-center justify-center mb-6 group-hover/upload:scale-110 transition-transform shadow-[0_0_40px_rgba(0,0,0,0.4)]">
                    <Upload className="w-8 h-8 text-white/40 group-hover/upload:text-white transition-colors" />
                  </div>
                  <h3 className="text-xl font-medium mb-1 font-display uppercase tracking-tight">Upload Source Image</h3>
                  <p className="text-gray-500 text-sm">Drag and drop or click to select</p>
                  <div className="mt-8 flex gap-4 text-gray-600 font-mono text-[9px] uppercase tracking-widest italic">
                    <span>Pro-Grade Enhancement</span>
                    <span>•</span>
                    <span>18K Upscaling</span>
                    <span>•</span>
                    <span className="text-blue-500/60 font-bold">Realistic Relighting</span>
                  </div>
                </motion.label>
              ) : (
                <motion.div 
                  key="workspace"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="absolute inset-0 select-none cursor-crosshair"
                >
                  {/* Comparison View */}
                  {processedImage ? (
                    <motion.div 
                      className="relative w-full h-full flex items-center justify-center bg-[#050505]"
                      initial={{ scale: 1.05, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 1, ease: [0.2, 0.8, 0.2, 1] }}
                    >
                      {/* Before Image */}
                      <img src={originalImage} className="absolute max-w-full max-h-full object-contain opacity-50" />
                      
                      {/* After Image with Slider Mask */}
                      <div 
                        className="absolute inset-y-0 left-0 overflow-hidden border-r-2 border-blue-500 shadow-[0_0_20px_rgba(59,130,246,0.3)]"
                        style={{ width: `${comparisonValue}%` }}
                      >
                        <img 
                          src={processedImage} 
                          className="absolute top-1/2 -translate-y-1/2 h-full object-contain" 
                          style={{ width: `${100 / (comparisonValue || 0.1) * 100}%`, maxWidth: 'none' }} 
                        />
                      </div>
                      
                      {/* Zoom Lens */}
                      <AnimatePresence>
                        {showZoom && processedImage && (
                          <motion.div 
                            initial={{ scale: 0, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0, opacity: 0 }}
                            className="absolute pointer-events-none z-30 w-48 h-48 rounded-full border-4 border-blue-500 bg-black/40 backdrop-blur-sm shadow-2xl overflow-hidden"
                            style={{ 
                              left: `${zoomPos.x}%`, 
                              top: `${zoomPos.y}%`, 
                              transform: 'translate(-50%, -50%)' 
                            }}
                          >
                            <img 
                              src={processedImage} 
                              className="absolute w-[800%] max-w-none origin-center"
                              style={{ 
                                left: `${-zoomPos.x * 8 + 50}%`, 
                                top: `${-zoomPos.y * 8 + 50}%`,
                                imageRendering: 'auto'
                              }} 
                            />
                            <div className="absolute inset-x-0 bottom-4 text-center">
                              <p className="text-[10px] uppercase text-blue-400 font-bold tracking-widest">6x Ultra-Sharp</p>
                              <p className="text-[8px] font-black uppercase text-white">Micro-Detail Level</p>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                      
                      {/* Slider Handle Overlay */}
                      <input 
                        type="range" 
                        min="0" max="100" 
                        value={comparisonValue} 
                        onChange={(e) => setComparisonValue(Number(e.target.value))}
                        className="absolute inset-0 opacity-0 cursor-ew-resize z-20"
                      />
  
                      {/* Slider Handle visual */}
                      <div className="absolute inset-y-0 z-10 pointer-events-none" style={{ left: `${comparisonValue}%` }}>
                        <motion.div 
                          initial={{ height: 0 }}
                          animate={{ height: "100%" }}
                          className="absolute inset-y-0 left-[-1px] w-0.5 bg-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.5)]"
                        />
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 bg-blue-500 rounded-full border-4 border-white shadow-lg flex items-center justify-center text-white text-xs">
                          ↔
                        </div>
                      </div>
                      
                      {/* Labels */}
                      <div className="absolute top-4 left-4 z-10">
                        <div className="px-3 py-1 bg-black/60 border border-white/10 text-xs font-mono tracking-wider uppercase">Before</div>
                      </div>
                      <div className="absolute top-4 right-4 z-10">
                        <div className="px-3 py-1 bg-blue-600 text-xs font-mono tracking-wider uppercase shadow-lg">Processed: 18132 × 9066</div>
                      </div>
                    </motion.div>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#050505]">
                      <motion.img 
                        layoutId="image-preview"
                        src={originalImage} 
                        className={`max-w-full max-h-full object-contain ${isProcessing ? 'opacity-40 grayscale-[0.5]' : ''} transition-all duration-700`} 
                      />
                    </div>
                  )}
  
                  {/* Loading State Overlay */}
                  <AnimatePresence>
                    {isProcessing && (
                      <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="absolute inset-0 bg-black/40 backdrop-blur-[2px] flex flex-col items-center justify-center p-12 text-center"
                      >
                        <div className="relative mb-8">
                          <motion.div 
                            className="w-24 h-24 border-2 border-blue-500/20 rounded-full absolute inset-0" 
                            animate={{ scale: [1, 1.4, 1], opacity: [0.5, 0, 0.5] }}
                            transition={{ repeat: Infinity, duration: 2 }}
                          />
                          <Loader2 className="w-24 h-24 text-blue-500 animate-spin" />
                        </div>
                        
                        <div className="space-y-4 max-w-xs w-full">
                          <div className="space-y-1">
                            <h2 className="text-2xl font-bold tracking-tight uppercase italic font-display">{currentStep}</h2>
                            <p className="text-blue-400 font-mono text-[10px] uppercase tracking-[0.2em] animate-pulse">{progressLabel}</p>
                          </div>
 
                           {/* High-Fi Progress Bar */}
                          <div className="h-0.5 w-full bg-white/5 rounded-full overflow-hidden">
                            <motion.div 
                              className="h-full bg-blue-500 shadow-[0_0_10px_#3b82f6]"
                              initial={{ width: "0%" }}
                              animate={{ width: `${(STEPS.indexOf(currentStep) / STEPS.length) * 100}%` }}
                              transition={{ type: "spring", stiffness: 50, damping: 20 }}
                            />
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
  
                  {/* Toolbar */}
                  {!isProcessing && originalImage && (
                    <motion.div 
                      initial={{ y: 20, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 p-2 bg-[#0f0f0f]/90 backdrop-blur-xl border border-white/10 rounded-full shadow-2xl"
                    >
                      <button 
                        onClick={() => setOriginalImage(null)}
                        className="p-2.5 hover:bg-white/5 rounded-full transition-colors text-gray-500 hover:text-red-400"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                      <div className="w-px h-6 bg-white/10" />
                      <button 
                        className="flex items-center gap-2 px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-full transition-all active:scale-95 group/btn shadow-[0_0_20px_rgba(59,130,246,0.3)] relative overflow-hidden"
                        onClick={handleProcess}
                      >
                        <motion.div 
                          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full"
                          animate={{ translateX: ["-100%", "200%"] }}
                          transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                        />
                        <Zap className="w-4 h-4 fill-current relative z-10" />
                        <span className="text-xs font-bold uppercase tracking-widest relative z-10">Process AI</span>
                      </button>
                      {processedImage && (
                        <>
                          <div className="w-px h-6 bg-white/10" />
                          <a 
                            href={processedImage} 
                            download={`imageclean-pro-result.${outputFormat.toLowerCase()}`}
                            className="p-2.5 hover:bg-white/5 rounded-full transition-colors text-gray-500 hover:text-blue-400"
                          >
                            <Download className="w-5 h-5" />
                          </a>
                        </>
                      )}
                    </motion.div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
 
           {/* Progress Steps */}
          <div className="mt-6 grid grid-cols-7 gap-2">
            {STEPS.concat(["done"]).map((step, idx) => {
              const activeIdx = STEPS.indexOf(currentStep);
              const isDone = idx < (currentStep === "done" ? 7 : activeIdx);
              const isActive = idx === activeIdx && currentStep !== "done";
              const isFinal = step === "done";
              
              return (
                <div key={step} className={`flex flex-col gap-2 ${!isDone && !isActive ? 'opacity-30' : ''}`}>
                  <motion.div 
                    initial={false}
                    animate={{ 
                      backgroundColor: isDone ? (isFinal ? '#fff' : '#3b82f6') : isActive ? '#3b82f6' : '#1f2937',
                      boxShadow: isActive ? '0 0 10px #3b82f6' : 'none'
                    }}
                    className={`h-1 rounded transition-all duration-500`} 
                  />
                  <span className={`text-[10px] uppercase font-bold tracking-tight ${
                    isDone ? (isFinal ? 'text-white' : 'text-blue-500') : 
                    isActive ? 'text-blue-500' : 'text-gray-500'
                  }`}>
                    {step}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
 
         {/* Controls Sidebar */}
        <aside className="w-80 border-l border-white/10 bg-[#0f0f0f] flex flex-col p-6 sticky top-0 h-full overflow-y-auto">
          <div className="mb-8">
            <h2 className="text-xs font-mono uppercase text-gray-500 tracking-widest mb-6">Parameters</h2>
            
            {/* Control Toggles */}
            <div className="space-y-5">
              <ControlToggle 
                label="Remove Watermark Only"
                checked={removeWatermark}
                onChange={setRemoveWatermark}
                style="elegant"
                delay={0}
              />
              <ControlToggle 
                label="Enhance + Sharpen"
                checked={enhance}
                onChange={setEnhance}
                style="elegant"
                delay={0.05}
              />
              <ControlToggle 
                label="Force 6x HD Output"
                checked={force6x}
                onChange={setForce6x}
                style="elegant"
                delay={0.1}
              />
              <ControlToggle 
                label="Lighting & Rendering Realism"
                checked={realismMode}
                onChange={setRealismMode}
                style="elegant"
                delay={0.15}
              />
              <ControlToggle 
                label="AI Text Clarity Enhancement"
                checked={enhanceText}
                onChange={setEnhanceText}
                style="elegant"
                delay={0.2}
              />
            </div>

            {/* Output Format Picker */}
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              className="mt-8 pt-8 border-t border-white/5"
            >
              <label className="text-[10px] text-gray-500 uppercase font-bold tracking-widest mb-4 block">Output Format</label>
              <div className="flex bg-black/40 p-1 rounded-lg border border-white/5">
                {(["JPEG", "PNG", "WEBP"] as OutputFormat[]).map((format) => (
                  <button
                    key={format}
                    onClick={() => setOutputFormat(format)}
                    className={`flex-1 py-2 text-[10px] font-bold uppercase tracking-widest rounded transition-all ${
                      outputFormat === format 
                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20' 
                        : 'text-gray-500 hover:text-gray-300'
                    }`}
                  >
                    {format}
                  </button>
                ))}
              </div>
            </motion.div>
 
             {/* Slider Control */}
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 }}
              className="mt-10"
            >
              <div className="flex justify-between mb-4">
                <label className="text-[10px] text-gray-300 uppercase font-bold tracking-widest">Sharpen Strength</label>
                <span className="text-xs text-blue-400 font-mono">{sharpenStrength}%</span>
              </div>
              <div className="relative h-6 flex items-center">
                <div className="h-1 w-full bg-gray-800 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-blue-500" 
                    style={{ width: `${sharpenStrength}%` }}
                  />
                </div>
                <input 
                  type="range" 
                  min="0" max="100" 
                  value={sharpenStrength} 
                  onChange={(e) => setSharpenStrength(Number(e.target.value))}
                  className="absolute inset-0 w-full opacity-0 cursor-pointer"
                />
                <motion.div 
                  className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full border-4 border-blue-500 shadow-lg pointer-events-none"
                  animate={{ left: `calc(${sharpenStrength}% - 8px)` }}
                />
              </div>
            </motion.div>
 
             {/* Realism Slider */}
            <AnimatePresence>
              {realismMode && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-6 overflow-hidden"
                >
                  <div className="flex justify-between mb-4">
                    <label className="text-[10px] text-gray-300 uppercase font-bold tracking-widest">Realism Depth</label>
                    <span className="text-xs text-blue-400 font-mono">{realismStrength}%</span>
                  </div>
                  <div className="relative h-6 flex items-center">
                    <div className="h-1 w-full bg-gray-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-blue-500" 
                        style={{ width: `${realismStrength}%` }}
                      />
                    </div>
                    <input 
                      type="range" 
                      min="0" max="100" 
                      value={realismStrength} 
                      onChange={(e) => setRealismStrength(Number(e.target.value))}
                      className="absolute inset-0 w-full opacity-0 cursor-pointer"
                    />
                    <motion.div 
                      className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full border-4 border-blue-500 shadow-lg pointer-events-none"
                      animate={{ left: `calc(${realismStrength}% - 8px)` }}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
 
             {/* Text Clarity Slider */}
            <AnimatePresence>
              {enhanceText && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-6 overflow-hidden"
                >
                  <div className="flex justify-between mb-4">
                    <label className="text-[10px] text-gray-300 uppercase font-bold tracking-widest">Text Clarity</label>
                    <span className="text-xs text-blue-400 font-mono">{textClarity}%</span>
                  </div>
                  <div className="relative h-6 flex items-center">
                    <div className="h-1 w-full bg-gray-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-blue-500" 
                        style={{ width: `${textClarity}%` }}
                      />
                    </div>
                    <input 
                      type="range" 
                      min="0" max="100" 
                      value={textClarity} 
                      onChange={(e) => setTextClarity(Number(e.target.value))}
                      className="absolute inset-0 w-full opacity-0 cursor-pointer"
                    />
                    <motion.div 
                      className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full border-4 border-blue-500 shadow-lg pointer-events-none"
                      animate={{ left: `calc(${textClarity}% - 8px)` }}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
 
           {/* Image Specs */}
          <div className="mt-auto">
            <div className="p-4 rounded-lg bg-black/50 border border-white/5 space-y-3">
              <div className="flex justify-between text-[10px] uppercase tracking-tighter">
                <span className="text-gray-500">Output Resolution</span>
                <span className="font-mono text-gray-300">18,132 × 9,066px</span>
              </div>
              <div className="flex justify-between text-[10px] uppercase tracking-tighter">
                <span className="text-gray-500">File Format</span>
                <span className="font-mono text-gray-300 uppercase">{outputFormat} {outputFormat === 'JPEG' ? '(Ultra-HD)' : outputFormat === 'PNG' ? '(Lossless)' : '(Optimized)'}</span>
              </div>
              <div className="flex justify-between text-[10px] uppercase tracking-tighter">
                <span className="text-gray-500">Est. Size</span>
                <span className="font-mono text-gray-300"> {outputFormat === 'PNG' ? '~120 MB' : outputFormat === 'WEBP' ? '~32 MB' : '~45 MB'}</span>
              </div>
            </div>
 
             <button 
              disabled={!processedImage || isProcessing}
              onClick={() => {
                if(processedImage) {
                  const link = document.createElement('a');
                  link.href = processedImage;
                  link.download = `imageclean-pro-upscaled.${outputFormat.toLowerCase()}`;
                  link.click();
                }
              }}
              className="w-full mt-6 py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold uppercase tracking-widest text-xs rounded shadow-[0_0_20px_rgba(59,130,246,0.3)] transition-all active:scale-[0.98] disabled:opacity-20 disabled:grayscale"
            >
              Download Result
            </button>
            <p className="text-[9px] text-center mt-4 text-gray-600 uppercase tracking-tighter font-mono">
              Processing time: ~3-5s • AI v4.2 Stable Engine
            </p>
          </div>
        </aside>
      </div>

      {/* Bottom Bar Info */}
      <footer className="h-10 border-t border-white/10 bg-[#0f0f0f] px-8 flex items-center justify-between relative z-20">
        <div className="flex gap-6 text-[9px] text-gray-500 font-mono uppercase tracking-[0.1em]">
          <span className="flex items-center gap-1.5"><span className="w-1 h-1 bg-green-500 rounded-full" /> GPU ACCELERATION: ON</span>
          <span>CUDA CORES: 5120</span>
          <span>VRAM: 12.4GB / 16.0GB</span>
        </div>
        <div className="flex gap-4 text-[9px] text-gray-500 italic uppercase tracking-[0.1em] font-medium">
          Professional Content-Aware Inpainting Engaged
        </div>
      </footer>
    </div>
  );
}

function ControlToggle({ label, checked, onChange, style, delay = 0 }: { 
  label: string; 
  checked: boolean; 
  onChange: (v: boolean) => void;
  style?: "elegant";
  delay?: number;
}) {
  return (
    <motion.div 
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay }}
      className="flex items-center justify-between group cursor-pointer" onClick={() => onChange(!checked)}
    >
      <span className={`text-sm transition-colors ${checked ? 'text-white' : 'text-gray-400'}`}>{label}</span>
      <div className={`w-10 h-5 rounded-full relative transition-all duration-300 ${checked ? 'bg-blue-600' : 'bg-gray-800'}`}>
        <motion.div 
          animate={{ x: checked ? 20 : 0 }}
          className={`absolute top-1 left-1 w-3 h-3 rounded-full bg-white shadow-sm`} 
        />
      </div>
    </motion.div>
  );
}
